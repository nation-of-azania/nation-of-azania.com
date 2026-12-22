'use client'

import { useId, useMemo, useRef, useState } from 'react'

import type { Report } from '@/govsec/report'

import { Icon } from '../maps/ui/icons'
import { Face, nameOf, OursTag } from './marks'
import { search, type Subject } from './words'

/**
 * Finds a player's, a town's or a nation's file by name; before anything
 * is typed it offers the players from abroad last online. The arrows walk the list,
 * Enter opens, Escape clears, as on the map's own search.
 */
export function Finder({ report, onPick }: { report: Report; onPick: (subject: Subject) => void }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const hits = useMemo(() => search(report, query), [report, query])
  const shown = open && hits.length > 0
  const pick = (subject: Subject) => {
    setQuery('')
    setOpen(false)
    input.current?.blur()
    onPick(subject)
  }
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" name="search" />
      <input
        aria-activedescendant={shown ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        aria-controls={id}
        aria-expanded={shown}
        aria-label="Find a player, town or nation"
        autoComplete="off"
        className="h-12 w-full rounded-full border border-sand-300 bg-sand-50 pl-11 pr-4 text-[16px] text-ink-900 placeholder:text-ink-500 focus:border-sea-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron-500"
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
            const step = event.key === 'ArrowDown' ? 1 : -1
            setActive((index) => Math.max(0, Math.min(hits.length - 1, index + step)))
          } else if (event.key === 'Enter' && shown && hits[active]) {
            event.preventDefault()
            pick(hits[active])
          } else if (event.key === 'Escape') {
            setQuery('')
            setOpen(false)
          }
        }}
        placeholder="Find a player, town or nation"
        ref={input}
        role="combobox"
        type="text"
        value={query}
      />
      <div className={shown || (open && query.trim()) ? 'absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-sand-300 bg-sand-50 py-1 shadow-[0_12px_32px_rgba(11,42,64,0.22)]' : 'hidden'}>
        {!query.trim() ? <p className="px-4 pb-1 pt-1.5 text-[13px] text-ink-500">Last online</p> : null}
        <ul aria-label="Files" className="max-h-[22rem] overflow-y-auto" id={id} role="listbox">
          {hits.map((hit, index) => (
            <li
              aria-selected={index === active}
              className={`flex cursor-pointer items-center gap-3 px-4 py-2 ${index === active ? 'bg-sea-100' : ''}`}
              id={`${id}-${index}`}
              key={`${hit.kind}-${hit.name}`}
              // On the press, before the field's blur closes the list.
              onMouseDown={(event) => {
                event.preventDefault()
                pick(hit)
              }}
              onMouseEnter={() => setActive(index)}
              role="option"
            >
              <span className="flex w-6 shrink-0 justify-center text-ink-500">
                {hit.kind === 'player' ? <Face name={hit.name} /> : <Icon className="h-5 w-5" name={hit.kind === 'town' ? 'town' : 'flag'} />}
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2">
                  <span className="truncate font-semibold text-ink-900">{nameOf(hit)}</span>
                  {hit.ours ? <OursTag className="shrink-0" /> : null}
                </span>
                <span className="block truncate text-[13px] text-ink-500">{hit.line}</span>
              </span>
            </li>
          ))}
        </ul>
        {open && query.trim() && !hits.length ? <p className="px-4 py-2 text-[15px] text-ink-700">No file by that name.</p> : null}
      </div>
    </div>
  )
}
