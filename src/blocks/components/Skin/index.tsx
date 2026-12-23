import type { SkinBlockType } from '@/payload-types'

import { cn, type Tone, type Voice } from '../shared'
import { SkinClient } from './Client'
import type { SkinAnimation } from './Viewer'

type SkinProps = Pick<SkinBlockType, 'animation' | 'caption' | 'minecraftName'> & Voice

const ANIMATIONS: ReadonlySet<string> = new Set<SkinAnimation>(['idle', 'walk', 'wave', 'still'])

/**
 * How each paper sets a portrait. The Gazette mounts it like a miniature:
 * a sand frame and mat, the name in the display serif, the office line in
 * the style's ink under a hairline in its accent. The Times prints it flat
 * in the paper's wash under a black bar, the name set as a headline. The registry
 * files it like a delegate's badge: a graphite hairline, mono labels, the
 * record serif. An underground paper pastes it up on a sheet of its own.
 */
const VOICES: Record<
  Tone,
  {
    caption: string
    card: string
    /** The word over the name; none in the Gazette, where a person needs no label. */
    eyebrow: string | null
    hint: string
    link: string
    name: string
    plate: string
    rule: string | null
    stage: string
  }
> = {
  gazette: {
    caption: 'mt-2 text-[17px] leading-normal text-(--ink)',
    card: 'border-t-2 border-(--ink) bg-(--accent-wash)',
    eyebrow: null,
    hint: 'text-[13px] text-(--soft)',
    link: 'text-base underline underline-offset-4 hover:decoration-[3px]',
    name: '[overflow-wrap:anywhere] font-display text-[26px] leading-tight font-bold text-(--ink)',
    plate: 'px-5 py-5 sm:px-7',
    rule: null,
    stage: '',
  },
  times: {
    caption: 'mt-2.5 text-lg leading-[1.42] text-(--story-ink)',
    card: 'border-t-4 border-(--accent) bg-(--accent-wash)',
    eyebrow: 'font-label text-[15px] font-bold leading-normal text-(--accent-ink)',
    hint: 'font-desk text-[13px] text-(--story-quiet)',
    link: 'font-desk text-[15px] text-(--accent-ink) underline underline-offset-2 hover:text-(--story-ink)',
    name: 'mt-1 [overflow-wrap:anywhere] font-news text-[length:calc(34px*var(--headline-size))] leading-[1.05] font-(--headline-weight) text-(--story-ink)',
    plate: 'px-5 py-5 sm:px-7',
    rule: null,
    stage: '',
  },
  international: {
    caption: 'mt-3 text-sm leading-normal text-graphite-700',
    card: 'border border-paper-300 bg-paper-100',
    eyebrow: 'font-mono text-[11px] uppercase tracking-[0.14em] text-graphite-500',
    hint: 'font-mono text-[0.625rem] uppercase tracking-[0.14em] text-graphite-500',
    link: 'text-verdigris-700 underline decoration-verdigris-300 underline-offset-2 hover:text-verdigris-800',
    name: 'mt-2 font-record text-2xl leading-tight font-medium text-graphite-900 sm:text-[1.75rem]',
    plate: 'px-5 py-5 sm:px-7',
    rule: 'mt-3 h-px w-10 bg-(--accent)',
    stage: 'bg-paper-50',
  },
  underground: {
    caption: 'mt-3 font-typewriter text-[15px] leading-normal text-aniline-900',
    card: 'border-2 border-aniline-700 bg-stock-pulp',
    eyebrow: 'font-typewriter text-[13px] font-bold text-(--accent-ink)',
    hint: 'font-typewriter text-[0.6875rem] text-aniline-500',
    link: 'font-typewriter font-bold text-aniline-700 underline decoration-(--accent) decoration-2 underline-offset-2 hover:text-aniline-900',
    name: 'mt-1 font-stencil text-3xl font-extrabold leading-none text-aniline-700 sm:text-4xl',
    plate: 'px-5 py-5 sm:px-7',
    rule: 'mt-3 h-1.5 w-12 bg-(--accent)',
    stage: 'border-b-2 border-aniline-700 sm:border-r-2 sm:border-b-0',
  },
  // Azeegle News shows it plainly, in its own blues.
  hub: {
    caption: 'mt-2.5 text-lg leading-[1.42] text-azeegle-ink',
    card: 'rounded-2xl bg-azeegle-haze',
    eyebrow: 'font-body text-[13px] font-bold leading-normal text-azeegle-mute',
    hint: 'font-body text-[13px] text-azeegle-mute',
    link: 'font-body text-[15px] text-azeegle-ink underline underline-offset-2 hover:decoration-2',
    name: 'mt-1 [overflow-wrap:anywhere] font-azeegle text-[30px] leading-[1.05] font-bold text-azeegle-ink',
    plate: 'px-5 py-5 sm:px-7',
    rule: null,
    stage: '',
  },
}

/**
 * Skin — a player's portrait: their Minecraft skin, turnable, beside their
 * name and a caption, with a quiet link to their NameMC page. Server-safe:
 * this entry renders the frame and the name plate; the stage (./Client.tsx)
 * shows a still render of the player until the viewer has loaded, and keeps
 * it wherever WebGL is missing.
 */
export function SkinBlock({ minecraftName, animation, caption, tone }: SkinProps) {
  const name = minecraftName?.trim()
  if (!name) return null
  const voice = VOICES[tone]
  const chosen: SkinAnimation = animation && ANIMATIONS.has(animation) ? (animation as SkinAnimation) : 'idle'
  // Bedrock players (a leading ".") have no NameMC page.
  const namemc = name.startsWith('.') ? null : `https://namemc.com/profile/${encodeURIComponent(name)}`

  return (
    <figure className={cn('my-10 flex flex-col sm:flex-row', voice.card)}>
      <div
        aria-label={`${name}’s Minecraft skin`}
        className={cn(
          'relative h-72 w-full shrink-0 overflow-hidden sm:aspect-[3/4] sm:h-auto sm:w-60',
          voice.stage,
        )}
        role="img"
      >
        <SkinClient
          animation={chosen}
          hint={{ className: cn('right-2.5 bottom-2', voice.hint), text: 'Drag to turn' }}
          name={name}
        />
      </div>
      <figcaption className={cn('flex min-w-0 flex-1 flex-col justify-center', voice.plate)}>
        {voice.eyebrow ? <p className={voice.eyebrow}>Player</p> : null}
        <p className={voice.name}>{name}</p>
        {voice.rule ? <span aria-hidden="true" className={cn('block', voice.rule)} /> : null}
        {caption ? <p className={voice.caption}>{caption}</p> : null}
        {namemc ? (
          <p className="mt-3 text-xs">
            <a className={voice.link} href={namemc} rel="noopener noreferrer" target="_blank">
              NameMC <span aria-hidden="true">&#8599;</span>
            </a>
          </p>
        ) : null}
      </figcaption>
    </figure>
  )
}
