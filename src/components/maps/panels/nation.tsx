import Link from 'next/link'

import { spoken } from '@/maps/data'
import { nationHref } from '@/maps/url'

import { Swatch } from '../ui/Swatch'
import { ComingWords, type Coming } from './coming'
import { LINK, PanelSection } from './shared'

/**
 * A nation as its towns' and sites' pages name it, alike for every nation:
 * in the page's head, among the facts, and in a section of its own. For a
 * page abroad the server knows all of it; Azania's towns fill it in from
 * the shell (./ours.tsx).
 */

/**
 * A nation by name; `slug` is null where the map has no page for it, and
 * its name is then only words. An undefined colour is one still on its way:
 * its swatch keeps its room, unseen, since an empty one means no nation.
 */
export type NamedNation = { name: string; slug: string | null; colour: string | null | undefined }

/** A nation by name, linked to its page. */
export function NationLink({ nation, swatch = true }: { nation: NamedNation; swatch?: boolean }) {
  const words = (
    <>
      {swatch ? <Swatch className={nation.colour === undefined ? 'invisible' : undefined} colour={nation.colour} /> : null}
      {spoken(nation.name)}
    </>
  )
  if (!nation.slug) return <span className="inline-flex items-center gap-1.5">{words}</span>
  return (
    <Link className={`inline-flex items-center gap-1.5 ${LINK}`} href={nationHref(nation.slug)}>
      {words}
    </Link>
  )
}

/**
 * The nation in a page's eyebrow, the quickest way to its own page: in the
 * eyebrow's own colour, dotted as every link here is, so it reads as part
 * of the line. The line is small, so what takes a thumb is a good deal
 * larger than the words (the pseudo-element), without moving anything.
 */
export function HeadNation({ nation }: { nation: NamedNation }) {
  if (!nation.slug) return <span>{spoken(nation.name)}</span>
  return (
    <Link
      className="relative underline decoration-dotted underline-offset-4 transition-colors before:absolute before:-inset-x-1.5 before:-inset-y-3.5 before:content-[''] hover:text-sea-800 focus-visible:outline-saffron-500"
      href={nationHref(nation.slug)}
    >
      {spoken(nation.name)}
    </Link>
  )
}

const plural = (count: number, one: string) => `${count.toLocaleString('en-GB')} ${one}${count === 1 ? '' : 's'}`

/** A town's nation, in a line: how big it is, and its capital. */
export function ItsNation({
  nation,
  capital,
  isCapital,
}: {
  nation: NamedNation & { towns: number; residents: number }
  /** Its capital, and the page of it; null when the map names none, undefined while it's on its way. */
  capital: Coming<{ name: string; href: string } | null>
  /** The town whose page this is is the capital. */
  isCapital: boolean
}) {
  return (
    <PanelSection title="Its nation">
      <p className="text-[15px] leading-relaxed text-ink-700">
        <NationLink nation={nation} />: {plural(nation.towns, 'town')}, {plural(nation.residents, 'resident')}.
        {isCapital ? (
          ' This is its capital.'
        ) : capital === undefined ? (
          <>
            {' '}
            <ComingWords width="9rem" />
          </>
        ) : capital ? (
          <>
            {' '}
            Its capital is{' '}
            <Link className={LINK} href={capital.href}>
              {spoken(capital.name)}
            </Link>
            .
          </>
        ) : null}
      </p>
    </PanelSection>
  )
}
