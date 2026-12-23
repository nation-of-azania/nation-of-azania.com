import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'

import { DESIGN_VIEWS } from '@/components/designs'
import { AZEEGLE_ICONS } from '@/components/azeegle/brand'
import { TIMES_ICON } from '@/components/times/mark'
import { designOf, getSiteNav, getSiteTree } from '@/lib/site'

type Props = { params: Promise<{ top: string }> }

/** The Times has an icon of its own in the browser's tab, and Azeegle News has Azeegle's; the other papers have the site's. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { top: slug } = await params
  const top = (await getSiteTree()).roots.find((root) => root.slug === slug)
  // Azeegle News is the company's, as its maps are.
  if (top && designOf(top) === 'hub') return { icons: AZEEGLE_ICONS }
  if (!top || designOf(top) !== 'times') return {}
  return {
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: '32x32' },
        { url: TIMES_ICON, type: 'image/svg+xml' },
      ],
    },
  }
}

/**
 * Everything under a top-level context (/gov, /times, /intl, …) wears that
 * context's design: its chrome comes from here, its pages from
 * [[...rest]]/page.tsx, its archive's from articles/page.tsx.
 */
export default async function TopLevelLayout({ children, params }: Props & { children: ReactNode }) {
  const { top: slug } = await params
  const tree = await getSiteTree()
  const top = tree.roots.find((root) => root.slug === slug)
  if (!top) notFound()

  const { Shell } = DESIGN_VIEWS[designOf(top)]
  return <Shell nav={await getSiteNav(top)}>{children}</Shell>
}
