'use client'

import { useEffect, useId, useRef, useState } from 'react'

import { ITEM_MAX, WARES_MAX } from '@/business/rules'
import { sellsWares, type PlaceCategory } from '@/maps/registry'

import { api } from '../api'
import { useMaps } from '../context'
import type { WareRow } from '../state'
import { FIELD, LABEL, TextButton } from '../ui/chrome'
import { HintMark } from '../ui/Hint'
import { Icon } from '../ui/icons'

/**
 * What a shop sells and whose it is, in a place's editor and in its
 * owner's small form: the wares as rows, each with a tick for what a chest
 * shop there really sells, and the company it belongs to, among the asker's
 * own registered ones
 * (Azeegle Business). The companies are asked for once, as the editor
 * opens; the picker isn't there when there are none and none is set, nor
 * while the company owns the place by the mayor's word.
 */

/** Whether a place's editor asks what it sells: a shop, anything of a company's (an office has products too), or one with rows already typed. */
export const asksWares = (category: PlaceCategory | undefined, company: number | null, rows: WareRow[]): boolean =>
  Boolean(category && sellsWares(category)) || company !== null || rows.length > 0

export function WaresField({ rows, onChange }: { rows: WareRow[]; onChange: (rows: WareRow[]) => void }) {
  const id = useId()
  const list = useRef<HTMLUListElement>(null)
  /** The row to stand in after one is added or taken out. */
  const focus = useRef<number | null>(null)
  useEffect(() => {
    if (focus.current === null) return
    const target = list.current?.querySelectorAll<HTMLInputElement>('input[data-item]')[focus.current]
    focus.current = null
    ;(target ?? document.getElementById(`${id}-add`))?.focus()
  })
  const set = (index: number, change: Partial<WareRow>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)))
  return (
    <fieldset>
      <legend className={LABEL}>
        What it sells
        <span className="ms-1.5 font-normal normal-case tracking-normal text-ink-400">optional</span>
        <HintMark
          label="About what it sells"
          text="Roughly, no prices. Anything goes, invented things too. Tick “Chest shop” for what a chest shop there really sells in the game. The map’s search finds the place by all of them."
        />
      </legend>
      {rows.length ? (
        <ul className="mt-1.5 space-y-2" ref={list}>
          {rows.map((row, index) => (
            <li className="flex items-center gap-1.5" key={index}>
              <span className="min-w-0 flex-1">
                <input
                  aria-label={`Item ${index + 1}`}
                  className={`${FIELD} h-11`}
                  data-item
                  maxLength={ITEM_MAX}
                  onChange={(event) => set(index, { item: event.target.value })}
                  placeholder="Sunrise buns"
                  value={row.item}
                />
              </span>
              {/* The whole box is the tick's, so a finger can't miss it. */}
              <label className="flex h-11 shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap border border-sand-300 bg-sand-50 px-2 text-[13px] text-ink-700 transition-colors hover:border-sea-700 has-[:checked]:border-[#8a6534] has-[:checked]:bg-[#efdcb4] has-[:checked]:font-semibold has-[:checked]:text-[#4a3210] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-saffron-500">
                <input
                  checked={row.chest}
                  className="h-4 w-4 accent-[#6b4a1c] focus-visible:outline-none"
                  onChange={(event) => set(index, { chest: event.target.checked })}
                  type="checkbox"
                />
                Chest shop
                <span className="sr-only"> sells {row.item.trim() || `item ${index + 1}`}</span>
              </label>
              <button
                aria-label={`Take out ${row.item.trim() || `item ${index + 1}`}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center text-ink-500 transition-colors hover:text-coral-700"
                onClick={() => {
                  focus.current = Math.min(index, rows.length - 2)
                  onChange(rows.filter((_, i) => i !== index))
                }}
                type="button"
              >
                <Icon className="h-4 w-4" name="close" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {rows.length < WARES_MAX ? (
        <TextButton
          className="mt-2"
          id={`${id}-add`}
          onClick={() => {
            focus.current = rows.length
            onChange([...rows, { item: '', chest: false }])
          }}
        >
          {rows.length ? 'Add another' : 'Add an item'}
        </TextButton>
      ) : (
        <p className="mt-2 text-[13px] text-ink-500">That’s all {WARES_MAX} a place can list.</p>
      )}
    </fieldset>
  )
}

/** The asker's own registered companies, asked for once per editor. */
function useOwnCompanies(): { id: number; name: string }[] | null {
  const [companies, setCompanies] = useState<{ id: number; name: string }[] | null>(null)
  useEffect(() => {
    let here = true
    api
      .ownCompanies()
      .then((found) => here && setCompanies(found))
      .catch(() => here && setCompanies([]))
    return () => {
      here = false
    }
  }, [])
  return companies
}

export function CompanyField({ value, owned = false, onChange }: { value: number | null; /** The town says this company owns the place. */ owned?: boolean; onChange: (company: number | null) => void }) {
  const { rights } = useMaps()
  // An owner isn't changed by an edit, but by the staff's (src/collections/maps/shared.ts): nothing to choose, and nothing to ask for.
  return owned && !rights.staff ? <OwnedBy company={value} /> : <CompanyChoice onChange={onChange} value={value} />
}

/** In the picker's place while a company owns the place: whose it is, and where that's changed. */
function OwnedBy({ company }: { company: number | null }) {
  const { data } = useMaps()
  const name = data.companies.find(({ id }) => id === company)?.name
  if (!name) return null
  return (
    <div>
      <p className={LABEL}>Company</p>
      <p className="mt-1.5 text-[14px] leading-snug text-ink-700">
        <strong className="font-semibold text-ink-900">{name}</strong> owns this place, as the town’s mayor says. That’s changed on the place’s own page, not here.
      </p>
    </div>
  )
}

function CompanyChoice({ value, onChange }: { value: number | null; onChange: (company: number | null) => void }) {
  const { data } = useMaps()
  const own = useOwnCompanies()
  const id = useId()
  // One set already that isn't the asker's own: it stays, by its name on the map.
  const set = value !== null && !own?.some((company) => company.id === value) ? data.companies.find((company) => company.id === value) : undefined
  const choices = [...(set ? [{ id: set.id, name: set.name }] : []), ...(own ?? [])]
  if (!choices.length && value === null) return null
  return (
    <div>
      <label className={LABEL} htmlFor={id}>
        Company
        <span className="ms-1.5 font-normal normal-case tracking-normal text-ink-400">optional</span>
        <HintMark label="About the company" text="Whose shop it is, among your registered companies on Azeegle Business. Its page there lists this place, and this place links to it. Whether the company owns the place is for the town’s mayor to say." />
      </label>
      <select className={`${FIELD} mt-1.5 h-11`} id={id} onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)} value={value ?? ''}>
        <option value="">No company</option>
        {choices.map((company) => (
          <option key={company.id} value={company.id}>
            {company.name}
          </option>
        ))}
        {value !== null && !choices.some((company) => company.id === value) ? <option value={value}>The company it has now</option> : null}
      </select>
    </div>
  )
}
