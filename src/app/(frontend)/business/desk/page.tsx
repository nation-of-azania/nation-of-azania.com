import type { Metadata, Viewport } from 'next'
import { headers as nextHeaders } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { DESK_PATH } from '@/business/rules'
import { AZEEGLE_ICONS, AZEEGLE_THEME } from '@/components/azeegle/brand'
import { Desk, type Holder } from '@/components/business/desk/Desk'
import { BusinessShell, Ground } from '@/components/business/Shell'
import { getCompanies, getDesk } from '@/lib/businessPages'
import { signedIn } from '@/lib/signedIn'

export const metadata: Metadata = { title: { absolute: 'Your desk · Azeegle Business' }, icons: AZEEGLE_ICONS, robots: { index: false, follow: false } }
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }
// One account's own page: read from its session, never cached.
export const dynamic = 'force-dynamic'

const SAID: Record<string, string> = {
  founded: 'Sent. The Government has your application, and will register it or say why not.',
  changed: 'Saved. The words are changed.',
}

/** The desk of whoever is signed in: their companies, and what waits for their word. */
export default async function DeskPage({ searchParams }: { searchParams: Promise<{ said?: string }> }) {
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect(`/login?next=${encodeURIComponent(DESK_PATH)}`)

  const [desk, register, { said }] = await Promise.all([getDesk(payload, user), getCompanies(), searchParams])
  const own = new Set(desk.companies.map(({ id }) => id))
  // Whom one may name as an owner: any registered company, and one's own still waiting.
  const holders: Holder[] = [
    ...register.filter((company) => company.state === 'registered').map(({ id, name }) => ({ id, name })),
    ...desk.companies.filter((company) => company.state === 'asked').map(({ id, name }) => ({ id, name: `${name} (waiting)` })),
  ]
  const others = desk.staff
    ? register.filter((company) => !own.has(company.id)).map(({ id, name, slug, awning, sign, trade, state }) => ({ id, name, slug, awning, sign, trade, closed: state === 'closed' }))
    : []
  const who = desk.names[0] ?? user.name ?? user.username ?? null

  return (
    <BusinessShell at="desk">
      <section className="relative overflow-clip bg-azeegle-sky">
        <Ground className="h-9 md:h-12" />
        <div className="relative mx-auto max-w-4xl px-4 pb-14 pt-6 sm:px-6 md:pb-20 md:pt-10">
          <h1 className="font-azeegle text-[2.5rem] font-semibold leading-none tracking-[-0.02em] md:text-[3.25rem]">Your desk</h1>
          <p className="mt-3 max-w-xl text-lg leading-relaxed [overflow-wrap:anywhere]">
            {who ? `Hello, ${who}. ` : ''}
            {desk.staff ? 'You answer for the Government here, too: applications come to you.' : 'Only you can see this page. We tidied it before you came.'}
          </p>
        </div>
      </section>
      <Desk desk={desk} holders={holders} others={others} said={said ? SAID[said] : undefined} />
    </BusinessShell>
  )
}
