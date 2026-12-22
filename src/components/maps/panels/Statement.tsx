'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'

import { cn } from '@/blocks/components/shared'
import { formatDate } from '@/components/site/format'
import type { Relation } from '@/maps/data'

import { api, messageOf } from '../api'
import { FIELD, LABEL, TextButton } from '../ui/chrome'
import { Icon } from '../ui/icons'

/**
 * The Government's word on a stance: the Gazette article a diplomat put to
 * it (src/maps/statements.ts), linked wherever the stance is told in full,
 * and chosen in the stance's form.
 */

/** What the form holds of a statement: enough to name it and save it. */
export type Picked = { id: number; title: string; date: string | null }

/** The statement as a line under its stance: what it is, its headline, its day. */
export function StatementLink({ statement, className }: { statement: NonNullable<Relation['statement']>; className?: string }) {
  const date = formatDate(statement.date)
  return (
    <Link
      className={cn('group flex items-start gap-2 text-[14px] leading-snug focus-visible:outline-saffron-500', className)}
      href={statement.href}
    >
      <Icon className="mt-[3px] h-3.5 w-3.5 shrink-0 text-ink-500" name="article" />
      <span className="min-w-0">
        <span className="block text-[13px] text-ink-500">Official statement{date ? ` · ${date}` : ''}</span>
        <span className="font-semibold text-sea-700 underline decoration-dotted underline-offset-2 group-hover:text-sea-900">{statement.title}</span>
      </span>
    </Link>
  )
}

/** How long typing rests before the Gazette is searched: a request a pause, not one a letter. */
const PAUSE_MS = 350

/**
 * The statement chosen, in the stance's form: the one attached, to change
 * or take off; or the Gazette's latest to pick from, found by a word of
 * the headline. Nothing is asked of the Registry until it's opened.
 */
export function StatementPicker({ value, onChange, disabled }: { value: Picked | null; onChange: (next: Picked | null) => void; disabled?: boolean }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [words, setWords] = useState('')
  const [found, setFound] = useState<{ docs: Awaited<ReturnType<typeof api.officialStatements>> } | { problem: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    let cancelled = false
    const handle = window.setTimeout(
      () =>
        api.officialStatements(words).then(
          (docs) => !cancelled && setFound({ docs }),
          (error: unknown) => !cancelled && setFound({ problem: messageOf(error) }),
        ),
      words ? PAUSE_MS : 0,
    )
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [open, words, attempt])

  const close = () => {
    setOpen(false)
    setWords('')
    // Back where the reader was, now the list is gone.
    window.requestAnimationFrame(() => button.current?.focus())
  }

  return (
    <div className="mt-3">
      <p className={LABEL} id={`${id}-label`}>
        Official statement
        <span className="ms-1.5 font-normal normal-case tracking-normal text-ink-400">from the Gazette</span>
      </p>
      {value ? (
        <p className="mt-1.5 flex items-start gap-2 border border-sand-300 bg-sand-50 px-2.5 py-2 text-[14px] leading-snug">
          <Icon className="mt-[3px] h-3.5 w-3.5 shrink-0 text-ink-500" name="article" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink-900">{value.title}</span>
            {value.date ? <span className="block text-[13px] text-ink-500">{formatDate(value.date)}</span> : null}
          </span>
        </p>
      ) : null}
      {open ? (
        <div
          className="mt-1.5 border border-sand-300 bg-sand-50 p-2"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            // The list's own step back, not the map's.
            event.preventDefault()
            event.stopPropagation()
            close()
          }}
        >
          <label className="relative block">
            <span className="sr-only">Find a headline in the Gazette</span>
            <Icon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" name="search" />
            <input
              autoFocus
              className={cn(FIELD, 'py-1.5 pl-8 text-[14px]')}
              onChange={(event) => setWords(event.target.value)}
              onKeyDown={(event) => {
                // Enter looks; it doesn't save the stance around it.
                if (event.key === 'Enter') event.preventDefault()
              }}
              placeholder="Find a headline"
              type="search"
              value={words}
            />
          </label>
          <div aria-live="polite" className="mt-1.5 max-h-56 overflow-y-auto">
            {found === null ? (
              <p className="px-1 py-1.5 text-[13px] text-ink-500">Fetching the Gazette…</p>
            ) : 'problem' in found ? (
              <p className="flex items-center gap-2 px-1 py-1.5 text-[13px] text-ink-700">
                <span className="min-w-0 flex-1">{found.problem}</span>
                <TextButton className="shrink-0 px-2 py-1" onClick={() => setAttempt((count) => count + 1)}>
                  Try again
                </TextButton>
              </p>
            ) : found.docs.length === 0 ? (
              <p className="px-1 py-1.5 text-[13px] text-ink-500">
                {words.trim() ? 'No headline in the Gazette has that in it.' : 'The Gazette has published nothing yet.'}
              </p>
            ) : (
              <ul aria-labelledby={`${id}-label`} className="divide-y divide-sand-300/60">
                {found.docs.map((doc) => (
                  <li key={doc.id}>
                    <button
                      aria-pressed={value?.id === doc.id}
                      className={cn(
                        'block w-full px-1.5 py-1.5 text-left text-[14px] leading-snug hover:bg-sand-100 focus-visible:outline-saffron-500',
                        value?.id === doc.id && 'bg-sea-100/60',
                      )}
                      onClick={() => {
                        onChange({ id: doc.id, title: doc.title, date: doc.publishedAt })
                        close()
                      }}
                      type="button"
                    >
                      <span className="block font-semibold text-ink-900">{doc.title}</span>
                      {doc.publishedAt ? <span className="block text-[13px] text-ink-500">{formatDate(doc.publishedAt)}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <TextButton className="mt-1.5 px-2 py-1 text-[13px]" onClick={close}>
            Close the list
          </TextButton>
        </div>
      ) : (
        <p className="mt-1.5 flex flex-wrap items-center gap-2">
          <button
            className="inline-flex items-center gap-1 text-[13px] text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900 focus-visible:outline-saffron-500 disabled:opacity-50"
            disabled={disabled}
            onClick={() => {
              setFound(null)
              setOpen(true)
            }}
            ref={button}
            type="button"
          >
            {value ? 'Choose another' : 'Choose a statement'}
          </button>
          {value ? (
            <button
              className="text-[13px] text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900 focus-visible:outline-saffron-500 disabled:opacity-50"
              disabled={disabled}
              onClick={() => {
                onChange(null)
                button.current?.focus()
              }}
              type="button"
            >
              Take it off
            </button>
          ) : null}
        </p>
      )}
    </div>
  )
}
