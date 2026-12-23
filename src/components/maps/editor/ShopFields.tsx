'use client'

import { useEffect, useId, useRef, useState } from 'react'

import { ITEM_MAX, PRICE_MAX, WARES_MAX } from '@/business/rules'
import { PLACE_CATEGORIES, type PlaceCategory } from '@/maps/registry'

import { api } from '../api'
import { useMaps } from '../context'
import type { WareRow } from '../state'
import { FIELD, LABEL, TextButton } from '../ui/chrome'
import { HintMark } from '../ui/Hint'
import { Icon } from '../ui/icons'

/**
 * What a shop sells and whose it is, in a place's editor and in its
 * owner's small form: the wares as rows, one for each sign on its chests,
 * and the company it belongs to, among the asker's own registered ones
 * (Azeegle Business). The companies are asked for once, as the editor
 * opens; the picker isn't there when there are none and none is set.
 */

/** Places that sell things: shops of any kind, and where food and drink are sold. A bank has no wares. */
export const sellsWares = (category: PlaceCategory): boolean => {
  const group = PLACE_CATEGORIES[category].group
  return (group === 'shopping' || group === 'food') && category !== 'bank'
}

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
          text="One row for each sign on its chests: the item, and its price as the sign says it. The map’s search finds the shop by them. Nothing is bought on the map."
        />
      </legend>
      {rows.length ? (
        <ul className="mt-1.5 space-y-2" ref={list}>
          {rows.map((row, index) => (
            <li className="flex items-center gap-1.5" key={index}>
              <span className="min-w-0 flex-1">
                <input
                  aria-label={`Item ${index + 1}`}
                  className={FIELD}
                  data-item
                  maxLength={ITEM_MAX}
                  onChange={(event) => set(index, { item: event.target.value })}
                  placeholder="Bread"
                  value={row.item}
                />
              </span>
              <span className="w-[38%] shrink-0">
                <input
                  aria-label={`Price of ${row.item.trim() || `item ${index + 1}`}`}
                  className={FIELD}
                  maxLength={PRICE_MAX}
                  onChange={(event) => set(index, { price: event.target.value })}
                  placeholder="$4 for 16"
                  value={row.price}
                />
              </span>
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
            onChange([...rows, { item: '', price: '' }])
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

export function CompanyField({ value, onChange }: { value: number | null; onChange: (company: number | null) => void }) {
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
        <HintMark label="About the company" text="Whose shop it is, among your registered companies on Azeegle Business. Its page there lists this place, and this place links to it." />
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
