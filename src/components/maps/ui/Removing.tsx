'use client'

import { useEffect, useRef, useState } from 'react'

import { cn } from '@/blocks/components/shared'
import type { MapEvent, MapPlace, MapRoad } from '@/maps/data'
import { TRASH_DAYS } from '@/maps/standing'

import { messageOf } from '../api'
import type { Feature, FeatureKind } from '../changes'
import { Notice, TextButton } from './chrome'
import { Icon } from './icons'

/** What something on the map is called in a sentence: its name, or what it is. */
export const calledIt = (kind: FeatureKind, item: Feature): string =>
  kind === 'event' ? (item as MapEvent).title : kind === 'place' ? (item as MapPlace).name : ((item as MapRoad).name ?? 'That road')

/** How long the way back stays on offer, unless the reader is at it. */
const OFFER_MS = 30_000

/**
 * The way to take something off the map: one press asks, a second does it,
 * right where the first was, with no box over the page. Since it can be put
 * back (RemovedNote), the question is a light one. A refusal is shown here,
 * in the server's words.
 */
export function RemoveButton({ name, onRemove, className }: { name: string; onRemove: () => Promise<void>; className?: string }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const keep = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const asked = useRef(false)
  // The keyboard goes with the question, and back to the button when it's kept.
  useEffect(() => {
    if (asking) keep.current?.focus()
    else if (asked.current) opener.current?.focus()
    asked.current = asking
  }, [asking])
  const remove = () => {
    setBusy(true)
    setError(null)
    onRemove().catch((caught: unknown) => {
      setError(messageOf(caught))
      setBusy(false)
      setAsking(false)
    })
  }
  return (
    <>
      {asking ? (
        <div className="w-full border border-sand-300 bg-sand-100/70 px-3 py-2.5" role="group">
          <p className="text-[15px] leading-snug text-ink-900">
            Take <strong className="font-semibold">{name}</strong> off the map? You can bring it back.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <TextButton className="min-h-11 sm:min-h-10" disabled={busy} onClick={remove} tone="danger">
              <Icon className="h-3.5 w-3.5" name="trash" /> {busy ? 'Taking it off…' : 'Take it off'}
            </TextButton>
            <TextButton className="min-h-11 sm:min-h-10" disabled={busy} onClick={() => setAsking(false)} ref={keep}>
              Keep it
            </TextButton>
          </div>
        </div>
      ) : (
        <TextButton className={cn('min-h-11 sm:min-h-10', className)} onClick={() => setAsking(true)} ref={opener} tone="danger">
          <Icon className="h-3.5 w-3.5" name="trash" /> Remove
        </TextButton>
      )}
      {error ? (
        <Notice className="w-full" tone="warning">
          {error}
        </Notice>
      ) : null}
    </>
  )
}

/**
 * Said at the foot of the map once something is taken off it, with the way
 * back: over the sheet on a phone, where the thumb is. It goes by itself
 * after a while, but never while the reader's pointer or keyboard is on it.
 */
export function RemovedNote({ item: removed, onUndo, onClose }: { item: { kind: FeatureKind; item: Feature } | null; onUndo: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const undo = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!removed) return
    // What was pressed went with the page it was on: the keyboard comes here.
    undo.current?.focus({ preventScroll: true })
    let handle = 0
    const wait = () => {
      handle = window.setTimeout(() => {
        if (box.current?.matches(':hover') || box.current?.querySelector(':focus-visible')) wait()
        else onClose()
      }, OFFER_MS)
    }
    wait()
    return () => window.clearTimeout(handle)
  }, [removed, onClose])
  const back = () => {
    setBusy(true)
    setError(null)
    onUndo().catch((caught: unknown) => {
      setError(messageOf(caught))
      setBusy(false)
    })
  }
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-50 flex justify-center" role="status">
      {removed ? (
        <div
          className="az-arrive pointer-events-auto w-full max-w-md border border-l-4 border-sand-300 border-l-saffron-500 bg-sand-50 py-1.5 pl-3 pr-1 text-ink-900 shadow-[0_8px_24px_rgba(22,25,31,0.3)]"
          ref={box}
        >
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 text-[15px] leading-snug">
              <span className="line-clamp-2 font-semibold">{calledIt(removed.kind, removed.item)} is off the map.</span>
              <span className="block text-[13px] text-ink-500">It’s kept for at least {TRASH_DAYS} days.</span>
            </p>
            <button
              className="inline-flex h-11 shrink-0 items-center gap-1.5 px-3 text-[15px] font-semibold text-sea-800 underline decoration-dotted underline-offset-4 hover:bg-sand-100 focus-visible:outline-saffron-500 disabled:opacity-60"
              disabled={busy}
              onClick={back}
              ref={undo}
              type="button"
            >
              <Icon className="h-4 w-4" name="undo" /> {busy ? 'Bringing it back…' : 'Undo'}
            </button>
            <button
              aria-label="Close"
              className="inline-flex h-11 w-9 shrink-0 items-center justify-center text-ink-500 hover:text-ink-900 focus-visible:outline-saffron-500"
              onClick={onClose}
              type="button"
            >
              <Icon className="h-4 w-4" name="close" />
            </button>
          </div>
          {error ? <p className="border-t border-sand-300 py-1.5 pr-2 text-[14px] text-coral-700">{error}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
