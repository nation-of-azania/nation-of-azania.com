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

/** Changing a stamp book: a company's for whoever keeps the company, Azeegle Pass's own for admins, and any for admins. One the Government took down is an admin's alone. */
export default async function EditBookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect(`/login?next=${encodeURIComponent(`${DESK_PATH}/books/${raw}`)}`)
  const id = Number(raw)
  const admin = hasRole(user, 'admin')
  const book = Number.isInteger(id) ? await payload.findByID({ collection: 'company-books', id, depth: 1, disableErrors: true, overrideAccess: true }) : null
  const company = book && typeof book.company === 'object' ? book.company : null
  // One whose company can't be read is nobody's to change here; one without a company is Azeegle Pass's own.
  if (!book || (book.company != null && !company)) notFound()
  if (!admin && (!company || idOf(company.keeper) !== user.id || company.state === 'struck' || book.state === 'down')) notFound()
  const held = (await payload.count({ collection: 'held-books', where: { key: { equals: `book-${book.id}` }, holder: { exists: true } }, overrideAccess: true })).totalDocs
  const whose = company ? `a tour by ${company.name}` : 'one of Azeegle Pass’s own'
  const now = book.state === 'draft' ? 'It’s a draft: nobody else sees it until you give it out.' : book.state === 'out' ? 'It’s given out, so what you save shows at once.' : 'It isn’t given out just now.'

  return (
    <BookDeskPage lead={`${book.name}, ${whose}. ${now}`} title={book.state === 'draft' ? 'Go on with the draft' : 'Change the book'}>
      <BookForm
        {...(await bookFormData(payload, company))}
        book={{ id: book.id, name: book.name, blurb: book.blurb || null, awning: book.awning, sign: book.sign, start: idOf(book.start), places: readStops(book.places), state: book.state, held }}
      />
    </BookDeskPage>
  )
}
