import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { cache } from 'react'

import { AZEEGLE_ICONS } from '@/components/azeegle/brand'
import { DeskOnceCleared } from '@/components/govsec/DeskOnceCleared'
import { govsecFor } from '@/lib/govsecReader'

/**
 * Azeegle GovSec (/govsec): the briefing and the files, for those cleared
 * (src/access/govsec.ts). Rendered at each request, for that reader alone,
 * and kept nowhere; only a cleared reader's visit costs a query, since
 * anyone without a session is turned away before the database is asked.
 * To everyone else there is no such page: the answer, its status and its
 * title are an unknown address's, so nothing may be sent before the
 * clearance is known (no loading.tsx here or above).
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Asked once a request, for the title and the page alike. */
const reading = cache(async () => {
  const found = await govsecFor(await headers())
  return found && { ...found, at: Date.now() }
})

export async function generateMetadata(): Promise<Metadata> {
  if (!(await reading())) return {}
  return {
    title: { absolute: 'Azeegle GovSec' },
    robots: { index: false, follow: false, nocache: true },
    referrer: 'no-referrer',
    icons: AZEEGLE_ICONS,
  }
}

export default async function GovSecPage() {
  const found = await reading()
  if (!found) notFound()
  return <DeskOnceCleared at={found.at} clearance={found.clearance} report={found.report} />
}
