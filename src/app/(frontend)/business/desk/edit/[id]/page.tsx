import type { Metadata, Viewport } from 'next'
import { headers as nextHeaders } from 'next/headers'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { hasRole } from '@/access'
import { DESK_PATH, isFresh, isPublic, type Awning, type Sign, type Trade } from '@/business/rules'
import { AZEEGLE_ICONS, AZEEGLE_THEME } from '@/components/azeegle/brand'
import { CompanyForm } from '@/components/business/desk/CompanyForm'
import { BusinessShell } from '@/components/business/Shell'
import { townSuggestions } from '@/lib/businessForm'
import { signedIn } from '@/lib/signedIn'
import { spoken } from '@/maps/data'

export const metadata: Metadata = { title: { absolute: 'Edit the words · Azeegle Business' }, icons: AZEEGLE_ICONS, robots: { index: false, follow: false } }
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }
export const dynamic = 'force-dynamic'

/** Changing a company's words: for whoever keeps it, and for staff. Anyone else finds nothing here. */
export default async function EditCompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect(`/login?next=${encodeURIComponent(`${DESK_PATH}/edit/${raw}`)}`)
  const id = Number(raw)
  const staff = hasRole(user, 'editor', 'admin')
  const company = Number.isInteger(id) ? await payload.findByID({ collection: 'companies', id, depth: 0, disableErrors: true, overrideAccess: true }) : null
  const keeper = company ? (typeof company.keeper === 'number' ? company.keeper : company.keeper?.id) : null
  if (!company || (!staff && (keeper !== user.id || company.state === 'struck'))) notFound()
  const open = isPublic(company.state)
  const fresh = open && isFresh(company.registeredAt)
  // Its owners as its card names them, for the preview.
  const { docs: ties } = await payload.find({
    collection: 'company-ties',
    where: { and: [{ company: { equals: company.id } }, { kind: { equals: 'owner' } }, { agreed: { equals: true } }] },
    sort: '-share',
    limit: 0,
    pagination: false,
    depth: 1,
    overrideAccess: true,
  })
  const owners = ties.flatMap((tie) =>
    tie.player ? [{ name: tie.player, player: true }] : tie.holder && typeof tie.holder === 'object' ? [{ name: tie.holder.name, player: false }] : [],
  )

  return (
    <BusinessShell at="desk">
      <section className="bg-azeegle-sky">
        <div className="mx-auto max-w-6xl px-4 pb-7 pt-3 sm:px-6 md:pb-10 md:pt-6">
          <p>
            <Link className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold hover:text-azeegle-sea" href={DESK_PATH} prefetch={false}>
              <span aria-hidden="true">←</span> Your desk
            </Link>
          </p>
          <h1 className="mt-1 font-azeegle text-[2.5rem] font-semibold leading-none tracking-[-0.02em] [overflow-wrap:anywhere] md:text-[3.25rem]">Edit the words</h1>
          <p className="mt-3 max-w-xl text-lg leading-relaxed [overflow-wrap:anywhere]">
            {company.name}, as the register has it. {open ? 'What you save shows on its page at once.' : 'It’s struck from the register, so nobody else sees it.'}
          </p>
        </div>
      </section>
      <CompanyForm
        company={{
          id: company.id,
          fresh,
          name: company.name,
          motto: company.motto ?? null,
          about: company.about ?? null,
          trade: company.trade as Trade,
          awning: company.awning as Awning,
          sign: company.sign as Sign,
          town: company.town ? spoken(company.town) : null,
        }}
        mayRename={staff || fresh}
        owners={owners}
        towns={await townSuggestions(payload)}
      />
    </BusinessShell>
  )
}
