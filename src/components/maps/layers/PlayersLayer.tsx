'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'

import { BEDROCK_SVG } from '@/components/site/BedrockMark'
import { GovSecPlayer } from '@/components/govsec/gate'
import { minecraftHeadUrl } from '@/components/site/format'
import { cn } from '@/blocks/components/shared'
import { homeNationOf, sameNation } from '@/maps/abroad'
import { captureEndsAt, townOfName, type Captures } from '@/maps/battle'
import { spoken, type MapData } from '@/maps/data'
import type { Point } from '@/maps/geo'
import type { Insets } from '@/maps/globe'
import { diedBetween, jumpedBetween, type Fix } from '@/maps/motion'
import { isBedrockName, MAX_ARMOR, MAX_HEALTH, TELEPORT_BLOCKS, type LivePlayer } from '@/maps/players'
import { WORLD_WIDTH } from '@/maps/source'
import { spawnRoute } from '@/maps/spawn'
import type { WorldTown } from '@/maps/world'

import type { LiveState } from '../live'
import type { Store } from '../hooks'
import { recordOf, useFighters } from '../fighters'
import { useLatest, useStore } from '../hooks'
import { RecordMarks, recordWords, ScoreBadge } from '../ui/Fighter'
import { L, OVERLAY_PADDING, useLeaflet } from '../leaflet/canvas'
import { latLngIn, worldBeside, worldNearest, worldOf } from '../leaflet/copies'
import { monogramOf } from '../ui/Head'
import { Icon } from '../ui/icons'
import { PlayerName } from '../ui/PlayerName'
import { privateSpawnNote, useCopy } from '../ui/Readouts'
import { LOW_HEALTH } from '../ui/Vitals'
import type { Allegiance } from '../warView'

/** A town and who lives there, as a player's nation is read from it. */
type Lived = Pick<WorldTown, 'name' | 'nation' | 'people' | 'home'>

/**
 * Who is online and where, live: each player a small Minecraft head on the
 * map, gliding from one reading to the next rather than jumping every few
 * seconds, the viewer's own nation's ringed in saffron. Plain Leaflet markers
 * in a pane of their own, moved by one animation frame loop writing
 * transforms — nothing of React's runs per frame, and the SVG overlay with
 * every other layer is never touched for a poll. Names stand beside the
 * heads while the viewer has it so (`named`, on unless they turned it off),
 * at every zoom but the whole world's; otherwise on hover, on the chosen player, and close in.
 * A click opens a small card beside the head with who they are, where,
 * and the way there as a player has it.
 *
 * The map repeats the world east and west, and the heads with it, as the
 * towns are: a player has a head in the real world and one in each echo
 * their spot is drawn in, all of them the same head, gliding, ringed and
 * fading together, and a click on any opens the card beside that one. An
 * echo's heads come and go with its layers, when the map settles
 * (`stand`), so a pan costs nothing more; and each stands in its copy of
 * the world counted from where the map opened (../leaflet/copies.ts), so
 * a re-basing as the reader crosses a seam moves none of them.
 *
 * A head glides only where a player could have gone (src/maps/motion.ts).
 * A jump no one runs or flies (a respawn, a teleport) is a crossfade: the
 * old marker stays where it was and fades out as a ghost while a fresh one
 * fades in where they are now, so the eye is never led across the map as
 * if they'd flown it, and never loses them. A death (no health in a
 * reading) sinks the head away where they fell before the respawn comes;
 * one gone from the feed fades out where it stood; one arriving fades in.
 * All of it a few hundred milliseconds (maps.css → az-head-in, az-head-out,
 * az-head-fall), by CSS alone, and none of it with reduced motion or in a
 * tab out of sight, where heads just stand at their readings.
 *
 * In the war view (`war`) the heads are fighters: ringed by their side in
 * the siege the view is on (attackers coral, defenders sea; an ally of a
 * side's nation in a dashed ring of the same, the tag saying whose ally),
 * with health and armour drawn under the name as two small bars,
 * and a click gives the player to the sidebar rather than opening the card. The one being
 * watched wears a ring that breathes, and, while the view follows them,
 * the map pans with each reading to keep them in the middle: the pan
 * takes as long as the reading does, so the ground moves as they do. A
 * drag of the map ends the following; the sidebar can start it again.
 */

/** The names show for everyone from this zoom in; before that, on hover and on the chosen player. */
const NAMED_FROM = 0.5
/** And from here out, at the scale of the whole world, for nobody but the hovered and the chosen: a few dozen tags would hide the nations under them. The war view's stay. */
const AFAR_BELOW = -5.25
/** The head's size on the map, in CSS px: 8 skin pixels at 3 each. */
const HEAD_PX = 24
/** The marker's box, head and ring; the anchor is its middle. */
const BOX_PX = 28

const PANE = 'az-players'

/** Room in a head's stacking for the heads that share its block row, by when each arrived. */
const STACK_SPREAD = 1000
/** How far a hovered head rises: over every other, wherever it stands. */
const RISE = 100_000_000

/** A head gone (a ghost fading out where a player was) is removed this long after: the fades in maps.css are shorter. */
const GONE_MS = 360
/** A head's arrival is marked this long: its fade-in (maps.css → az-head-in) is shorter. */
const ARRIVED_MS = 400

/** Why a head left where it stood: the fade each gets (maps.css → .az-player[data-gone]). */
type Gone = 'died' | 'teleported' | 'left'

type StackedMarker = L.Marker & { _icon?: HTMLElement | null; arrival: number }

/** Leaflet's own record of an animated zoom (a flight) under way, which a following pan must not cut short. */
type AnimatingMap = L.Map & { _animatingZoom?: boolean }

/**
 * A head's marker, stacked by where its player stands in the world, south
 * over north as the map draws it, and two in one row by when each arrived.
 * Leaflet stacks a marker by its pixel on the page instead, rounded afresh
 * every frame of a zoom, so two heads at nearly one height traded places
 * frame by frame and flickered.
 */
const HeadMarker = L.Marker.extend({
  _updateZIndex(this: StackedMarker, offset: number) {
    if (!this._icon) return
    this._icon.style.zIndex = String(Math.round(this.getLatLng().lat) * STACK_SPREAD + this.arrival + offset)
  },
}) as unknown as new (latlng: L.LatLngExpression, options?: L.MarkerOptions) => StackedMarker
let arrivals = 0

/** One of a player's heads: the marker, and the copy of the world it stands in (../leaflet/copies.ts). */
type HeadOn = { marker: StackedMarker; element: HTMLElement; world: number }

type Entry = {
  /** The player's heads, one in each copy of the world their spot is drawn in; the real world always among them once the map has settled. */
  heads: HeadOn[]
  player: LivePlayer
  /** When the reading that placed them was taken, by the feed's clock: a move is judged by the time it took. */
  at: number
  /** Where the heads stand just now, in the real world's coordinates. */
  spot: Point
  /** Where they're gliding from and to, when they set off, and how long the glide takes: the feed's own beat. */
  from: Point
  to: Point
  since: number
  over: number
  /** Whether they have arrived, so a frame can leave them alone. */
  still: boolean
  /** Whether they have sunk where the player fell, until the respawn's reading replaces them. */
  fallen: boolean
}

/** What the war view asks of the heads. */
export type WarHeads = {
  /** A player's part in the siege the view is on, their side and whose ally they are (../warView.ts); null for someone it can't place. */
  allegiance: (name: string) => Allegiance | null
  /** The player the sidebar is watching, and whether the map follows them. */
  watch: string | null
  follow: boolean
  /** A head clicked: the sidebar takes the player. */
  onPick: (name: string) => void
  /** The reader dragged the map away from the one followed. */
  onFollowBroken: () => void
  /** How much of the map's foot a phone's sheet covers, in px, so the one followed is kept in the middle of what's left. */
  cover: number
  /** The captures under way at the view's siege, and its holders as seen capturing (battle.ts → stepCaptures); null before any reading. */
  captures: Captures | null
  /** When SiegeWar's checks fall, for the countdown of a capture (battle.ts → tickPhaseOf). */
  phase: number | null
}

const at = (player: LivePlayer): Point => [player.x, player.z]
const fixOf = (player: LivePlayer, at: number): Fix => ({ at, x: player.x, z: player.z, health: player.health })

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The head: the player's monogram, with the skin service's face laid over
 * it once the face has arrived. A Bedrock player (whom the skin service
 * doesn't know), a face still on its way and one that won't load all show
 * the monogram, so a head is never an empty square.
 */
function headOf(name: string): HTMLElement {
  const { letter, ink } = monogramOf(name)
  const mark = document.createElement('span')
  mark.className = 'az-player-mark'
  mark.style.setProperty('--az-monogram', ink)
  mark.textContent = letter
  if (isBedrockName(name)) return mark
  const image = document.createElement('img')
  image.className = 'az-player-head'
  image.alt = ''
  image.decoding = 'async'
  image.width = HEAD_PX
  image.height = HEAD_PX
  image.onload = () => image.setAttribute('data-loaded', '')
  image.onerror = () => image.remove()
  image.src = minecraftHeadUrl(name, HEAD_PX * 2)
  mark.appendChild(image)
  return mark
}

/** The same head in React, for the card. */
function PlayerHead({ name }: { name: string }) {
  const { letter, ink } = monogramOf(name)
  const [face, setFace] = useState<'loading' | 'loaded' | 'failed'>('loading')
  return (
    <span className="az-player-mark" style={{ '--az-monogram': ink } as CSSProperties}>
      {letter}
      {isBedrockName(name) || face === 'failed' ? null : (
        // eslint-disable-next-line @next/next/no-img-element -- the skin service's head, kept crisp; the marker uses the same picture
        <img
          alt=""
          className="az-player-head"
          data-loaded={face === 'loaded' ? '' : undefined}
          decoding="async"
          height={HEAD_PX}
          onError={() => setFace('failed')}
          onLoad={() => setFace('loaded')}
          src={minecraftHeadUrl(name, HEAD_PX * 2)}
          width={HEAD_PX}
        />
      )}
    </span>
  )
}

/** The marker's element: the head, the name beneath it, and under the name the two bars the war view shows. */
function iconFor(player: LivePlayer, town: Lived | null, mine: boolean): { icon: L.DivIcon; element: HTMLElement } {
  const element = document.createElement('div')
  element.className = `az-player az-player-new${mine ? ' az-player-mine' : ''}`
  element.setAttribute('role', 'button')
  element.setAttribute('aria-label', `${player.name}, online${isBedrockName(player.name) ? ' on Bedrock' : ''}${town ? `, of ${spoken(town.name)}` : ''}`)
  element.appendChild(headOf(player.name))
  // The tag hung from the head: the name, and under it in the war view the health and armour as the game's HUD
  // draws them, a row of ten hearts and a row of ten chestplates (maps.css → .az-player-row, the sidebar's own
  // masks), each with its figure beside, on one plate tinted by the player's side.
  const tag = document.createElement('span')
  tag.className = 'az-player-tag'
  const name = document.createElement('span')
  name.className = 'az-player-name'
  name.textContent = player.name
  // The phone after a Bedrock player's name (ui/PlayerName.tsx elsewhere); the marker's label says it.
  if (isBedrockName(player.name)) name.insertAdjacentHTML('beforeend', BEDROCK_SVG)
  tag.appendChild(name)
  // Whose ally they are, in the war view, when they fight for a side as one (setPart); empty, and so unseen, otherwise.
  const ally = document.createElement('span')
  ally.className = 'az-player-ally'
  tag.appendChild(ally)
  const vitals = document.createElement('span')
  vitals.className = 'az-player-vitals'
  for (const kind of ['health', 'armour'] as const) {
    const row = document.createElement('span')
    row.className = 'az-player-row'
    row.dataset.kind = kind
    const icons = document.createElement('span')
    icons.className = 'az-player-icons'
    row.appendChild(icons)
    const figure = document.createElement('b')
    figure.className = 'az-player-figure'
    row.appendChild(figure)
    vitals.appendChild(row)
  }
  tag.appendChild(vitals)
  element.appendChild(tag)
  // A holder's badge, the banner's own mark, shown while the player holds it (the war view says who).
  const badge = document.createElement('span')
  badge.className = 'az-player-holder'
  badge.innerHTML = BANNER
  element.appendChild(badge)
  // Leaflet takes the element as the icon's html, and sets its size and anchor.
  const icon = L.divIcon({ html: element, className: 'az-player-icon', iconSize: [BOX_PX, BOX_PX], iconAnchor: [BOX_PX / 2, BOX_PX / 2] })
  return { icon, element }
}

/** A siege banner on its pole, for the holder's badge. */
const BANNER = "<svg viewBox='0 0 8 8' aria-hidden='true'><rect x='1' y='0' width='1' height='8'/><path d='M2 1h5l-1.5 1.5L7 4H2z'/></svg>"

/**
 * A head's part in the capture of the banner, as the war view has it: a
 * ring filling about the head of a player capturing, in their side's
 * colour, over the five minutes to the check that completes it; and the
 * banner's badge on a holder's.
 */
function setCapture(element: HTMLElement, name: string, fight: WarHeads | null, now: number): void {
  const capture = fight?.captures?.under.get(name)
  if (capture) {
    const ends = captureEndsAt(capture.since, fight!.phase)
    const share = Math.max(0, Math.min(1, (now - capture.since) / Math.max(1, ends - capture.since)))
    element.style.setProperty('--az-cap', share.toFixed(3))
    element.setAttribute('data-capturing', capture.side)
  } else if (element.hasAttribute('data-capturing')) {
    element.removeAttribute('data-capturing')
    element.style.removeProperty('--az-cap')
  }
  element.toggleAttribute('data-holder', Boolean(fight?.captures?.holders.some((holder) => holder.name === name)))
}

/**
 * A head's part in the view's siege: its side, for the ring and the tag's
 * colour, and, for an ally of the side's nation, the dashed ring and the
 * line under the name saying whose ally they are ("ally of American
 * Syndicate": the side's nation, never their own, which out of context
 * read as that nation being Azania's ally). Cleared when the view has no
 * siege to take the sides from.
 */
function setPart(element: HTMLElement, name: string, fight: WarHeads | null): void {
  const part = fight?.allegiance(name) ?? null
  element.setAttribute('data-side', part?.side ?? '')
  element.toggleAttribute('data-ally', Boolean(part?.allyOf))
  const line = element.querySelector<HTMLElement>('.az-player-ally')
  if (line) line.textContent = part?.allyOf ? `ally of ${spoken(part.allyOf)}` : ''
}

/**
 * The hearts and chestplates under a head, set to the reading: a share
 * each as custom properties, which the rows' gradients fill to (half a
 * heart is half a share's icon), the figures, whether the health is low
 * and whether there's no armour at all. Nothing is laid out again.
 */
function setVitals(element: HTMLElement, player: LivePlayer): void {
  const share = (value: number | null, max: number) => (value === null ? 0 : Math.max(0, Math.min(1, value / max)))
  element.style.setProperty('--az-hp', String(share(player.health, MAX_HEALTH)))
  element.style.setProperty('--az-ar', String(share(player.armor, MAX_ARMOR)))
  element.toggleAttribute('data-low', player.health !== null && player.health <= LOW_HEALTH)
  element.toggleAttribute('data-bare', player.armor === 0)
  const [health, armour] = element.querySelectorAll<HTMLElement>('.az-player-figure')
  if (health) health.textContent = player.health === null ? '–' : String(player.health)
  if (armour) armour.textContent = player.armor === null ? '–' : String(player.armor)
}

export function PlayersLayer({
  store,
  data,
  people,
  mine,
  enabled,
  named,
  war = null,
  pick = null,
  covered,
}: {
  store: Store<LiveState>
  data: MapData
  /** Every town known and who lives there: the world's once it has come, Azania's before. */
  people: Lived[]
  /** The viewer's own nation, whose players are ringed; null for a visitor, who has none. */
  mine: string | null
  enabled: boolean
  /** Names beside every head, at every zoom (the viewer's setting). */
  named: boolean
  war?: WarHeads | null
  /** A player chosen elsewhere (the player list): their card opens as if their head were clicked. */
  pick?: Store<{ name: string } | null> | null
  /** What covers the map's head and foot on a phone (the controls, the sheet), which the card keeps clear of; null on a wide screen. */
  covered?: () => Insets | null
}) {
  const { map, version } = useLeaflet()
  const ours = useMemo(() => (mine ? people.filter((town) => sameNation(town.nation, mine)) : []), [people, mine])
  const peopleRef = useLatest(people)
  const oursRef = useLatest(ours)
  const entries = useRef(new Map<string, Entry>())
  const [chosen, setChosen] = useState<string | null>(null)
  const chosenRef = useLatest(chosen)
  const warRef = useLatest(war)
  const coveredRef = useLatest(covered)
  const cardRef = useRef<HTMLDivElement>(null)
  // The copy of the world the card stands in: beside the head clicked, as long as that's on the page (worldBeside).
  const cardWorld = useRef<number | null>(null)
  // Stands every player's heads in the copies of the world drawn just now; set while the layer is on.
  const restand = useRef<(() => void) | null>(null)

  // The pane, once: above the overlay, below the chrome; its classes say when names show, and whether the heads are fighters.
  useEffect(() => {
    if (map.getPane(PANE)) return
    const pane = map.createPane(PANE)
    pane.style.zIndex = '620'
    const near = () => {
      pane.classList.toggle('az-players-near', map.getZoom() >= NAMED_FROM)
      pane.classList.toggle('az-players-afar', map.getZoom() < AFAR_BELOW)
    }
    map.on('zoomend', near)
    near()
  }, [map])
  useEffect(() => {
    map.getPane(PANE)?.classList.toggle('az-players-named', named)
  }, [map, named])
  useEffect(() => {
    map.getPane(PANE)?.classList.toggle('az-players-war', Boolean(war))
  }, [map, war])
  // The war's own card is the sidebar: the small one stands aside while the view is on.
  const picked = war ? null : chosen

  /**
   * Where the chosen player's card sits: beside the head, to the right, else the left, else below. On a phone, between
   * the controls and the sheet: nudged up or down beside the head (the nib stays on the head), hung above it where
   * there's no room below, and no taller than the room, its foot scrolling. A head panned out of there takes it along.
   */
  const placeCard = () => {
    const card = cardRef.current
    const entry = chosenRef.current ? entries.current.get(chosenRef.current) : null
    if (!card || !entry) return
    cardWorld.current = worldBeside(map, entry.spot, cardWorld.current)
    const p = map.latLngToContainerPoint(latLngIn(map, entry.spot, cardWorld.current))
    const size = map.getSize()
    const width = card.offsetWidth
    const gap = BOX_PX / 2 + 8
    const cover = coveredRef.current?.() ?? null
    const ceiling = (cover?.top ?? 0) + 4
    const floor = size.y - (cover?.bottom ?? 0) - 8
    card.style.maxHeight = cover ? `${Math.max(96, floor - ceiling)}px` : ''
    const margin = cover ? 4 : 8
    // The zoom buttons' column stands at a phone's right edge.
    const right = size.x - (cover ? 60 : margin)
    const height = cover ? card.offsetHeight : 0
    // Beside the head: centred on it, or as near that as the room allows while still touching it.
    let y = `${p.y}px) translateY(-50%`
    if (cover) {
      const room = Math.max(ceiling, Math.min(p.y - height / 2, floor - height))
      const top = Math.max(p.y - height + 14, Math.min(room, p.y - 14))
      card.style.setProperty('--az-nib-y', `${p.y - top}px`)
      y = `${top}px`
    } else card.style.removeProperty('--az-nib-y')
    if (p.x + gap + width <= right) {
      card.dataset.side = 'right'
      card.style.transform = `translate(${p.x + gap}px, ${y})`
    } else if (p.x - gap - width >= margin) {
      card.dataset.side = 'left'
      card.style.transform = `translate(${p.x - gap - width}px, ${y})`
    } else if (cover && p.y + gap + height > floor && p.y - gap - height >= ceiling) {
      card.dataset.side = 'above'
      const x = Math.min(Math.max(p.x - width / 2, 8), size.x - width - 8)
      card.style.setProperty('--az-nib', `${p.x - x}px`)
      card.style.transform = `translate(${x}px, ${p.y - gap - height}px)`
    } else {
      card.dataset.side = 'below'
      const x = Math.min(Math.max(p.x - width / 2, 8), size.x - width - 8)
      card.style.setProperty('--az-nib', `${p.x - x}px`)
      card.style.transform = `translate(${x}px, ${p.y + gap}px)`
    }
  }
  const placeCardRef = useLatest(placeCard)

  // The markers, following the store; the glide, in one frame loop that runs only while a head is moving.
  useEffect(() => {
    if (!enabled) return
    const held = entries.current
    // Ghosts: heads gone from where they stood, and the spot, fading out until their timer removes them; and every timer set.
    const ghosts = new Map<HeadOn, Point>()
    const timers = new Set<number>()
    const later = (callback: () => void, ms: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer)
        callback()
      }, ms)
      timers.add(timer)
    }
    /** Puts a head at a spot, in its own copy of the world. */
    const lay = (head: HeadOn, spot: Point) => head.marker.setLatLng(latLngIn(map, spot, head.world))
    let frame = 0
    const step = (now: number) => {
      frame = 0
      let moving = false
      for (const entry of held.values()) {
        if (entry.still) continue
        // At a steady pace from one reading to the next, over the feed's own beat, so a walk reads as a walk; the
        // next reading sets off from wherever the head has got to, so the pace holds whether the feed is early or late.
        const t = Math.min(1, (now - entry.since) / entry.over)
        entry.spot = [entry.from[0] + (entry.to[0] - entry.from[0]) * t, entry.from[1] + (entry.to[1] - entry.from[1]) * t]
        for (const head of entry.heads) lay(head, entry.spot)
        if (t >= 1) entry.still = true
        else moving = true
      }
      placeCardRef.current()
      if (moving) frame = requestAnimationFrame(step)
    }
    const animate = () => {
      if (!frame) frame = requestAnimationFrame(step)
    }
    /**
     * The map brought to the player followed, over the feed's beat, the ground moving as they do; to their nearest
     * head, over a seam if need be; not while a flight is under way.
     */
    const follow = (to: Point, over: number, jump: boolean) => {
      if ((map as AnimatingMap)._animatingZoom) return
      const cover = warRef.current?.cover ?? 0
      const zoom = map.getZoom()
      const head = latLngIn(map, to, worldNearest(map, to))
      const target = cover ? map.unproject(map.project(head, zoom).add([0, cover / 2]), zoom) : head
      map.panTo(target, { animate: !jump, duration: over / 1000, easeLinearity: 1, noMoveStart: true })
    }

    /** A head coming in: its fade is a one-off. */
    const arrive = (element: HTMLElement) => {
      element.classList.add('az-player-new')
      later(() => element.classList.remove('az-player-new'), ARRIVED_MS)
    }

    /** A fresh head for a player, at a spot in one copy of the world, fading in. */
    const headAt = (player: LivePlayer, spot: Point, world: number): HeadOn => {
      const fight = warRef.current
      const { icon, element } = iconFor(player, townOfName(player.name, peopleRef.current), townOfName(player.name, oursRef.current) !== null)
      setVitals(element, player)
      if (fight) {
        setPart(element, player.name, fight)
        element.classList.toggle('az-player-watched', fight.watch === player.name)
        setCapture(element, player.name, fight, Date.now())
      } else element.classList.toggle('az-player-selected', chosenRef.current === player.name)
      const marker = new HeadMarker(latLngIn(map, spot, world), {
        icon,
        pane: PANE,
        keyboard: false,
        // A head's click is its own: the map, and a tool wanting clicks, never see it.
        bubblingMouseEvents: false,
        riseOnHover: true,
        riseOffset: RISE,
      })
      marker.arrival = arrivals++ % STACK_SPREAD
      const head: HeadOn = { marker, element, world }
      marker.on('click', (event: L.LeafletMouseEvent) => {
        L.DomEvent.stop(event.originalEvent)
        const fighting = warRef.current
        if (fighting) return fighting.onPick(player.name)
        // The card opens beside the head clicked, closes on a second click, and comes over from the player's head in another copy.
        const open = chosenRef.current === player.name
        const here = open && cardWorld.current === head.world
        cardWorld.current = head.world
        setChosen(here ? null : player.name)
        if (open) placeCardRef.current()
      })
      marker.addTo(map)
      arrive(element)
      return head
    }

    /** What's drawn just now, west to east: the page and the overlay's margin about it, as x on the map. */
    const drawnNow = (): [number, number] => {
      const bounds = map.getBounds().pad(OVERLAY_PADDING)
      return [bounds.getWest(), bounds.getEast()]
    }
    /**
     * A player's heads stood in the copies of the world their spot is drawn in: the real one always, and each echo
     * where it's within `drawn`. A head in a copy no longer drawn is off the page, and stands in for one wanted
     * elsewhere before a fresh one is made, so a seam crossed close in, with every player's head on the map, only
     * moves them over. The fallen, sunk out of sight already, are left as they are.
     */
    const stand = (entry: Entry, [west, east]: [number, number]) => {
      if (entry.fallen) return
      const home = worldOf(map)
      const [x] = entry.spot
      const wanted = [home]
      for (let copy = Math.ceil((west - x) / WORLD_WIDTH); x + copy * WORLD_WIDTH <= east; copy++) if (copy) wanted.push(home + copy)
      const missing = wanted.filter((world) => !entry.heads.some((head) => head.world === world))
      if (!missing.length && entry.heads.length === wanted.length) return
      const heads: HeadOn[] = []
      for (const head of entry.heads) {
        if (!wanted.includes(head.world)) {
          const world = missing.shift()
          if (world === undefined) {
            head.marker.remove()
            continue
          }
          head.world = world
          lay(head, entry.spot)
          arrive(head.element)
        }
        heads.push(head)
      }
      for (const world of missing) heads.push(headAt(entry.player, entry.spot, world))
      entry.heads = heads
    }

    /** A player's heads, fresh at `to`: on arrival, and on landing after a jump. */
    const place = (player: LivePlayer, to: Point, now: number, every: number, readAt: number, drawn: [number, number]) => {
      const entry: Entry = { heads: [], player, at: readAt, spot: to, from: to, to, since: now, over: every, still: true, fallen: false }
      stand(entry, drawn)
      held.set(player.name, entry)
    }

    /**
     * A player's heads gone from where they stood: each marker, no longer the player's, is a ghost that fades out
     * there (the why says how: a death sinks, the rest dissolve) and is removed once it has. Nothing to see, or
     * heads that fell already (sunk where the reading found them at no health): removed at once.
     */
    const retire = (entry: Entry, why: Gone, atOnce: boolean) => {
      for (const head of entry.heads) {
        const { marker, element } = head
        if (atOnce || entry.fallen) {
          marker.remove()
          continue
        }
        element.classList.remove('az-player-watched', 'az-player-selected', 'az-player-new')
        element.removeAttribute('role')
        element.setAttribute('aria-hidden', 'true')
        element.setAttribute('data-gone', why)
        marker.off('click')
        const icon = marker.getElement()
        if (icon) icon.style.pointerEvents = 'none'
        ghosts.set(head, entry.spot)
        later(() => {
          ghosts.delete(head)
          marker.remove()
        }, GONE_MS)
      }
    }

    const reconcile = () => {
      const { players, every, at: readAt } = store.get()
      const seen = new Set<string>()
      const now = performance.now()
      // A page out of sight gets no animation frames (the window behind the game, or minimised, while the feed
      // goes on: ../steady.ts), so each head stands at its reading at once; the glide is back once it's seen.
      const hidden = document.hidden
      const jump = reduced() || hidden
      const fight = warRef.current
      const drawn = drawnNow()
      for (const player of players) {
        seen.add(player.name)
        const to = at(player)
        const entry = held.get(player.name)
        if (!entry) {
          place(player, to, now, every, readAt, drawn)
          continue
        }
        const before = fixOf(entry.player, entry.at)
        const after = fixOf(player, readAt)
        const from = entry.spot
        const far = Math.hypot(to[0] - from[0], to[1] - from[1]) > TELEPORT_BLOCKS
        // Dead: the head sinks away where they fell (data-gone, which a respawn's reading clears by replacing it),
        // and stands there, at no health, until they come back somewhere.
        const dead = player.health === 0
        // Back from the dead, or a jump no one runs or flies: a crossfade, the old head's ghost fading where it was
        // while a fresh head fades in where they are. A move over TELEPORT_BLOCKS is a jump however long it took.
        const gone: Gone | null = dead ? null : diedBetween(before, after) ? 'died' : far || jumpedBetween(before, after) ? 'teleported' : null
        if (gone) {
          retire(entry, gone, jump)
          place(player, to, now, every, readAt, drawn)
          if (fight?.follow && fight.watch === player.name) follow(to, every, true)
          continue
        }
        entry.player = player
        entry.at = readAt
        entry.from = jump || dead ? to : from
        entry.to = to
        entry.since = now
        entry.over = every
        entry.still = hidden || dead
        if (jump || dead) entry.spot = to
        // A walk may have brought them into an echo's reach, or out of it.
        stand(entry, drawn)
        if (dead && !jump) entry.fallen = true
        for (const head of entry.heads) {
          if (jump || dead) lay(head, to)
          if (entry.fallen) head.element.setAttribute('data-gone', 'died')
          setVitals(head.element, player)
          if (fight) setPart(head.element, player.name, fight)
        }
        if (fight?.follow && fight.watch === player.name) follow(to, every, jump)
      }
      for (const [name, entry] of held) {
        if (seen.has(name)) continue
        retire(entry, 'left', jump)
        held.delete(name)
        if (chosenRef.current === name) setChosen(null)
      }
      animate()
    }
    reconcile()
    const unsubscribe = store.subscribe(reconcile)
    restand.current = () => {
      const drawn = drawnNow()
      for (const entry of held.values()) stand(entry, drawn)
    }
    // The map re-based a world over (../leaflet/home.ts), which its viewreset says: each head stays in the copy it stands
    // in, whose place on the map is now another, so nothing on the page moves; the ghosts too.
    let world = worldOf(map)
    const onReset = () => {
      if (worldOf(map) === world) return
      world = worldOf(map)
      for (const entry of held.values()) for (const head of entry.heads) lay(head, entry.spot)
      for (const [head, spot] of ghosts) lay(head, spot)
    }
    map.on('viewreset', onReset)
    return () => {
      unsubscribe()
      restand.current = null
      map.off('viewreset', onReset)
      cancelAnimationFrame(frame)
      for (const timer of timers) window.clearTimeout(timer)
      timers.clear()
      for (const ghost of ghosts.keys()) ghost.marker.remove()
      ghosts.clear()
      for (const entry of held.values()) for (const head of entry.heads) head.marker.remove()
      held.clear()
      setChosen(null)
    }
  }, [enabled, store, map, peopleRef, oursRef, chosenRef, warRef, placeCardRef])

  // The map drawn afresh (settled, paused or re-based): the heads come and go in the echoes as the layers do.
  useEffect(() => restand.current?.(), [version])

  // A player picked from the list: the card opens beside their head, as a click would open it; the war view takes its own.
  useEffect(() => {
    if (!pick) return
    return pick.subscribe(() => {
      const chosen = pick.get()
      if (!chosen || warRef.current) return
      // Beside whichever of their heads the map comes to.
      cardWorld.current = null
      setChosen(chosen.name)
    })
  }, [pick, warRef])

  // The viewer's own nation's heads, ringed, on those already standing: who the viewer is, and who lives where, may be learnt after them.
  useEffect(() => {
    for (const [name, entry] of entries.current)
      for (const { element } of entry.heads) element.classList.toggle('az-player-mine', townOfName(name, ours) !== null)
  }, [ours])

  // The captures under way: each capturing head's ring filled a little further every second until the check that completes it.
  const captures = war?.captures ?? null
  const phase = war?.phase ?? null
  useEffect(() => {
    const fight = warRef.current
    const apply = () => {
      const now = Date.now()
      for (const [name, entry] of entries.current) for (const { element } of entry.heads) setCapture(element, name, fight, now)
    }
    apply()
    if (!captures?.under.size) return
    const timer = window.setInterval(apply, 1000)
    return () => window.clearInterval(timer)
  }, [captures, phase, warRef])

  // The war view's sides and its watched player, on the heads already standing; and a drag ends the following.
  const allegiance = war?.allegiance
  const watch = war?.watch ?? null
  const following = Boolean(war?.follow)
  useEffect(() => {
    for (const [name, entry] of entries.current)
      for (const { element } of entry.heads) {
        setPart(element, name, allegiance ? warRef.current : null)
        element.classList.toggle('az-player-watched', Boolean(allegiance) && name === watch)
      }
  }, [allegiance, watch, warRef])
  useEffect(() => {
    if (!following) return
    const broken = () => warRef.current?.onFollowBroken()
    map.on('dragstart', broken)
    return () => {
      map.off('dragstart', broken)
    }
  }, [map, following, warRef])

  // The chosen one's ring, and the card kept beside it as the map moves.
  useEffect(() => {
    for (const [name, entry] of entries.current)
      for (const { element } of entry.heads) element.classList.toggle('az-player-selected', name === picked)
    if (!picked) return
    const card = cardRef.current
    if (card) {
      L.DomEvent.disableClickPropagation(card)
      L.DomEvent.disableScrollPropagation(card)
    }
    const follow = () => placeCardRef.current()
    const hide = () => {
      if (card) card.style.visibility = 'hidden'
    }
    const show = () => {
      if (card) card.style.visibility = ''
      placeCardRef.current()
    }
    const close = () => setChosen(null)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    // A viewreset is the map re-based a world over (leaflet/home.ts): the head stands again, so the card follows it.
    map.on('move zoom viewreset resize', follow)
    map.on('zoomstart', hide)
    map.on('zoomend', show)
    map.on('click', close)
    window.addEventListener('keydown', onKey)
    placeCardRef.current()
    return () => {
      map.off('move zoom viewreset resize', follow)
      map.off('zoomstart', hide)
      map.off('zoomend', show)
      map.off('click', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [picked, map, placeCardRef])

  // The sheet drawn up or down under the card.
  useEffect(() => placeCardRef.current(), [covered, placeCardRef])

  if (!enabled || !picked) return null
  return <PlayerCard data={data} mine={mine} name={picked} onClose={() => setChosen(null)} people={people} ref={cardRef} store={store} />
}

/**
 * The card beside a chosen head: who they are and, if Azanian, of which
 * town; where they are, to copy, as F3 shows it; and the way there as a
 * player has it — the nearest town's spawn and the walk — since nobody
 * has `/tp`. It follows the head, and its figures follow the feed.
 */
function PlayerCard({
  name,
  store,
  data,
  people,
  mine,
  onClose,
  ref,
}: {
  name: string
  store: Store<LiveState>
  data: MapData
  people: Lived[]
  mine: string | null
  onClose: () => void
  ref: React.RefObject<HTMLDivElement | null>
}) {
  const live = useStore(store)
  const [copied, copy] = useCopy()
  const [copiedWay, copyWay] = useCopy()
  // Their record in the battles, asked for as the card opens.
  const fighters = useFighters(true)
  const record = recordOf(fighters, name)
  const words = recordWords(record, fighters)
  const player = live.players.find((candidate) => candidate.name === name)
  if (!player) return null
  const town = townOfName(name, people)
  const route = spawnRoute(at(player), data.towns)
  // Whole blocks, as F3 shows them.
  const [x, y, z] = [player.x, player.y, player.z].map(Math.round)
  const place = `${x} ${y} ${z}`
  return (
    <div
      aria-label={`${name}, online`}
      className="az-chip az-player-card pointer-events-auto absolute left-0 top-0 z-[500] flex w-64 flex-col border border-sand-300 bg-sand-50 text-ink-900 shadow-[0_2px_8px_rgba(22,25,31,0.18)]"
      data-side="right"
      ref={ref}
      role="dialog"
    >
      <div className="flex shrink-0 items-start gap-2.5 px-3 pt-2.5">
        <span className="az-player-portrait mt-0.5 shrink-0" data-mine={town && mine && sameNation(town.nation, mine) ? '' : undefined}>
          <PlayerHead key={name} name={name} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-tight text-sea-950">
            <PlayerName name={name} />
          </p>
          <p className="mt-0.5 text-[12px] leading-snug text-ink-500">
            {town ? (
              <>
                {town.nation ? <span className={cn('font-semibold', mine && sameNation(town.nation, mine) ? 'text-saffron-600' : 'text-ink-700')}>{spoken(town.nation)}</span> : 'Of no nation'} ·{' '}
                {spoken(town.name)}
              </>
            ) : (
              'Of no town the map knows'
            )}
          </p>
          {record?.fought ? (
            /* Their record as marks (ui/Fighter.tsx → RecordMarks): the one way a record is said in a line. */
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-snug text-ink-500">
              <RecordMarks record={record} tone="panel" />
              <ScoreBadge className="origin-left scale-90" record={record} tone="panel" />
            </p>
          ) : words ? (
            <p className="mt-1 text-[12px] leading-snug text-ink-500">{words}</p>
          ) : null}
        </div>
        <button
          aria-label="Close"
          className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center text-ink-500 hover:text-sea-900 focus-visible:outline-saffron-500"
          onClick={onClose}
          type="button"
        >
          <Icon className="h-3.5 w-3.5" name="close" />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <div className="mt-2 border-t border-sand-300/70 px-3 py-2 font-mono text-[12px] tracking-[0.06em] text-ink-500 tabular-nums">
          <p className="flex items-baseline gap-x-3">
            <span>
              <span className="opacity-70">X</span> {x} <span className="ml-1 opacity-70">Y</span> {y}{' '}
              <span className="ml-1 opacity-70">Z</span> {z}
            </span>
            <button
              aria-label={`Copy ${place}`}
              className="inline-flex items-center gap-1 text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900"
              onClick={() => copy(place)}
              type="button"
            >
              <Icon className="h-3 w-3" name={copied ? 'check' : 'copy'} />
              <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </p>
          {route ? (
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-body text-[13px] tracking-normal text-ink-700">
              <button
                aria-label={`Copy ${route.command}`}
                className="inline-flex items-center gap-1 font-mono text-[12px] tracking-[0.06em] text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900"
                onClick={() => copyWay(route.command)}
                type="button"
              >
                <Icon className="h-3 w-3" name={copiedWay ? 'check' : 'copy'} />
                <span aria-live="polite">{copiedWay ? 'Copied' : route.command}</span>
              </button>
              {route.then ? <span className="text-ink-500">{route.then}</span> : null}
              {route.publicSpawn === false ? <span className="w-full text-[12px] italic text-saffron-600">{privateSpawnNote(route)}</span> : null}
            </p>
          ) : null}
        </div>
        <GovSecPlayer className="mx-3 mb-2.5" name={name} onOpened={onClose} ours={Boolean(town?.nation && sameNation(town.nation, homeNationOf(data.towns)))} />
      </div>
    </div>
  )
}
