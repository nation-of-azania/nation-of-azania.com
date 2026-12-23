import type { SerializedAutoLinkNode, SerializedLinkNode } from '@payloadcms/richtext-lexical'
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
 * The parts of a text an article in Azeegle News sets its own way, given
 * to RichText's converters for this design only (src/components/RichText.tsx).
 * Everything wears Azeegle's colours and none of Azania's, and a "decree"
 * is a notice like any other, since no firm issues one: the centred frame
 * of an official instrument is not to be had in a firm's article.
 */

const CAPTION = 'mt-[9px] font-body text-[14px] leading-normal text-azeegle-mute'
const HEAD = 'font-azeegle'

function Quote({ quote, attribution, attributionTitle }: QuoteBlockType) {
  if (!quote) return null
  return (
    <figure className="my-9 border-l-4 border-azeegle-lamp pl-5 md:pl-7">
      <blockquote
        className={cn(
          'whitespace-pre-line text-balance',
          quote.length > 180 ? 'text-[21px] leading-[1.42] md:text-[23px]' : cn(HEAD, 'text-[24px] font-medium leading-[1.2] md:text-[28px]'),
        )}
      >
        {quote}
      </blockquote>
      {attribution || attributionTitle ? (
        <figcaption className="mt-3 font-body text-[15px] leading-normal text-azeegle-mute">
          {attribution ? <strong className="font-bold text-azeegle-ink">{attribution}</strong> : null}
          {attribution && attributionTitle ? ', ' : null}
          {attributionTitle}
        </figcaption>
      ) : null}
    </figure>
  )
}

/** What a firm may call its boxes. A decree is the Government's to make, so here the word isn't used. */
const CALLOUTS: Record<CalloutBlockType['style'], string> = {
  decree: 'Notice',
  note: 'Note',
  warning: 'Warning',
}

/** A box in the text: a plain well, set from the left like the text around it. */
function Callout({ style, title, body }: CalloutBlockType) {
  return (
    <aside className="my-9 rounded-2xl bg-azeegle-haze px-5 pb-5 pt-4 md:px-7" role="note">
      <p className="font-body text-[14px] font-bold leading-normal text-azeegle-mute">{CALLOUTS[style] ?? CALLOUTS.note}</p>
      {title ? <p className={cn(HEAD, 'mt-1 text-balance text-[22px] font-medium leading-[1.18]')}>{title}</p> : null}
      <p className="mt-2 whitespace-pre-line text-[18px] leading-[1.5]">{body}</p>
    </aside>
  )
}

function Picture({ image, caption, layout }: ImageBlockType) {
  const wide = layout === 'wide'
  const resolved = resolveImage(resolveMedia(image), wide ? 'hero' : 'card')
  if (!resolved) return null
  return (
    <figure className={cn('my-9', wide && 'lg:-mr-[max(0px,min(200px,100vw-1000px))]')}>
      <NextImage
        alt={resolved.alt}
        className="h-auto w-full rounded-2xl bg-azeegle-haze"
        height={resolved.height}
        sizes={wide ? '(min-width: 1024px) 880px, 100vw' : '(min-width: 768px) 680px, 100vw'}
        src={resolved.src}
        width={resolved.width}
      />
      {caption ? <figcaption className={CAPTION}>{caption}</figcaption> : null}
    </figure>
  )
}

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
            className="aspect-[4/3] w-full rounded-xl bg-azeegle-haze object-cover"
            height={plate.image.height}
            sizes={three ? '(min-width: 768px) 220px, 50vw' : '(min-width: 768px) 333px, 50vw'}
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
 * sanction list) are drawn in the site's base dress, sand, indigo and
 * saffron. Here those names mean Azeegle's haze, ink and sky, so the frame
 * around an exhibit is this page's and none of Azania's colours is lent
 * to it.
 */
const REDRESSED = {
  '--color-sand-100': 'var(--color-azeegle-haze)',
  '--color-sand-300': 'var(--color-azeegle-sky)',
  '--color-sea-700': 'var(--color-azeegle-ink)',
  '--color-sea-800': 'var(--color-azeegle-haze)',
  '--color-sea-900': 'var(--color-azeegle-ink)',
  '--color-saffron-400': 'var(--color-azeegle-sky)',
  '--color-saffron-600': 'var(--color-azeegle-mute)',
  '--color-ink-400': 'var(--color-azeegle-mute)',
  '--color-ink-500': 'var(--color-azeegle-mute)',
  '--font-display': 'var(--font-azeegle)',
  '--design-ink': 'var(--color-azeegle-ink)',
  '--design-muted': 'var(--color-azeegle-mute)',
  '--design-accent': 'var(--color-azeegle-ink)',
  '--design-link': 'var(--color-azeegle-ink)',
  '--seal-ink': 'var(--color-azeegle-ink)',
} as CSSProperties

const Exhibit = ({ children }: { children: ReactNode }) => (
  <div
    className="font-body leading-normal [&_.uppercase]:text-[13px]! [&_.uppercase]:normal-case! [&_.uppercase]:tracking-normal! [&_figcaption]:mt-[9px]! [&_figcaption]:max-w-none! [&_figcaption]:text-left!"
    style={REDRESSED}
  >
    {children}
  </div>
)

export const HUB_BLOCKS = {
  callout: ({ node }: { node: { fields: CalloutBlockType } }) => <Callout {...node.fields} />,
  quote: ({ node }: { node: { fields: QuoteBlockType } }) => <Quote {...node.fields} />,
  image: ({ node }: { node: { fields: ImageBlockType } }) => <Picture {...node.fields} />,
  gallery: ({ node }: { node: { fields: GalleryBlockType } }) => <Pictures {...node.fields} />,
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
  sanctions: ({ node }: { node: { fields: SanctionsBlockType } }) => (
    <Exhibit>
      <SanctionsBlock {...node.fields} />
    </Exhibit>
  ),
}

/** What a link in a firm's text is to a search engine and to the page it opens: somebody else's, unvouched for. */
export const HUB_REL = 'nofollow ugc noopener noreferrer'

/** Only addresses a reader can follow safely: the web, mail, or a path on this site. */
const safeHref = (raw: string | null | undefined): string => {
  const href = (raw ?? '').trim()
  return /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(href) ? href : '#'
}

type Convert = (args: { nodes: unknown[] }) => ReactNode[]

/**
 * A link in a foreign firm's text. One the firm typed in goes out marked
 * as user-made and not to be followed; one to an article or a page of this
 * site is the site's own address, and is left as it is.
 */
export const hubLinks = (internalDocToHref: (args: { linkNode: SerializedLinkNode }) => string) => ({
  autolink: ({ node, nodesToJSX }: { node: SerializedAutoLinkNode; nodesToJSX: Convert }) => (
    <a href={safeHref(node.fields.url)} rel={HUB_REL} target={node.fields.newTab ? '_blank' : undefined}>
      {nodesToJSX({ nodes: node.children })}
    </a>
  ),
  link: ({ node, nodesToJSX }: { node: SerializedLinkNode; nodesToJSX: Convert }) => {
    const internal = node.fields.linkType === 'internal'
    return (
      <a
        href={internal ? internalDocToHref({ linkNode: node }) : safeHref(node.fields.url)}
        rel={internal ? undefined : HUB_REL}
        target={node.fields.newTab ? '_blank' : undefined}
      >
        {nodesToJSX({ nodes: node.children })}
      </a>
    )
  },
})
