import type {
  DefaultNodeTypes,
  SerializedBlockNode,
  SerializedLinkNode,
} from '@payloadcms/richtext-lexical'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

import {
  type JSXConvertersFunction,
  LinkJSXConverter,
  RichText as PayloadRichText,
} from '@payloadcms/richtext-lexical/react'

import type { StyleId } from '@/contexts/styles'
import type {
  Article,
  CalloutBlockType,
  DiscordBlockType,
  EmbedBlockType,
  GalleryBlockType,
  ImageBlockType,
  LitematicBlockType,
  MapBlockType,
  Model3DBlockType,
  PanelBlockType,
  Page,
  QuoteBlockType,
  SanctionsBlockType,
  SkinBlockType,
} from '@/payload-types'

import { CalloutBlock } from '@/blocks/components/Callout'
import { DiscordBlock } from '@/blocks/components/Discord'
import { EmbedBlock } from '@/blocks/components/Embed'
import { GalleryBlock } from '@/blocks/components/Gallery'
import { ImageBlock } from '@/blocks/components/Image'
import { LitematicBlock } from '@/blocks/components/Litematic'
import { MapBlock } from '@/blocks/components/Map'
import { Model3DBlock } from '@/blocks/components/Model3D'
import { PanelBlock } from '@/blocks/components/Panel'
import { QuoteBlock } from '@/blocks/components/Quote'
import { SanctionsBlock } from '@/blocks/components/Sanctions'
import { cn, type Tone, type Voice } from '@/blocks/components/shared'
import { SkinBlock } from '@/blocks/components/Skin'
import { TIMES_BLOCKS, TIMES_NODES } from '@/components/times/blocks'
import { UNDERGROUND_BLOCKS } from '@/components/underground/blocks'

type ContentBlocks =
  | CalloutBlockType
  | DiscordBlockType
  | EmbedBlockType
  | GalleryBlockType
  | ImageBlockType
  | LitematicBlockType
  | MapBlockType
  | Model3DBlockType
  | PanelBlockType
  | QuoteBlockType
  | SanctionsBlockType
  | SkinBlockType

type NodeTypes = DefaultNodeTypes | SerializedBlockNode<ContentBlocks>

/** Maps internal Lexical links (depth-populated docs) to frontend routes. */
function internalDocToHref({ linkNode }: { linkNode: SerializedLinkNode }): string {
  const doc = linkNode.fields.doc
  if (!doc || !doc.value || typeof doc.value !== 'object') return '#'
  const slug = typeof doc.value.slug === 'string' && doc.value.slug.length > 0 ? doc.value.slug : null
  if (!slug) return '#'
  if (doc.relationTo === 'articles') {
    const section = 'section' in doc.value && doc.value.section === 'times' ? 'times' : 'government'
    return section === 'times' ? `/times/${slug}` : `/gov/articles/${slug}`
  }
  if (doc.relationTo === 'pages') return `/gov/${slug}`
  return '#'
}

/**
 * The converter map, built for the paper the text is set in: most blocks
 * look the same everywhere, but a figure that follows its paper's voice (the
 * map, the skin) is told which paper, and which style the record wears. The
 * underground press prints most of them its own way, in its one ink, and the
 * Times sets them in its own type, with a heading and a quotation to match.
 */
const convertersFor =
  (voice: Voice): JSXConvertersFunction<NodeTypes> =>
  ({ defaultConverters }) => ({
    ...defaultConverters,
    ...LinkJSXConverter({ internalDocToHref }),
    ...(voice.tone === 'times' ? TIMES_NODES : {}),
    blocks: {
      callout: ({ node }) => <CalloutBlock {...node.fields} />,
      discord: ({ node }) => <DiscordBlock {...node.fields} />,
      embed: ({ node }) => <EmbedBlock {...node.fields} />,
      gallery: ({ node }) => <GalleryBlock {...node.fields} />,
      image: ({ node }) => <ImageBlock {...node.fields} />,
      litematic: ({ node }) => <LitematicBlock {...node.fields} />,
      map: ({ node }) => <MapBlock {...node.fields} {...voice} />,
      model3d: ({ node }) => <Model3DBlock {...node.fields} />,
      // The panel's content is a Lexical document of its own: its nodes are
      // drawn by these same converters, so a block inside looks as it does
      // outside. (The block's `tone` is its tint; the paper's is the voice's.)
      panel: ({ node, nodesToJSX }) => {
        const { tone: tint, label, content } = node.fields
        return (
          <PanelBlock label={label} tint={tint} {...voice}>
            {nodesToJSX({ nodes: content?.root?.children ?? [], parent: node })}
          </PanelBlock>
        )
      },
      quote: ({ node }) => <QuoteBlock {...node.fields} />,
      sanctions: ({ node }) => <SanctionsBlock {...node.fields} />,
      skin: ({ node }) => <SkinBlock {...node.fields} {...voice} />,
      ...(voice.tone === 'underground' ? UNDERGROUND_BLOCKS : {}),
      ...(voice.tone === 'times' ? TIMES_BLOCKS : {}),
    },
    // Nodes/blocks without a converter render nothing instead of crashing or
    // emitting the library's "unknown node" chip.
    unknown: () => null,
  })

/**
 * Prose typography for the default Lexical nodes, in two tones. The default
 * JSX converters emit classless tags (p, h1–h6, a, blockquote, hr, img), while
 * every element from our block components carries a class — so scoping these
 * selectors with `:not([class])` styles the prose without leaking into blocks.
 * Lists are the exception: the library puts `list-*` classes on ul/ol.
 *
 * NB: both variants are written out as literal class strings — Tailwind's
 * scanner only sees literals, so the tone cannot be interpolated.
 */
const STRUCTURE = cn(
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:font-semibold',
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:tracking-tight',
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:leading-tight',
  '[&_h1:not([class])]:text-4xl',
  '[&_h2:not([class])]:text-3xl',
  '[&_h3:not([class])]:text-2xl',
  '[&_h4:not([class])]:text-xl',
  '[&_:is(h5,h6):not([class])]:text-lg',
  '[&_:is(h1,h2):not([class])]:mt-10',
  '[&_:is(h1,h2):not([class])]:mb-4',
  '[&_:is(h3,h4):not([class])]:mt-8',
  '[&_:is(h3,h4):not([class])]:mb-3',
  '[&_:is(h5,h6):not([class])]:mt-6',
  '[&_:is(h5,h6):not([class])]:mb-2',
  '[&_p:not([class])]:my-5',
  '[&_p:not([class])]:leading-relaxed',
  '[&_a:not([class])]:underline',
  '[&_a:not([class])]:underline-offset-2',
  '[&_blockquote:not([class])]:my-6',
  '[&_blockquote:not([class])]:border-l-2',
  '[&_blockquote:not([class])]:pl-5',
  '[&_blockquote:not([class])]:italic',
  '[&_ul.list-bullet]:my-5',
  '[&_ul.list-bullet]:list-disc',
  '[&_ul.list-bullet]:pl-6',
  '[&_ol.list-number]:my-5',
  '[&_ol.list-number]:list-decimal',
  '[&_ol.list-number]:pl-6',
  '[&_li_ul.list-bullet]:my-1',
  '[&_li_ol.list-number]:my-1',
  '[&_li]:my-1.5',
  '[&_hr:not([class])]:mx-auto',
  '[&_hr:not([class])]:my-10',
  '[&_hr:not([class])]:w-24',
  '[&_code:not([class])]:px-1',
  '[&_code:not([class])]:py-0.5',
  '[&_code:not([class])]:text-[0.9em]',
  '[&_img:not([class])]:h-auto',
  '[&_img:not([class])]:max-w-full',
  '[&_img:not([class])]:border',
  '[&_:is(img,picture):not([class])]:my-8',
  '[&_picture_img:not([class])]:my-0',
  '[&>*:first-child]:mt-0!',
  '[&>*:last-child]:mb-0!',
)

// The Gazette and the Times read their accents from the style slots
// (src/components/styles/slots.ts), so prose inside a styled record follows it.
const GAZETTE_TONE = cn(
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:font-display',
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:text-sea-900',
  '[&_a:not([class])]:text-sea-700',
  '[&_a:not([class])]:decoration-(--accent)',
  '[&_a:not([class]):hover]:text-sea-800',
  '[&_a:not([class]):hover]:decoration-(--accent-ink)',
  '[&_blockquote:not([class])]:border-(--accent)',
  '[&_blockquote:not([class])]:text-ink-700',
  '[&_li::marker]:text-(--accent-ink)',
  '[&_hr:not([class])]:border-(--accent)',
  '[&_code:not([class])]:bg-sand-200',
  '[&_img:not([class])]:border-sand-300',
)

// The Times sets its text by itself, not over STRUCTURE: Newsreader at a
// newspaper's reading size, headings in its headline face (sized by the
// style, src/components/styles/slots.ts), a quotation from the text large
// between a black rule and a thin one, and a longer one a size down.
const TIMES_TONE = cn(
  'font-story text-[19px] leading-[1.52] md:text-[21px] md:leading-[1.56]',
  '[&_p:not([class])]:mb-[22px]',
  '[&_p:not([class])]:text-pretty',
  '[&_:is(h2,h3,h4,h5,h6):not([class])]:font-news',
  '[&_:is(h2,h3,h4,h5,h6):not([class])]:font-(--headline-weight)',
  '[&_:is(h2,h3,h4,h5,h6):not([class])]:tracking-[calc(var(--headline-tight)*-0.014em)]',
  '[&_:is(h2,h3,h4,h5,h6):not([class])]:text-balance',
  '[&_h2:not([class])]:text-[length:calc(var(--headline-size)*31px)]',
  'md:[&_h2:not([class])]:text-[length:calc(var(--headline-size)*36px)]',
  '[&_h3:not([class])]:text-[length:calc(var(--headline-size)*26px)]',
  'md:[&_h3:not([class])]:text-[length:calc(var(--headline-size)*28px)]',
  '[&_:is(h4,h5,h6):not([class])]:text-[length:calc(var(--headline-size)*22px)]',
  '[&_:is(h2,h3,h4,h5,h6):not([class])]:leading-[1.1]',
  '[&_h2:not([class])]:mt-[52px]',
  '[&_:is(h3,h4,h5,h6):not([class])]:mt-9',
  '[&_h2:not([class])]:mb-4',
  '[&_:is(h3,h4,h5,h6):not([class])]:mb-2.5',
  // A heading right under another belongs to it.
  '[&_h2:not([class])+h3]:-mt-2',
  '[&_a:not([class])]:text-(--accent-ink)',
  '[&_a:not([class])]:underline',
  '[&_a:not([class])]:decoration-1',
  '[&_a:not([class])]:underline-offset-[3px]',
  '[&_a:not([class]):hover]:text-(--story-ink)',
  '[&_ul.list-bullet]:mb-[22px]',
  '[&_ul.list-bullet]:list-[square]',
  '[&_ul.list-bullet]:pl-6',
  '[&_ol.list-number]:mb-[22px]',
  '[&_ol.list-number]:list-decimal',
  '[&_ol.list-number]:pl-8',
  '[&_li_:is(ul,ol)]:mb-0',
  '[&_li]:mb-1.5',
  '[&_li::marker]:text-(--accent-ink)',
  '[&_ol.list-number>li::marker]:font-bold',
  '[&_hr:not([class])]:my-10',
  '[&_hr:not([class])]:w-[72px]',
  '[&_hr:not([class])]:border-t-4',
  '[&_hr:not([class])]:border-(--accent)',
  '[&_code:not([class])]:bg-(--accent-wash)',
  '[&_code:not([class])]:px-1',
  '[&_code:not([class])]:py-0.5',
  '[&_code:not([class])]:text-[0.85em]',
  '[&_:is(img,picture):not([class])]:my-8',
  '[&_img:not([class])]:h-auto',
  '[&_img:not([class])]:max-w-full',
  '[&_picture_img:not([class])]:my-0',
  '[&>*:first-child]:mt-0!',
  '[&>*:last-child]:mb-0!',
)

/** The first letter of a Times story: three lines deep, in the nameplate's blackletter. */
const INITIAL = cn(
  '[&>p:first-child]:first-letter:float-left',
  '[&>p:first-child]:first-letter:font-nameplate',
  '[&>p:first-child]:first-letter:font-bold',
  '[&>p:first-child]:first-letter:text-[92px]',
  'md:[&>p:first-child]:first-letter:text-[104px]',
  '[&>p:first-child]:first-letter:leading-[0.72]',
  '[&>p:first-child]:first-letter:pt-2',
  'md:[&>p:first-child]:first-letter:pt-[9px]',
  '[&>p:first-child]:first-letter:pr-3',
  '[&>p:first-child]:first-letter:text-(--accent-ink)',
)

/** The square that ends it, on the last line. */
const FULL_STOP = cn(
  "[&>p:last-child]:after:content-['']",
  '[&>p:last-child]:after:ml-1.5',
  '[&>p:last-child]:after:inline-block',
  '[&>p:last-child]:after:h-[11px]',
  '[&>p:last-child]:after:w-[11px]',
  '[&>p:last-child]:after:bg-(--accent-ink)',
)

/**
 * Whether a story opens on a paragraph an initial can stand in, one that
 * starts with a letter and runs past the three lines beside it, and ends on
 * a paragraph for the square to close.
 */
function storyEnds(data: SerializedEditorState): string {
  const nodes = data.root.children as { type: string; children?: { text?: string }[] }[]
  const words = (node?: { type: string; children?: { text?: string }[] }) =>
    node?.type === 'paragraph' ? (node.children ?? []).map((child) => child.text ?? '').join('') : ''
  const first = words(nodes[0])
  return cn(
    first.length >= 200 && /^\p{L}/u.test(first) && INITIAL,
    words(nodes[nodes.length - 1]).trim() !== '' && FULL_STOP,
  )
}

// The International registry: record-serif headings in graphite, verdigris
// links and rules, and numbered-clause headings kept a touch quieter.
const INTERNATIONAL_TONE = cn(
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:font-record',
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:font-medium',
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:text-graphite-900',
  '[&_a:not([class])]:text-verdigris-700',
  '[&_a:not([class])]:decoration-verdigris-300',
  '[&_a:not([class]):hover]:text-verdigris-800',
  '[&_a:not([class]):hover]:decoration-verdigris-600',
  '[&_blockquote:not([class])]:border-verdigris-500',
  '[&_blockquote:not([class])]:text-graphite-700',
  '[&_li::marker]:text-verdigris-600',
  '[&_hr:not([class])]:border-paper-300',
  '[&_code:not([class])]:bg-paper-100',
  '[&_img:not([class])]:border-paper-200',
)

// The underground press: stencilled headings, the second ink under a link and
// behind a quotation, lists ticked off with a typed plus.
const UNDERGROUND_TONE = cn(
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:font-stencil',
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:font-extrabold!',
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:leading-none!',
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:tracking-normal!',
  '[&_:is(h1,h2,h3,h4,h5,h6):not([class])]:text-aniline-700',
  '[&_h2:not([class])]:text-4xl!',
  '[&_p:not([class])]:leading-[inherit]!',
  '[&_a:not([class])]:text-aniline-700',
  '[&_a:not([class])]:decoration-(--accent)',
  '[&_a:not([class])]:decoration-[3px]',
  '[&_a:not([class]):hover]:bg-(--accent)',
  '[&_a:not([class]):hover]:text-aniline-900',
  '[&_blockquote:not([class])]:border-l-[6px]!',
  '[&_blockquote:not([class])]:border-(--accent)',
  '[&_ul.list-bullet]:[list-style-type:"+__"]!',
  '[&_ul.list-bullet]:pl-9!',
  '[&_ol.list-number]:pl-9!',
  '[&_ol.list-number>li]:pl-1.5',
  '[&_ol.list-number>li::marker]:font-stencil',
  '[&_ol.list-number>li::marker]:text-xl',
  '[&_li::marker]:text-aniline-700',
  '[&_hr:not([class])]:border-t-[6px]!',
  '[&_hr:not([class])]:border-dotted!',
  '[&_hr:not([class])]:border-aniline-700',
  '[&_code:not([class])]:bg-white/50',
  '[&_img:not([class])]:border-aniline-700',
)

const TONES: Record<Tone, string> = {
  gazette: cn(STRUCTURE, GAZETTE_TONE),
  times: TIMES_TONE,
  international: cn(STRUCTURE, INTERNATIONAL_TONE),
  underground: cn(STRUCTURE, UNDERGROUND_TONE),
}

type RichTextProps = {
  className?: string
  data: Article['content'] | Page['content'] | null | undefined
  /** Prose palette: the state Gazette (default), the Azanian Times, the International registry or an underground paper. */
  tone?: Tone
  /** The style the record wears, for the blocks that draw in its colour (the map's claims); null or absent for the design's own. */
  style?: StyleId | null
  /** The text of a story, in the Times: open on a blackletter initial and close on the red square. */
  story?: boolean
}

/**
 * Renders Lexical rich text content, including every custom block (callout,
 * panel, quote, image, gallery, embed, discord, map, sanctions, skin,
 * model3d, litematic).
 * Server-safe: the only client code is the Discord block's audio/spoiler
 * island, the map's image and copy button, and the Skin/Model3D/Litematic
 * dynamic imports.
 */
export function RichText({ data, className, tone = 'gazette', style = null, story = false }: RichTextProps) {
  if (!data?.root?.children?.length) return null

  return (
    <div className={cn(TONES[tone], story && storyEnds(data as SerializedEditorState), className)}>
      <PayloadRichText
        converters={convertersFor({ tone, style })}
        data={data as SerializedEditorState}
        disableContainer
      />
    </div>
  )
}
