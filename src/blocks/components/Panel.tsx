import type { ReactNode } from 'react'

import type { PanelBlockType } from '@/payload-types'

import { cn, type Tone, type Voice } from './shared'

/** The block's `tone` field: its tint. (`tone` on the props is the paper, as on every block; see Voice.) */
type Tint = PanelBlockType['tone']

type PanelProps = Pick<PanelBlockType, 'label'> & {
  tint: Tint
  /** The nested content, drawn by RichText with the article's own converters. */
  children: ReactNode
} & Voice

/**
 * How each paper draws the box. The Gazette sets it under a rule of ink,
 * the label in bold. The Times
 * hangs it from a black bar on the newsprint, or, on a style's sheet, from
 * the style's own on its own wash. The registry files it behind a paper
 * hairline with a mono label. An underground paper rules it off with dashes,
 * like something to cut out.
 * Tints are a breath of colour, never a fill: the article's text still
 * reads as the article's text. Label and plain border read the style slots
 * where the paper has them, so GirlieTown's panels come out in rose.
 */
const VOICES: Record<
  Tone,
  {
    /** The label above the content. */
    label: string
    /** The label's ink on an alert, in place of the accent's. */
    alert: string
    /** Border and ground per tint. */
    tints: Record<Tint, string>
  }
> = {
  // Under a rule of ink, like a schedule set into the text. The warm tint and
  // the alert's are a breath of the Gazette's yellow and red; the alert's rule is
  // the red of what is in force.
  gazette: {
    label: 'text-[17px] leading-normal font-bold text-(--ink)',
    alert: 'text-(--seal-ink)!',
    tints: {
      plain: 'border-x-0 border-b border-t-2 border-t-(--ink) border-b-(--line) px-0!',
      neutral: 'border-x-0 border-b-0 border-t-2 border-(--ink) bg-(--accent-wash)',
      cool: 'border-x-0 border-b-0 border-t-2 border-(--ink) bg-[#e3ecf2]',
      warm: 'border-x-0 border-b-0 border-t-2 border-(--ink) bg-[#ffeeab]',
      alert: 'border-x-0 border-b-0 border-t-8 border-(--seal-ink) bg-[#fbebe7]',
    },
  },
  // Under a black bar, like a story of its own set into the page. The cool and
  // warm tints are mixed into the wash, so they sit on a style's sheet as well
  // as on newsprint; an alert keeps the wash and takes the bar, and the label,
  // in red.
  times: {
    label: 'font-label text-[15px] font-bold leading-normal text-(--story-ink)',
    alert: 'text-(--accent-ink)!',
    tints: {
      plain: 'border-x-0 border-b border-t-4 border-t-(--accent) border-b-(--hairline) px-0!',
      neutral: 'border-x-0 border-b-0 border-t-4 border-(--accent) bg-(--accent-wash)',
      cool: 'border-x-0 border-b-0 border-t-4 border-(--accent) bg-[color-mix(in_srgb,#c9e2f0_45%,var(--accent-wash))]',
      warm: 'border-x-0 border-b-0 border-t-4 border-(--accent) bg-[color-mix(in_srgb,#fbeebc_45%,var(--accent-wash))]',
      alert: 'border-x-0 border-b-0 border-t-4 border-(--accent-ink) bg-(--accent-wash)',
    },
  },
  // The registry has no yellow or red of its own (it carries none of Azania's
  // colours), so its warm and alert tints are its paper warmed and reddened
  // by a hair, as a stamp fades into a file: literals, like its slate slots.
  international: {
    label: 'font-mono text-[11px] uppercase tracking-[0.14em] text-graphite-500',
    alert: 'text-graphite-700',
    tints: {
      plain: 'border-paper-300',
      neutral: 'border-paper-300 bg-paper-100',
      cool: 'border-verdigris-300/70 bg-verdigris-100/70',
      warm: 'border-[#e2d9bd] bg-[#f5f1e4]',
      alert: 'border-[#e6cbc5] bg-[#f6ebe8]',
    },
  },
  // One ink and whatever paper there is: a tint is another stock pasted in.
  underground: {
    label: 'font-stencil text-lg font-extrabold leading-none text-(--accent-ink)',
    alert: 'text-aniline-900',
    tints: {
      plain: 'border-dashed border-aniline-700',
      neutral: 'border-dashed border-aniline-700 bg-stock-pulp',
      cool: 'border-dashed border-aniline-700 bg-stock-onionskin',
      warm: 'border-dashed border-aniline-700 bg-stock-canary',
      alert: 'border-dashed border-aniline-700 bg-stock-salmon',
    },
  },
  // Azeegle News: rounded, in Azeegle's own blues.
  hub: {
    label: 'font-body text-[15px] font-bold leading-normal text-azeegle-ink',
    alert: 'text-stamp-stop!',
    tints: {
      plain: 'rounded-2xl border border-azeegle-sky',
      neutral: 'rounded-2xl border-0 bg-azeegle-haze',
      cool: 'rounded-2xl border-0 bg-[color-mix(in_srgb,#c9e2f0_40%,var(--color-azeegle-haze))]',
      warm: 'rounded-2xl border-0 bg-[color-mix(in_srgb,#fbeebc_55%,var(--color-azeegle-haze))]',
      alert: 'rounded-2xl border-0 border-l-4 border-stamp-stop bg-azeegle-haze',
    },
  },
}

/**
 * The prose inside: the article's typography (RichText scopes it by
 * descent, so it reaches in here), a step quieter. Headings a size down and
 * closer, paragraphs and lists closer, a block inside closer still, and
 * nothing pressing on the frame. `:where()` keeps these at a specificity
 * below the first/last-child trim, and `!` lifts them over the article's.
 */
const INNER = cn(
  'text-[0.9375em]',
  '[&>*:first-child]:mt-0!',
  '[&>*:last-child]:mb-0!',
  '[&>:where(:is(h1,h2):not([class]))]:text-2xl!',
  '[&>:where(h3:not([class]))]:text-xl!',
  '[&>:where(h4:not([class]))]:text-lg!',
  '[&>:where(:is(h5,h6):not([class]))]:text-base!',
  '[&>:where(:is(h1,h2,h3,h4):not([class]))]:mt-6!',
  '[&>:where(:is(h1,h2,h3,h4):not([class]))]:mb-2!',
  '[&>:where(:is(h5,h6):not([class]))]:mt-5!',
  '[&>:where(:is(h5,h6):not([class]))]:mb-1.5!',
  '[&>:where(p:not([class]))]:my-4!',
  '[&>:where(ul.list-bullet,ol.list-number)]:my-4!',
  '[&>:where(blockquote:not([class]))]:my-5!',
  '[&>:where(figure,aside)]:my-6!',
  // A figure first keeps a little room: the Discord quote's plate rides its top edge.
  '[&>figure:first-child]:mt-2!',
)

/**
 * Panel — a plain bordered box around any content: a news update inside a
 * feature, a side story, a box of facts. Quieter than a callout: one
 * hairline, an optional small label, and at most a breath of tint behind
 * whatever the editor put in it, blocks included. The nested content is
 * rendered by RichText with the same converters as the article, so a
 * Discord quote or a map inside looks exactly as it does outside.
 */
export function PanelBlock({ tint, label, tone, children }: PanelProps) {
  const voice = VOICES[tone]
  const chosen: Tint = tint in voice.tints ? tint : 'plain'
  const heading = label?.trim()

  return (
    <aside className={cn('my-8 border px-4 py-4 sm:px-6 sm:py-5', voice.tints[chosen])} role="note">
      {/* Padding, not margin, under the label: a figure first in the content keeps its own margin on top of it. */}
      {heading ? <p className={cn('pb-4', voice.label, chosen === 'alert' && voice.alert)}>{heading}</p> : null}
      <div className={INNER}>{children}</div>
    </aside>
  )
}
