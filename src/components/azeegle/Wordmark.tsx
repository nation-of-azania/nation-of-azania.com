import { cn } from '@/blocks/components/shared'

import { halfSun, lockup, SYMBOL, WORDMARK } from './mark'

/**
 * Azeegle's name and symbol (./mark.ts), as inline SVG. The letters are in
 * `currentColor`, so they take the ink of wherever they stand (the brand's
 * own blue on its pages, the Times' in its footer); the suns are the
 * brand's lamp, or `currentColor` too with `plain`, for a page whose
 * colours are its own.
 */

type WordmarkProps = {
  className?: string
  /** A product's name after the company's, in a quieter ink: "Maps", "Gov". */
  product?: string
  /** The product's ink, a text colour. */
  productClassName?: string
  /** One ink throughout, the suns included. */
  plain?: boolean
}

/** The name, alone or with a product's. A screen reader hears the words. */
export function AzeegleWordmark({ className, product, productClassName = 'text-ink-500', plain }: WordmarkProps) {
  const named = product ? lockup(product) : null
  return (
    <svg
      aria-label={product ? `Azeegle ${product}` : 'Azeegle'}
      className={cn('overflow-visible', className)}
      role="img"
      viewBox={named?.viewBox ?? WORDMARK.viewBox}
      xmlns="http://www.w3.org/2000/svg"
    >
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={WORDMARK.weight}>
        <path d={WORDMARK.letters} />
        <path d={WORDMARK.bars} strokeWidth={WORDMARK.barWeight} />
        {named ? (
          <g className={plain ? undefined : productClassName} stroke="currentColor">
            {named.letters.map((letter) => (
              <g key={letter.x} transform={`translate(${letter.x} 0)`}>
                <path d={letter.d} />
                {letter.bar ? <path d={letter.bar} strokeWidth={WORDMARK.barWeight} /> : null}
              </g>
            ))}
          </g>
        ) : null}
      </g>
      <path
        className={plain ? 'fill-current' : 'fill-azeegle-lamp'}
        d={WORDMARK.suns.map((x) => halfSun(x, WORDMARK.horizon, WORDMARK.sun)).join('')}
      />
    </svg>
  )
}

/** The symbol: the A as the company’s first lamp tower, its lamp room lit. Decorative; the name goes beside it. */
export function AzeegleSymbol({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <SymbolShapes />
    </svg>
  )
}

/** The symbol's shapes on its 64 grid, for a drawing that has more in it (./Townscape.tsx). */
export const SymbolShapes = () => (
  <>
    <path className="fill-azeegle-lamp" d={SYMBOL.lamp} />
    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d={SYMBOL.tower} strokeWidth={SYMBOL.weight} />
      <path d={SYMBOL.bar} strokeWidth={SYMBOL.barWeight} />
    </g>
  </>
)
