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
  founded: 'Registered. It’s in the register and on the street now.',
  changed: 'Saved. The words are changed.',
  'book-made': 'The book is given out. Whoever stands where it’s handed over and presses gets one.',
  'book-draft': 'Kept as a draft. Nobody else sees it until you give it out.',
  'book-changed': 'Saved. The book is changed.',
}

/** When this visit's page is made: the admins' list counts what's new from it. */
const madeAt = (): number => Date.now()

/** The desk of whoever is signed in: their companies, and what waits for their word. */
export default async function DeskPage({ searchParams }: { searchParams: Promise<{ said?: string; co?: string }> }) {
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect(`/login?next=${encodeURIComponent(DESK_PATH)}`)

  const [desk, register, { said, co }] = await Promise.all([getDesk(payload, user), getCompanies(), searchParams])
  // Whom one may name as an owner: any registered company.
  const holders: Holder[] = register.filter((company) => company.state === 'registered').map(({ id, name }) => ({ id, name }))
  const who = desk.names[0] ?? user.name ?? user.username ?? null

  return (
    <BusinessShell at="desk">
      <section className="relative overflow-clip bg-azeegle-sky">
        <Ground className="h-9 md:h-12" />
        <div className="relative mx-auto max-w-4xl px-4 pb-14 pt-6 sm:px-6 md:pb-20 md:pt-10">
          <h1 className="font-azeegle text-[2.5rem] font-semibold leading-none tracking-[-0.02em] md:text-[3.25rem]">Your desk</h1>
          <p className="mt-3 max-w-xl text-lg leading-relaxed [overflow-wrap:anywhere]">
            {who ? `Hello, ${who}. ` : ''}
            {desk.admin ? 'You answer for the Government here, too: the whole register is at the foot of this page.' : 'Only you can see this page. We tidied it before you came.'}
          </p>
        </div>
      </section>
      <Desk desk={desk} holders={holders} now={madeAt()} opened={said === 'founded' ? Number(co) || undefined : undefined} said={said ? SAID[said] : undefined} />
    </BusinessShell>
  )
}
