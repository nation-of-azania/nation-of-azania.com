'use client'

import { useId, useMemo, useState } from 'react'

import { TRADES, type Trade } from '@/business/rules'

import { CompanyCard, type CardCompany } from './CompanyCard'
import { INPUT, many, QUIET, STREET } from './ui'

/**
 * The street, with a way to find one's way down it once it's long: a search
 * over names, mottos, towns and owners, and the trades that are there (as
 * buttons while they're few, a list once they're many). All
 * in the browser, over what the page already holds.
 */

const said = (company: CardCompany): string =>
  [company.name, company.motto, company.town, TRADES[company.trade], ...company.owners.map((owner) => owner.name)].join(' ').toLowerCase()

export function Street({ companies }: { companies: CardCompany[] }) {
  const [query, setQuery] = useState('')
  const [trade, setTrade] = useState<Trade | null>(null)
  const id = useId()
  const trades = useMemo(() => (Object.keys(TRADES) as Trade[]).filter((key) => companies.some((company) => company.trade === key)), [companies])
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = companies.filter((company) => (!trade || company.trade === trade) && words.every((word) => said(company).includes(word)))

  return (
    <div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="md:w-72 md:shrink-0">
          <label className="sr-only" htmlFor={`${id}-q`}>
            Search the register
          </label>
          <input
            autoComplete="off"
            className={`${INPUT} rounded-full px-5`}
            id={`${id}-q`}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, town or owner"
            type="search"
            value={query}
          />
        </div>
        {trades.length > 6 ? (
          <div className="md:w-72 md:shrink-0">
            <label className="sr-only" htmlFor={`${id}-t`}>
              Trade
            </label>
            <select className={`${INPUT} rounded-full px-5`} id={`${id}-t`} onChange={(event) => setTrade((event.target.value || null) as Trade | null)} value={trade ?? ''}>
              <option value="">Every trade</option>
              {trades.map((key) => (
                <option key={key} value={key}>
                  {TRADES[key]}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div aria-label="Trade" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0" role="group">
            {[null, ...trades].map((key) => (
              <button
                aria-pressed={trade === key}
                className="min-h-11 shrink-0 rounded-full border-2 border-azeegle-sky bg-white px-4 text-[15px] font-semibold text-azeegle-ink transition-colors hover:border-azeegle-shoal aria-pressed:border-azeegle-sea aria-pressed:bg-azeegle-sea aria-pressed:text-white"
                key={key ?? 'all'}
                onClick={() => setTrade(key)}
                type="button"
              >
                {key ? TRADES[key] : 'Every trade'}
              </button>
            ))}
          </div>
        )}
      </div>
      <p aria-live="polite" className={`mt-3 text-[15px] ${QUIET}`}>
        {shown.length === companies.length ? `All ${companies.length} companies.` : `${many(shown.length, 'company', 'companies')} of ${companies.length}.`}
      </p>
      {shown.length ? (
        <ul className={`mt-4 ${STREET}`}>
          {shown.map((company) => (
            <li key={company.slug}>
              <CompanyCard company={company} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-4 rounded-[1.1rem] border-2 border-dashed border-[#c5d6e0] px-5 py-8 text-center">
          <p className="font-azeegle text-xl font-medium">Nothing in the cabinet under that.</p>
          <p className={`mt-1 ${QUIET}`}>We looked twice. Try fewer words, or every trade.</p>
          <button
            className="mt-4 min-h-11 rounded-full border-2 border-azeegle-sea px-5 font-semibold text-azeegle-sea hover:bg-azeegle-haze"
            onClick={() => {
              setQuery('')
              setTrade(null)
            }}
            type="button"
          >
            Show them all
          </button>
        </div>
      )}
    </div>
  )
}
