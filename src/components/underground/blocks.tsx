import NextImage from 'next/image'

import { DiscordBlock } from '@/blocks/components/Discord'
import { EmbedBlock } from '@/blocks/components/Embed'
import { LitematicBlock } from '@/blocks/components/Litematic'
import { Model3DBlock } from '@/blocks/components/Model3D'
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
} from '@/payload-types'

import css from './press.module.css'

/**
 * The content blocks that look the same in every other paper, as the
 * underground prints them: one ink, on whatever stock the sheet is. Handed to
 * RichText's converters for this design only (src/components/RichText.tsx).
 */

/** A quote, cut into strips and pasted down: each line on a strip of the second ink. */
function Quote({ quote, attribution, attributionTitle }: QuoteBlockType) {
  if (!quote) return null
  const credit = [attribution, attributionTitle].filter(Boolean).join(', ')
  return (
    <figure className="my-12 sm:-ml-8">
      <blockquote className="text-aniline-900">
        <p className="whitespace-pre-line font-stencil text-[1.75rem] font-extrabold leading-[1.36] sm:text-4xl sm:leading-[1.36]">
          <span className="box-decoration-clone bg-(--accent) px-3 pb-0.5 pt-1.5">{quote}</span>
        </p>
      </blockquote>
      {credit ? <figcaption className="mt-4 pl-3 text-[15px]">– {credit}</figcaption> : null}
    </figure>
  )
}

const CALLOUTS: Record<CalloutBlockType['style'], string> = {
  decree: 'Decree',
  note: 'Note',
  warning: 'Careful',
}

/** A notice in a ruled box, its label cut into the top edge; a decree is centred, a warning struck in the second ink. */
function Callout({ style, title, body }: CalloutBlockType) {
  const decree = style === 'decree'
  return (
    <aside
      className={cn(
        'relative my-10 border-[3px] border-aniline-700 px-5 pb-5 pt-7 sm:px-7',
        decree && 'text-center outline-2 outline-offset-4 outline-aniline-700',
      )}
      role="note"
    >
      <p
        className={cn(
          'absolute -top-[0.8em] px-2 pb-0.5 pt-1 font-stencil text-xl font-extrabold leading-none',
          decree ? 'left-1/2 -translate-x-1/2' : 'left-4',
          style === 'warning' ? 'bg-(--accent) text-aniline-900' : 'bg-aniline-700 text-white',
        )}
      >
        {CALLOUTS[style] ?? CALLOUTS.note}
      </p>
      {title ? (
        <p className="mb-2 font-stencil text-2xl font-extrabold leading-none text-aniline-700">
          {title}
        </p>
      ) : null}
      <p className="whitespace-pre-line leading-relaxed">{body}</p>
    </aside>
  )
}

/** A photograph in one ink, with its caption typed under it. */
function Photograph({ image, caption, layout }: ImageBlockType) {
  const wide = layout === 'wide'
  const resolved = resolveImage(resolveMedia(image), wide ? 'hero' : 'card')
  if (!resolved) return null
  return (
    <figure className={cn('my-10', wide && 'lg:-mx-16')}>
      <div className={css.photo}>
        <NextImage
          alt={resolved.alt}
          className="h-auto w-full"
          height={resolved.height}
          sizes={wide ? '(min-width: 1024px) 50rem, 100vw' : '(min-width: 1024px) 42rem, 100vw'}
          src={resolved.src}
          width={resolved.width}
        />
      </div>
      {caption ? (
        <figcaption className="mt-2.5 text-[15px] leading-normal">{caption}</figcaption>
      ) : null}
    </figure>
  )
}

/** Several of them, in rows. */
function Photographs({ items, columns }: GalleryBlockType) {
  const plates = (items ?? []).flatMap((item, index) => {
    const image = resolveImage(resolveMedia(item.image), 'card')
    return image ? [{ caption: item.caption, image, key: item.id ?? String(index) }] : []
  })
  if (plates.length === 0) return null
  const three = columns !== '2'
  return (
    <div className={cn('my-10 grid grid-cols-1 gap-4 sm:grid-cols-2', three && 'lg:grid-cols-3')}>
      {plates.map((plate) => (
        <figure className="min-w-0" key={plate.key}>
          <div className={css.photo}>
            <NextImage
              alt={plate.image.alt}
              className="aspect-[4/3] w-full object-cover"
              height={plate.image.height}
              sizes="(min-width: 640px) 21rem, 100vw"
              src={plate.image.src}
              width={plate.image.width}
            />
          </div>
          {plate.caption ? (
            <figcaption className="mt-2 text-[13px] leading-normal">{plate.caption}</figcaption>
          ) : null}
        </figure>
      ))}
    </div>
  )
}

export const UNDERGROUND_BLOCKS = {
  callout: ({ node }: { node: { fields: CalloutBlockType } }) => <Callout {...node.fields} />,
  quote: ({ node }: { node: { fields: QuoteBlockType } }) => <Quote {...node.fields} />,
  image: ({ node }: { node: { fields: ImageBlockType } }) => <Photograph {...node.fields} />,
  gallery: ({ node }: { node: { fields: GalleryBlockType } }) => <Photographs {...node.fields} />,
  discord: ({ node }: { node: { fields: DiscordBlockType } }) => (
    <div className={css.sameInk}>
      <DiscordBlock {...node.fields} />
    </div>
  ),
  embed: ({ node }: { node: { fields: EmbedBlockType } }) => (
    <div className={css.sameInk}>
      <EmbedBlock {...node.fields} />
    </div>
  ),
  litematic: ({ node }: { node: { fields: LitematicBlockType } }) => (
    <div className={css.sameInk}>
      <LitematicBlock {...node.fields} />
    </div>
  ),
  model3d: ({ node }: { node: { fields: Model3DBlockType } }) => (
    <div className={css.sameInk}>
      <Model3DBlock {...node.fields} />
    </div>
  ),
}
