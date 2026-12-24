'use client'

import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { companyHref, TRADES } from '@/business/rules'
import { Shopfront } from '@/components/business/Shopfront'
import { Wares } from '@/components/business/Wares'
import type { MapCompany, MapPlace } from '@/maps/data'
import { sellsWares } from '@/maps/registry'

import { useMaps } from '../context'
import { PanelSection } from './shared'

/**
 * Azeegle Business on the map: whose shop a place is, what it sells, and
 * the companies at home in a town. All from the companies the map has
 * anyway (MapData.companies), so nothing is asked for; each links to the
 * company's own page.
 */

export function CompanyLink({ company, note, className }: { company: MapCompany; note: string; className?: string }) {
  return (
    <Link
      className={cn('group flex items-center gap-3 border border-sand-300 bg-sand-50 px-3 py-2.5 transition-colors hover:border-sea-700 hover:bg-sand-100', className)}
      href={companyHref(company.slug)}
      prefetch={false}
    >
      <Shopfront awning={company.awning} className="h-12 w-auto shrink-0" low sign={company.sign} trade={company.trade} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug text-sea-900 [overflow-wrap:anywhere] group-hover:underline">{company.name}</span>
        <span className="block text-[13px] text-ink-500">{note}</span>
      </span>
      <span aria-hidden="true" className="shrink-0 text-ink-400">
        →
      </span>
    </Link>
  )
}

/**
 * On a place's page: roughly what it sells, and the company it belongs to.
 * Nothing when it has neither. A company that owns the place is named once,
 * as its owner, with what an owner may do (./standing.tsx → Ownership).
 */
export function ShopOf({ place }: { place: MapPlace }) {
  const { data } = useMaps()
  const company = place.company === null || place.companyOwns ? null : (data.companies.find((candidate) => candidate.id === place.company) ?? null)
  if (!place.wares.length && !company) return null
  return (
    <div className="mt-4 space-y-4 px-4">
      {place.wares.length ? (
        <section>
          <h2 className="font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">What it sells</h2>
          <Wares className="mt-2" small wares={place.wares} />
          {place.wares.some((ware) => ware.chest) ? (
            <p className="mt-2 text-[13px] text-ink-500">What’s marked “Chest shop” you can buy there, in the game.</p>
          ) : null}
        </section>
      ) : null}
      {company ? (
        <section>
          <h2 className="mb-1.5 font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">{sellsWares(place.category) ? 'A shop of' : 'Part of'}</h2>
          <CompanyLink company={company} note={`${TRADES[company.trade]} · on Azeegle Business`} />
        </section>
      ) : null}
    </div>
  )
}

/** On a town's page, Azania's or abroad: the companies at home there, when there are any. */
export function CompaniesHere({ townKey }: { townKey: string | null }) {
  const { data } = useMaps()
  const here = townKey ? data.companies.filter((company) => company.townKey === townKey) : []
  if (!here.length) return null
  return (
    <PanelSection hint="Companies in the register of Azeegle Business that say this town is their home. Part of the roleplay: nothing is bought there." title="Companies at home here">
      <ul className="space-y-2">
        {here.map((company) => {
          const shops = data.places.filter((place) => place.company === company.id).length
          return (
            <li key={company.id}>
              <CompanyLink company={company} note={`${TRADES[company.trade]}${shops ? ` · ${shops} shop${shops === 1 ? '' : 's'} on the map` : ''}`} />
            </li>
          )
        })}
      </ul>
    </PanelSection>
  )
}
