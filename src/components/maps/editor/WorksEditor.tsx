'use client'

import { useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react'

import { boundsOf, type Point } from '@/maps/geo'
import { GROUND } from '@/maps/palette'
import type { RoadKind } from '@/maps/registry'
import { courseWorks, LEAST_STRETCH, openStretches, progressOf, tidyStretches, withBuilt, withOpened, type Stretch } from '@/maps/works'

import { useMaps } from '../context'
import { Notice, TextButton } from '../ui/chrome'
import { Icon } from '../ui/icons'
import { BAND, blocksOf, endsOf, WorksBands, WorksFigure, worksWords } from '../ui/Works'
import { withEndMoved } from './road'

/**
 * What's done of a road under construction, in its editor (src/maps/works.ts):
 * how far it is, the road unrolled as a ribbon to fill in, and each stretch
 * still open with a press that closes it. The ribbon is the picture the
 * road's page shows (ui/Works.tsx) with a grip on each end of each stretch
 * that's done: dragged, the end follows, which is the everyday act, "it has
 * reached here now". A drag across an open part fills it from where it
 * began, so work begun from a new end is one drag too; a drag across a
 * done part opens it again. From the keyboard each grip is a slider: the
 * arrows a block at a time, ten with shift, a hundred with Page Up and
 * Down; Home and End run it to the next stretch or the road's end; Delete
 * opens its stretch again. The map carries the same grips across the road
 * (./Tools.tsx → WorksMarks).
 */

/** Each gesture on the ribbon is numbered, so the shell undoes a drag as one step; counted apart from the map's presses and the lanes' ribbon. */
let gestures = 2_000_000

const HEIGHT = 44
/** A grip takes this much of the ribbon either side of its end, in px: room for a finger. */
const GRIP = 14
/** How far over or under the band's middle a grip's knob sits, in px. */
const KNOB = 14

type Drag =
  | { kind: 'grip'; from: Stretch[]; index: number; side: 0 | 1; gesture: number }
  /** A drag across the ribbon from `at`: filling what's open, or opening what's done, as the spot it began on was. */
  | { kind: 'paint'; from: Stretch[]; at: number; fill: boolean; startX: number; moved: boolean; gesture: number }

export function WorksRibbon({
  built,
  length,
  width,
  kind,
  openEnded,
  onChange,
}: {
  built: Stretch[]
  openEnded?: boolean
  /** The road's length along its course, in blocks. */
  length: number
  /** The room the ribbon has, in px. */
  width: number
  kind: RoadKind
  onChange: (built: Stretch[], gesture?: number) => void
}) {
  const drag = useRef<Drag | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  /** The grip the keys last moved, by where it is now: found again once the stretches are drawn anew, joined or not. */
  const held = useRef<{ at: number; side: 0 | 1 } | null>(null)
  const words = worksWords(kind)
  const stretches = tidyStretches(built, length)
  const scale = (width - 2 * BAND.pad) / Math.max(1, length)
  const x = (s: number) => BAND.pad + Math.max(0, Math.min(length, s)) * scale
  const mid = HEIGHT / 2
  const along = (event: PointerEvent<SVGElement>) => {
    const box = svg.current!.getBoundingClientRect()
    // The ribbon may be drawn narrower than its frame (a phone): by what's on the page.
    const px = ((event.clientX - box.left) * width) / Math.max(1, box.width)
    return Math.max(0, Math.min(length, Math.round((px - BAND.pad) / scale)))
  }

  useEffect(() => {
    const wanted = held.current
    if (!wanted) return
    held.current = null
    const grips = [...(svg.current?.querySelectorAll<SVGElement>('[data-grip]') ?? [])]
    const near = (grip: SVGElement) => Math.abs(Number(grip.dataset.at) - wanted.at) + (Number(grip.dataset.grip) === wanted.side ? 0 : 0.25)
    grips.sort((a, b) => near(a) - near(b))[0]?.focus()
  })

  const gripDown = (event: PointerEvent<SVGElement>, index: number, side: 0 | 1) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    event.currentTarget.focus()
    drag.current = { kind: 'grip', from: stretches, index, side, gesture: ++gestures }
  }
  const paintDown = (event: PointerEvent<SVGElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const at = along(event)
    const fill = !stretches.some(([from, to]) => at >= from && at <= to)
    drag.current = { kind: 'paint', from: stretches, at, fill, startX: event.clientX, moved: false, gesture: ++gestures }
  }
  const move = (event: PointerEvent<SVGElement>) => {
    const d = drag.current
    if (!d) return
    const s = along(event)
    if (d.kind === 'grip') return onChange(withEndMoved(d.from, d.index, d.side, s, length), d.gesture)
    // A finger's wobble is no drag.
    if (!d.moved && Math.abs(event.clientX - d.startX) < 4) return
    d.moved = true
    onChange(d.fill ? withBuilt(d.from, d.at, s, length) : withOpened(d.from, d.at, s, length), d.gesture)
  }
  const up = () => {
    drag.current = null
  }
  const keys = (event: KeyboardEvent<SVGElement>, index: number, side: 0 | 1) => {
    const [from, to] = stretches[index]
    const at = side === 0 ? from : to
    const step = event.shiftKey ? 10 : 1
    // The next thing along each way: the neighbouring stretch's near end, else the road's.
    const before = side === 0 ? (stretches[index - 1]?.[1] ?? 0) : from + LEAST_STRETCH
    const after = side === 1 ? (stretches[index + 1]?.[0] ?? length) : to - LEAST_STRETCH
    let next: number
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        next = at - step
        break
      case 'ArrowRight':
      case 'ArrowUp':
        next = at + step
        break
      case 'PageDown':
        next = at - 100
        break
      case 'PageUp':
        next = at + 100
        break
      case 'Home':
        next = before
        break
      case 'End':
        next = after
        break
      case 'Delete':
      case 'Backspace':
        event.preventDefault()
        held.current = { at, side }
        return onChange(withOpened(stretches, from, to, length))
      default:
        return
    }
    event.preventDefault()
    next = Math.max(0, Math.min(length, Math.round(next)))
    held.current = { at: side === 0 ? Math.min(next, to - LEAST_STRETCH) : Math.max(next, from + LEAST_STRETCH), side }
    onChange(withEndMoved(stretches, index, side, next, length))
  }

  // Each done stretch's two ends, in one list.
  const ends = stretches.flatMap(([from, to], index) => [{ index, side: 0 as const, from, to }, { index, side: 1 as const, from, to }])
  return (
    <svg
      aria-label={`The ${words.water ? 'river' : 'road'} from end to end: ${words.mark}`}
      className="block w-full select-none text-ink-700"
      ref={svg}
      role="group"
      style={{ touchAction: 'none' }}
      viewBox={`0 0 ${width} ${HEIGHT}`}
    >
      <WorksBands built={stretches} kind={kind} length={length} mid={mid} openEnded={openEnded} width={width} />
      {/* The ribbon itself: dragged across, it fills what's open or opens what's done. */}
      <rect
        className="cursor-crosshair"
        fill="transparent"
        height={HEIGHT}
        onPointerCancel={up}
        onPointerDown={paintDown}
        onPointerMove={move}
        onPointerUp={up}
        width={width}
        x={0}
        y={0}
      />
      {ends.map(({ index, side, from, to }) => {
          const at = side === 0 ? from : to
          // Two grips close together share the room between them, so each can still be taken; and a stretch's start
          // has its knob over the band, its end under it, so those either side of a short gap or stretch stay apart.
          const room = Math.min(GRIP, Math.max(4, (x(to) - x(from)) / 2))
          const knob = side === 0 ? mid - KNOB : mid + KNOB
          return (
            <g
              aria-label={side === 0 ? `Where ${words.it} begins` : `Where ${words.it} ends`}
              aria-orientation="horizontal"
              aria-valuemax={Math.round(length)}
              aria-valuemin={0}
              aria-valuenow={Math.round(at)}
              aria-valuetext={`${blocksOf(at)} blocks along, of ${blocksOf(length)}`}
              className="az-works-grip cursor-ew-resize focus:outline-none"
              data-at={at}
              data-grip={side}
              key={`${index}-${side}`}
              onKeyDown={(event) => keys(event, index, side)}
              onPointerCancel={up}
              onPointerDown={(event) => gripDown(event, index, side)}
              onPointerMove={move}
              onPointerUp={up}
              role="slider"
              tabIndex={0}
            >
              <rect fill="transparent" height={HEIGHT / 2 + 4} width={GRIP + room} x={side === 0 ? x(at) - GRIP : x(at) - room} y={side === 0 ? 0 : HEIGHT / 2 - 4} />
              <line stroke={GROUND.saffronDeep} strokeLinecap="round" strokeWidth={2} x1={x(at)} x2={x(at)} y1={Math.min(knob, mid + BAND.height / 2)} y2={Math.max(knob, mid - BAND.height / 2)} />
              <circle className="az-works-knob" cx={x(at)} cy={knob} fill={GROUND.whitewash} r={5} stroke={GROUND.saffronDeep} strokeWidth={2} />
            </g>
          )
        })}
    </svg>
  )
}

/** The frame the ribbon is drawn in, in px: the editor's panel less its padding, as the lanes' figures have it. */
const FRAME = 320

/**
 * The works of a road under construction, in the panel: the share that's
 * done, the ribbon, each open stretch with a press to see it and one to
 * close it, and, once nothing is open, that saving finishes the road.
 */
export function WorksEditor({
  built,
  course,
  length,
  kind,
  openEnded,
  onOpenEnded,
  onChange,
}: {
  built: Stretch[]
  /** The course as drawn (src/maps/data.ts → roadPoints). */
  course: Point[]
  /** Its length along the course, in blocks. */
  length: number
  kind: RoadKind
  /** How far it goes isn't decided: no share, nothing left, and closing every gap doesn't finish it. */
  openEnded: boolean
  onOpenEnded: (openEnded: boolean) => void
  onChange: (built: Stretch[], gesture?: number) => void
}) {
  const { look } = useMaps()
  const pieces = useMemo(() => courseWorks(course, built), [course, built])
  const words = worksWords(kind)
  const { done, percent } = progressOf(built, length)
  const open = openStretches(built, length)
  const [from, to] = endsOf(course)
  const what = words.water ? 'river' : 'road'
  return (
    <section aria-label="What’s done">
      <WorksFigure done={done} kind={kind} length={length} openEnded={openEnded} percent={percent} size="text-[2.25rem]" />
      {/* Out into the margins by the picture's own, so the band's ends stand over the words under them. */}
      <div className="-mx-3 mt-1">
        <WorksRibbon built={built} kind={kind} length={length} onChange={onChange} openEnded={openEnded} width={FRAME} />
      </div>
      <p className="mt-0.5 flex justify-between font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">
        <span>{from}</span>
        <span>{openEnded ? `${to}, and on` : to}</span>
      </p>
      {open.length ? (
        <>
          {/* How, said once: while nothing's marked yet, in full; after, the grips say it themselves. */}
          <p className="mt-3 text-[14px] leading-snug text-ink-700">
            {built.length
              ? `Drag an end along the ${what} as it grows, on the map or here.`
              : `Drag along the ${what} on the map, or along the bar here, to mark ${words.mark}.`}
          </p>
          <ul className="mt-3 divide-y divide-sand-300/70 border-y border-sand-300/70">
            {open.map(([a, b], i) => (
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5" key={a}>
                <span className="mr-auto text-[14px] text-ink-900">
                  <span className="font-mono text-[13px] font-semibold tabular-nums">{blocksOf(b - a)}</span> blocks {words.open}
                </span>
                <TextButton
                  aria-label={`Show the ${blocksOf(b - a)} blocks ${words.open} on the map`}
                  className="min-h-11 px-2.5 py-1.5 lg:min-h-8"
                  onClick={() => {
                    const bounds = boundsOf(pieces.open[i] ?? [])
                    if (bounds) look({ bounds })
                  }}
                >
                  <Icon className="h-3.5 w-3.5" name="crosshair" /> Show
                </TextButton>
                <TextButton
                  aria-label={`${words.close}: the ${blocksOf(b - a)} blocks ${words.open}`}
                  className="min-h-11 px-2.5 py-1.5 lg:min-h-8"
                  onClick={() => onChange(withBuilt(built, a, b, length))}
                >
                  <Icon className="h-3.5 w-3.5" name="check" /> {words.close}
                </TextButton>
              </li>
            ))}
          </ul>
        </>
      ) : openEnded ? null : (
        <Notice className="mt-3" tone="success">
          {words.all} Save, and the {what} is finished.
        </Notice>
      )}
      {/* One whose end nobody has decided on: said with one tick, and then it's told by what's there, not by a share. */}
      <label className="mt-3 flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-[14px] text-ink-900 lg:min-h-9">
        <input checked={openEnded} className="h-4 w-4 accent-sea-800" onChange={(event) => onOpenEnded(event.target.checked)} type="checkbox" />
        How far it will go isn’t decided
      </label>
    </section>
  )
}
