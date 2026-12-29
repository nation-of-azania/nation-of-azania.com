import type { Metadata, Viewport } from 'next'
import { headers as nextHeaders } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { hasRole } from '@/access'
import { DESK_PATH } from '@/business/rules'
import { AZEEGLE_ICONS, AZEEGLE_THEME } from '@/components/azeegle/brand'
import { BookForm } from '@/components/business/desk/BookForm'
import { signedIn } from '@/lib/signedIn'
import { readStops } from '@/pass/books'

import { BookDeskPage, bookFormData } from '../bookDesk'

export const metadata: Metadata = { title: { absolute: 'Change a stamp book · Azeegle Business' }, icons: AZEEGLE_ICONS, robots: { index: false, follow: false } }
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }
export const dynamic = 'force-dynamic'

const idOf = (value: number | { id: number } | null | undefined): number | null => (value == null ? null : typeof value === 'number' ? value : value.id)

/** Changing a company's stamp book: for whoever keeps the company, and for admins. One the Government took down is an admin's alone. */
export default async function EditBookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect(`/login?next=${encodeURIComponent(`${DESK_PATH}/books/${raw}`)}`)
  const id = Number(raw)
  const admin = hasRole(user, 'admin')
  const book = Number.isInteger(id) ? await payload.findByID({ collection: 'company-books', id, depth: 1, disableErrors: true, overrideAccess: true }) : null
  const company = book && typeof book.company === 'object' ? book.company : null
  if (!book || !company || (!admin && (idOf(company.keeper) !== user.id || company.state === 'struck' || book.state === 'down'))) notFound()
  const held = (await payload.count({ collection: 'held-books', where: { key: { equals: `book-${book.id}` }, holder: { exists: true } }, overrideAccess: true })).totalDocs

  return (
    <BookDeskPage lead={`${book.name}, a tour by ${company.name}. ${book.state === 'out' ? 'What you save shows on its page at once.' : 'It isn’t given out just now; what you save is kept for when it is.'}`} title="Change the book">
      <BookForm
        {...(await bookFormData(payload, company))}
        book={{ id: book.id, name: book.name, blurb: book.blurb || null, awning: book.awning, sign: book.sign, start: idOf(book.start), places: readStops(book.places), held }}
      />
    </BookDeskPage>
  )
}
