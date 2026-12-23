import Image from 'next/image'

import { cn } from '@/blocks/components/shared'

import { bylineInitials, type ResolvedByline } from './format'

/**
 * Display sizes for byline avatars, in CSS px. All are multiples of 8, so the
 * 8×8 skin pixels of a Minecraft head land on whole device pixels at 1× and
 * 2× — no half-pixel seams.
 */
export type AvatarSize = 24 | 32 | 40 | 48 | 64 | 96

/**
 * The size `minecraftHeadUrl` requests, declared as the intrinsic size: the
 * browser does the only scaling, nearest-neighbour, down to the display size.
 */
const HEAD_SOURCE_PX = 64

/**
 * Each publication frames its people differently. The Gazette mounts them
 * like portrait miniatures — a hairline sand frame and a thin mat — and, for
 * people without a face, stamps their initials in sea on sand. The Times
 * prints them flat, as a newspaper would, with a monogram in the red
 * blackletter of its nameplate. The International registry files them like a
 * delegate's badge: a hairline graphite frame and a verdigris monogram in
 * the record serif. An underground paper has one ink to print them in, so a
 * head comes out violet. Azeegle News shows them round and flat, with no
 * frame of Azania's.
 */
export type AvatarTone = 'gazette' | 'times' | 'international' | 'underground' | 'hub'

const TONE: Record<AvatarTone, { frame: string; mark: string }> = {
  gazette: {
    frame: 'box-content border border-sand-300 bg-sand-100 p-0.5',
    mark: 'bg-sea-800 font-mark text-sand-100',
  },
  times: {
    frame: 'bg-(--accent-wash)',
    mark: 'bg-(--accent-wash) font-nameplate font-bold text-(--accent-ink)',
  },
  international: {
    frame: 'box-content border border-paper-300 bg-paper-100',
    mark: 'bg-verdigris-100 font-record font-medium text-verdigris-800',
  },
  underground: {
    // The violet shows through wherever the picture is dark, as on the paper's photographs.
    frame: 'isolate bg-aniline-700 [&_img]:mix-blend-screen [&_img]:contrast-125 [&_img]:grayscale',
    mark: 'bg-aniline-700 font-stencil font-extrabold text-stock-canary',
  },
  hub: {
    frame: 'bg-azeegle-haze',
    mark: 'bg-azeegle-haze font-desk font-extrabold text-azeegle-ink',
  },
}

type Props = {
  byline: Pick<ResolvedByline, 'name' | 'avatar'>
  size: AvatarSize
  tone: AvatarTone
  className?: string
}

/**
 * The face on a byline: the player's head (pixel art, kept crisp), an uploaded
 * avatar (smooth, cropped square), or — for bylines with neither, such as
 * "The Editors" — a monogram of the name in the publication's letterform.
 */
export function BylineAvatar({ byline, size, tone, className }: Props) {
  const { avatar, name } = byline
  const tones = TONE[tone]
  const box = { width: size, height: size }
  const initials = avatar ? '' : bylineInitials(name)
  // Blackletter is narrow, and set larger to weigh the same.
  const scale = tone === 'times' ? 1.25 : 1

  return (
    <span className={cn('inline-block shrink-0 overflow-hidden', tones.frame, className)}>
      {avatar?.pixelated ? (
        // Straight from the skin service, as the map's heads are: a 64px PNG
        // the image proxy could only pass through, at a transformation each
        // time its six-hour cache lapses, from Vercel's allowance of them.
        <Image
          src={avatar.url}
          alt={avatar.alt}
          width={HEAD_SOURCE_PX}
          height={HEAD_SOURCE_PX}
          unoptimized
          style={box}
          className="pixelated block"
        />
      ) : avatar ? (
        <Image
          src={avatar.url}
          alt={avatar.alt}
          width={size}
          height={size}
          style={box}
          className="block object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          style={{ ...box, fontSize: Math.round(size * scale * (initials.length > 1 ? 0.4 : 0.52)) }}
          className={cn(
            'flex select-none items-center justify-center leading-none tracking-[0.04em]',
            tones.mark,
          )}
        >
          {initials}
        </span>
      )}
    </span>
  )
}
