import type { SerializedHeadingNode } from '@payloadcms/richtext-lexical'
import type { ReactNode } from 'react'

import { DiscordBlock } from '@/blocks/components/Discord'
import { EmbedBlock } from '@/blocks/components/Embed'
import { LitematicBlock } from '@/blocks/components/Litematic'
import { Model3DBlock } from '@/blocks/components/Model3D'
import { cn, resolveMedia } from '@/blocks/components/shared'
import type {
  CalloutBlockType,
  DiscordBlockType,
  EmbedBlockType,
  GalleryBlockType,
  ImageBlockType,
  LitematicBlockType,
  Media,
  Model3DBlockType,
  QuoteBlockType,
  SanctionsBlockType,
} from '@/payload-types'

import { hasPicture, Picture } from './pictures'
import { ScheduleInText } from './Schedule'

/**
 * The parts of a text the Gazette sets its own way, given to RichText's
 * converters for this design only (src/components/RichText.tsx): pictures
 * flat on the paper with a line under them, quotations under a bar of ink,
 * exhibits in ink and hairlines. A callout or a sanction list in the text
 * itself has a row of its own on the strip (./Text.tsx); what is here draws
 * one inside a panel, where there is no strip.
 */

/** Past this a quotation is a passage, and set to be read. */
const LONG = 180

const CALLOUTS: Record<CalloutBlockType['style'], string> = { decree: 'Decree', note: 'Note', warning: 'Warning' }

function Callout({ style, title, body }: CalloutBlockType) {
  return (
    <aside className={cn('gz-callout', style === 'warning' && 'gz-warning', style === 'decree' && 'gz-decree')}>
      <p>{CALLOUTS[style] ?? CALLOUTS.note}</p>
      {title ? <h2>{title}</h2> : null}
      <p>{body}</p>
    </aside>
  )
}

function Quote({ quote, attribution, attributionTitle }: QuoteBlockType) {
  if (!quote) return null
  return (
    <figure className={cn('gz-saying', quote.length > LONG && 'gz-passage')}>
      <blockquote className="gz-said">{quote}</blockquote>
      {attribution || attributionTitle ? (
        <figcaption>
          {attribution ? <strong>{attribution}</strong> : null}
          {attributionTitle}
        </figcaption>
      ) : null}
    </figure>
  )
}

function Shot({ image, caption, layout }: ImageBlockType) {
  const media = resolveMedia(image)
  if (!hasPicture(media)) return null
  return (
    <figure className="gz-figure">
      <Picture
        className="gz-picture"
        media={media}
        sizes={layout === 'wide' ? '(min-width: 1064px) 960px, 82vw' : '(min-width: 800px) 616px, 82vw'}
      />
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  )
}

function Gallery({ items, columns }: GalleryBlockType) {
  const plates = (items ?? []).flatMap((item, index) => {
    const media = resolveMedia(item.image as Media | number | null)
    return hasPicture(media) ? [{ caption: item.caption, media, key: item.id ?? String(index) }] : []
  })
  if (plates.length === 0) return null
  const three = columns !== '2' && plates.length > 2
  return (
    <div className={cn('gz-gallery', three && 'gz-three')}>
      {plates.map((plate) => (
        <figure className="gz-figure" key={plate.key}>
          <Picture
            className="gz-picture"
            media={plate.media}
            sizes={three ? '(min-width: 1000px) 310px, (min-width: 480px) 40vw, 80vw' : '(min-width: 480px) 40vw, 80vw'}
          />
          {plate.caption ? <figcaption>{plate.caption}</figcaption> : null}
        </figure>
      ))}
    </div>
  )
}

const Exhibit = ({ children }: { children: ReactNode }) => <div className="gz-exhibit">{children}</div>

export const GAZETTE_BLOCKS = {
  callout: ({ node }: { node: { fields: CalloutBlockType } }) => <Callout {...node.fields} />,
  quote: ({ node }: { node: { fields: QuoteBlockType } }) => <Quote {...node.fields} />,
  image: ({ node }: { node: { fields: ImageBlockType } }) => <Shot {...node.fields} />,
  gallery: ({ node }: { node: { fields: GalleryBlockType } }) => <Gallery {...node.fields} />,
  sanctions: ({ node }: { node: { fields: SanctionsBlockType } }) => <ScheduleInText {...node.fields} />,
  embed: ({ node }: { node: { fields: EmbedBlockType } }) => (
    <Exhibit>
      <EmbedBlock {...node.fields} />
    </Exhibit>
  ),
  litematic: ({ node }: { node: { fields: LitematicBlockType } }) => (
    <Exhibit>
      <LitematicBlock {...node.fields} />
    </Exhibit>
  ),
  model3d: ({ node }: { node: { fields: Model3DBlockType } }) => (
    <Exhibit>
      <Model3DBlock {...node.fields} />
    </Exhibit>
  ),
  discord: ({ node }: { node: { fields: DiscordBlockType } }) => (
    <Exhibit>
      <DiscordBlock {...node.fields} />
    </Exhibit>
  ),
}

type Nodes = { nodesToJSX: (args: { nodes: SerializedHeadingNode['children'] }) => ReactNode }

export const GAZETTE_NODES = {
  /** A heading in the text is never the page's title, which stands above it: the largest is a second. */
  heading: ({ node, nodesToJSX }: { node: SerializedHeadingNode } & Nodes) => {
    const Tag = node.tag === 'h1' ? 'h2' : node.tag
    return <Tag>{nodesToJSX({ nodes: node.children })}</Tag>
  },
}
