'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { GatheringPlace, PlayerFile, Report } from '@/govsec/report'
import { homeNationOf, worldSlug, type Abroad } from '@/maps/abroad'
import { spoken, type MapData } from '@/maps/data'
import { boundsOf, type Point } from '@/maps/geo'
import { nationInk } from '@/maps/palette'
import { isBedrockName } from '@/maps/players'
import { WORLD_WIDTH } from '@/maps/source'
import { selectionHref, type MapSelection } from '@/maps/url'
import { BedrockMark } from '@/components/site/BedrockMark'

import { AzeegleSymbol, AzeegleWordmark } from '../azeegle/Wordmark'
import { useMaps } from '../maps/context'
import { createStore, useMediaQuery, useStore } from '../maps/hooks'
import { L, OVERLAY_PADDING, useLeaflet } from '../maps/leaflet/canvas'
import { latLngIn, worldOf } from '../maps/leaflet/copies'
import type { LookTarget } from '../maps/MapScene'
import { PanelSection } from '../maps/panels/shared'
import { TextButton } from '../maps/ui/chrome'
import { Head } from '../maps/ui/Head'
import { Icon } from '../maps/ui/icons'
import type { Found } from '../maps/ui/Search'
import { NationView, PlayerView, Section, Standing, TownView, Verdict } from './files'
import { Findings } from './Finding'
import { HERE, type GovSec, type GovSecList, type GovSecView } from './gate'
import { GatheringRows, GatheringView, moodMark, PlaceName, ROUTE_NOTE, RouteRows } from './Ground'
import { around, gatheringKey, gatheringsOf, MOODS, placeWords, routeKey, routesOf, tellsWays, travellersOf, type Mood, type NationRoute } from './places'
import { Face, LINK, Named, OursTag, Sessions, SureMark, Ways, type Way } from './marks'
import { TRAIL_NOTE, TrailLog, TrailTrack, useTrail, type Cursor } from './Trail'
import { TrailOnMap, useLook, useLines, type MapDot, type MapLine } from './ways'
import { agoWords, count, hasHome, hashOf, HOME, homeOf, hourWords, isAbout, nationIn, NO_FILTER, playerIn, playersOf, same, search, serverHour, sessionNow, townIn, type Subject } from './words'

import './govsec.css'

/**
 * Azeegle GovSec on the map, fetched only for a cleared reader who has
 * opened it (./gate.tsx): the layer of where players are usually seen, where
 * they gather and the trips they make, its key with the hour of the day, the
 * sections in the panels of the map's own pages, and the lists and players'
 * files that lie over them.
 *
 * Whom it's about is never kept: it's worked out from the page the map has
 * open (`scopeOf`), and choosing a nation in the key opens that nation's
 * page. A player's file over the page has the layer to itself.
 *
 * What the layer may say: at an hour, each player's places by the map's
 * readings at that hour, weighed by how usually they're online then; where
 * those readings are few, it's drawn as little to go on, however well the
 * player is known otherwise. The hours have players the map hasn't shown,
 * so the key and its list count those online and say how many have a mark.
 *
 * Azania's own, for a director, are never among the others: they're shown
 * with Azania's page or one of its towns', and ringed in the saffron the map
 * keeps for them.
 */

/** Loaded whole rather than through the router, which would keep a copy of the page: so are all the links to it. */
const BRIEFING = '/govsec'

/** The report on the map, for what's only drawn once it's there. */
function useGovSecHere(): GovSec & { report: Report } {
  const { govsec } = useMaps()
  if (!govsec?.report) throw new Error('GovSec’s map needs its report.')
  return govsec as GovSec & { report: Report }
}

const pageOf = ({ kind, name }: Subject, data: MapData, world: Abroad | null): MapSelection => {
  if (kind === 'nation') return { kind, slug: world?.nationByName.get(name)?.slug ?? worldSlug(name) }
  const own = data.towns.find((town) => same(town.name, name))
  return own ? { kind: 'town', slug: own.slug } : { kind: 'abroad', slug: world?.towns.find((town) => same(town.name, name))?.slug ?? worldSlug(name) }
}

/** Names in the panels open what the map has of them: a player's file, a town's or a nation's page. */
function useWay(): Way {
  const { govsec, data, world } = useMaps()
  return useMemo(
    () => ({
      href: (subject) => (subject.kind === 'player' ? `/govsec#${hashOf(subject)}` : selectionHref(pageOf(subject, data, world))),
      has: (subject) => subject.kind !== 'player' || Boolean(govsec?.report && playerIn(govsec.report, subject.name)),
      open: ({ name }) => govsec?.openPerson(name),
    }),
    [govsec, data, world],
  )
}

/* Whom it's about. */

type Scope = {
  title: string
  /** The nation shown, by its name in the report; `HOME` for Azania's own, null for everyone from abroad or for a town alone. */
  nation: string | null
  /** The town whose page is open, marked among its nation's. */
  town: string | null
  /** Whether nothing the report could be about is open, and everyone from abroad is shown. */
  everyone: boolean
  players: PlayerFile[]
  gatherings: GatheringPlace[]
  routes: NationRoute[]
}

/** The town or the nation open on the map, by name, or null for any other page or none. */
function openOn(selection: MapSelection | null, report: Report, data: MapData, world: Abroad | null): { town: string | null; nation: string | null; ours: boolean } | null {
  const home = homeNationOf(data.towns)
  switch (selection?.kind) {
    case 'town': {
      const town = data.towns.find((one) => one.slug === selection.slug)
      return town ? { town: town.name, nation: town.nation ?? home, ours: true } : null
    }
    case 'abroad': {
      const town = world?.townBySlug.get(selection.slug) ?? report.towns.find((one) => worldSlug(one.name) === selection.slug)
      return { town: town?.name ?? selection.slug, nation: town?.nation ?? null, ours: false }
    }
    case 'nation': {
      if (home && worldSlug(home) === selection.slug) return { town: null, nation: home, ours: true }
      const nation = world?.nationBySlug.get(selection.slug) ?? report.nations.find((one) => worldSlug(one.name) === selection.slug)
      return { town: null, nation: nation?.name ?? selection.slug, ours: false }
    }
    default:
      return null
  }
}

/**
 * Whom the layer shows for the page open: its nation, a town's nation with
 * the town marked, or, of a town whose nation the report doesn't have,
 * whoever lives or was seen there. What the report has nothing on shows
 * nobody, never everybody instead.
 */
function scopeOf(report: Report, open: ReturnType<typeof openOn>): Scope {
  const all = (nation: string | null) => ({ nation, players: playersOf(report, nation), gatherings: gatheringsOf(report, nation), routes: routesOf(report, nation) })
  if (!open) return { ...all(null), title: hasHome(report) ? 'Everyone abroad' : 'Everyone', town: null, everyone: true }
  const { town, nation, ours } = open
  if (ours && hasHome(report)) return { ...all(HOME), title: 'Azania’s own', town, everyone: false }
  if (nation && nationIn(report, nation)) return { ...all(nation), title: spoken(nation), town, everyone: false }
  const at = (place: { town: string | null }) => same(place.town, town)
  return {
    title: spoken(town ?? nation ?? ''),
    nation: null,
    town,
    everyone: false,
    players: town ? report.players.filter((player) => at(player) || player.places.some(at)) : [],
    gatherings: (report.gatherings ?? []).filter((place) => place.of === null && at(place)),
    routes: [],
  }
}

function useScope(): Scope {
  const { selection, data, world } = useMaps()
  const { report } = useGovSecHere()
  return useMemo(() => scopeOf(report, openOn(selection, report, data, world)), [report, selection, data, world])
}

/** Those seen at the hour chosen. */
const gatheredAt = ({ gatherings }: Scope, hour: number | null) => gatherings.filter((place) => hour === null || place.hours[hour] > 0)

/* The layer. */

/** What's drawn of a player picked: where they usually are, their trail, or their usual trips. Kept from one player to the next. */
type OwnDraw = 'places' | 'trail' | 'routes'
const ownDraw = createStore<OwnDraw>('places')
/** The stop of the trail looked at: stepped to in the key, drawn by the layer. */
const cursor: Cursor = createStore<number | null>(null)
const drawOf = (player: PlayerFile | null, wanted: OwnDraw): OwnDraw => (wanted === 'trail' && player?.trail ? 'trail' : wanted === 'routes' && player?.routes?.length ? 'routes' : 'places')

const MOOD_INK: Record<Mood, string> = { battle: '#a93a26', clash: '#8a5a00', calm: '#2c6b93' }

type Seen = { player: PlayerFile; chance: number; low: boolean }
/** Somewhere players are usually seen, and which: a town's claims, or a stretch of open country. */
type Spot = { at: Point; name: string; town: string | null; who: Seen[] }

/** A place a player is seen at now and then says little of where they usually are. */
const LEAST_SHARE = 0.15
/** Fewer readings than this in an hour of the day are little to go on for that hour. */
const FEW_AT_HOUR = 6

/** Where these players are most often seen, all in view, with a little of the country round it. */
function reachOf(players: PlayerFile[]) {
  const bounds = boundsOf(players.flatMap((player) => (player.places[0] ? [player.places[0].at] : [])))
  return bounds && { bounds: { minX: bounds.minX - 300, maxX: bounds.maxX + 300, minZ: bounds.minZ - 300, maxZ: bounds.maxZ + 300 } }
}

const chanceOf = (player: PlayerFile, hour: number | null) => (hour === null ? 1 : (player.hours[hour] ?? 0))

function spotsOf(players: PlayerFile[], hour: number | null): Spot[] {
  const spots = new Map<string, Spot>()
  for (const player of players) {
    const on = chanceOf(player, hour)
    if (!on) continue
    // At an hour, by where they were in that hour's own readings; so few of them say little, however well they're known otherwise.
    const then = hour === null ? 0 : player.places.reduce((sum, place) => sum + place.hours[hour], 0)
    player.places.forEach((place, index) => {
      const share = hour === null ? place.share : then ? place.hours[hour] / then : 0
      if (share < LEAST_SHARE && (hour !== null || index)) return
      const key = place.town ?? place.at.map((value) => Math.floor(value / 256)).join()
      const spot = spots.get(key) ?? { at: place.at, town: place.town, name: place.town ? spoken(place.town) : place.near ? `Near ${spoken(place.near)}` : 'Open country', who: [] }
      spot.who.push({ player, chance: on * share, low: player.sure === 'low' || (hour !== null && (then < FEW_AT_HOUR || player.online.sure === 'low')) })
      spots.set(key, spot)
    })
  }
  return [...spots.values()]
}

/** Marks nearer than this on the page are drawn as one. */
const TOUCHING = 30
const PANE = 'az-govsec'
/** The ring the map draws round Azanians' heads (maps/maps.css → .az-player-azanian). */
const OURS_INK = '#d8962c'

/** `go` is what pressing it opens; one of a player's own places has none, and is gone to. `here`: at the town whose page is open. */
type Mark = { key: string; at: Point; label: string; name: string; names: string[]; low: boolean; ink: string; glow: number; go: GovSecList | { kind: 'player'; name: string } | null; mood?: Mood; here?: boolean }

export function Layer() {
  const { map, version } = useLeaflet()
  const { world } = useMaps()
  const look = useLook()
  const { report, view: store, person, list, openPerson, openList } = useGovSecHere()
  const view = useStore(store)
  const scope = useScope()
  const player = person ? playerIn(report, person) : null
  const inkOf = useMemo(() => (nation: string | null) => nationInk(nation ? world?.nationByName.get(nation)?.colour : null).line, [world])
  const spots = useMemo(() => (view.draw === 'places' ? spotsOf(scope.players, view.hour) : []), [scope, view])
  const gathered = useMemo(() => (view.draw === 'gatherings' ? gatheredAt(scope, view.hour) : []), [scope, view])
  const drawn = drawOf(player, useStore(ownDraw))

  // The pane, once: over the map's own marks, under the players' heads.
  useEffect(() => {
    if (map.getPane(PANE)) return
    map.createPane(PANE).style.zIndex = '610'
  }, [map])

  const marks = useMemo((): Mark[] => {
    // Drawn afresh whenever the map settles (`version`), since what touches depends on the zoom.
    void version
    if (person && (!player || drawn !== 'places')) return []
    if (player)
      return player.places.map((place) => ({
        key: `own-${place.at.join()}`,
        at: place.at,
        label: `${Math.round(place.share * 100)}%`,
        name: place.town ? spoken(place.town) : place.near ? `Near ${spoken(place.near)}` : 'Open country',
        names: [player.name],
        low: player.sure === 'low',
        ink: player.ours ? OURS_INK : inkOf(player.nation),
        glow: 4 + place.share * 14,
        go: null,
      }))
    const atTown = (one: { town: string | null }) => same(one.town, scope.town)
    /** Those nearer each other on the page than a mark is wide, as one. */
    const grouped = <T extends { at: Point }>(all: T[]): T[][] => {
      const groups: { x: number; y: number; in: T[] }[] = []
      for (const one of all) {
        const { x, y } = map.project(L.latLng(one.at[1], one.at[0]), map.getZoom())
        const near = groups.find((group) => Math.hypot(group.x - x, group.y - y) < TOUCHING)
        if (near) near.in.push(one)
        else groups.push({ x, y, in: [one] })
      }
      return groups.map((group) => group.in)
    }
    if (view.draw === 'gatherings')
      return grouped(gathered).map((together) => {
        const [first] = together
        const mood = (['battle', 'clash', 'calm'] as const).find((one) => together.some((place) => place.mood === one))!
        const most = Math.max(...together.map((place) => place.most))
        return {
          key: `gather-${gatheringKey(first)}`,
          at: first.at,
          label: String(most),
          name: together.length > 1 ? `${count(together.length, 'gathering')} about here` : `${MOODS[mood].label}, ${placeWords(first)}`,
          names: together.length > 1 ? [...new Set(together.map(placeWords))] : first.who.map((one) => one.name),
          low: together.every((place) => place.sure === 'low'),
          ink: MOOD_INK[mood],
          glow: Math.min(22, 4 + 1.6 * most),
          go: together.length > 1 ? { kind: 'gatherings', keys: together.map(gatheringKey) } : { kind: 'gathering', key: gatheringKey(first) },
          mood,
          here: together.some(atTown),
        }
      })
    return grouped([...spots].sort((a, b) => b.who.length - a.who.length)).map((together): Mark => {
      const who = together.flatMap((spot) => spot.who).sort((a, b) => b.chance - a.chance)
      const names = [...new Set(who.map((one) => one.player.name))]
      const nations = new Map<string | null, number>()
      for (const one of who) nations.set(one.player.nation, (nations.get(one.player.nation) ?? 0) + one.chance)
      const most = [...nations].sort((a, b) => b[1] - a[1])[0][0]
      const name = together.length > 1 ? `${together[0].name} and ${count(together.length - 1, 'place')} nearby` : together[0].name
      return {
        key: together[0].at.join(),
        at: together[0].at,
        label: String(names.length),
        name,
        names,
        low: who.every((one) => one.low),
        ink: who[0].player.ours ? OURS_INK : inkOf(most),
        glow: Math.min(26, 13 * Math.sqrt(who.reduce((sum, one) => sum + one.chance, 0))),
        go: names.length === 1 ? { kind: 'player', name: names[0] } : { kind: 'here', at: name, names },
        here: together.some(atTown),
      }
    })
  }, [map, version, view.draw, spots, gathered, scope.town, person, player, drawn, inkOf])

  const act = useRef<(mark: Mark) => void>(() => {})
  useEffect(() => {
    act.current = (mark) => {
      if (mark.go?.kind === 'player') openPerson(mark.go.name)
      else if (mark.go) openList(mark.go)
      else look({ centre: mark.at, zoom: 0, minZoom: true })
    }
  })

  // One marker for each copy of the world on the page (maps/leaflet/copies.ts), kept while its mark stays.
  const held = useRef(new Map<string, { marker: L.Marker; at: Point; world: number }>())
  useEffect(() => {
    const kept = held.current
    const bounds = map.getBounds().pad(OVERLAY_PADDING)
    const home = worldOf(map)
    const wanted = new Set<string>()
    for (const mark of marks) {
      const [x] = mark.at
      for (let copy = Math.ceil((bounds.getWest() - x) / WORLD_WIDTH); x + copy * WORLD_WIDTH <= bounds.getEast(); copy++) {
        const world = home + copy
        const id = `${mark.key}|${world}`
        wanted.add(id)
        let entry = kept.get(id)
        if (!entry) {
          const icon = L.divIcon({ className: 'gs-mark-at', html: document.createElement('div'), iconSize: [0, 0] })
          // Out of the tab order: the key's list has every one of these by name.
          entry = { marker: L.marker(latLngIn(map, mark.at, world), { icon, pane: PANE, keyboard: false, bubblingMouseEvents: false, riseOnHover: true }).addTo(map), at: mark.at, world }
          kept.set(id, entry)
        }
        entry.marker.setLatLng(latLngIn(map, mark.at, world))
        entry.marker.off('click').on('click', () => act.current(mark))
        const element = entry.marker.getElement()?.firstElementChild
        if (element instanceof HTMLElement) dress(element, mark)
      }
    }
    for (const [id, { marker }] of kept)
      if (!wanted.has(id)) {
        marker.remove()
        kept.delete(id)
      }
  }, [map, marks])
  useEffect(() => {
    const kept = held.current
    // Re-based a world over (maps/leaflet/home.ts): each stays in the copy it stands in.
    const relay = () => {
      for (const { marker, at, world } of kept.values()) marker.setLatLng(latLngIn(map, at, world))
    }
    map.on('viewreset', relay)
    return () => {
      map.off('viewreset', relay)
      for (const { marker } of kept.values()) marker.remove()
      kept.clear()
    }
  }, [map])

  // A player chosen: the map goes to where they're usually seen, all their places in view if they're near each other.
  const name = player?.name ?? null
  useEffect(() => cursor.set(null), [name])
  const lookRef = useRef(look)
  useEffect(() => {
    lookRef.current = look
  })
  useEffect(() => {
    if (!player?.places.length || drawn !== 'places') return
    const near = player.places.filter((place) => Math.hypot(place.at[0] - player.places[0].at[0], place.at[1] - player.places[0].at[1]) < 2500)
    const bounds = boundsOf(near.map((place) => place.at))
    if (near.length > 1 && bounds) lookRef.current({ bounds: { minX: bounds.minX - 200, maxX: bounds.maxX + 200, minZ: bounds.minZ - 200, maxZ: bounds.maxZ + 200 } })
    else lookRef.current({ centre: player.places[0].at, zoom: -1, minZoom: true })
    // By name: the file itself is the same for as long as the report is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, drawn])

  if (player && drawn === 'trail') return <TrailOnMap cursor={cursor} ink={player.ours ? OURS_INK : inkOf(player.nation)} player={player} />
  if (person) return player && drawn === 'routes' ? <Routes fit inkOf={inkOf} routes={ownRoutes(player)} /> : null
  return view.draw === 'routes' ? <Routes chosen={list?.kind === 'route' ? list.key : null} inkOf={inkOf} onPick={(key) => openList({ kind: 'route', key })} routes={scope.routes} /> : null
}

const ownRoutes = (player: PlayerFile): NationRoute[] => (player.routes ?? []).map((route) => ({ ...route, players: 1, nation: player.nation ?? '', ours: Boolean(player.ours) }))

/** Usual routes, wider for more trips, each in its nation's colour. */
function Routes({ routes, inkOf, chosen, onPick, fit }: { routes: NationRoute[]; inkOf: (nation: string | null) => string; chosen?: string | null; onPick?: (key: string) => void; /** Goes to them, too. */ fit?: boolean }) {
  const look = useLook()
  const id = routes.map(routeKey).join('|')
  const pick = useRef(onPick)
  useEffect(() => {
    pick.current = onPick
  })
  const [lines, dots] = useMemo((): [MapLine[], MapDot[]] => {
    const top = Math.max(1, ...routes.map((route) => route.trips))
    const ink = (route: NationRoute) => (route.ours ? OURS_INK : inkOf(route.nation))
    return [
      routes.map((route) => ({
        key: routeKey(route),
        from: route.from.at,
        to: route.to.at,
        ink: ink(route),
        weight: 2.5 + 5 * (route.trips / top),
        dash: route.jump,
        faint: Boolean(chosen) && chosen !== routeKey(route),
        tip: `${placeWords(route.from)} and ${placeWords(route.to)}: ${count(route.trips, 'trip')}`,
        pick: () => pick.current?.(routeKey(route)),
      })),
      routes.flatMap((route) => [route.from, route.to].map((end) => ({ key: end.at.join(), at: end.at, ink: ink(route), size: 5 }))),
    ]
    // By what they are: the list is made anew each time it's drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, chosen, inkOf])
  useLines(lines, dots)
  const lookRef = useRef(look)
  useEffect(() => {
    lookRef.current = look
  })
  useEffect(() => {
    const bounds = fit && around(dots.map((dot) => dot.at))
    if (bounds) lookRef.current({ bounds })
  }, [fit, dots])
  return null
}

/** A mark as it is just now: the count on a disc ringed in the nation's colour, a glow about it as wide as they're likely, and its names on hover. */
function dress(element: HTMLElement, mark: Mark) {
  element.className = 'gs-mark'
  element.toggleAttribute('data-low', mark.low)
  element.toggleAttribute('data-own', !mark.go || Boolean(mark.here))
  element.style.setProperty('--gs-ink', mark.ink)
  element.style.setProperty('--gs-glow', `${mark.glow.toFixed(1)}px`)
  const figure = document.createElement('b')
  figure.innerHTML = mark.mood ? moodMark(mark.mood) : ''
  figure.append(mark.label)
  const tip = document.createElement('span')
  tip.className = 'gs-mark-tip'
  const title = document.createElement('strong')
  title.textContent = mark.name
  tip.append(title, document.createTextNode(mark.names.length > 4 ? `${mark.names.slice(0, 4).join(', ')} and ${mark.names.length - 4} more` : mark.names.join(', ')))
  element.replaceChildren(figure, tip)
}

/* The key. */

const DRAWS = { places: 'Players', gatherings: 'Gatherings', routes: 'Routes' } as const

/** The layer's key: whom it's about, what it draws of them, and the hour of the day. On a phone a line across the map, that unfolds when the sheet has made room. */
export function Key({ compact, room, onRoom }: { compact: boolean; room: boolean; onRoom: () => void }) {
  const { report, view, close, person, leave } = useGovSecHere()
  const { select } = useMaps()
  const look = useLook()
  const { hour, draw } = useStore(view)
  const scope = useScope()
  const [unfolded, setUnfolded] = useState(!compact)
  const [choosing, setChoosing] = useState(false)
  const chip = useRef<HTMLButtonElement>(null)
  // The sheet drawn up again takes the room back.
  if (compact && !room && unfolded) {
    setUnfolded(false)
    setChoosing(false)
  }
  const player = person ? playerIn(report, person) : null
  const nothing = person ? !player : !scope.players.length && !scope.gatherings.length
  const title = person ?? scope.title
  const own = drawOf(player, useStore(ownDraw))
  const shown = person ? (player ? OWN_DRAWS[own] : null) : draw === 'routes' ? DRAWS.routes : [draw === 'gatherings' ? DRAWS.gatherings : hour === null ? 'Any hour' : null, hour === null ? null : `${hourWords(hour)} UTC`].filter(Boolean).join(', ')
  const frame = cn('gs gs-key pointer-events-auto max-w-full border border-sand-300 bg-sand-50 text-ink-900 shadow-[0_2px_10px_rgba(22,25,31,0.2)]', (person ? player?.ours : scope.nation === HOME) && 'gs-ours', compact ? 'w-[19.5rem]' : 'w-[22rem]')
  const shut = (
    <button aria-label="Close GovSec" className="gs-tool" onClick={close} type="button">
      <Icon className="h-4 w-4" name="close" />
    </button>
  )
  if (!unfolded)
    return (
      <section aria-label="Azeegle GovSec" className={cn(frame, 'flex items-center')} data-room={room ? '' : undefined}>
        <button
          aria-expanded={false}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 pl-2.5 text-left text-[15px] focus-visible:outline-saffron-500"
          onClick={() => {
            setUnfolded(true)
            if (compact) onRoom()
          }}
          type="button"
        >
          <AzeegleSymbol className="h-5 w-5 shrink-0 text-azeegle-sea" />
          <span className="min-w-0 truncate font-semibold">{nothing ? `Nothing on ${title}` : title}</span>
          {shown && !nothing ? <span className="shrink-0 whitespace-nowrap text-[14px] text-ink-500">{shown}</span> : null}
          <Icon className="ml-auto h-4 w-4 shrink-0 text-ink-500" name="chevron" />
          <span className="sr-only">GovSec’s controls</span>
        </button>
        {shut}
      </section>
    )
  return (
    <section aria-label="Azeegle GovSec" className={cn(frame, compact && 'max-h-[calc(100dvh-12.5rem)] overflow-y-auto')} data-room={room ? '' : undefined}>
      <div className="flex items-center gap-1 py-1 pl-3 pr-1">
        <a aria-label="Azeegle GovSec, the briefing" className="mr-auto text-azeegle-sea focus-visible:outline-saffron-500" href={BRIEFING}>
          <AzeegleWordmark className="h-[17px] w-auto" product="GovSec" productClassName="text-ink-500" />
        </a>
        <button aria-expanded aria-label="GovSec’s controls" className="gs-tool" onClick={() => setUnfolded(false)} type="button">
          <Icon className="h-4 w-4 rotate-180" name="chevron" />
        </button>
        {shut}
      </div>
      <div className="px-3 pb-3">
        <div className="gs-scope">
          <button aria-expanded={choosing} aria-label={`Showing ${title}. Choose a nation`} onClick={() => setChoosing(!choosing)} ref={chip} type="button">
            <span className="min-w-0 truncate">{title}</span>
            <Icon className={cn('h-4 w-4 shrink-0', choosing && 'rotate-180')} name="chevron" />
          </button>
          {person || !scope.everyone ? (
            <button
              aria-label={person ? `Close ${person}` : 'Show everyone'}
              onClick={() => {
                if (person) leave()
                else select(null)
                chip.current?.focus()
              }}
              type="button"
            >
              <Icon className="h-4 w-4" name="close" />
            </button>
          ) : null}
        </div>
        {choosing ? (
          <Nations
            onDone={() => {
              setChoosing(false)
              chip.current?.focus()
            }}
            scope={scope}
          />
        ) : nothing ? (
          <div className="mt-3 text-[15px] leading-snug" role="status">
            <p>GovSec has nothing on {title}.</p>
            <TextButton className="mt-2 w-full px-2 py-1.5" onClick={() => select(null)}>
              Show everyone
            </TextButton>
          </div>
        ) : player ? (
          <Own player={player} report={report} />
        ) : (
          <Hours
            onLook={(target) => {
              if (compact) setUnfolded(false)
              // Once a phone's key has folded, and left the map to it.
              window.requestAnimationFrame(() => look(target))
            }}
            scope={scope}
          />
        )}
      </div>
    </section>
  )
}

/** Whom the key can turn to: the nations in the report, each by how many of its players are in it. Choosing one opens its page. */
function Nations({ scope, onDone }: { scope: Scope; onDone: () => void }) {
  const { data, world, select } = useMaps()
  const { report } = useGovSecHere()
  const list = useRef<HTMLUListElement>(null)
  const home = hasHome(report)
  const open = (name: string) => select(pageOf({ kind: 'nation', name }, data, world))
  const homeName = homeOf(report)?.name ?? homeNationOf(data.towns)
  const choices: { key: string; label: string; count: number; on: boolean; choose: () => void; tag?: string }[] = [
    { key: '', label: home ? 'Everyone abroad' : 'Everyone', count: playersOf(report, null).length, on: scope.everyone, choose: () => select(null) },
    ...(home && homeName ? [{ key: HOME, label: 'Azania’s own', count: playersOf(report, HOME).length, on: scope.nation === HOME, choose: () => open(homeName), tag: 'Directors only' }] : []),
    ...report.nations
      .filter((one) => one.seen && !one.ours)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((one) => ({ key: one.name, label: spoken(one.name), count: one.seen, on: same(one.name, scope.nation), choose: () => open(one.name) })),
  ]
  useEffect(() => {
    const all = list.current
    all?.querySelector<HTMLElement>('[aria-pressed="true"], button')?.focus()
  }, [])
  const onKeyDown = (event: KeyboardEvent) => {
    const all = [...list.current!.querySelectorAll('button')]
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    const letter = event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey && event.key.trim() ? event.key.toLowerCase() : null
    const to =
      event.key === 'Escape' ? null
      : event.key === 'ArrowDown' ? all[at + 1]
      : event.key === 'ArrowUp' ? all[at - 1]
      : event.key === 'Home' ? all[0]
      : event.key === 'End' ? all.at(-1)
      : letter ? [...all.slice(at + 1), ...all].find((one) => one.textContent!.toLowerCase().startsWith(letter))
      : undefined
    if (to === undefined && !event.key.startsWith('Arrow')) return
    event.preventDefault()
    if (to === null) onDone()
    else to?.focus()
  }
  return (
    <ul aria-label="Whom to show" className="gs-nations" onKeyDown={onKeyDown} ref={list}>
      {choices.map(({ key, label, count: players, on, choose, tag }) => (
        <li key={key}>
          <button
            aria-pressed={on}
            onClick={() => {
              choose()
              onDone()
            }}
            type="button"
          >
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {tag ? <OursTag>{tag}</OursTag> : null}
            <span className="tabular-nums text-ink-500">{players}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** What's drawn of them, over the hours of the day. */
function Hours({ scope, onLook }: { scope: Scope; onLook: (target: LookTarget) => void }) {
  const { now, select, data, world, selection } = useMaps()
  const { report, view: store, openList, reveal } = useGovSecHere()
  const view = useStore(store)
  const { hour, draw } = view
  const { players, gatherings, routes } = scope
  const set = (next: Partial<GovSecView>) => store.set({ ...view, ...next })
  const spots = useMemo(() => spotsOf(players, hour), [players, hour])
  const placed = new Set(spots.flatMap((spot) => spot.who.map((one) => one.player.name))).size
  const reach = reachIn(scope, draw)
  const byGathering = draw === 'gatherings'
  const onAt = useMemo(() => Array.from({ length: 24 }, (_, at) => (byGathering ? gatherings.reduce((sum, place) => sum + place.hours[at], 0) : players.length && players.every((player) => player.hours[at] === null) ? null : players.reduce((sum, player) => sum + (player.hours[at] ?? 0), 0))), [players, gatherings, byGathering])
  const top = Math.max(0.1, ...onAt.map((value) => value ?? 0))
  const here = new Date(now).getUTCHours()
  const session = sessionNow(now)
  const usual = (value: number | null) => (byGathering ? `${value ? count(value, 'reading') : 'no reading'} of a gathering` : value === null ? 'no reading' : value < 0.5 ? 'hardly anyone usually on' : `about ${Math.round(value)} usually on`)
  const words = hour === null ? 'Any hour' : `${hourWords(hour)} UTC, ${hourWords(serverHour(hour, now))} server time`
  const shown = hour === null ? players.length : players.filter((player) => player.hours[hour]).length
  const gathered = gatheredAt(scope, hour).length
  const some = { places: count(shown, 'player'), gatherings: count(gathered, 'gathering'), routes: count(routes.length, 'route') }[draw]
  const any = { places: shown, gatherings: gathered, routes: routes.length }[draw]
  const chip = (label: string, at: number | null) => (
    <button aria-pressed={hour === at} className="gs-chip" onClick={() => set({ hour: at })} type="button">
      {label}
    </button>
  )
  return (
    <>
      {scope.town && scope.nation ? (
        <p className="mt-1.5 text-[14px] leading-snug text-ink-700">
          {(byGathering ? gatheredAt(scope, hour) : draw === 'places' ? spots : []).some((one) => same(one.town, scope.town)) ? `${spoken(scope.town)} is ringed.` : `Nothing to mark at ${spoken(scope.town)}${hour === null ? '' : ' at this hour'}.`}
        </p>
      ) : null}
      {tellsWays(report) ? (
        <div aria-label="What to draw" className="mb-2 mt-1 flex border-b border-sand-300" role="group">
          {(['places', 'gatherings', 'routes'] as const).map((one) => (
            <button aria-pressed={draw === one} className="gs-tab" key={one} onClick={() => set({ draw: one })} type="button">
              {DRAWS[one]}
            </button>
          ))}
        </div>
      ) : null}
      {scope.nation === HOME ? <OursTag className="mb-2">Directors only</OursTag> : null}
      {draw === 'routes' || (byGathering && !gatherings.length) ? null : (
        <>
          <div className="mt-2 flex gap-1.5">
            {chip('Any hour', null)}
            {chip('Now', here)}
            {session.utc === here ? null : chip('Next session', session.utc)}
          </div>
          <p className="mt-2 text-[15px] leading-snug">
            <span className="font-semibold tabular-nums">{words}</span>
            <span className="text-ink-700">, {hour === null ? `${byGathering ? count(gatherings.length, 'gathering') : count(players.length, 'player')} on record` : usual(onAt[hour])}</span>
          </p>
          <div className="gs-day" data-any={hour === null ? '' : undefined}>
            <div aria-hidden="true" className="gs-day-bars">
              {onAt.map((value, at) => (
                <span data-chosen={at === hour ? '' : undefined} data-unread={value === null ? '' : undefined} key={at}>
                  {value ? <i style={{ height: `${Math.max(5, (value / top) * 100)}%` }} /> : null}
                </span>
              ))}
            </div>
            <input
              aria-label="Hour of the day, UTC"
              aria-valuetext={hour === null ? 'Any hour' : `${words}, ${usual(onAt[hour])}`}
              max={23}
              min={0}
              onChange={(event) => set({ hour: Number(event.target.value) })}
              // A press on the hour it already stands at chooses it, too.
              onPointerUp={(event) => set({ hour: Number(event.currentTarget.value) })}
              step={1}
              type="range"
              value={hour ?? here}
            />
          </div>
        </>
      )}
      <div className="mt-2 flex gap-1.5">
        {any && (scope.everyone || selection?.kind === 'nation') ? (
          <TextButton className="flex-1 px-2 py-1.5" onClick={() => (scope.everyone ? openList({ kind: 'everyone' }) : reveal())}>
            List {some}
          </TextButton>
        ) : scope.town && scope.nation ? (
          <TextButton className="min-w-0 flex-1 px-2 py-1.5" onClick={() => select(pageOf({ kind: 'nation', name: (scope.nation === HOME ? homeNationOf(data.towns) : scope.nation) ?? '' }, data, world))}>
            <span className="truncate">Open {scope.nation === HOME ? 'Azania' : scope.title}</span>
          </TextButton>
        ) : null}
        {reach ? (
          <TextButton className="flex-1 px-2 py-1.5" onClick={() => onLook(reach)}>
            See them all
          </TextButton>
        ) : null}
      </div>
      <p className="mt-2 text-[13px] leading-snug text-ink-500">
        {draw === 'gatherings'
          ? gathered
            ? 'Three or more together, and the most there at once. Dashed: little to go on.'
            : gatherings.length
              ? 'No gathering seen at this hour.'
              : 'No gathering yet: it takes three players together in two readings.'
          : draw === 'routes'
            ? routes.length
              ? `${scope.everyone ? 'The busiest of every nation. ' : ''}Trips made by two of a nation’s players or more, wider for more. Dashed: a teleport or a flight. Straight joins, not the roads.`
              : 'No usual route yet: it takes the same trip three times, on two days, by two of its players.'
            : placed
              ? `${placed === shown ? 'Marked' : `${placed} of them marked`} where the map usually has them${hour === null ? '' : ' at this hour'}${placed === shown ? '' : '; it hasn’t shown the others'}. Dashed: little to go on.`
              : `The map hasn’t shown any of them${hour === null ? ' yet' : ' at this hour'}, so there are no marks.`}{' '}
        {count(report.online.days, 'day')} of hours, {count(report.days, 'day')} of places, worked out {agoWords(report.at, now)}.
      </p>
    </>
  )
}

const reachIn = ({ players, gatherings, routes }: Scope, draw: GovSecView['draw']) => {
  if (draw === 'places') return reachOf(players)
  const bounds = around(draw === 'routes' ? routes.flatMap((route) => [route.from.at, route.to.at]) : gatherings.map((place) => place.at))
  return bounds && { bounds }
}

const OWN_DRAWS = { places: 'Usual places', trail: 'Three days', routes: 'Usual trips' } as const
const drawsOf = (player: PlayerFile) => (['places', 'trail', 'routes'] as const).filter((one) => (one === 'trail' ? player.trail : one === 'routes' ? player.routes?.length : player.places.length))

/** What to draw of the player picked, and, for their trail, the line of time to go along it by; on a phone the sheet has that, too (Panel). */
function Own({ player, report }: { player: PlayerFile; report: Report }) {
  const drawn = drawOf(player, useStore(ownDraw))
  const trail = useTrail(player)
  const choices = drawsOf(player)
  return (
    <>
      {choices.length > 1 ? (
        <div aria-label="What to draw" className="mt-1 flex border-b border-sand-300" role="group">
          {choices.map((one) => (
            <button aria-pressed={drawn === one} className="gs-tab" key={one} onClick={() => ownDraw.set(one)} type="button">
              {OWN_DRAWS[one]}
            </button>
          ))}
        </div>
      ) : null}
      {drawn === 'trail' && trail ? (
        <div className="pt-2">
          <TrailTrack cursor={cursor} key={player.name} report={report} small trail={trail} />
        </div>
      ) : null}
    </>
  )
}

/* The panel. */

const FIRST = 6

/** What the layer draws of them, listed: whoever is usually on at the hour, the gatherings, or the routes. `brief`, in a page's section: the first of them, the rest folded away. */
function useDrawn(scope: Scope, brief: boolean): { title: string; line: string; rows: ReactNode } {
  const look = useLook()
  const { report, view, openList } = useGovSecHere()
  const { hour, draw } = useStore(view)
  const at = hour === null ? '' : ` from ${hourWords(hour)} to ${hourWords(hour + 1)} UTC`
  const some = <T,>(all: T[], rows: (part: T[]) => ReactNode) => <Fold of={all} show={brief ? FIRST : all.length}>{rows}</Fold>
  if (draw === 'gatherings') {
    const places = gatheredAt(scope, hour)
    return {
      title: 'Gatherings',
      line: `${count(places.length, 'place')} where three or more were together${at}.`,
      rows: some(places, (part) => <Gathered places={part} />),
    }
  }
  if (draw === 'routes') {
    const see = (route: NationRoute) => {
      openList({ kind: 'route', key: routeKey(route) }, true)
      const bounds = around([route.from.at, route.to.at])
      if (bounds) look({ bounds })
    }
    return {
      title: 'Usual routes',
      line: scope.routes.length ? (scope.everyone ? 'The busiest of every nation.' : 'Trips two of its players or more make often.') : 'None yet.',
      rows: (
        <>
          {some(scope.routes, (part) => (
            <RouteRows
              also={(_, index) => (
                <span className="flex flex-wrap items-baseline gap-x-3 text-[14px]">
                  {scope.everyone ? <Named kind="nation" name={part[index].nation} /> : null}
                  <button className={cn(LINK, 'min-h-8')} onClick={() => see(part[index])} type="button">
                    See it
                  </button>
                </span>
              )}
              routes={part}
              top={scope.routes[0]?.trips}
            />
          ))}
          {scope.routes.length ? <p className="mt-3 text-[13px] leading-snug text-ink-500">{ROUTE_NOTE}</p> : null}
        </>
      ),
    }
  }
  const players = likely(report, scope.players, hour)
  return {
    title: hour !== null ? 'Usually online' : scope.everyone ? 'Everyone on record' : 'Its players on record',
    line: `${count(players.length, 'player')}, and how often they were online${at || ' at any hour'}.`,
    rows: some(players, (part) => <Likely of={scope.nation} players={part} where />),
  }
}

/** Players by how likely they're on at an hour, the likeliest first, leaving out those who never are. */
const likely = (report: Report, players: PlayerFile[], hour: number | null) =>
  players
    .map((player) => ({ player, chance: hour === null ? player.online.readings / Math.max(1, report.online.readings) : chanceOf(player, hour) }))
    .filter((one) => one.chance > 0)
    .sort((a, b) => b.chance - a.chance)

function Likely({ players, where, of }: { players: { player: PlayerFile; chance: number }[]; /** Says where each usually is, too. */ where?: boolean; /** The nation they're all of, which needn't be said of each. */ of?: string | null }) {
  return (
    <ul className="divide-y divide-sand-300/70">
      {players.map(({ player: one, chance }) => (
        <li className="flex items-start gap-3 py-2.5" key={one.name}>
          <Face name={one.name} px={28} />
          <div className="min-w-0 flex-1 text-[15px] leading-snug">
            <Named className="font-semibold" kind="player" name={one.name} />
            <p className="text-[14px] text-ink-700">
              {of ? null : one.nation ? spoken(one.nation) : one.town ? 'Of no nation' : 'Of no town'}
              {of || !where ? null : ', '}
              {!where ? null : one.places[0] ? (
                <span className={cn(of && 'inline-block first-letter:uppercase', one.sure === 'low' && 'italic text-ink-500')}>
                  {one.sure === 'low' ? 'perhaps' : 'usually'} {one.places[0].town ? 'at' : 'in'} {placeWords(one.places[0])}
                </span>
              ) : (
                <span className="text-ink-500">{of ? 'Not' : 'not'} seen on the map yet</span>
              )}
            </p>
            <SureMark days={one.online.days} readings={one.online.readings} sure={one.online.sure} was="online" />
          </div>
          <span className={cn('shrink-0 text-[15px] font-semibold tabular-nums', one.online.sure === 'low' && 'font-normal italic text-ink-500')}>{chance < 0.01 ? '<1' : Math.round(chance * 100)}%</span>
        </li>
      ))}
    </ul>
  )
}

function Fold<T>({ of, show, children }: { of: T[]; show: number; children: (some: T[]) => ReactNode }) {
  if (of.length <= show + 2) return children(of)
  return (
    <>
      {children(of.slice(0, show))}
      <details className="gs-more">
        <summary>The other {of.length - show}</summary>
        {children(of.slice(show))}
      </details>
    </>
  )
}

/** The focus given back to what opened the list or the file, or to the name of the player it was on; what's no longer on the page has none to take. */
function giveBack(opener: Element | null, name: string | null) {
  const there = (one: Element | null | undefined): one is HTMLElement => one instanceof HTMLElement && one !== document.body && one.isConnected && one.offsetParent !== null
  window.requestAnimationFrame(() => {
    // Something else has it already.
    const has = document.activeElement
    if (has && has !== document.body && !has.matches('.gs-over h1')) return
    const row = name && [...document.querySelectorAll('.gs a')].filter((one) => one.getAttribute('href') === `/govsec#${hashOf({ kind: 'player', name })}`).find(there)
    const to = there(opener) ? opener : row || null
    if (to) to.focus()
    else document.getElementById(HERE)?.focus({ preventScroll: true })
  })
}

/** What lies over the page, in its place in the panel: a list, or a player's file. */
export function Panel() {
  const { now, selection } = useMaps()
  const { report, person, list, beneath, back, leave, opener, view } = useGovSecHere()
  const { hour } = useStore(view)
  const scope = useScope()
  const way = useWay()
  const heading = useRef<HTMLHeadingElement>(null)
  const id = person ?? (list && JSON.stringify(list))
  const last = useRef<string | null>(null)
  useEffect(() => {
    last.current = person
    heading.current?.focus({ preventScroll: true })
  }, [id, person])
  useEffect(() => () => giveBack(opener.current, last.current), [opener])
  const drawn = useDrawn(scope, false)
  const player = person ? playerIn(report, person) : null
  const under = beneath ? { here: beneath.kind === 'here' ? beneath.at : '', gathering: 'the gathering', route: 'the route', gatherings: 'the list', everyone: 'the list' }[beneath.kind] : selection ? (scope.everyone ? 'the page' : scope.town ? spoken(scope.town) : scope.nation === HOME ? 'Azania' : scope.title) : null
  const frame = (title: ReactNode, line: ReactNode, body: ReactNode, { face, ours = scope.nation === HOME, wide }: { face?: ReactNode; ours?: boolean; wide?: ReactNode } = {}) => (
    <Ways value={way}>
      <article className={cn('gs gs-over pb-6', ours && 'gs-ours')}>
        {under ? (
          <button
            className={cn(LINK, 'mx-4 mt-2 flex min-h-8 items-center gap-1 text-[14px]')}
            onClick={() => {
              if (!beneath) return leave()
              back()
              giveBack(null, person)
            }}
            type="button"
          >
            <Icon className="h-3.5 w-3.5" name="back" />
            Back to {under}
          </button>
        ) : null}
        <header className={cn('flex items-start gap-3 pl-4 pr-2', under ? 'pt-1' : 'pt-4')}>
          {face}
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl leading-tight text-sea-950 outline-none [overflow-wrap:anywhere]" ref={heading} tabIndex={-1}>
              {title}
            </h1>
            <p className="mt-0.5 flex flex-wrap gap-x-3 text-[15px] leading-snug text-ink-700">{line}</p>
          </div>
          <button aria-label="Close" className="gs-tool" onClick={() => leave()} type="button">
            <Icon className="h-4 w-4" name="close" />
          </button>
        </header>
        {wide}
        <div className="mt-3 px-4">{body}</div>
      </article>
    </Ways>
  )
  if (person)
    return frame(
      <>
        {player?.name ?? person}
        {isBedrockName(person) ? <BedrockMark style={{ fontSize: '0.7em' }} /> : null}
      </>,
      <>
        <Standing report={report} subject={{ kind: 'player', name: person }} />
        {player?.ours ? <OursTag>Directors only</OursTag> : null}
      </>,
      <>
        {player ? <File player={player} /> : <p className="text-[15px] text-ink-700">There’s no file by that name that you can read.</p>}
        <a className={cn(LINK, 'mt-5 inline-block text-[15px]')} href={`${BRIEFING}#${hashOf({ kind: 'player', name: person })}`}>
          Their file in GovSec
        </a>
      </>,
      { face: <Face name={person} px={40} />, ours: Boolean(player?.ours), wide: player ? <TrailHere key={player.name} player={player} report={report} /> : null },
    )
  switch (list?.kind) {
    case 'here': {
      const players = likely(report, list.names.flatMap((name) => playerIn(report, name) ?? []), hour)
      return frame(list.at, `${count(players.length, 'player')}, and how often they were online ${hour === null ? 'at any hour' : `from ${hourWords(hour)} to ${hourWords(hour + 1)} UTC`}.`, <Likely players={players} />)
    }
    case 'gathering': {
      const place = scope.gatherings.find((one) => gatheringKey(one) === list.key)
      return place ? frame(<PlaceName place={place} />, `A gathering${scope.nation ? ` of ${scope.title}` : ', whoever they’re of'}.`, <GatheringView bare now={now} place={place} />) : null
    }
    case 'gatherings':
      return frame('Gatherings', `${count(list.keys.length, 'place')} close together on the map.`, <Gathered places={scope.gatherings.filter((one) => list.keys.includes(gatheringKey(one)))} />)
    case 'route': {
      const route = scope.routes.find((one) => routeKey(one) === list.key)
      if (!route) return null
      const goers = travellersOf(report, route)
      return frame(
        'A usual route',
        <Named kind="nation" name={route.nation} />,
        <>
          <RouteRows routes={[route]} top={scope.routes[0].trips} />
          {goers.length ? (
            <p className="mt-3 text-[15px] leading-relaxed text-ink-700">
              Among them, by their own files:{' '}
              {goers.map((one, at) => (
                <span key={one.name}>
                  {at ? (at === goers.length - 1 ? ' and ' : ', ') : null}
                  <Named kind="player" name={one.name} />
                </span>
              ))}
              .
            </p>
          ) : null}
          <p className="mt-3 text-[13px] leading-snug text-ink-500">{ROUTE_NOTE}</p>
        </>,
      )
    }
    case 'everyone':
      return frame(drawn.title, drawn.line, drawn.rows)
    default:
      return null
  }
}

/** Gatherings to choose from, each gone to as it's opened. */
function Gathered({ places }: { places: GatheringPlace[] }) {
  const { now } = useMaps()
  const look = useLook()
  const { openList } = useGovSecHere()
  return (
    <GatheringRows
      now={now}
      onPick={(one) => {
        openList({ kind: 'gathering', key: gatheringKey(one) }, true)
        look({ centre: one.at, zoom: -1, minZoom: true })
      }}
      places={places}
    />
  )
}

function File({ player }: { player: PlayerFile }) {
  const { now } = useMaps()
  const { report } = useGovSecHere()
  const drawn = drawOf(player, useStore(ownDraw))
  const wide = useMediaQuery('(min-width: 1024px)', true)
  return (
    <PlayerView
      now={now}
      player={player}
      report={report}
      trail={
        <>
          <TrailLog player={player} report={report} />
          {drawn === 'trail' ? (
            <p className="mt-2 text-[14px] text-ink-700">It’s on the map now. Step through it {wide ? 'in GovSec’s key' : 'at the top of this file'}.</p>
          ) : (
            <TextButton className="mt-2 w-full" onClick={() => ownDraw.set('trail')}>
              Step through it on the map
            </TextButton>
          )}
          <p className="mt-2 text-[13px] leading-snug text-ink-500">{TRAIL_NOTE}</p>
        </>
      }
    />
  )
}

/** The line of time at the head of a phone's sheet, under the map it moves on. */
function TrailHere({ player, report }: { player: PlayerFile; report: Report }) {
  const trail = useTrail(player)
  const drawn = drawOf(player, useStore(ownDraw))
  const wide = useMediaQuery('(min-width: 1024px)', true)
  return trail && drawn === 'trail' && !wide ? (
    <div className="mt-2 border-b border-sand-300 px-4 pb-1">
      <TrailTrack cursor={cursor} report={report} small trail={trail} />
    </div>
  ) : null
}

/* The map's own pages, and its search. */

/** A player's record in a few lines, for the war view: their file would leave it. */
export function Lines({ name, className }: { name: string; className?: string }) {
  const { report, openPerson } = useGovSecHere()
  const player = playerIn(report, name)
  return (
    <div className={cn('gs text-[14px] leading-snug', className)}>
      {player ? (
        <>
          {player.ours ? <OursTag>Directors only</OursTag> : null}
          <Verdict player={player} small />
          <button className={cn(LINK, 'min-h-8')} onClick={() => openPerson(player.name)} type="button">
            Leave the war view for their file
          </button>
        </>
      ) : (
        <p className="text-ink-700">GovSec has no file on them.</p>
      )}
    </div>
  )
}

/** Players by that name on record. */
export const found = (report: Report, query: string): Omit<Found, 'act'>[] =>
  (search(report, query, { ...NO_FILTER, kind: 'player' }, report.at)[0]?.hits ?? []).slice(0, 5).map(({ name }) => {
    const { nation, town } = playerIn(report, name)!
    return { title: name, subtitle: `On GovSec’s record · ${nation || town ? spoken((nation ?? town)!) : 'no town'}`, icon: <Head name={name} px={20} /> }
  })

/** GovSec's section of a town's or a nation's page. While the layer is on (`leads`), a nation's says what the layer draws of it, and the key has its hours. */
export function Slot({ subject, leads }: { subject: Subject; leads: boolean }) {
  const { now } = useMaps()
  const { report } = useGovSecHere()
  const way = useWay()
  const town = subject.kind === 'town' ? townIn(report, subject.name) : null
  const nation = subject.kind === 'nation' ? nationIn(report, subject.name) : null
  // One of Azania's own towns: what was seen about it is said on its page, over its file where the reader has one.
  const seenAt = subject.kind === 'town' && !town ? report.players.filter((player) => player.places.some((place) => same(place.town, subject.name))) : []
  const about = (subject.kind === 'town' && (!town || town.ours)) || (nation && leads) ? report.findings.filter((finding) => isAbout(finding, subject)) : []
  const known = town || nation
  return (
    <Ways value={way}>
      <div className={cn('gs', known?.ours && 'gs-ours')}>
        <PanelSection
          action={
            known ? (
              <a className={cn(LINK, 'text-[14px]')} href={`${BRIEFING}#${hashOf(subject)}`}>
                Whole file
              </a>
            ) : null
          }
          title="From GovSec"
        >
          {town?.ours && about.length ? <Findings className="-mt-2 mb-3" findings={about} now={now} /> : null}
          {known?.ours ? <OursTag className="mb-3">Directors only</OursTag> : null}
          {town ? <TownView brief now={now} report={report} town={town} /> : null}
          {nation && leads ? (
            <div className="gs-file">
              <Drawn />
              <Section title="At the battle sessions">
                <Sessions next={sessionNow(now).hour} sessions={nation.sessions} />
              </Section>
              {about.length ? (
                <Section title="What changed">
                  <Findings className="-mt-2" findings={about} now={now} of="file" />
                </Section>
              ) : null}
            </div>
          ) : nation ? (
            <NationView brief nation={nation} now={now} report={report} />
          ) : null}
          {!known && about.length ? <Findings className="-mt-2" findings={about} now={now} /> : null}
          {seenAt.length ? (
            <>
              <p className="text-[15px] text-ink-700">Often seen in its claims, from abroad:</p>
              <ul className="mt-1 space-y-1">
                {seenAt.map((player) => {
                  const place = player.places.find((one) => same(one.town, subject.name))!
                  return (
                    <li className="text-[15px]" key={player.name}>
                      <Named kind="player" name={player.name} />
                      <span className={cn('text-[14px] text-ink-500', player.sure === 'low' && 'italic')}>
                        {' '}
                        {player.nation ? `of ${spoken(player.nation)}, ` : ''}
                        {count(place.readings, 'reading')}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : null}
          {known || about.length || seenAt.length ? null : <p className="text-[15px] text-ink-500">GovSec has nothing on it.</p>}
        </PanelSection>
      </div>
    </Ways>
  )
}

/** What the layer draws of the nation whose page this is. */
function Drawn() {
  const { title, line, rows } = useDrawn(useScope(), true)
  return (
    <section>
      <h3 className="gs-here font-display text-lg font-medium leading-tight text-sea-900" id={HERE} tabIndex={-1}>
        {title}
      </h3>
      <p className="mb-1 mt-0.5 text-[14px] leading-snug text-ink-700">{line}</p>
      {rows}
    </section>
  )
}
