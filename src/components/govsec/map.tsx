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
import { useStore } from '../maps/hooks'
import { L, OVERLAY_PADDING, useLeaflet } from '../maps/leaflet/canvas'
import { latLngIn, worldOf } from '../maps/leaflet/copies'
import { PanelSection } from '../maps/panels/shared'
import { TextButton } from '../maps/ui/chrome'
import { Icon } from '../maps/ui/icons'
import { WORLD_WIDTH } from '@/maps/source'
import { NationView, placeWords, PlayerView, Standing, TownView, Verdict } from './files'
import { Findings } from './Finding'
import type { GovSec, GovSecView } from './gate'
import { Face, LINK, Named, OursTag, SureMark, Ways, type Way } from './marks'
import { agoWords, count, hasHome, hashOf, HOME, hourWords, isAbout, nationIn, playerIn, playersOf, same, serverHour, sessionNow, townIn, type Subject } from './words'

import './govsec.css'

/**
 * Azeegle GovSec on the map, fetched only for a cleared reader who has
 * opened it (./gate.tsx): the layer of where players are usually seen, its
 * key with the hour of the day, the files in the panel, and the sections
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

type Mark = { key: string; at: Point; spots: Spot[]; label: string; name: string; names: string[]; low: boolean; ink: string; glow: number; own?: boolean }

export function Layer() {
  const { map, version } = useLeaflet()
  const { look, world } = useMaps()
  const { report, view: store, pick, setPick } = useGovSecHere()
  const view = useStore(store)
  const player = pick?.kind === 'player' ? playerIn(report, pick.name) : null
  const inkOf = useMemo(() => (nation: string | null) => nationInk(nation ? world?.nationByName.get(nation)?.colour : null).line, [world])
  const spots = useMemo(() => spotsOf(report, view), [report, view])

  // The pane, once: over the map's own marks, under the players' heads.
  useEffect(() => {
    if (map.getPane(PANE)) return
    map.createPane(PANE).style.zIndex = '610'
  }, [map])

  const marks = useMemo((): Mark[] => {
    // Drawn afresh whenever the map settles (`version`), since what touches depends on the zoom.
    void version
    if (player)
      return player.places.map((place) => ({
        key: `own-${place.at.join()}`,
        at: place.at,
        spots: [],
        label: `${Math.round(place.share * 100)}%`,
        name: place.town ? spoken(place.town) : place.near ? `Near ${spoken(place.near)}` : 'Open country',
        names: [player.name],
        low: player.sure === 'low',
        ink: player.ours ? OURS_INK : inkOf(player.nation),
        glow: 4 + place.share * 14,
        own: true,
      }))
    const zoom = map.getZoom()
    const groups: { x: number; y: number; spots: Spot[] }[] = []
    for (const spot of [...spots].sort((a, b) => b.who.length - a.who.length)) {
      const { x, y } = map.project(L.latLng(spot.at[1], spot.at[0]), zoom)
      const near = groups.find((group) => Math.hypot(group.x - x, group.y - y) < TOUCHING)
      if (near) near.spots.push(spot)
      else groups.push({ x, y, spots: [spot] })
    }
    return groups.map(({ spots: together }) => {
      const who = together.flatMap((spot) => spot.who).sort((a, b) => b.chance - a.chance)
      const names = [...new Set(who.map((one) => one.player.name))]
      const nations = new Map<string | null, number>()
      for (const one of who) nations.set(one.player.nation, (nations.get(one.player.nation) ?? 0) + one.chance)
      const most = [...nations].sort((a, b) => b[1] - a[1])[0][0]
      return {
        key: together[0].at.join(),
        at: together[0].at,
        spots: together,
        label: String(names.length),
        name: together.length > 1 ? `${together[0].name} and ${count(together.length - 1, 'place')} nearby` : together[0].name,
        names,
        low: who.every((one) => one.low),
        ink: who[0].player.ours ? OURS_INK : inkOf(most),
        glow: Math.min(26, 13 * Math.sqrt(who.reduce((sum, one) => sum + one.chance, 0))),
      }
    })
  }, [map, version, spots, player, inkOf])

  const act = useRef<(mark: Mark) => void>(() => {})
  useEffect(() => {
    act.current = (mark) => {
      if (mark.own) return look({ centre: mark.at, zoom: 0, minZoom: true })
      setPick(mark.names.length === 1 ? { kind: 'player', name: mark.names[0] } : { kind: 'here', at: mark.name, names: mark.names })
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
  const lookRef = useRef(look)
  useEffect(() => {
    lookRef.current = look
  })
  useEffect(() => {
    if (!player?.places.length) return
    const near = player.places.filter((place) => Math.hypot(place.at[0] - player.places[0].at[0], place.at[1] - player.places[0].at[1]) < 2500)
    const bounds = boundsOf(near.map((place) => place.at))
    if (near.length > 1 && bounds) lookRef.current({ bounds: { minX: bounds.minX - 200, maxX: bounds.maxX + 200, minZ: bounds.minZ - 200, maxZ: bounds.maxZ + 200 } })
    else lookRef.current({ centre: player.places[0].at, zoom: -1, minZoom: true })
    // By name: the file itself is the same for as long as the report is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name])
  return null
}

/** A mark as it is just now: the count on a disc ringed in the nation's colour, a glow about it as wide as they're likely, and its names on hover. */
function dress(element: HTMLElement, mark: Mark) {
  element.className = 'gs-mark'
  element.toggleAttribute('data-low', mark.low)
  element.toggleAttribute('data-own', Boolean(mark.own))
  element.style.setProperty('--gs-ink', mark.ink)
  element.style.setProperty('--gs-glow', `${mark.glow.toFixed(1)}px`)
  const figure = document.createElement('b')
  figure.textContent = mark.label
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
  const { hour, nation } = view
  const set = (next: Partial<GovSecView>) => store.set({ ...view, ...next })
  const nations = useMemo(() => report.nations.filter((one) => one.seen && !one.ours).sort((a, b) => a.name.localeCompare(b.name)), [report])
  const among = useMemo(() => playersOf(report, nation), [report, nation])
  const placed = useMemo(() => new Set(spotsOf(report, view).flatMap((spot) => spot.who.map((one) => one.player.name))).size, [report, view])
  const home = hasHome(report)
  const reach = reachOf(among)
  const onAt = useMemo(() => Array.from({ length: 24 }, (_, at) => (among.length && among.every((player) => player.hours[at] === null) ? null : among.reduce((sum, player) => sum + (player.hours[at] ?? 0), 0))), [among])
  const top = Math.max(0.1, ...onAt.map((value) => value ?? 0))
  const here = new Date(now).getUTCHours()
  const session = sessionNow(now)
  const usual = (value: number | null) => (value === null ? 'no reading' : value < 0.5 ? 'hardly anyone usually on' : `about ${Math.round(value)} usually on`)
  const words = hour === null ? 'Any hour' : `${hourWords(hour)} UTC, ${hourWords(serverHour(hour, now))} server time`
  const shown = hour === null ? among.length : among.filter((player) => player.hours[hour]).length
  const chip = (label: string, at: number | null) => (
    <button aria-pressed={hour === at} className="gs-chip" onClick={() => set({ hour: at })} type="button">
      {label}
    </button>
  )
  return (
    <section aria-label="Azeegle GovSec" className={cn('gs pointer-events-auto max-w-full border border-sand-300 bg-sand-50 text-ink-900 shadow-[0_2px_10px_rgba(22,25,31,0.2)]', nation === HOME && 'gs-ours', compact ? 'w-[19.5rem]' : 'w-[22rem]')}>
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
        <div className="flex flex-wrap items-center justify-between gap-x-3 px-3 pb-1.5 text-[15px] leading-snug">
          <p className="min-w-0 truncate">
            Only <b className="font-semibold">{alone}</b>
          </p>
          <button className={cn(LINK, 'min-h-8')} onClick={() => setPick(null)} type="button">
            Show everyone
          </button>
        </div>
      ) : folded ? null : (
        <div className="px-3 pb-3">
          <div className="flex gap-1.5">
            {chip('Any hour', null)}
            {chip('Now', here)}
            {session.utc === here ? null : chip('Next session', session.utc)}
          </div>
          {nation === HOME ? <OursTag className="mt-2">Azania’s own, directors only</OursTag> : null}
          <p className="mt-2 text-[15px] leading-snug">
            <span className="font-semibold tabular-nums">{words}</span>
            {hour === null ? <span className="text-ink-700">, {count(among.length, 'player')} on record</span> : <span className="text-ink-700">, {usual(onAt[hour])}</span>}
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
          <label className="mt-2 flex items-center gap-2 text-[14px] text-ink-700">
            Nation
            <select className="min-h-9 min-w-0 flex-1 border border-sand-300 bg-sand-50 px-2 text-[15px] text-ink-900 focus-visible:outline-saffron-500" onChange={(event) => {
                const chosen = event.target.value || null
                set({ nation: chosen })
                const reach = reachOf(playersOf(report, chosen))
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
            <TextButton className="flex-1 px-2 py-1.5" onClick={() => setPick({ kind: 'list' })}>
              {shown ? `List ${count(shown, 'player')}` : 'Nobody to list'}
            </TextButton>
            {reach ? (
              <TextButton className="flex-1 px-2 py-1.5" onClick={() => look(reach)}>
                See them all
              </TextButton>
            ) : null}
          </div>
          <p className="mt-2 text-[13px] leading-snug text-ink-500">
            {placed
              ? `${placed === shown ? 'Marked' : `${placed} of them marked`} where the map usually has them${hour === null ? '' : ' at this hour'}${placed === shown ? '' : '; it hasn’t shown the others'}. Dashed: little to go on.`
              : `The map hasn’t shown any of them${hour === null ? ' yet' : ' at this hour'}, so there are no marks.`}{' '}
            {count(report.online.days, 'day')} of hours, {count(report.days, 'day')} of places, worked out {agoWords(report.at, now)}.
          </p>
        </div>
      )}
    </section>
  )
}

/* The panel. */

/** What was picked on the layer, in the panel's place: a player's file, or the players at a mark or on at the hour. */
export function Panel() {
  const { now } = useMaps()
  const { report, pick, setPick, view: store } = useGovSecHere()
  const { hour, nation } = useStore(store)
  const way = useWay()
  // The list a file was opened from, to go back to.
  const [from, setFrom] = useState<GovSec['pick']>(null)
  if (pick && pick.kind !== 'player' && pick !== from) setFrom(pick)
  const heading = useRef<HTMLHeadingElement>(null)
  const id = pick ? (pick.kind === 'player' ? pick.name : pick.kind === 'here' ? pick.at : 'list') : null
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
              Back to {from.kind === 'here' ? from.at : 'the list'}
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
          <div className="mt-3 px-4">
            {player ? (
              <PlayerView now={now} player={player} report={report} />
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
  const listed: Omit<Seen, 'low'>[] = (pick.kind === 'here' ? pick.names.flatMap((name) => playerIn(report, name) ?? []) : playersOf(report, nation))
    .map((one) => ({ player: one, chance: hour === null ? one.online.readings / Math.max(1, report.online.readings) : chanceOf(one, hour) }))
    .filter((one) => pick.kind === 'here' || one.chance > 0)
    .sort((a, b) => b.chance - a.chance)
  const when = hour === null ? 'at any hour' : `from ${hourWords(hour)} to ${hourWords(hour + 1)} UTC`
  return (
    <Ways value={way}>
      <article className="gs pb-6">
        {head(pick.kind === 'here' ? pick.at : hour === null ? 'Everyone on record' : 'Usually online', `${count(listed.length, 'player')}${pick.kind === 'list' && nation ? ` of ${nation === HOME ? 'Azania’s own' : spoken(nation)}` : ''}, and how often they were online ${when}.`)}
        <ul className="mt-3 divide-y divide-sand-300/70 px-4">
          {listed.map(({ player: one, chance }) => (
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
                open({ nation: of, hour: null })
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
