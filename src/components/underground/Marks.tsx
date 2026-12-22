import { cn } from '@/blocks/components/shared'

import css from './press.module.css'

/**
 * A fold across the sheet: what this design has in place of a rule. Where the
 * page is a board instead, the one under the head goes and the one at the
 * foot is its batten (press.module.css).
 */
export function Fold({ at, className }: { at?: 'head' | 'foot'; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        css.fold,
        at === 'head' && css.foldHead,
        at === 'foot' && css.foldFoot,
        className,
      )}
    />
  )
}

/**
 * The registration mark a printer lines two inks up by, pulled once in each.
 * They are never quite on top of one another, and nobody has ever minded.
 */
export function Register({ className }: { className?: string }) {
  const mark = 'M12 1v22M1 12h22M12 5.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13'
  return (
    <svg
      aria-hidden="true"
      className={cn('h-7 w-7 shrink-0', className)}
      fill="none"
      strokeWidth="1.5"
      viewBox="0 0 26 26"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path className="stroke-(--accent)" d={mark} transform="translate(2 1.5)" />
      <path className="stroke-aniline-700" d={mark} />
    </svg>
  )
}

/** What kind of sheet it is, reversed out of a block of ink. */
export function Kind({ children, className }: { children: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-block bg-aniline-700 px-2 pb-0.5 pt-1 font-stencil text-lg font-extrabold uppercase leading-none text-white',
        className,
      )}
    >
      {children}
    </span>
  )
}
