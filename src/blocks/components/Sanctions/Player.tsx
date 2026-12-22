import { BedrockMark } from '@/components/site/BedrockMark'
import { bylineInitials, minecraftHeadUrl } from '@/components/site/format'
import { isBedrockName } from '@/maps/players'

import { cn } from '../shared'

/**
 * A player on a sanction list, wherever their name stands on its own: the
 * roll, a change's players, the changelog, what the list names. In the
 * voice of whichever paper shows it (the shell's --design-* properties).
 */

/**
 * A player's head. A Bedrock player has none the skin service knows (it
 * would answer with Steve's), so their initial stands in, in the paper's
 * display face on the ground a head is set on.
 */
export function PlayerFace({ name, size, className }: { name: string; size: number; className?: string }) {
  const ground = 'shrink-0 bg-(--design-ink)/10'
  if (isBedrockName(name)) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          ground,
          'flex select-none items-center justify-center font-(family-name:--design-display) font-(--design-weight) leading-none text-(--design-ink) lining-nums',
          className,
        )}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.56) }}
      >
        {bylineInitials(name)}
      </span>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small head from mc-heads.net, pixelated.
    <img
      alt=""
      className={cn(ground, '[image-rendering:pixelated]', className)}
      height={size}
      loading="lazy"
      src={minecraftHeadUrl(name, 32)}
      style={{ width: size, height: size }}
      width={size}
    />
  )
}

/** A player's name on one line, a Bedrock player's with the phone after it: a long name is cut, the phone never, and neither is it struck through with the name of someone taken off. */
export function PlayerName({ name, struck = false, className }: { name: string; struck?: boolean; className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-baseline', className)}>
      <span className={cn('min-w-0 truncate', struck && 'line-through decoration-(--design-muted)/60')}>{name}</span>
      {isBedrockName(name) ? <BedrockMark /> : null}
    </span>
  )
}
