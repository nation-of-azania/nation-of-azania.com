import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { RichText } from '@/components/RichText'
import type { StyleId } from '@/contexts/styles'
import { linksIn, piecesOf, type Node, type Piece } from '@/gazette/body'
import { shortForm, type EntryNumber } from '@/gazette/record'
import { getReferences, type Reference } from '@/lib/references'
import type { Article, CalloutBlockType, SanctionsBlockType } from '@/payload-types'

import { Schedule } from './Schedule'

/**
 * An entry's text on its page (src/gazette/body.ts says what is what):
 * rows along the strip, so that a note can break its paint, a decree's
 * paragraphs numbered beside their text and what they refer to named in
 * the margin.
 */

type Content = NonNullable<Article['content']>

/** A few of a document's nodes as a document of their own, for RichText to draw. */
export const partOf = (content: Content, nodes: Node[]): Content =>
  ({ ...content, root: { ...content.root, children: nodes } }) as Content

const CALLOUTS: Record<CalloutBlockType['style'], { label: string; paint: string }> = {
  note: { label: 'Note', paint: 'gz-orange' },
  warning: { label: 'Warning', paint: 'gz-dark' },
  decree: { label: 'Decree', paint: 'gz-red' },
}

function Note({ node }: { node: Node }) {
  const { style, title, body } = node.fields as unknown as CalloutBlockType
  const { label, paint } = CALLOUTS[style] ?? CALLOUTS.note
  return (
    <aside aria-label={title ? `${label}: ${title}` : label} className={cn('gz-paper gz-row gz-note', paint)}>
      <p className="gz-note-label">{label}</p>
      <div className="gz-main">
        <div className="gz-text">
          {title ? <h2>{title}</h2> : null}
          <p>{body}</p>
        </div>
      </div>
    </aside>
  )
}

/** What a paragraph refers to: the paper and the title, or the site and the words of the link. */
function References({ of }: { of: Reference[] }) {
  if (of.length === 0) return null
  return (
    <ul aria-label="Referred to" className="gz-refs">
      {of.map((reference) => (
        <li key={reference.href}>
          <a className="gz-link gz-strong" href={reference.href}>
            {reference.source}
          </a>
          {reference.title ? <span>{reference.title}</span> : null}
        </li>
      ))}
    </ul>
  )
}

/** A decree's paragraph: the number is a link to it, and the button beside it copies the short form it is quoted by. */
function Paragraph({ number, entry, children }: { number: number; entry: EntryNumber | null; children: ReactNode }) {
  const form = entry ? `${shortForm(entry)}, para. ${number}` : null
  return (
    <div className="gz-para" id={`p${number}`}>
      <a aria-label={`Paragraph ${number}, link to it`} className="gz-para-no" href={`#p${number}`}>
        {number}
      </a>
      {form ? (
        <button className="gz-button gz-para-copy" data-copy={`Azania Gazette ${form}`} type="button">
          Copy “{form}”
        </button>
      ) : null}
      {children}
    </div>
  )
}

type Props = {
  content: Content | null | undefined
  /** A decree: numbered paragraphs, schedules. */
  decree?: boolean
  entry?: EntryNumber | null
  style?: StyleId | null
}

export async function Text({ content, decree = false, entry = null, style = null }: Props) {
  if (!content) return null
  const pieces = piecesOf(content, decree)
  const numbered = pieces.filter((piece) => piece.kind === 'paragraph').length
  const references = decree
    ? await getReferences(pieces.map((piece) => (piece.kind === 'paragraph' ? linksIn(piece.nodes) : [])))
    : []
  const text = (nodes: Node[]) => <RichText data={partOf(content, nodes)} style={style} />

  const row = (piece: Piece, index: number) => {
    switch (piece.kind) {
      case 'callout':
        return <Note key={index} node={piece.node} />
      case 'sanctions':
        return <Schedule {...(piece.node.fields as unknown as SanctionsBlockType)} key={index} number={piece.number} />
      case 'wide':
        return (
          <div className="gz-row gz-lines gz-across" key={index}>
            <div className="gz-main">{text(piece.nodes)}</div>
          </div>
        )
      case 'paragraph':
        return (
          <div className="gz-row gz-lines" key={index}>
            <div className="gz-main">
              <div className="gz-cols">
                <Paragraph entry={entry} number={piece.number}>
                  {text(piece.nodes)}
                </Paragraph>
                <References of={references[index] ?? []} />
              </div>
            </div>
          </div>
        )
      default:
        return (
          <div className="gz-row gz-lines" key={index}>
            <div className="gz-main">
              <div className="gz-text">{text(piece.nodes)}</div>
            </div>
          </div>
        )
    }
  }
  return <div className={cn('gz-body', numbered > 9 && 'gz-tens')}>{pieces.map(row)}</div>
}
