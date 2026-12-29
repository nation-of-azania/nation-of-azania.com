'use client'

import { useMemo } from 'react'

import { roadLength, roadPoints, type MapRoad } from '@/maps/data'
import { boundsOf } from '@/maps/geo'
import { wayAbroad } from '@/maps/homes'
import { junctionsOf } from '@/maps/junctions'
import { describeChanges, describeLanes, laneEndsOf, laneEndWords, lanesWidth, partLabel, placedParts, profileOf, type RoadLanes } from '@/maps/lanes'
import { ROAD_KINDS } from '@/maps/registry'
import type { WidthSpot } from '@/maps/waters'
import { courseWorks, openStretches, progressOf, type Stretch } from '@/maps/works'

import { useMaps } from '../context'
import { LanesStrip } from '../ui/LanesStrip'
import { stripScale, stripSpan } from '../ui/lanesScale'
import { BAND, blocksOf, endsOf, gapsOf, WorksBands, WorksFigure, worksWords } from '../ui/Works'
import { Look, RoadActions, Survey } from './islands'
import { AzaniaLink } from './ours'
import { Facts, PanelHead, PanelSection } from './shared'
import { AddedBy, TownOf } from './standing'

const nameOf = (road: MapRoad) => road.name ?? `an unnamed ${ROAD_KINDS[road.kind].label.toLowerCase()}`

/**
 * The roads this one meets, each once, as named: those it shares a node
 * with (src/maps/junctions.ts), and those met at a lane (src/maps/lanes.ts
 * → laneEndsOf), with which lane: "Hauptallee (at its outer right lane)"
 * on the slip road's page, "Abfahrt (at the outer right lane)" on
 * Hauptallee's; a road on two of its lanes names both.
 */
function meets(road: MapRoad, roads: MapRoad[]): string[] {
  const byId = new Map(roads.map((other) => [other.id, other]))
  const ids = new Set<number>()
  for (const node of junctionsOf(roads)) if (node.roads.includes(road.id)) for (const id of node.roads) if (id !== road.id) ids.add(Number(id))
  const named = [...ids].flatMap((id) => (byId.has(id) ? [nameOf(byId.get(id)!)] : []))
  // At a lane: by the other road, its lanes met in order.
  const atLanes = new Map<number, string[]>()
  for (const end of laneEndsOf(roads)) {
    if (end.road !== road.id && end.onto !== road.id) continue
    const other = byId.get(end.road === road.id ? end.onto : end.road)
    const onto = byId.get(end.onto)
    if (!other || !onto || ids.has(other.id)) continue
    const words = `${end.onto === road.id ? 'the' : 'its'} ${laneEndWords(onto, end)}`
    const lanes = atLanes.get(other.id) ?? []
    if (!lanes.includes(words)) lanes.push(words)
    atLanes.set(other.id, lanes)
  }
  for (const [id, lanes] of atLanes) named.push(`${nameOf(byId.get(id)!)} (at ${lanes.join(' and ')})`)
  return named
}

/** The lanes figures' frame, in px: the strips and the ribbon share it, so they line up down the section. */
const FRAME = 320
const STRIP_HEIGHT = 28
const LABEL_PX = 5.6

const blocks = (width: number) => width.toLocaleString('en-GB', { maximumFractionDigits: 1 })

/**
 * The cross-section drawn to scale (ui/LanesStrip.tsx) with its parts
 * labelled right under it, where they lie, instead of a sentence beside:
 * each part's width in blocks, then its name, "2 lanes" over a run of
 * lanes one way, "median", "verge" or "pavement" (the lines between lanes
 * need no name). A name too wide for its part sits a line lower, so
 * neighbours never overlap. The sentence the labels replace
 * (lanes.ts → describeLanes) is the figure's name for a screen reader.
 */
function LanesFigure({ lanes, kind, words }: { lanes: RoadLanes; kind: MapRoad['kind']; words: string }) {
  const ppb = stripScale(lanes, FRAME, { min: 4, max: 14 })
  const width = Math.max(stripSpan(lanes) * ppb, FRAME)
  const x = (offset: number) => width / 2 + offset * ppb
  const placed = placedParts(lanes)
  // Widths under each part wide enough on the page to hold a figure.
  const widths = placed.filter(({ part }) => part.kind !== 'line' && part.width * ppb >= 16).map((p) => ({ at: x(p.centre), text: blocks(p.part.width) }))
  // Names: a run of lanes one way is one label; a strip or a pavement its own.
  const names: { at: number; text: string; line: number }[] = []
  for (let i = 0; i < placed.length; i++) {
    const { part, from } = placed[i]
    if (part.kind === 'line') continue
    if (part.kind === 'lane') {
      let j = i
      let count = 0
      let to = placed[i].to
      while (j < placed.length && (placed[j].part.kind === 'line' || (placed[j].part.kind === 'lane' && (placed[j].part as { dir: string }).dir === part.dir))) {
        if (placed[j].part.kind === 'lane') {
          count++
          to = placed[j].to
        }
        j++
      }
      // A line after the last lane of the run belongs to the next run.
      while (j > i && placed[j - 1].part.kind === 'line') j--
      names.push({ at: x((from + to) / 2), text: `${count} lane${count === 1 ? '' : 's'}`, line: 0 })
      i = j - 1
    } else {
      names.push({ at: x(placed[i].centre), text: partLabel(lanes, i).toLowerCase(), line: 0 })
    }
  }
  // Stagger: a name that would run into the one before it drops to the line below.
  const ends: number[] = []
  for (const name of names) {
    const half = (name.text.length * LABEL_PX) / 2 + 3
    let line = 0
    while (line < 2 && ends[line] !== undefined && name.at - half < ends[line]) line++
    name.line = line
    ends[line] = name.at + half
  }
  const lines = Math.max(1, ...names.map((name) => name.line + 1))
  return (
    <div aria-label={words} className="max-w-full overflow-x-auto" role="img">
      <div className="relative" style={{ width, height: STRIP_HEIGHT + 14 + lines * 13 }}>
        <LanesStrip frame={FRAME} height={STRIP_HEIGHT} kind={kind} lanes={lanes} ppb={ppb} />
        {widths.map((label, i) => (
          <span className="absolute -translate-x-1/2 whitespace-nowrap font-mono text-[11px] leading-none text-ink-500 tabular-nums" key={`w${i}`} style={{ left: label.at, top: STRIP_HEIGHT + 3 }}>
            {label.text}
          </span>
        ))}
        {names.map((label, i) => (
          <span className="absolute -translate-x-1/2 whitespace-nowrap text-[11px] leading-none text-ink-700" key={`n${i}`} style={{ left: label.at, top: STRIP_HEIGHT + 16 + label.line * 13 }}>
            {label.text}
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * The road unrolled, start to end, with each change along its lanes
 * marked where it begins and how far it runs: the editor's ribbon
 * (editor/ChangesRibbon.tsx) read-only, the start a dot, the end a tick,
 * each change a band with its distance in under it. Where it begins, in
 * blocks, is the figure; the strips below say what it comes to.
 */
function RoadRibbon({ lanes, length }: { lanes: RoadLanes; length: number }) {
  const changes = lanes.changes ?? []
  const pad = 10
  const height = 30
  const mid = 11
  const scale = (FRAME - 2 * pad) / Math.max(1, length)
  const x = (s: number) => pad + Math.max(0, Math.min(length, s)) * scale
  const words = `Along the ${blocks(length)}-block road the lanes change ${changes.length === 1 ? 'once' : `${changes.length} times`}: ${changes
    .map((change) => `from ${blocks(change.at)} blocks, over ${blocks(change.over)}`)
    .join('; ')}.`
  return (
    <svg aria-label={words} className="block max-w-full text-ink-700" height={height} role="img" viewBox={`0 0 ${FRAME} ${height}`} width={FRAME}>
      <line stroke="currentColor" strokeOpacity={0.3} strokeWidth={2} x1={pad} x2={FRAME - pad} y1={mid} y2={mid} />
      <circle cx={pad} cy={mid} fill="currentColor" fillOpacity={0.55} r={4} />
      <line stroke="currentColor" strokeOpacity={0.3} strokeWidth={2} x1={FRAME - pad} x2={FRAME - pad} y1={mid - 5} y2={mid + 5} />
      <text className="fill-ink-500 font-mono" fontSize={11} textAnchor="end" x={FRAME - pad} y={height - 2}>
        {blocks(length)}
      </text>
      {changes.map((change, i) => {
        const x0 = x(change.at)
        const x1 = Math.max(x0 + 3, x(change.at + change.over))
        return (
          <g key={i}>
            <rect fill="currentColor" fillOpacity={0.14} height={14} width={x1 - x0} x={x0} y={mid - 7} />
            <line stroke="currentColor" strokeOpacity={0.65} strokeWidth={2} x1={x0} x2={x0} y1={mid - 10} y2={mid + 10} />
            <line stroke="currentColor" strokeOpacity={0.65} strokeWidth={1.5} x1={x1} x2={x1} y1={mid - 7} y2={mid + 7} />
            <text className="fill-ink-700 font-mono" fontSize={11} fontWeight={600} textAnchor="middle" x={x0} y={height - 2}>
              {blocks(change.at)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/**
 * How far a road under construction has come (src/maps/works.ts): the
 * share that's done, large, as the figure a great work is followed by;
 * the course unrolled from end to end with what's done filled in, its ends
 * named by where they lie; and each stretch still open, by its length,
 * pressed to see it on the map. A gap on the picture is pressed the same.
 */
function Progress({ road, built }: { road: MapRoad; built: Stretch[] }) {
  const { look } = useMaps()
  const course = useMemo(() => roadPoints(road), [road])
  const length = roadLength(road)
  const { done, percent } = progressOf(built, length)
  const words = worksWords(road.kind)
  // The gaps to close: where how far it goes isn't decided, the open end is no gap, and nothing is "left".
  const open = gapsOf(openStretches(built, length), length, road.openEnded)
  // Each open stretch's own ground, to fit the map to: in the stretches' order.
  const grounds = useMemo(() => courseWorks(course, built).open.map((piece) => boundsOf(piece)), [course, built])
  const show = (i: number) => {
    const bounds = grounds[i]
    if (bounds) look({ bounds })
  }
  const [from, to] = endsOf(course)
  const height = 28
  const scale = (FRAME - 2 * BAND.pad) / Math.max(1, length)
  return (
    <div className="mt-5 px-4">
      <WorksFigure done={done} kind={road.kind} length={length} openEnded={road.openEnded} percent={percent} />
      {/* Out into the margins by the picture's own, so the band's ends stand over the words under them. */}
      <div className="-mx-3 mt-2">
        <svg
          aria-label={`${road.openEnded ? `${blocksOf(done)} blocks ${words.soFar}, from the ${from.toLowerCase()}, and how far it goes isn’t decided` : `${blocksOf(done)} of ${blocksOf(length)} blocks ${words.done}, ${from.toLowerCase()} to ${to.toLowerCase()}`}${open.length ? `; ${open.length} stretch${open.length === 1 ? '' : 'es'} ${words.open}` : ''}.`}
          className="block w-full text-ink-700"
          role="img"
          viewBox={`0 0 ${FRAME} ${height}`}
        >
          <WorksBands built={built} kind={road.kind} length={length} mid={height / 2} openEnded={road.openEnded} width={FRAME} />
          {/* A gap, pressed, is shown on the map: for a pointer; the lengths below are the buttons. */}
          {open.map(([a, b], i) => (
            <rect className="cursor-pointer" fill="transparent" height={height} key={a} onClick={() => show(i)} width={Math.max(16, (b - a) * scale)} x={BAND.pad + ((a + b) / 2) * scale - Math.max(16, (b - a) * scale) / 2} y={0}>
              <title>{`${blocksOf(b - a)} blocks ${words.open}: show on the map`}</title>
            </rect>
          ))}
        </svg>
      </div>
      <p className="flex justify-between font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">
        <span>{from}</span>
        <span>{road.openEnded ? `${to}, and on` : to}</span>
      </p>
      {open.length ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[14px] text-ink-700">
          <span className="first-letter:uppercase">{words.open}</span>
          {open.map(([a, b], i) => (
            <button
              aria-label={`${blocksOf(b - a)} blocks ${words.open}: show on the map`}
              className="inline-flex min-h-11 items-center border border-dashed border-ink-400 px-2.5 font-mono text-[13px] text-sea-800 tabular-nums transition-colors hover:border-solid hover:border-sea-700 hover:bg-sand-100 focus-visible:outline-saffron-500 lg:min-h-8"
              key={a}
              onClick={() => show(i)}
              type="button"
            >
              {blocksOf(b - a)} blocks
            </button>
          ))}
        </p>
      ) : null}
    </div>
  )
}

/** How wide a waterway is, in a line: its one width, or from its narrowest to its widest. */
function widthWords(widths: WidthSpot[]): string {
  const all = widths.map(([, wide]) => wide)
  const [least, most] = [Math.min(...all), Math.max(...all)]
  return least === most ? `${blocks(most)} blocks` : `${blocks(least)} to ${blocks(most)} blocks`
}

/** What a road with no name is called, by its kind: a waterway is no road. */
const unnamed = (road: MapRoad) => (road.kind === 'canal' ? 'Unnamed waterway' : road.kind === 'rail' ? 'Unnamed railway' : 'Unnamed road')

/** A road's page: its class, length, whose it is, and what it meets. */
export function RoadPanel({ road: served }: { road: MapRoad }) {
  const { data, world } = useMaps()
  // The browser's own copy where it has one, newer than a page cached before the reader's last change.
  const road = data.roads.find((candidate) => candidate.id === served.id) ?? served
  const route = useMemo(() => wayAbroad(road, road.line[0], world), [road, world])
  const national = road.town === null && road.townKey === null
  const length = Math.round(roadLength(road))
  const [start, end] = [road.line[0], road.line[road.line.length - 1]]
  const joined = meets(road, data.roads)
  const changes = road.lanes ? describeChanges(road.lanes) : []
  const corners = road.shape === 'curved' ? road.corners.length : 0
  return (
    <article className="pb-6">
      <PanelHead eyebrow={road.built ? `${ROAD_KINDS[road.kind].label} · under construction` : ROAD_KINDS[road.kind].label} title={road.name ?? unnamed(road)}>
        {/* For those who may: the way in to the course, right under the name. */}
        <RoadActions className="mt-3" road={road} />
      </PanelHead>
      {road.built ? <Progress built={road.built} road={road} /> : null}
      <div className="mt-4 px-4">
        <Facts
          items={[
            { label: 'Length', value: `${length.toLocaleString('en-GB')} blocks${road.openEnded ? ' drawn so far' : ''}` },
            ...(road.widths ? [{ label: 'Width', value: widthWords(road.widths) }] : []),
            {
              label: 'Course',
              value: `${road.shape === 'curved' ? 'Curved' : 'Straight'} · ${road.line.length} point${road.line.length === 1 ? '' : 's'}${corners ? ` · ${corners} sharp corner${corners === 1 ? '' : 's'}` : ''}`,
            },
            {
              label: 'Belongs to',
              value: <TownOf entry={road} none={<AzaniaLink swatch={false} />} />,
              hint: !national ? undefined : `A national ${road.kind === 'canal' ? 'waterway' : road.kind === 'rail' ? 'railway' : 'road'} runs between towns, drawn by those who may draw anywhere.`,
            },
            {
              label: 'Runs',
              value: (
                <span className="font-mono text-[13px] tabular-nums">
                  {start[0]}, {start[1]} → {end[0]}, {end[1]}
                </span>
              ),
            },
            ...(joined.length ? [{ label: 'Meets', value: joined.join(', ') }] : []),
          ]}
        />
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          <Look
            className="text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900"
            target={{ centre: start, zoom: 1, minZoom: true }}
          >
            Go to the start
          </Look>
          <Look
            className="text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900"
            target={{ centre: end, zoom: 1, minZoom: true }}
          >
            Go to the end
          </Look>
        </div>
      </div>
      {/* The cross-section as built, drawn to scale and labelled on the drawing; where it changes along the road, the ribbon says where and each strip what it comes to. */}
      {road.lanes ? (
        <PanelSection
          action={<span className="shrink-0 font-mono text-[13px] font-semibold text-ink-900 tabular-nums">{blocks(lanesWidth(road.lanes))} <span className="font-normal text-ink-500">blocks across</span></span>}
          hint="The road as built, looking along it as drawn: each part as wide as it is, the arrows the way traffic runs, the dotted line where it was drawn."
          title="Lanes"
        >
          <div className="space-y-4">
            {changes.length ? <RoadRibbon lanes={road.lanes} length={length} /> : null}
            {/* Each strip under its own line, the same distance from it: "At the start" here as "From N blocks" below. */}
            <div>
              {changes.length ? <p className="font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">At the start</p> : null}
              <div className={changes.length ? 'mt-1.5' : undefined}>
                <LanesFigure kind={road.kind} lanes={road.lanes} words={`${describeLanes(road.lanes)} · ${blocks(lanesWidth(road.lanes))} blocks across${changes.length ? ' at the start' : ''}`} />
              </div>
            </div>
            {changes.map((change, i) => {
              const after = profileOf(road.lanes!, i + 1)
              return (
                <div key={i}>
                  <p className="flex items-baseline justify-between gap-3 font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">
                    <span>
                      From <span className="font-mono text-[12px] font-semibold tabular-nums text-ink-900">{blocks(change.at)}</span> blocks, over{' '}
                      <span className="font-mono text-[12px] font-semibold tabular-nums text-ink-900">{blocks(change.over)}</span>
                    </span>
                    <span className="font-mono text-[12px] font-semibold normal-case tracking-normal text-ink-900 tabular-nums">
                      {blocks(lanesWidth(after))} <span className="font-normal text-ink-500">across</span>
                    </span>
                  </p>
                  <div className="mt-1.5">
                    <LanesFigure kind={road.kind} lanes={after} words={`${blocks(change.at)} blocks in, over ${blocks(change.over)}: ${change.words} · ${blocks(lanesWidth(after))} blocks across`} />
                  </div>
                </div>
              )
            })}
          </div>
        </PanelSection>
      ) : null}
      <PanelSection title="Start">
        <Survey point={start} route={route} />
      </PanelSection>
      <AddedBy className="mt-6 px-4" entry={road} />
    </article>
  )
}
