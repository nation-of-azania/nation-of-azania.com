import type { Metadata, Viewport } from 'next'
import { headers as nextHeaders } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { hasRole } from '@/access'
import { DESK_PATH } from '@/business/rules'
import { AZEEGLE_ICONS, AZEEGLE_THEME } from '@/components/azeegle/brand'
import { CompanyForm } from '@/components/business/desk/CompanyForm'
import { BusinessShell } from '@/components/business/Shell'
import { PILL } from '@/components/business/ui'
import { townSuggestions } from '@/lib/businessForm'
import { signedIn } from '@/lib/signedIn'
import { playerNames } from '@/maps/cartography'

export const metadata: Metadata = { title: { absolute: 'Found a company · Azeegle Business' }, icons: AZEEGLE_ICONS, robots: { index: false, follow: false } }
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }
export const dynamic = 'force-dynamic'

export default async function NewCompanyPage() {
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect(`/login?next=${encodeURIComponent(`${DESK_PATH}/new`)}`)
  const names = playerNames(user as Parameters<typeof playerNames>[0])
  const may = names.length > 0 || hasRole(user, 'editor', 'admin')

  return (
    <BusinessShell at="desk">
      <section className="bg-azeegle-sky">
        <div className="mx-auto max-w-6xl px-4 pb-7 pt-3 sm:px-6 md:pb-10 md:pt-6">
          <p>
            <Link className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold hover:text-azeegle-sea" href={DESK_PATH} prefetch={false}>
              <span aria-hidden="true">←</span> Your desk
            </Link>
          </p>
          <h1 className="mt-1 font-azeegle text-[2.5rem] font-semibold leading-none tracking-[-0.02em] md:text-[3.25rem]">Found a company</h1>
          <p className="mt-3 max-w-xl text-lg leading-relaxed">Name it, dress it, say what it does. The shop builds itself while you decide, and opens the moment you’re done.</p>
        </div>
      </section>
      {may ? (
        <CompanyForm mayRename owners={names[0] ? [{ name: names[0], player: true }] : []} towns={await townSuggestions(payload)} />
      ) : (
        <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
          <div className="rounded-[1.1rem] border-2 border-azeegle-lamp bg-azeegle-glow p-5">
            <h2 className="font-azeegle text-xl font-medium">Your account has no player on it yet</h2>
            <p className="mt-1.5 leading-relaxed">
              A company belongs to someone on Rulercraft, so founding one needs the player you play as on your account. Say who you are on{' '}
              <Link className="font-medium text-azeegle-deep underline underline-offset-4" href="/account" prefetch={false}>
                your account page
              </Link>, and once an admin has confirmed it, come back.
            </p>
            <p className="mt-4">
              <Link className={PILL} href={DESK_PATH} prefetch={false}>
                Back to your desk
              </Link>
            </p>
          </div>
        </div>
      )}
    </BusinessShell>
  )
}
