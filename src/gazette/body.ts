import type { Article } from '@/payload-types'

/**
 * An entry's text as the Gazette lays it out: which paragraphs of a decree
 * carry a number, what is a note beside the law and what a schedule after
 * it, and how much of it the front page prints. Pure, over the editor's
 * nodes, checked in scripts/test-gazette.ts.
 */

/** A node of the editor's document, as far as the layout looks into it. */
export type Node = {
  type: string
  tag?: string
  text?: string
  children?: Node[]
  fields?: { blockType?: string; url?: string; linkType?: string; doc?: unknown; [key: string]: unknown }
  [key: string]: unknown
}

export type Piece =
  /** Running text, and whatever stands in its column. */
  | { kind: 'text'; nodes: Node[] }
  /** A numbered paragraph of a decree, with the lists that belong to it. */
  | { kind: 'paragraph'; number: number; nodes: Node[] }
  /** Something as wide as the page: a wide picture, a gallery in three. */
  | { kind: 'wide'; nodes: Node[] }
  /** A callout, which has the strip to itself: a note, a warning, or a passage of a decree. */
  | { kind: 'callout'; node: Node }
  /** A sanction list, in part or in full; numbered as a schedule in a decree. */
  | { kind: 'sanctions'; number: number | null; node: Node }

export const nodesOf = (content: Article['content'] | null | undefined): Node[] => (content?.root?.children ?? []) as Node[]

export const textOf = (node: Node): string =>
  node.type === 'linebreak' ? ' ' : (node.text ?? '') + (node.children ?? []).map(textOf).join('')

const blank = (node: Node): boolean =>
  node.type === 'paragraph' && textOf(node).trim() === '' && !(node.children ?? []).some((child) => child.type === 'upload')

const blockOf = (node: Node): string | null => (node.type === 'block' ? (node.fields?.blockType ?? null) : null)

const isWide = (node: Node): boolean => {
  const block = blockOf(node)
  if (block === 'image') return node.fields?.layout === 'wide'
  if (block === 'gallery') return node.fields?.columns !== '2' && ((node.fields?.items as unknown[] | undefined)?.length ?? 0) > 2
  return false
}

/** An entry's text in pieces, in order. In a decree every paragraph at the top level is numbered, notes and headings between them not. */
export function piecesOf(content: Article['content'] | null | undefined, decree: boolean): Piece[] {
  const pieces: Piece[] = []
  let paragraphs = 0
  let schedules = 0
  for (const node of nodesOf(content)) {
    if (blank(node)) continue
    const last = pieces[pieces.length - 1]
    const block = blockOf(node)
    if (block === 'callout') pieces.push({ kind: 'callout', node })
    else if (block === 'sanctions') pieces.push({ kind: 'sanctions', number: decree ? (schedules += 1) : null, node })
    else if (isWide(node)) pieces.push({ kind: 'wide', nodes: [node] })
    else if (decree && node.type === 'paragraph') pieces.push({ kind: 'paragraph', number: (paragraphs += 1), nodes: [node] })
    // The points under a paragraph are the paragraph's.
    else if (last?.kind === 'paragraph' && node.type === 'list') last.nodes.push(node)
    else if (last?.kind === 'text') last.nodes.push(node)
    else pieces.push({ kind: 'text', nodes: [node] })
  }
  return pieces
}

export type Digest = {
  /** The paragraphs the front prints, numbered in a decree. */
  paragraphs: { number: number | null; nodes: Node[] }[]
  /** How many there are in all. */
  of: number
  schedules: number
  /** Nothing of the text is left out but notes, schedules and pictures. */
  whole: boolean
}

/** The most a front prints of an entry, in characters and in paragraphs. */
const MOST = { decree: { text: 1600, paragraphs: 8 }, other: { text: 700, paragraphs: 4 } }

/**
 * The start of an entry for the front page: whole paragraphs, as many as
 * fit. The first is printed however long it is, up to a length no front
 * should give one paragraph; then none is, and the page says "Read …".
 */
export function digestOf(content: Article['content'] | null | undefined, decree: boolean): Digest {
  const pieces = piecesOf(content, decree)
  const most = MOST[decree ? 'decree' : 'other']
  const all: Digest['paragraphs'] = decree
    ? pieces.flatMap((piece) => (piece.kind === 'paragraph' ? [{ number: piece.number, nodes: piece.nodes }] : []))
    : pieces.flatMap((piece) =>
        piece.kind === 'text'
          ? piece.nodes.filter((node) => node.type === 'paragraph' || node.type === 'list').map((node) => ({ number: null, nodes: [node] }))
          : [],
      )
  const paragraphs: Digest['paragraphs'] = []
  let length = 0
  for (const paragraph of all) {
    length += paragraph.nodes.reduce((sum, node) => sum + textOf(node).length, 0)
    if (paragraphs.length === most.paragraphs || (length > most.text && (paragraphs.length > 0 || length > most.text * 1.5))) break
    paragraphs.push(paragraph)
  }
  return {
    paragraphs,
    of: all.length,
    schedules: pieces.filter((piece) => piece.kind === 'sanctions').length,
    whole: paragraphs.length === all.length,
  }
}

/** Every link in a piece of text, in order, each address once. */
export function linksIn(nodes: Node[]): Node[] {
  const seen = new Set<string>()
  const found: Node[] = []
  const visit = (node: Node) => {
    if (node.type === 'link' || node.type === 'autolink') {
      const key = node.fields?.linkType === 'internal' ? JSON.stringify((node.fields.doc as { relationTo?: string; value?: { id?: unknown } })?.value?.id ?? node.fields.doc) : (node.fields?.url ?? '')
      if (key && !seen.has(key)) {
        seen.add(key)
        found.push(node)
      }
      return
    }
    node.children?.forEach(visit)
  }
  nodes.forEach(visit)
  return found
}
