'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'

import type { Report } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { Icon } from '../maps/ui/icons'
import { Bars } from './charts'
import { mostIn } from './figures'
import { Face, nameOf, OursTag, topOf } from './marks'
import { count, hasHome, HOME, hourWords, NO_FILTER, search, sessionNow, type Filter, type Hit, type Subject } from './words'

/**
 * The search, and GovSec's front door: finds a player's, a town's or a
 * nation's file by name, or by what the filters ask, each with its day
 * beside it. "/" or Ctrl+K goes to it from anywhere on the page; the arrows
 * walk the list, Enter opens, Escape clears and then closes.
 *
 * `fixed` is for a comparison, which picks one kind and no more.
 */

const GROUPS: Record<Subject['kind'], string> = { player: 'Players', nation: 'Nations', town: 'Towns' }
const KINDS: { kind: Filter['kind']; label: string }[] = [
  { kind: null, label: 'All' },
  { kind: 'player', label: 'Players' },
  { kind: 'nation', label: 'Nations' },
  { kind: 'town', label: 'Towns' },
]

export function Finder({ report, now, onPick, fixed, placeholder = 'Find a player, town or nation' }: {
  report: Report
  now: number
  onPick: (subject: Subject) => void
  fixed?: Pick<Filter, 'without' | 'side'> & { kind: Subject['kind'] }
  placeholder?: string
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [chosen, setChosen] = useState<Filter>(NO_FILTER)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const main = !fixed
  const filter: Filter = fixed ? { ...NO_FILTER, ...fixed } : chosen
  // Not worked out until it's opened: the report is long, and most visits read a file.
  const groups = open ? search(report, query, filter, now) : []
  const hits = groups.flatMap((group) => group.hits)
  const nations = useMemo(() => report.nations.filter((one) => !one.ours && one.seen).map((one) => one.name).sort((a, b) => a.localeCompare(b)), [report])
  const fought = useMemo(() => report.players.some((one) => !one.ours && one.fought), [report])
  const next = sessionNow(now).hour

  useEffect(() => {
    if (!main) return
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.closest('input:not([type=range]), textarea, select, [contenteditable]')
      const slash = event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey
      const find = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey
      if (!slash && !find) return
      event.preventDefault()
      input.current?.focus()
      input.current?.select()
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [main])

  // The option walked to is kept in sight; the pointer's own is already.
  const reveal = (index: number) => document.getElementById(`${id}-${index}`)?.scrollIntoView({ block: 'nearest' })
  const close = () => {
    setOpen(false)
    setQuery('')
    setActive(0)
  }
  const pick = (hit: Subject) => {
    close()
    input.current?.blur()
    onPick({ kind: hit.kind, name: hit.name })
  }
  const narrow = (to: Partial<Filter>) => {
    setChosen((current) => ({ ...current, ...to }))
    setActive(0)
  }
  const kind = chosen.only || chosen.nation ? 'player' : chosen.kind
  const said = chosen.only === 'next' ? `Usually on at ${hourWords(next)}, server time` : chosen.only === 'quiet' ? 'Not online for a week or more' : chosen.only === 'fought' ? 'Most battles on record' : !query.trim() && filter.kind !== 'nation' && filter.kind !== 'town' ? 'Last online' : null

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!box.current?.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        event.preventDefault()
        if (query) setQuery('')
        else {
          input.current?.focus()
          setOpen(false)
        }
      }}
      ref={box}
    >
      <Icon className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-500" name="search" />
      <input
        aria-activedescendant={hits.length ? `${id}-${Math.min(active, hits.length - 1)}` : undefined}
        aria-autocomplete="list"
        aria-controls={id}
        aria-expanded={open}
        aria-keyshortcuts={main ? '/ Control+K Meta+K' : undefined}
        aria-label={placeholder}
        autoComplete="off"
        className="gs-find"
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setOpen(true)
        }}
        onClick={() => setOpen(true)}
        onFocus={(event) => {
          setOpen(true)
          // On a phone the keyboard leaves half the screen: the field goes to its top, for the list to have the rest.
          const band = event.currentTarget.closest<HTMLElement>('.gs-search')
          if (band && window.innerWidth < 768 && window.scrollY < band.offsetTop) window.scrollTo({ top: band.offsetTop })
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
            const to = Math.max(0, Math.min(hits.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1)))
            setActive(to)
            reveal(to)
          } else if (event.key === 'Enter' && open && hits[active]) {
            event.preventDefault()
            pick(hits[active])
          }
        }}
        placeholder={placeholder}
        ref={input}
        role="combobox"
        spellCheck={false}
        type="text"
        value={query}
      />
      {main && !open ? (
        <kbd aria-hidden="true" className="gs-slash">
          /
        </kbd>
      ) : null}
      <div className="gs-found" hidden={!open}>
        {main ? (
          <div className="gs-filters">
            <div aria-label="Look for" className="contents" role="group">
              {KINDS.map((one) => (
                <button aria-pressed={kind === one.kind} className="gs-filter" key={one.label} onClick={() => narrow({ kind: one.kind, only: null, nation: null })} type="button">
                  {one.label}
                </button>
              ))}
            </div>
            <span aria-hidden="true" className="gs-filters-rule" />
            <button aria-pressed={chosen.only === 'next'} className="gs-filter" onClick={() => narrow({ only: chosen.only === 'next' ? null : 'next' })} type="button">
              On at the next session
            </button>
            <button aria-pressed={chosen.only === 'quiet'} className="gs-filter" onClick={() => narrow({ only: chosen.only === 'quiet' ? null : 'quiet' })} type="button">
              Went quiet
            </button>
            {fought ? (
              <button aria-pressed={chosen.only === 'fought'} className="gs-filter" onClick={() => narrow({ only: chosen.only === 'fought' ? null : 'fought' })} type="button">
                Fought in battles
              </button>
            ) : null}
            <select aria-label="Players of a nation" className="gs-select" data-set={chosen.nation ? '' : undefined} onChange={(event) => narrow({ nation: event.target.value || null })} value={chosen.nation ?? ''}>
              <option value="">Of any nation</option>
              {nations.map((name) => (
                <option key={name} value={name}>
                  {spoken(name)}
                </option>
              ))}
              {hasHome(report) ? (
                <optgroup label="Directors only">
                  <option value={HOME}>Azania’s own</option>
                </optgroup>
              ) : null}
            </select>
          </div>
        ) : null}
        <div aria-label="Files" className="gs-found-list" id={id} role="listbox">
          {groups.map((group) => {
            const first = groups.slice(0, groups.indexOf(group)).reduce((sum, one) => sum + one.hits.length, 0)
            const head = group.kind === 'player' && said ? said : GROUPS[group.kind]
            return (
              <div aria-label={head} key={group.kind} role="group">
                <p className="gs-found-head">
                  {head}
                  {group.all > group.hits.length || filter.kind || chosen.only || chosen.nation ? <span className="font-normal"> {group.all > group.hits.length ? `${group.hits.length} of ${group.all.toLocaleString('en-GB')}` : group.all}</span> : null}
                </p>
                {group.hits.map((hit, index) => (
                  <Found active={first + index === active} hit={hit} id={`${id}-${first + index}`} key={hit.name} now={now} onOver={() => setActive(first + index)} onPick={() => pick(hit)} />
                ))}
              </div>
            )
          })}
        </div>
        {open && !hits.length ? <p className="px-5 py-3 text-[15px] text-ink-700">{query.trim() ? 'No file by that name' : 'Nobody'}{main && (chosen.only || chosen.nation || chosen.kind) ? ' with these filters' : ''}.</p> : null}
        <p aria-live="polite" className="sr-only">
          {open ? count(hits.length, 'file') : ''}
        </p>
      </div>
    </div>
  )
}

/** One found: who they are, and their day, hour by hour in UTC, with the hour it is now marked. */
function Found({ hit, active, id, now, onOver, onPick }: { hit: Hit; active: boolean; id: string; now: number; onOver: () => void; onPick: () => void }) {
  const here = new Date(now).getUTCHours()
  return (
    <div
      aria-selected={active}
      className="gs-hit"
      id={id}
      onClick={onPick}
      // The field keeps the focus, so the list stays until the press is done.
      onMouseDown={(event) => event.preventDefault()}
      onMouseMove={active ? undefined : onOver}
      role="option"
    >
      <span className="flex w-7 shrink-0 justify-center text-ink-500">{hit.kind === 'player' ? <Face name={hit.name} px={28} /> : <Icon className="h-5 w-5" name={hit.kind === 'town' ? 'town' : 'flag'} />}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold text-ink-900">{nameOf(hit)}</span>
          {hit.ours ? <OursTag className="shrink-0" /> : null}
        </span>
        <span className="block truncate text-[13px] text-ink-500">{hit.line}</span>
      </span>
      {hit.figure ? <span className="shrink-0 font-semibold tabular-nums text-ink-900">{hit.figure}</span> : null}
      <span className={hit.ours ? 'gs-hit-day gs-ours' : 'gs-hit-day'}>
        <Bars top={topOf(mostIn(hit.hours), hit.kind === 'player')} values={hit.hours} />
        <i style={{ left: `${(here / 24) * 100}%` }} />
      </span>
    </div>
  )
}
