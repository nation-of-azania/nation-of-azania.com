import Link from 'next/link'
import type { Payload } from 'payload'
import type { ReactNode } from 'react'

import { DESK_PATH, type Awning, type Sign } from '@/business/rules'
import { BusinessShell } from '@/components/business/Shell'
import { getPassPlaces } from '@/lib/passPages'
import type { Company } from '@/payload-types'

/**
 * What the two pages for a stamp book share (./new, ./[id]): the map's
 * places for the form to search, which come with the page as it's made so
 * the desk itself stays light, and the page's head. Without a company it's
 * one of Azeegle Pass's own.
 */
export async function bookFormData(payload: Payload, company: Company | null) {
  const [{ places }, docs] = await Promise.all([
    getPassPlaces(),
    company ? payload.find({ collection: 'places', where: { company: { equals: company.id } }, sort: 'name', limit: 0, pagination: false, depth: 0, overrideAccess: true, select: {} }).then((found) => found.docs) : [],
  ])
  const stampable = new Set(places.map(({ id }) => id))
  return {
    company: company && { id: company.id, name: company.name, slug: company.slug, awning: company.awning as Awning, sign: company.sign as Sign },
    places,
    own: docs.map(({ id }) => id).filter((id) => stampable.has(id)),
  }
}

export function BookDeskPage({ title, children, lead }: { title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <BusinessShell at="desk">
      <section className="bg-azeegle-sky">
        <div className="mx-auto max-w-6xl px-4 pb-7 pt-3 sm:px-6 md:pb-10 md:pt-6">
          <p>
            <Link className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold hover:text-azeegle-sea" href={DESK_PATH} prefetch={false}>
              <span aria-hidden="true">←</span> Your desk
            </Link>
          </p>
          <h1 className="mt-1 font-azeegle text-[2.5rem] font-semibold leading-none tracking-[-0.02em] [overflow-wrap:anywhere] md:text-[3.25rem]">{title}</h1>
          <p className="mt-3 max-w-xl text-lg leading-relaxed [overflow-wrap:anywhere]">{lead}</p>
        </div>
      </section>
      {children}
    </BusinessShell>
  )
}
