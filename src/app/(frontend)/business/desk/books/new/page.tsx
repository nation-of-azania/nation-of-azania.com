import type { Metadata, Viewport } from 'next'
import { headers as nextHeaders } from 'next/headers'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { hasRole } from '@/access'
import { DESK_PATH } from '@/business/rules'
import { AZEEGLE_ICONS, AZEEGLE_THEME } from '@/components/azeegle/brand'
import { BookForm } from '@/components/business/desk/BookForm'
import { PILL } from '@/components/business/ui'
import { signedIn } from '@/lib/signedIn'
import { BOOKS_MAX } from '@/pass/books'

import { BookDeskPage, bookFormData } from '../bookDesk'

export const metadata: Metadata = { title: { absolute: 'Put a stamp book together · Azeegle Business' }, icons: AZEEGLE_ICONS, robots: { index: false, follow: false } }
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }
export const dynamic = 'force-dynamic'

/**
 * A new stamp book: with `?co=`, a tour of that company's, for whoever keeps it and for admins; without, one of
 * Azeegle Pass's own, for admins. Anyone else finds nothing here.
 */
export default async function NewBookPage({ searchParams }: { searchParams: Promise<{ co?: string }> }) {
  const { co } = await searchParams
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect(`/login?next=${encodeURIComponent(`${DESK_PATH}/books/new${co ? `?co=${co}` : ''}`)}`)
  const admin = hasRole(user, 'admin')
  if (co === undefined) {
    if (!admin) notFound()
    return (
      <BookDeskPage lead="One of Azeegle Pass’s own: a run of places worth going to, in a cover of your choosing. People pick it up in the game, fill it with stamps, and have it sealed." title="Make a stamp book">
        <BookForm {...(await bookFormData(payload, null))} />
      </BookDeskPage>
    )
  }
  const id = Number(co)
  const company = Number.isInteger(id) ? await payload.findByID({ collection: 'companies', id, depth: 0, disableErrors: true, overrideAccess: true }) : null
  const keeper = company ? (typeof company.keeper === 'number' ? company.keeper : company.keeper?.id) : null
  if (!company || (!admin && keeper !== user.id) || company.state === 'struck') notFound()
  const has = (await payload.count({ collection: 'company-books', where: { company: { equals: company.id } }, overrideAccess: true })).totalDocs
  // What the server would refuse is said before anyone fills in a form.
  const cannot = company.state !== 'registered' ? `${company.name} is closed, and a closed company gives out no books. Reopen it first.` : has >= BOOKS_MAX && !admin ? `${company.name} has ${BOOKS_MAX} books, and that’s the most a company has at a time. Throw one away that nobody has picked up, or change one.` : null

  return (
    <BookDeskPage lead={`A tour by ${company.name}: a run of places on the map, whoever’s they are. People pick the book up in the game, fill it with stamps, and have it sealed.`} title="Make a stamp book">
      {cannot ? (
        <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
          <div className="rounded-[1.1rem] border-2 border-azeegle-lamp bg-azeegle-glow p-5">
            <p className="leading-relaxed [overflow-wrap:anywhere]">{cannot}</p>
            <p className="mt-4">
              <Link className={PILL} href={`${DESK_PATH}#books-${company.id}`} prefetch={false}>
                Back to your desk
              </Link>
            </p>
          </div>
        </div>
      ) : (
        <BookForm {...(await bookFormData(payload, company))} />
      )}
    </BookDeskPage>
  )
}
