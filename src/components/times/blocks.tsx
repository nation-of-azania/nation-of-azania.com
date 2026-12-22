import type { SerializedHeadingNode, SerializedQuoteNode } from '@payloadcms/richtext-lexical'
import NextImage from 'next/image'
import type { CSSProperties, ReactNode } from 'react'

import { DiscordBlock } from '@/blocks/components/Discord'
import { EmbedBlock } from '@/blocks/components/Embed'
import { LitematicBlock } from '@/blocks/components/Litematic'
import { Model3DBlock } from '@/blocks/components/Model3D'
import { SanctionsBlock } from '@/blocks/components/Sanctions'
import { cn, resolveImage, resolveMedia } from '@/blocks/components/shared'
import type {
  CalloutBlockType,
  DiscordBlockType,
  EmbedBlockType,
  GalleryBlockType,
  ImageBlockType,
  LitematicBlockType,
  Model3DBlockType,
  QuoteBlockType,
  SanctionsBlockType,
} from '@/payload-types'

/**
 * The parts of a text the Times sets its own way, given to RichText's
 * converters for this design only (src/components/RichText.tsx): pictures
 * flat on the paper with a line under them, quotations large between rules,
 * notices under a black bar. All of it reads the style slots, so GirlieTea's
 * come out in berry and a guest's in cobalt.
 */

const CAPTION = 'mt-[9px] font-desk text-[14px] leading-normal text-(--story-quiet)'

/** Past this a quotation is a passage, and set to be read. */
const LONG = 180

const quotation = (length: number) =>
  length > LONG
    ? 'font-story text-[22px] font-medium leading-[1.4] md:text-[25px]'
    : 'text-balance font-news text-[length:calc(29px*var(--headline-size))] font-semibold leading-[1.12] tracking-[calc(var(--headline-tight)*-0.014em)] md:text-[length:calc(36px*var(--headline-size))]'

const RULED = 'my-[38px] border-b border-t-4 border-b-(--accent) border-t-(--accent) pb-[22px] pt-5'

/** A quote, with whoever said it. */
function Quote({ quote, attribution, attributionTitle }: QuoteBlockType) {
  if (!quote) return null
  return (
    <figure className={RULED}>
      <blockquote className={cn('whitespace-pre-line', quotation(quote.length))}>{quote}</blockquote>
      {attribution || attributionTitle ? (
        <figcaption className="mt-3.5 font-desk text-[15px] leading-normal text-(--story-quiet)">
          {attribution ? <strong className="font-bold text-(--story-ink)">{attribution}</strong> : null}
          {attribution && attributionTitle ? ', ' : null}
          {attributionTitle}
        </figcaption>
      ) : null}
    </figure>
  )
}

const CALLOUTS: Record<CalloutBlockType['style'], string> = {
  decree: 'Decree',
  note: 'Note',
  warning: 'Warning',
}

/** A notice: under a bar of ink, a decree's centred like the document it quotes, a warning's in red. */
function Callout({ style, title, body }: CalloutBlockType) {
  const decree = style === 'decree'
  return (
    <aside
      className={cn(
        'my-9 border-t-4 bg-(--accent-wash) px-5 pb-6 pt-4 md:px-7',
        style === 'warning' ? 'border-(--accent-ink)' : 'border-(--accent)',
        decree && 'border-b-4 py-7 text-center md:px-12',
      )}
      role="note"
    >
      <p
        className={cn(
          'font-label text-[15px] font-bold leading-normal',
          style === 'note' ? 'text-(--story-quiet)' : 'text-(--accent-ink)',
        )}
      >
        {CALLOUTS[style] ?? CALLOUTS.note}
      </p>
      {title ? (
        <p className="mt-1 text-balance font-news font-(--headline-weight) text-[length:calc(26px*var(--headline-size))] leading-[1.12]">
          {title}
        </p>
      ) : null}
      <p className="mt-2 whitespace-pre-line text-lg leading-[1.5]">{body}</p>
    </aside>
  )
}

/** A picture in the column; a wide one runs on into the empty margin beside it. */
function Picture({ image, caption, layout }: ImageBlockType) {
  const wide = layout === 'wide'
  const resolved = resolveImage(resolveMedia(image), wide ? 'hero' : 'card')
  if (!resolved) return null
  return (
    <figure
      className={cn('my-9', wide && 'max-md:-mx-[18px] lg:-mr-[max(0px,min(240px,100vw-992px))]')}
    >
      <NextImage
        alt={resolved.alt}
        className="h-auto w-full bg-(--accent-wash)"
        height={resolved.height}
        sizes={wide ? '(min-width: 1024px) 900px, 100vw' : '(min-width: 768px) 660px, 100vw'}
        src={resolved.src}
        width={resolved.width}
      />
      {caption ? <figcaption className={cn(CAPTION, wide && 'max-md:mx-[18px]')}>{caption}</figcaption> : null}
    </figure>
  )
}

/** Several pictures, in rows that end where the column does. */
function Pictures({ items, columns }: GalleryBlockType) {
  const plates = (items ?? []).flatMap((item, index) => {
    const image = resolveImage(resolveMedia(item.image), 'card')
    return image ? [{ caption: item.caption, image, key: item.id ?? String(index) }] : []
  })
  if (plates.length === 0) return null
  const three = columns !== '2' && plates.length > 2
  return (
    <div className={cn('my-9 grid grid-cols-2 gap-x-3.5 gap-y-5', three && 'md:grid-cols-3')}>
      {plates.map((plate) => (
        <figure className="min-w-0 last:odd:max-md:col-span-2" key={plate.key}>
          <NextImage
            alt={plate.image.alt}
            className="aspect-[4/3] w-full bg-(--accent-wash) object-cover"
            height={plate.image.height}
            sizes={three ? '(min-width: 768px) 212px, 50vw' : '(min-width: 768px) 325px, 50vw'}
            src={plate.image.src}
            width={plate.image.width}
          />
          {plate.caption ? <figcaption className={CAPTION}>{plate.caption}</figcaption> : null}
        </figure>
      ))}
    </div>
  )
}

/**
 * The exhibits (a film, a link, a model, a build, a Discord conversation, a
 * sanction list) are drawn in the site's base dress, the Gazette's sand, sea
 * and saffron, or in the design's `--design-*`. Here the same names mean the
 * Times' paper, ink and hairlines, or a style's, so the frame around them is
 * this paper's and the exhibit inside is what it is everywhere.
 */
const REDRESSED = {
  '--color-sand-100': 'var(--accent-wash)',
  '--color-sand-300': 'var(--accent-wash)',
  '--color-sea-700': 'var(--story-ink)',
  '--color-sea-800': 'var(--accent-wash)',
  '--color-saffron-400': 'var(--hairline)',
  '--color-saffron-600': 'var(--accent-ink)',
  '--color-ink-400': 'var(--story-quiet)',
  '--color-ink-500': 'var(--story-quiet)',
  '--font-display': 'var(--font-news)',
  '--design-ink': 'var(--story-ink)',
  '--design-muted': 'var(--story-quiet)',
  '--design-accent': 'var(--accent-ink)',
  '--design-link': 'var(--accent-ink)',
  '--seal-ink': 'var(--accent-ink)',
} as CSSProperties

const Exhibit = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div
    className={cn(
      '[&_figcaption]:mt-[9px]! [&_figcaption]:max-w-none! [&_figcaption]:text-left! [&_figcaption]:font-desk',
      className,
    )}
    style={REDRESSED}
  >
    {children}
  </div>
)

/** The paper sets no label in spaced capitals, and an exhibit's are no exception. */
const LABELS =
  'font-desk leading-normal [&_.uppercase]:text-[13px]! [&_.uppercase]:normal-case! [&_.uppercase]:tracking-normal!'

export const TIMES_BLOCKS = {
  callout: ({ node }: { node: { fields: CalloutBlockType } }) => <Callout {...node.fields} />,
  quote: ({ node }: { node: { fields: QuoteBlockType } }) => <Quote {...node.fields} />,
  image: ({ node }: { node: { fields: ImageBlockType } }) => <Picture {...node.fields} />,
  gallery: ({ node }: { node: { fields: GalleryBlockType } }) => <Pictures {...node.fields} />,
  embed: ({ node }: { node: { fields: EmbedBlockType } }) => (
    <Exhibit className={LABELS}>
      <EmbedBlock {...node.fields} />
    </Exhibit>
  ),
  litematic: ({ node }: { node: { fields: LitematicBlockType } }) => (
    <Exhibit className={LABELS}>
      <LitematicBlock {...node.fields} />
    </Exhibit>
  ),
  model3d: ({ node }: { node: { fields: Model3DBlockType } }) => (
    <Exhibit className={LABELS}>
      <Model3DBlock {...node.fields} />
    </Exhibit>
  ),
  sanctions: ({ node }: { node: { fields: SanctionsBlockType } }) => (
    <Exhibit className={LABELS}>
      <SanctionsBlock {...node.fields} />
    </Exhibit>
  ),
  discord: ({ node }: { node: { fields: DiscordBlockType } }) => (
    <Exhibit>
      <DiscordBlock {...node.fields} />
    </Exhibit>
  ),
}

type Nodes = { nodesToJSX: (args: { nodes: SerializedHeadingNode['children'] }) => ReactNode }

const lengthOf = (node: { children?: unknown }): number =>
  ((node.children as { text?: string; children?: unknown }[] | undefined) ?? []).reduce(
    (sum, child) => sum + (child.text?.length ?? 0) + lengthOf(child),
    0,
  )

export const TIMES_NODES = {
  /** A heading in the text is never the page's title, which stands above it: the largest is a second. */
  heading: ({ node, nodesToJSX }: { node: SerializedHeadingNode } & Nodes) => {
    const Tag = node.tag === 'h1' ? 'h2' : node.tag
    return <Tag>{nodesToJSX({ nodes: node.children })}</Tag>
  },
  /** A quotation in the text. */
  quote: ({ node, nodesToJSX }: { node: SerializedQuoteNode } & Nodes) => (
    <blockquote className={cn(RULED, quotation(lengthOf(node)))}>{nodesToJSX({ nodes: node.children })}</blockquote>
  ),
}
