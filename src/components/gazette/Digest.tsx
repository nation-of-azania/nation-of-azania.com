import { cn } from '@/blocks/components/shared'
import { RichText } from '@/components/RichText'
import { articleHref, typeLabel } from '@/components/site/format'
import { Link } from '@/components/site/Link'
import type { StyleId } from '@/contexts/styles'
import type { Digest as DigestOf } from '@/gazette/body'
import { counted } from '@/gazette/words'
import type { Article } from '@/payload-types'

import { partOf } from './Text'

/** What the link under the text says, on a wide page and on a phone, where the text itself is left out. */
function words(entry: Article, { of, paragraphs, schedules, whole }: DigestOf): { wide: string; narrow: string } {
  const kind = typeLabel(entry).toLowerCase()
  if (entry.type !== 'decree' || of === 0) {
    return { wide: whole && of > 0 ? `Open the ${kind}` : `Read the ${kind}`, narrow: `Read the ${kind}` }
  }
  const after = schedules ? ` and ${counted(schedules, 'schedule')}` : ''
  return {
    wide: whole
      ? `Open the decree${schedules ? ` and its ${counted(schedules, 'schedule')}` : ''}`
      : paragraphs.length
        ? `Read all ${counted(of, 'paragraph')}${after}`
        : `Read its ${counted(of, 'paragraph')}${after}`,
    narrow: `Read its ${counted(of, 'paragraph')}${after}`,
  }
}

/**
 * The start of an entry on a front page (src/gazette/body.ts → digestOf),
 * numbered in a decree as on its own page, and the way to the rest. On a
 * phone the summary does, and without one, the first paragraph.
 */
export function Digest({
  entry,
  digest,
  style,
  opening = false,
}: {
  entry: Article
  digest: DigestOf
  style: StyleId | null
  /** Only its first paragraph, and no link: an entry printed in brief. */
  opening?: boolean
}) {
  const href = articleHref(entry)
  const paragraphs = opening ? digest.paragraphs.slice(0, 1) : digest.paragraphs
  const said = words(entry, digest)
  return (
    <>
      {paragraphs.length ? (
        <div className={cn('gz-digest', Boolean(entry.excerpt) && 'gz-from-tablet', paragraphs.length > 9 && 'gz-tens')}>
          {paragraphs.map(({ number, nodes }, index) => (
            <div className={number === null ? 'gz-lines-of' : 'gz-para'} key={index}>
              {number === null ? null : (
                <a aria-label={`Paragraph ${number}`} className="gz-para-no" href={`${href}#p${number}`}>
                  {number}
                </a>
              )}
              <RichText data={partOf(entry.content!, nodes)} style={style} />
            </div>
          ))}
        </div>
      ) : null}
      {opening ? null : (
        <p className="gz-on-to">
          <Link className="gz-link gz-strong gz-tap" href={href}>
            <span className="gz-from-tablet">{said.wide}</span>
            <span className="gz-to-tablet">{said.narrow}</span>
          </Link>
        </p>
      )}
    </>
  )
}
