import config from '@payload-config'
import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import { cache } from 'react'

import { AZEEGLE_THEME } from '@/components/azeegle/brand'
import { Book } from '@/components/pass/Book'
import { passMeta } from '@/components/pass/meta'
import { PassShell } from '@/components/pass/Shell'
import { shownPass } from '@/lib/pass'
import { getPassPlaces } from '@/lib/passPages'
import { PASS_PATH, passHref } from '@/pass/pass'

/**
 * A pass its holder shows: the places, by the month and no closer. Cached
 * for everyone alike and made again when its holder stamps, takes a stamp
 * out, shows or hides it (../stamps/route.ts), so a reader costs nothing
 * but the first. None is built ahead. A pass that isn't shown and a player
 * there isn't answer the same: not here. Out of the search engines either
 * way: it's shown to whoever is given the link.
 */
export const revalidate = 86400
export const dynamicParams = true
export const generateStaticParams = async () => []
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }

type Props = { params: Promise<{ player: string }> }

/** A player's name as Java or Bedrock has them, and nothing else is looked up. */
const nameOf = (raw: string): string | null => {
  let name = raw
  try {
    name = decodeURIComponent(raw)
  } catch {
    return null
  }
  return /^\.?[A-Za-z0-9_ ]{1,32}$/.test(name) ? name : null
}

const read = cache(async (raw: string) => {
  const name = nameOf(raw)
  if (!name) return null
  try {
    return await shownPass(await getPayload({ config }), name)
  } catch {
    // Without the database it's not kept as a page that says "not here": the next reader asks again.
    throw new Error('Azeegle Pass couldn’t be read')
  }
})

const NOT_HERE: Metadata = { title: { absolute: 'Not shown · Azeegle Pass' }, robots: { index: false, follow: false } }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pass = await read((await params).player).catch(() => null)
  if (!pass) return NOT_HERE
  const count = pass.stamps.length
  return passMeta({
    title: `${pass.player}’s Azeegle Pass`,
    description: count ? `${count === 1 ? 'One place' : `${count} places`} stamped in Azania and beyond, each in its own shape and its town’s ink.` : 'A pass with its first page still free.',
    path: passHref(pass.player),
    index: false,
  })
}

export default async function ShownPassPage({ params }: Props) {
  const pass = await read((await params).player)
  if (!pass) notFound()
  const { places, books } = await getPassPlaces()
  return (
    <PassShell>
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-6 sm:px-6 md:pb-20 md:pt-10">
        <h1 className="max-w-[44rem] text-balance font-azeegle text-[2.25rem] font-semibold leading-[1.02] tracking-[-0.02em] [overflow-wrap:anywhere] md:text-[3.25rem]">Where {pass.player} has been.</h1>
        <p className="mt-3 max-w-[38rem] text-lg leading-relaxed">
          Each of these was stamped by standing at the place, in the game. {pass.player} chose to show them, and the stamp books they’re collected in: the places and the months, never the days.
        </p>
        <div className="mt-6 md:mt-8">
          <Book books={books} places={places} shown={pass} />
        </div>
        <p className="mt-8 text-[15px] leading-relaxed">
          Anyone with an account can have a pass.{' '}
          <Link className="font-semibold text-azeegle-sea underline underline-offset-4" href={PASS_PATH} prefetch={false}>
            Open yours
          </Link>
        </p>
      </div>
    </PassShell>
  )
}
