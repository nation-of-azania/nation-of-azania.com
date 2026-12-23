'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { PlayerFile, Report } from '@/govsec/report'
import { worldSlug } from '@/maps/abroad'
import { spoken } from '@/maps/data'
import { boundsOf, type Point } from '@/maps/geo'
import { nationInk } from '@/maps/palette'
import { isBedrockName } from '@/maps/players'
import { abroadHref, nationHref } from '@/maps/url'
import { BedrockMark } from '@/components/site/BedrockMark'

import { AzeegleWordmark } from '../azeegle/Wordmark'
import { useMaps } from '../maps/context'
import { createStore, useMediaQuery, useStore } from '../maps/hooks'
import { L, OVERLAY_PADDING, useLeaflet } from '../maps/leaflet/canvas'
import { latLngIn, worldOf } from '../maps/leaflet/copies'
import { PanelSection } from '../maps/panels/shared'
import { TextButton } from '../maps/ui/chrome'
import { Icon } from '../maps/ui/icons'
import { WORLD_WIDTH } from '@/maps/source'
import { NationView, PlayerView, Standing, TownView, Verdict } from './files'
import { Findings } from './Finding'
import type { GovSec, GovSecPick, GovSecView } from './gate'
import { GatheringRows, GatheringView, moodMark, PlaceName, ROUTE_NOTE, RouteRows } from './Ground'
import { around, gatheringKey, gatheringsOf, MOODS, placeWords, routeKey, routesOf, tellsWays, travellersOf, type Mood, type NationRoute } from './places'
import { Face, LINK, Named, OursTag, SureMark, Ways, type Way } from './marks'
import { TRAIL_NOTE, TrailLog, TrailTrack, useTrail, type Cursor } from './Trail'
import { clearOfKey, TrailOnMap, useLines, type MapDot, type MapLine } from './ways'
import { agoWords, count, hasHome, hashOf, HOME, hourWords, isAbout, nationIn, playerIn, playersOf, same, serverHour, sessionNow, townIn, type Subject } from './words'

import './govsec.css'

/**
 * Azeegle GovSec on the map, fetched only for a cleared reader who has
 * opened it (./gate.tsx): the layer of where players are usually seen, where
 * they gather and the trips they make, its key with the hour of the day, the files in the panel, and the sections
 * in the panels of the map's own pages.
 *
 * What the layer may say: at an hour, each player's places by the map's
 * readings at that hour, weighed by how usually they're online then; where
 * those readings are few, it's drawn as little to go on, however well the
 * player is known otherwise. The hours have players the map hasn't shown,
 * so the key and its list count those online and say how many have a mark.
 *
 * Azania's own, for a director, are never among the others: they're a
 * choice of their own in the key, and ringed in the saffron the map keeps
 * for them.
 */

/** Loaded whole rather than through the router, which would keep a copy of the page: so are all the links to it. */
const BRIEFING = '/govsec'

/** The report on the map, for what's only drawn once it's there. */
function useGovSecHere(): GovSec & { report: Report } {
  const { govsec } = useMaps()
  if (!govsec?.report) throw new Error('GovSec’s map needs its report.')
  return govsec as GovSec & { report: Report }
}

/** Names in the panels open what the map has of them: a player's file, a town's or a nation's page. */
function useWay(): Way {
  const { govsec, world } = useMaps()
  return useMemo(
    () => ({
      href: (subject) => {
        if (subject.kind === 'player') return `/govsec#${hashOf(subject)}`
        if (subject.kind === 'nation') return nationHref(world?.nationByName.get(subject.name)?.slug ?? worldSlug(subject.name))
        return abroadHref(world?.towns.find((town) => same(town.name, subject.name))?.slug ?? worldSlug(subject.name))
      },
      has: (subject) => subject.kind !== 'player' || Boolean(govsec?.report && playerIn(govsec.report, subject.name)),
      open: ({ name }) => govsec?.setPick({ kind: 'player', name }),
    }),
    [govsec, world],
  )
}

/* The layer. */

/** What's drawn of a player picked: where they usually are, their trail, or their usual trips. Kept from one player to the next. */
type OwnDraw = 'places' | 'trail' | 'routes'
const own = createStore<OwnDraw>('places')
/** The stop of the trail looked at: stepped to in the key, drawn by the layer. */
const cursor: Cursor = createStore<number | null>(null)
const drawOf = (player: PlayerFile | null, wanted: OwnDraw): OwnDraw => (wanted === 'trail' && player?.trail ? 'trail' : wanted === 'routes' && player?.routes?.length ? 'routes' : 'places')

const MOOD_INK: Record<Mood, string> = { battle: '#a93a26', clash: '#8a5a00', calm: '#2c6b93' }

type Seen = { player: PlayerFile; chance: number; low: boolean }
/** Somewhere players are usually seen, and which: a town's claims, or a stretch of open country. */
type Spot = { at: Point; name: string; who: Seen[] }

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

function spotsOf(report: Report, { hour, nation }: GovSecView): Spot[] {
  const spots = new Map<string, Spot>()
  for (const player of playersOf(report, nation)) {
    const on = chanceOf(player, hour)
    if (!on) continue
    // At an hour, by where they were in that hour's own readings; so few of them say little, however well they're known otherwise.
    const then = hour === null ? 0 : player.places.reduce((sum, place) => sum + place.hours[hour], 0)
    player.places.forEach((place, index) => {
      const share = hour === null ? place.share : then ? place.hours[hour] / then : 0
      if (share < LEAST_SHARE && (hour !== null || index)) return
      const key = place.town ?? place.at.map((value) => Math.floor(value / 256)).join()
      const spot = spots.get(key) ?? { at: place.at, name: place.town ? spoken(place.town) : place.near ? `Near ${spoken(place.near)}` : 'Open country', who: [] }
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

/** `go` is what pressing it opens; one of a player's own places has none, and is gone to. */
type Mark = { key: string; at: Point; label: string; name: string; names: string[]; low: boolean; ink: string; glow: number; go: GovSecPick | null; mood?: Mood }

export function Layer() {
  const { map, version } = useLeaflet()
  const { look, world } = useMaps()
  const { report, view: store, pick, setPick } = useGovSecHere()
  const view = useStore(store)
  const player = pick?.kind === 'player' ? playerIn(report, pick.name) : null
  const inkOf = useMemo(() => (nation: string | null) => nationInk(nation ? world?.nationByName.get(nation)?.colour : null).line, [world])
  const spots = useMemo(() => (view.draw === 'places' ? spotsOf(report, view) : []), [report, view])
  const gathered = useMemo(() => (view.draw === 'gatherings' ? gatheredAt(report, view) : []), [report, view])
  const drawn = drawOf(player, useStore(own))

  // The pane, once: over the map's own marks, under the players' heads.
  useEffect(() => {
    if (map.getPane(PANE)) return
    map.createPane(PANE).style.zIndex = '610'
  }, [map])

  const marks = useMemo((): Mark[] => {
    // Drawn afresh whenever the map settles (`version`), since what touches depends on the zoom.
    void version
    if (player && drawn !== 'places') return []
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
      }
    })
  }, [map, version, view.draw, spots, gathered, player, drawn, inkOf])

  const act = useRef<(mark: Mark) => void>(() => {})
  useEffect(() => {
    act.current = (mark) => {
      if (mark.go) setPick(mark.go)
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
  if (player) return drawn === 'routes' ? <Routes fit inkOf={inkOf} routes={ownRoutes(player)} /> : null
  return view.draw === 'routes' ? <Routes chosen={pick?.kind === 'routes' ? pick.key : null} inkOf={inkOf} onPick={(key) => setPick({ kind: 'routes', key })} routes={routesOf(report, view.nation)} /> : null
}

/** Gatherings as the key has them: of the nation chosen, seen at the hour chosen. */
const gatheredAt = (report: Report, { hour, nation }: GovSecView) => gatheringsOf(report, nation).filter((place) => hour === null || place.hours[hour] > 0)

const ownRoutes = (player: PlayerFile): NationRoute[] => (player.routes ?? []).map((route) => ({ ...route, players: 1, nation: player.nation ?? '', ours: Boolean(player.ours) }))

/** Usual routes, wider for more trips, each in its nation's colour. */
function Routes({ routes, inkOf, chosen, onPick, fit }: { routes: NationRoute[]; inkOf: (nation: string | null) => string; chosen?: string | null; onPick?: (key: string) => void; /** Goes to them, too. */ fit?: boolean }) {
  const { look } = useMaps()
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
    if (bounds) lookRef.current({ bounds: clearOfKey(bounds) })
  }, [fit, dots])
  return null
}

/** A mark as it is just now: the count on a disc ringed in the nation's colour, a glow about it as wide as they're likely, and its names on hover. */
function dress(element: HTMLElement, mark: Mark) {
  element.className = 'gs-mark'
  element.toggleAttribute('data-low', mark.low)
  element.toggleAttribute('data-own', !mark.go)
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

/** The layer's key and its controls: the hour of the day over how many are usually on, the nation, the list, and the way to /govsec. */
export function Key({ compact }: { compact: boolean }) {
  const { now, look } = useMaps()
  const { report, view: store, close, pick, setPick } = useGovSecHere()
  const view = useStore(store)
  // On a phone the sheet and the key can't both have the map: with the sheet up, the key is folded until asked for.
  const [foldedFor, setFoldedFor] = useState<{ pick: GovSec['pick']; folded: boolean } | null>(null)
  const folded = foldedFor?.pick === pick ? foldedFor.folded : compact && pick !== null
  const setFolded = (next: boolean) => setFoldedFor({ pick, folded: next })
  // With a player's file open the map shows that player's places alone, and so does its key.
  const alone = pick?.kind === 'player' ? pick.name : null
  const file = alone ? playerIn(report, alone) : null
  const { hour, nation, draw } = view
  const set = (next: Partial<GovSecView>) => store.set({ ...view, ...next })
  const nations = useMemo(() => report.nations.filter((one) => one.seen && !one.ours).sort((a, b) => a.name.localeCompare(b.name)), [report])
  const among = useMemo(() => playersOf(report, nation), [report, nation])
  const gathered = useMemo(() => gatheringsOf(report, nation), [report, nation])
  const routes = useMemo(() => routesOf(report, nation), [report, nation])
  const placed = useMemo(() => new Set(spotsOf(report, view).flatMap((spot) => spot.who.map((one) => one.player.name))).size, [report, view])
  const home = hasHome(report)
  const reach = reachIn(report, nation, draw)
  const byGathering = draw === 'gatherings'
  const onAt = useMemo(() => Array.from({ length: 24 }, (_, at) => (byGathering ? gathered.reduce((sum, place) => sum + place.hours[at], 0) : among.length && among.every((player) => player.hours[at] === null) ? null : among.reduce((sum, player) => sum + (player.hours[at] ?? 0), 0))), [among, gathered, byGathering])
  const top = Math.max(0.1, ...onAt.map((value) => value ?? 0))
  const here = new Date(now).getUTCHours()
  const session = sessionNow(now)
  const usual = (value: number | null) => (byGathering ? `${value ? count(value, 'reading') : 'no reading'} of a gathering` : value === null ? 'no reading' : value < 0.5 ? 'hardly anyone usually on' : `about ${Math.round(value)} usually on`)
  const words = hour === null ? 'Any hour' : `${hourWords(hour)} UTC, ${hourWords(serverHour(hour, now))} server time`
  const shown = hour === null ? among.length : among.filter((player) => player.hours[hour]).length
  const gatheredNow = gathered.filter((place) => hour === null || place.hours[hour] > 0).length
  const chip = (label: string, at: number | null) => (
    <button aria-pressed={hour === at} className="gs-chip" onClick={() => set({ hour: at })} type="button">
      {label}
    </button>
  )
  return (
    <section aria-label="Azeegle GovSec" className={cn('gs gs-key pointer-events-auto max-w-full border border-sand-300 bg-sand-50 text-ink-900 shadow-[0_2px_10px_rgba(22,25,31,0.2)]', nation === HOME && 'gs-ours', compact ? 'w-[19.5rem]' : 'w-[22rem]')}>
      <div className="flex items-center gap-1 py-1 pl-3 pr-1">
        <a aria-label="Azeegle GovSec, the briefing" className="mr-auto text-azeegle-sea focus-visible:outline-saffron-500" href={BRIEFING}>
          <AzeegleWordmark className="h-[17px] w-auto" product="GovSec" productClassName="text-ink-500" />
        </a>
        {alone ? null : <button aria-expanded={!folded} aria-label="GovSec’s controls" className="gs-tool" onClick={() => setFolded(!folded)} type="button">
          <Icon className={cn('h-4 w-4', !folded && 'rotate-180')} name="chevron" />
        </button>}
        <button aria-label="Close GovSec" className="gs-tool" onClick={close} type="button">
          <Icon className="h-4 w-4" name="close" />
        </button>
      </div>
      {alone ? (
        <div className="px-3 pb-2">
          {/* On a phone the sheet says who it is, and has the way back; the map needs the room. */}
          <div className={cn('flex flex-wrap items-center justify-between gap-x-3 text-[15px] leading-snug', compact && file && drawsOf(file).length > 1 && 'hidden')}>
            <p className="min-w-0 truncate">
              Only <b className="font-semibold">{alone}</b>
            </p>
            <button className={cn(LINK, 'min-h-8')} onClick={() => setPick(null)} type="button">
              Show everyone
            </button>
          </div>
          {file ? <Own compact={compact} player={file} report={report} /> : null}
        </div>
      ) : folded ? null : (
        <div className="px-3 pb-3">
          {tellsWays(report) ? (
            <div aria-label="What to draw" className="mb-2 flex border-b border-sand-300" role="group">
              {(['places', 'gatherings', 'routes'] as const).map((one) => (
                <button
                  aria-pressed={draw === one}
                  className="gs-tab"
                  key={one}
                  onClick={() => {
                    set({ draw: one })
                    if (pick) setPick(null)
                  }}
                  type="button"
                >
                  {{ places: 'Players', gatherings: 'Gatherings', routes: 'Routes' }[one]}
                </button>
              ))}
            </div>
          ) : null}
          {draw === 'routes' || (byGathering && !gathered.length) ? null : <><div className="flex gap-1.5">
            {chip('Any hour', null)}
            {chip('Now', here)}
            {session.utc === here ? null : chip('Next session', session.utc)}
          </div>
          {nation === HOME ? <OursTag className="mt-2">Azania’s own, directors only</OursTag> : null}
          <p className="mt-2 text-[15px] leading-snug">
            <span className="font-semibold tabular-nums">{words}</span>
            {hour === null ? <span className="text-ink-700">, {byGathering ? count(gathered.length, 'gathering') : count(among.length, 'player')} on record</span> : <span className="text-ink-700">, {usual(onAt[hour])}</span>}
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
          </div></>}
          <label className="mt-2 flex items-center gap-2 text-[14px] text-ink-700">
            Nation
            <select className="min-h-9 min-w-0 flex-1 border border-sand-300 bg-sand-50 px-2 text-[15px] text-ink-900 focus-visible:outline-saffron-500" onChange={(event) => {
                const chosen = event.target.value || null
                set({ nation: chosen })
                const reach = reachIn(report, chosen, draw)
                if (reach) look(reach)
              }} value={nation ?? ''}>
              {nations.length === 1 && !home ? null : <option value="">{home ? 'Everyone abroad' : 'Everyone'}</option>}
              {home ? (
                <optgroup label="Directors only">
                  <option value={HOME}>Azania’s own ({playersOf(report, HOME).length})</option>
                </optgroup>
              ) : null}
              {nations.map((one) => (
                <option key={one.name} value={one.name}>
                  {spoken(one.name)} ({one.seen})
                </option>
              ))}
            </select>
          </label>
          <div className="mt-2 flex gap-1.5">
            {draw === 'places' ? (
              <TextButton className="flex-1 px-2 py-1.5" onClick={() => setPick({ kind: 'list' })}>
                {shown ? `List ${count(shown, 'player')}` : 'Nobody to list'}
              </TextButton>
            ) : (draw === 'routes' ? routes.length : gatheredNow) ? (
              <TextButton className="flex-1 px-2 py-1.5" onClick={() => setPick(draw === 'routes' ? { kind: 'routes', key: null } : { kind: 'gatherings', keys: null })}>
                List {draw === 'routes' ? count(routes.length, 'route') : count(gatheredNow, 'gathering')}
              </TextButton>
            ) : null}
            {reach ? (
              <TextButton className="flex-1 px-2 py-1.5" onClick={() => look(reach)}>
                See them all
              </TextButton>
            ) : null}
          </div>
          <p className="mt-2 text-[13px] leading-snug text-ink-500">
            {draw === 'gatherings'
              ? gatheredNow
                ? 'Three or more together, and the most there at once. Dashed: little to go on.'
                : gathered.length
                  ? 'No gathering seen at this hour.'
                  : 'No gathering yet: it takes three players together in two readings.'
              : draw === 'routes'
                ? routes.length
                  ? `${nation ? '' : 'The busiest of every nation. '}Trips made by two of a nation’s players or more, wider for more. Dashed: a teleport or a flight. Straight joins, not the roads.`
                  : 'No usual route yet: it takes the same trip three times, on two days, by two of its players.'
                : placed
              ? `${placed === shown ? 'Marked' : `${placed} of them marked`} where the map usually has them${hour === null ? '' : ' at this hour'}${placed === shown ? '' : '; it hasn’t shown the others'}. Dashed: little to go on.`
              : `The map hasn’t shown any of them${hour === null ? ' yet' : ' at this hour'}, so there are no marks.`}{' '}
            {count(report.online.days, 'day')} of hours, {count(report.days, 'day')} of places, worked out {agoWords(report.at, now)}.
          </p>
        </div>
      )}
    </section>
  )
}

const reachIn = (report: Report, nation: string | null, draw: GovSecView['draw']) => {
  if (draw === 'places') return reachOf(playersOf(report, nation))
  const bounds = around(draw === 'routes' ? routesOf(report, nation).flatMap((route) => [route.from.at, route.to.at]) : gatheringsOf(report, nation).map((place) => place.at))
  return bounds && { bounds }
}

const drawsOf = (player: PlayerFile) => (['places', 'trail', 'routes'] as const).filter((one) => (one === 'trail' ? player.trail : one === 'routes' ? player.routes?.length : player.places.length))

/** What to draw of the player picked, and, for their trail, the line of time to go along it by; on a phone that's in the sheet (Panel). */
function Own({ player, report, compact }: { player: PlayerFile; report: Report; compact: boolean }) {
  const drawn = drawOf(player, useStore(own))
  const trail = useTrail(player)
  const choices = drawsOf(player)
  return (
    <>
      {choices.length > 1 ? (
        <div aria-label="What to draw" className="mt-0.5 flex border-b border-sand-300" role="group">
          {choices.map((one) => (
            <button aria-pressed={drawn === one} className="gs-tab" key={one} onClick={() => own.set(one)} type="button">
              {{ places: 'Usual places', trail: 'Three days', routes: 'Usual trips' }[one]}
            </button>
          ))}
        </div>
      ) : null}
      {drawn === 'trail' && trail && !compact ? (
        <div className="pt-2">
          <TrailTrack cursor={cursor} key={player.name} report={report} small trail={trail} />
        </div>
      ) : null}
    </>
  )
}

/** The line of time at the head of a phone's sheet, under the map it moves on. */
function TrailHere({ player, report }: { player: PlayerFile; report: Report }) {
  const trail = useTrail(player)
  return trail ? (
    <div className="mt-2 border-b border-sand-300 px-4 pb-1">
      <TrailTrack cursor={cursor} report={report} small trail={trail} />
    </div>
  ) : null
}

/* The panel. */

/** What was picked on the layer, in the panel's place: a player's file, or the players at a mark or on at the hour. */
export function Panel() {
  const { now, look } = useMaps()
  const { report, pick, setPick, view: store } = useGovSecHere()
  const view = useStore(store)
  const { hour, nation } = view
  const drawn = useStore(own)
  const wide = useMediaQuery('(min-width: 1024px)', true)
  const way = useWay()
  // The list a file was opened from, to go back to.
  const [from, setFrom] = useState<GovSec['pick']>(null)
  if (pick && pick.kind !== 'player' && pick !== from) setFrom(pick)
  const [listed, setListed] = useState<GovSecPick | null>(null)
  if (pick?.kind === 'gatherings' && pick !== listed) setListed(pick)
  const heading = useRef<HTMLHeadingElement>(null)
  const id = pick ? (pick.kind === 'player' ? pick.name : pick.kind === 'here' ? pick.at : pick.kind === 'gathering' ? pick.key : pick.kind) : null
  useEffect(() => heading.current?.focus({ preventScroll: true }), [id])
  if (!pick) return null
  const player = pick.kind === 'player' ? playerIn(report, pick.name) : null
  const head = (title: ReactNode, line: ReactNode, face?: ReactNode) => (
    <header className="flex items-start gap-3 pl-4 pr-2 pt-4">
      {face}
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-2xl leading-tight text-sea-950 outline-none [overflow-wrap:anywhere]" ref={heading} tabIndex={-1}>
          {title}
        </h1>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-[15px] leading-snug text-ink-700">{line}</p>
      </div>
      <button aria-label="Close" className="gs-tool" onClick={() => setPick(null)} type="button">
        <Icon className="h-4 w-4" name="close" />
      </button>
    </header>
  )
  if (pick.kind === 'player')
    return (
      <Ways value={way}>
        <article className={cn('gs pb-6', player?.ours && 'gs-ours')}>
          {from ? (
            <button className={cn(LINK, 'mx-4 mt-3 block text-[14px]')} onClick={() => setPick(from)} type="button">
              Back to {from.kind === 'here' ? from.at : from.kind === 'gathering' ? 'the gathering' : 'the list'}
            </button>
          ) : null}
          {head(
            <>
              {player?.name ?? pick.name}
              {isBedrockName(pick.name) ? <BedrockMark style={{ fontSize: '0.7em' }} /> : null}
            </>,
            <>
              <Standing report={report} subject={{ kind: 'player', name: pick.name }} />
              {player?.ours ? <OursTag>Directors only</OursTag> : null}
            </>,
            <Face name={pick.name} px={40} />,
          )}
          {player && !wide && drawn === 'trail' ? <TrailHere key={player.name} player={player} report={report} /> : null}
          <div className="mt-3 px-4">
            {player ? (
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
                      <TextButton className="mt-2 w-full" onClick={() => own.set('trail')}>
                        Step through it on the map
                      </TextButton>
                    )}
                    <p className="mt-2 text-[13px] leading-snug text-ink-500">{TRAIL_NOTE}</p>
                  </>
                }
              />
            ) : (
              <p className="text-[15px] text-ink-700">There’s no file by that name that you can read.</p>
            )}
            <a className={cn(LINK, 'mt-5 inline-block text-[15px]')} href={`/govsec#${hashOf({ kind: 'player', name: pick.name })}`}>
              Their file in GovSec
            </a>
          </div>
        </article>
      </Ways>
    )
  if (pick.kind === 'gathering' || pick.kind === 'gatherings') {
    const all = gatheringsOf(report, nation)
    const place = pick.kind === 'gathering' ? all.find((one) => gatheringKey(one) === pick.key) : undefined
    const some = pick.kind === 'gatherings' && pick.keys ? all.filter((one) => pick.keys!.includes(gatheringKey(one))) : gatheredAt(report, view)
    const whose = nation ? ` of ${nation === HOME ? 'Azania’s own' : spoken(nation)}` : ''
    return (
      <Ways value={way}>
        <article className={cn('gs pb-6', nation === HOME && 'gs-ours')}>
          {place && listed ? (
            <button className={cn(LINK, 'mx-4 mt-3 block text-[14px]')} onClick={() => setPick(listed)} type="button">
              Back to the list
            </button>
          ) : null}
          {place
            ? head(<PlaceName place={place} />, `A gathering${whose || ', whoever they’re of'}.`)
            : head('Gatherings', `${count(some.length, 'place')} where three or more${whose} were together${hour === null || (pick.kind === 'gatherings' && pick.keys) ? '' : ` from ${hourWords(hour)} to ${hourWords(hour + 1)} UTC`}.`)}
          <div className="mt-3 px-4">
            {place ? (
              <GatheringView bare now={now} place={place} />
            ) : (
              <GatheringRows
                now={now}
                onPick={(one) => {
                  setPick({ kind: 'gathering', key: gatheringKey(one) })
                  look({ centre: one.at, zoom: -1, minZoom: true })
                }}
                places={some}
              />
            )}
          </div>
        </article>
      </Ways>
    )
  }
  if (pick.kind === 'routes') {
    const routes = routesOf(report, nation)
    const first = routes.filter((route) => routeKey(route) === pick.key)
    const goers = first[0] ? travellersOf(report, first[0]) : []
    const rows = (some: NationRoute[]) => (
      <RouteRows
        also={(_, at) => (
          <span className="flex flex-wrap items-baseline gap-x-3 text-[14px]">
            {nation ? null : <Named kind="nation" name={some[at].nation} />}
            <button className={cn(LINK, 'min-h-8')} onClick={() => goTo(some[at])} type="button">
              See it
            </button>
          </span>
        )}
        routes={some}
        top={routes[0]?.trips}
      />
    )
    const goTo = (route: NationRoute) => {
      setPick({ kind: 'routes', key: routeKey(route) })
      const bounds = around([route.from.at, route.to.at])
      if (bounds) look({ bounds })
    }
    return (
      <Ways value={way}>
        <article className={cn('gs pb-6', nation === HOME && 'gs-ours')}>
          {head(first.length ? 'A usual route' : 'Usual routes', first.length ? <Named kind="nation" name={first[0].nation} /> : nation ? `Of ${nation === HOME ? 'Azania’s own' : spoken(nation)}.` : 'The busiest, of every nation abroad.')}
          <div className="mt-3 space-y-4 px-4">
            {first.length ? (
              <>
                <RouteRows routes={first} top={routes[0].trips} />
                {goers.length ? (
                  <p className="text-[15px] leading-relaxed text-ink-700">
                    Among them, by their own files:{' '}
                    {goers.map((player, at) => (
                      <span key={player.name}>
                        {at ? (at === goers.length - 1 ? ' and ' : ', ') : null}
                        <Named kind="player" name={player.name} />
                      </span>
                    ))}
                    .
                  </p>
                ) : null}
                <h2 className="border-t border-sand-300 pt-3 font-display text-lg text-sea-900">The others</h2>
              </>
            ) : null}
            {rows(routes.filter((route) => !first.includes(route)))}
            <p className="text-[13px] leading-snug text-ink-500">{ROUTE_NOTE}</p>
          </div>
        </article>
      </Ways>
    )
  }
  const players: Omit<Seen, 'low'>[] = (pick.kind === 'here' ? pick.names.flatMap((name) => playerIn(report, name) ?? []) : playersOf(report, nation))
    .map((one) => ({ player: one, chance: hour === null ? one.online.readings / Math.max(1, report.online.readings) : chanceOf(one, hour) }))
    .filter((one) => pick.kind === 'here' || one.chance > 0)
    .sort((a, b) => b.chance - a.chance)
  const when = hour === null ? 'at any hour' : `from ${hourWords(hour)} to ${hourWords(hour + 1)} UTC`
  return (
    <Ways value={way}>
      <article className="gs pb-6">
        {head(pick.kind === 'here' ? pick.at : hour === null ? 'Everyone on record' : 'Usually online', `${count(players.length, 'player')}${pick.kind === 'list' && nation ? ` of ${nation === HOME ? 'Azania’s own' : spoken(nation)}` : ''}, and how often they were online ${when}.`)}
        <ul className="mt-3 divide-y divide-sand-300/70 px-4">
          {players.map(({ player: one, chance }) => (
            <li className="flex items-start gap-3 py-2.5" key={one.name}>
              <Face name={one.name} px={28} />
              <div className="min-w-0 flex-1 text-[15px] leading-snug">
                <Named className="font-semibold" kind="player" name={one.name} />
                <p className="text-[14px] text-ink-700">
                  {one.nation ? spoken(one.nation) : one.town ? 'Of no nation' : 'Of no town'}
                  {pick.kind !== 'list' ? null : one.places[0] ? (
                    <span className={one.sure === 'low' ? 'italic text-ink-500' : undefined}>
                      , {one.sure === 'low' ? 'perhaps' : 'usually'} {one.places[0].town ? 'at' : 'in'} {placeWords(one.places[0])}
                    </span>
                  ) : (
                    <span className="text-ink-500">, not seen on the map yet</span>
                  )}
                </p>
                <SureMark days={one.online.days} readings={one.online.readings} sure={one.online.sure} was="online" />
              </div>
              <span className={cn('shrink-0 text-[15px] font-semibold tabular-nums', one.online.sure === 'low' && 'font-normal italic text-ink-500')}>{chance < 0.01 ? '<1' : Math.round(chance * 100)}%</span>
            </li>
          ))}
        </ul>
      </article>
    </Ways>
  )
}

/* The sections in the panels of the map's own pages. */

export function Slot({ subject, className }: { subject: Subject; className?: string }) {
  const { now, look } = useMaps()
  const { report, open, setPick } = useGovSecHere()
  const way = useWay()
  if (subject.kind === 'player') {
    const player = playerIn(report, subject.name)
    return (
      <div className={cn('gs gs-card border border-sand-300 bg-sand-50 px-3 py-2 text-[14px] leading-snug text-ink-900', className)}>
        {player ? (
          <>
            {player.ours ? <OursTag className="mb-1">Directors only</OursTag> : null}
            <Verdict player={player} small />
            <button
              className={cn(LINK, 'mt-1 block')}
              onClick={() => {
                open()
                setPick({ kind: 'player', name: player.name })
              }}
              type="button"
            >
              Open their GovSec file
            </button>
          </>
        ) : (
          <p className="text-ink-700">GovSec has no file on them.</p>
        )}
      </div>
    )
  }
  const town = subject.kind === 'town' ? townIn(report, subject.name) : null
  const nation = subject.kind === 'nation' ? nationIn(report, subject.name) : null
  // One of Azania's own towns: what was seen about it is said on its page, over its file where the reader has one.
  const seenAt = subject.kind === 'town' && !town ? report.players.filter((player) => player.places.some((place) => same(place.town, subject.name))) : []
  const about = subject.kind === 'town' && (!town || town.ours) ? report.findings.filter((finding) => isAbout(finding, subject)) : []
  const known = town || nation
  return (
    <Ways value={way}>
      <div className={cn('gs', known?.ours && 'gs-ours')}>
        <PanelSection
          action={
            known ? (
              <a className={cn(LINK, 'text-[14px]')} href={`/govsec#${hashOf(subject)}`}>
                Whole file
              </a>
            ) : null
          }
          title="From GovSec"
        >
          {town?.ours && about.length ? <Findings className="-mt-2 mb-3" findings={about} now={now} /> : null}
          {known?.ours ? <OursTag className="mb-3">Directors only</OursTag> : null}
          {town ? <TownView brief now={now} report={report} town={town} /> : null}
          {nation ? <NationView brief nation={nation} now={now} report={report} /> : null}
          {nation && reachOf(playersOf(report, nation.ours ? HOME : nation.name)) ? (
            <TextButton
              className="mt-3 w-full"
              onClick={() => {
                const of = nation.ours ? HOME : nation.name
                open({ nation: of, hour: null, draw: 'places' })
                const reach = reachOf(playersOf(report, of))
                if (reach) look(reach)
              }}
            >
              Show its players on the map
            </TextButton>
          ) : null}
          {!town && about.length ? <Findings className="-mt-2" findings={about} now={now} /> : null}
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
