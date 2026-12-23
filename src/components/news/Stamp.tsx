import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'

/**
 * The clerk's rubber stamp, brought down on somebody else's page: the
 * Government's face and the ink of its pad, a little askew, the ink thin in
 * places (./InkFilter). It says under which licence the page stands and
 * nothing about what the page says: nobody read that first. Real text throughout, so a number in it can be
 * read aloud, searched and copied.
 *
 * `pass` is the blue of a licence in force, `stop` the red of a licence
 * that is suspended, and `blank` the outline where a stamp will go: a
 * draft its writer hasn't published yet.
 */

const INKS = {
  pass: 'border-stamp text-stamp',
  stop: 'border-stamp-stop text-stamp-stop',
  blank: 'border-dashed border-stamp/60 text-stamp-deep',
} as const

type Props = {
  ink?: keyof typeof INKS
  /** What it says: "Licensed press". */
  title: string
  /** The lines under it: a number, a date. */
  children?: ReactNode
  /** Its tilt, in degrees. */
  tilt?: number
  className?: string
}

export function Stamp({ ink = 'pass', title, children, tilt = -4, className }: Props) {
  return (
    <div
      className={cn(
        'inline-block max-w-full border-[3px] p-[3px] font-encode leading-none mix-blend-multiply [print-color-adjust:exact]',
        ink !== 'blank' && '[filter:url(#press-ink)]',
        INKS[ink],
        className,
      )}
      style={{ rotate: `${tilt}deg` }}
    >
      <div className={cn('border px-3.5 pb-2.5 pt-3 text-center', ink === 'blank' ? 'border-transparent' : 'border-current')}>
        <p className="text-[17px] font-black uppercase tracking-[0.04em] font-stretch-expanded">{title}</p>
        {children ? (
          <div className="mt-2 space-y-1 border-t border-current pt-2 text-[13px] font-bold tracking-[0.01em] font-stretch-semi-expanded">
            {children}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/**
 * How the ink took: thin in specks, as a pad that wants refilling prints.
 * One filter for every stamp on the page, drawn nowhere itself. Without it
 * (an old browser, a printer that drops filters) the stamp is only crisper.
 */
export function InkFilter() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0" focusable="false">
      <filter colorInterpolationFilters="sRGB" id="press-ink" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence baseFrequency="0.55 0.8" numOctaves="2" result="grain" seed="7" type="fractalNoise" />
        {/* Mostly ink, with holes where the noise is highest. */}
        <feColorMatrix in="grain" result="holes" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -8 0 0 0 5.7" />
        <feComposite in="SourceGraphic" in2="holes" operator="in" />
      </filter>
    </svg>
  )
}
