'use client'

import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'

import { dateShort, dateWords, isMonday, mostIn, sessionHoursUtc, WEEKDAYS_SHORT, weekHourOf, type Values } from './figures'
import { hourWords } from './words'

/**
 * GovSec's charts, by hand: cells by strength, bars, and `Plot`, which any
 * of them is explored with. A chart is a few paths however many figures it
 * has, since the page is drawn on the server for each reader.
 *
 * Strength of colour is never the only word: whatever a point is, the line
 * under the chart says it in figures, as does the slider that stands behind
 * every chart for the keyboard and a screen reader. A point nobody read is
 * struck through, never empty.
 */

const STEPS = [0.1, 0.25, 0.5, 0.75]
/** Which of five strengths a figure is, of the most there is. */
const strengthOf = (value: number, top: number) => 1 + STEPS.filter((step) => value / top >= step).length

/** Figures as cells, `cols` to a row. */
export function Cells({ values, cols, top, className }: { values: Values; cols: number; top: number; className?: string }) {
  const rows = Math.ceil(values.length / cols)
  const paths = ['', '', '', '', '', '']
  let unread = ''
  values.forEach((value, at) => {
    const [x, y] = [at % cols, Math.floor(at / cols)]
    if (value === null) unread += `M${x + 0.15} ${y + 0.85}L${x + 0.8} ${y + 0.15}`
    else paths[value > 0 ? strengthOf(value, top) : 0] += `M${x + 0.05} ${y + 0.06}h.88v.88h-.88z`
  })
  return (
    <svg aria-hidden="true" className={cn('gs-cells', className)} preserveAspectRatio="none" viewBox={`0 0 ${cols} ${rows}`}>
      {paths.map((path, step) => (path ? <path className={`gs-s${step}`} d={path} key={step} /> : null))}
      {unread ? <path className="gs-unread" d={unread} /> : null}
    </svg>
  )
}

/** Figures as bars from the ground up. */
export function Bars({ values, top, className }: { values: Values; top: number; className?: string }) {
  let [bars, panes, unread] = ['', '', '']
  values.forEach((value, x) => {
    if (value === null) unread += `M${x + 0.15} .98L${x + 0.8} .75`
    else {
      panes += `M${x + 0.05} 0h.88v1h-.88z`
      const height = value ? Math.max(0.05, Math.min(1, value / top)) : 0
      if (height) bars += `M${x + 0.05} 1v${-height.toFixed(3)}h.88v${height.toFixed(3)}z`
    }
  })
  return (
    <svg aria-hidden="true" className={cn('gs-cells', className)} preserveAspectRatio="none" viewBox={`0 0 ${values.length} 1`}>
      <path className="gs-s0" d={panes} />
      <path className="gs-s5" d={bars} />
      {unread ? <path className="gs-unread" d={unread} /> : null}
    </svg>
  )
}

/** One point chosen by pressing it, and another looked at in passing. */
export function usePoint(first: number | null = null) {
  const [chosen, setChosen] = useState<number | null>(first)
  const [over, setOver] = useState<number | null>(null)
  return { chosen, over, at: over ?? chosen, setChosen: (at: number | null) => setChosen(at), setOver }
}
export type Point = ReturnType<typeof usePoint>

/**
 * A chart to explore, `cols` by `rows`: passing over a point looks at it,
 * pressing it keeps it, and pressing it again lets it go. By keyboard it's
 * a slider: the arrows go from point to point (up and down by a row),
 * Escape lets go. `quiet` leaves the slider out, for one chart of several
 * that share a point.
 */
export function Plot({ cols, rows = 1, point, label, say, start = 0, quiet, className, children }: {
  cols: number
  rows?: number
  point: Point
  label: string
  say: (at: number) => string
  /** Where the slider stands until something is chosen. */
  start?: number
  quiet?: boolean
  className?: string
  children: ReactNode
}) {
  const { chosen, over, setChosen, setOver } = point
  const count = cols * rows
  const find = (event: PointerEvent | React.MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    const along = (from: number, size: number, of: number) => Math.max(0, Math.min(of - 1, Math.floor((from / size) * of)))
    return along(event.clientY - box.top, box.height, rows) * cols + along(event.clientX - box.left, box.width, cols)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const step = rows > 1 ? { ArrowUp: -cols, ArrowDown: cols }[event.key] : undefined
    if (event.key === 'Escape' && chosen !== null) setChosen(null)
    else if (step) {
      const to = (chosen ?? start) + step
      if (to >= 0 && to < count) setChosen(to)
    } else return
    event.preventDefault()
  }
  const ring = (at: number | null, kind: string) =>
    at === null ? null : (
      <span
        aria-hidden="true"
        className="gs-ring"
        data-kind={kind}
        style={{ left: `${((at % cols) / cols) * 100}%`, top: `${(Math.floor(at / cols) / rows) * 100}%`, width: `${100 / cols}%`, height: `${100 / rows}%` }}
      />
    )
  return (
    <div
      className={cn('gs-plot', className)}
      onClick={(event) => {
        const at = find(event)
        setChosen(at === chosen ? null : at)
        setOver(null)
      }}
      onPointerLeave={() => setOver(null)}
      onPointerMove={(event) => {
        if (event.pointerType !== 'touch') setOver(find(event))
      }}
    >
      {children}
      {ring(chosen, 'chosen')}
      {over === chosen ? null : ring(over, 'over')}
      {quiet ? null : (
        <input
          aria-label={label}
          aria-valuetext={chosen === null ? 'None chosen' : say(chosen)}
          max={count - 1}
          min={0}
          onChange={(event) => setChosen(Number(event.target.value))}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={onKeyDown}
          type="range"
          value={chosen ?? start}
        />
      )}
    </div>
  )
}

/** What's under a chart: the point looked at or chosen, else what the chart is. */
export function Reading({ point, say, onClear, children }: { point: Point; say: (at: number) => ReactNode; onClear?: string; children: ReactNode }) {
  return (
    <p className="gs-reading">
      {point.at === null ? (
        children
      ) : (
        <>
          <span className="text-ink-900">{say(point.at)}</span>
          {onClear && point.chosen !== null && point.over === null ? (
            <button className="gs-clear" onClick={() => point.setChosen(null)} type="button">
              {onClear}
            </button>
          ) : null}
        </>
      )}
    </p>
  )
}

/** The hours along the top of a chart, and where a battle session starts. */
export function HourAxis({ now }: { now: number }) {
  const starts = sessionHoursUtc(now)
  return (
    <div aria-hidden="true" className="gs-axis" style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}>
      {Array.from({ length: 24 }, (_, hour) => (
        <span key={hour}>
          {hour % 6 ? null : hourWords(hour)}
          {starts.includes(hour) ? <i /> : null}
        </span>
      ))}
    </div>
  )
}

/** The dates under a run of days: some of its Mondays. */
export function DayAxis({ days }: { days: string[] }) {
  const mondays = days.flatMap((day, at) => (isMonday(day) && at < days.length - 3 ? [at] : []))
  const every = Math.ceil(mondays.length / 4)
  return (
    <div aria-hidden="true" className="gs-axis" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
      {days.map((day, at) => (
        <span key={day}>{mondays.indexOf(at) % every === 0 ? dateShort(day) : null}</span>
      ))}
    </div>
  )
}

/** What the strengths mean, from none to the most. */
export function Scale({ top, words }: { top: number; words: (value: number) => string }) {
  return (
    <span className="gs-scale">
      none
      {[0, 1, 2, 3, 4, 5].map((step) => (
        <i className={`gs-s${step}`} key={step} />
      ))}
      {words(top)}
    </span>
  )
}

export const SessionKey = () => (
  <span className="whitespace-nowrap">
    <i className="gs-session-key" /> a battle session starts
  </span>
)

/** A week, a day to a row and an hour to a column. */
export function WeekChart({ values, top, now, point, label, say }: { values: Values; top: number; now: number; point: Point; label: string; say: (at: number) => string }) {
  const best = mostIn(values)
  return (
    <div className="gs-week-chart">
      <HourAxis now={now} />
      <div aria-hidden="true" className="gs-week-days">
        {WEEKDAYS_SHORT.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <Plot cols={24} label={label} point={point} rows={7} say={say} start={weekHourOf(now)}>
        <Cells className="gs-week-cells" cols={24} top={top} values={values} />
      </Plot>
      <p className="sr-only">
        {best ? `The most is ${say(values.indexOf(best))}.` : 'Nobody at any hour.'}
      </p>
    </div>
  )
}

/** A run of days as bars. */
export function DaysChart({ values, days, top, point, label, say, height = '4rem' }: { values: Values; days: string[]; top: number; point: Point; label: string; say: (at: number) => string; height?: string }) {
  const best = mostIn(values)
  return (
    <div>
      <Plot cols={days.length} label={label} point={point} say={say} start={days.length - 1}>
        <div style={{ height }}>
          <Bars top={top} values={values} />
        </div>
      </Plot>
      <DayAxis days={days} />
      <p className="sr-only">{best ? `The most was on ${dateWords(days[values.indexOf(best)])}: ${say(values.indexOf(best))}.` : 'Nothing on any day.'}</p>
    </div>
  )
}
