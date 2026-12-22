'use client'

import { useEffect, useRef } from 'react'

import type { Point } from '@/maps/geo'

import { useLatest } from '../hooks'
import { useLeaflet } from '../leaflet/canvas'
import { latLngIn } from '../leaflet/copies'
import { useBeside } from './beside'
import { EDGE_WORDS, type EdgeOf } from './edge'

/** A tool stopped at the world's edge: where, in which copy of the world, and what it was drawing. */
export type EdgeStop = { at: Point; world: number; what: EdgeOf }

/** How long the note stands, in ms: time to read a line twice. */
const STANDS_MS = 6000

/**
 * The note beside a click or a drag the tools couldn't follow over the
 * world's edge (./edge.ts), saying why. It takes no press of its own, so
 * the next click goes to the map under it, and it goes by itself. Its
 * place in the page stands as long as a tool is open, so a screen reader
 * hears the words arrive.
 */
export function EdgeNote({ stop, onDone }: { stop: EdgeStop | null; onDone: () => void }) {
  const { map } = useLeaflet()
  const ref = useRef<HTMLParagraphElement>(null)
  const done = useLatest(onDone)
  useBeside(ref, () => stop && latLngIn(map, stop.at, stop.world), true)
  useEffect(() => {
    if (!stop) return
    const timer = window.setTimeout(() => done.current(), STANDS_MS)
    return () => window.clearTimeout(timer)
  }, [stop, done])
  // The tool put away, the note is over too, and isn't there when the next is taken up.
  useEffect(() => () => done.current(), [done])
  return (
    <div role="status">
      {stop ? (
        <p
          className="az-chip pointer-events-none absolute left-0 top-0 z-[500] w-56 border border-sand-300 bg-sand-50 px-3 py-2 text-[13px] leading-snug text-sea-900 shadow-[0_2px_8px_rgba(22,25,31,0.18)]"
          data-side="right"
          ref={ref}
        >
          {EDGE_WORDS[stop.what]}
        </p>
      ) : null}
    </div>
  )
}
