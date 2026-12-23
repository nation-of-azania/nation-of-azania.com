import { cn } from '@/blocks/components/shared'
import { FREE_TOWN, nationInk, NO_NATION } from '@/maps/palette'

/**
 * A nation's colour as a small square (a town's, round), as the map draws
 * its claims: the tempered colour for the edge, a wash of it inside. For
 * the search's rows, the panels' eyebrows and the lists. A town of no
 * nation's (`free`) is its mark on the map: a disc half pale, half dark.
 */
export function Swatch({
  colour,
  round = false,
  free = false,
  className,
}: {
  colour: string | null | undefined
  round?: boolean
  /** A town of no nation: said outright, since a nation may have no colour either. */
  free?: boolean
  className?: string
}) {
  const ink = colour ? nationInk(colour).line : NO_NATION.line
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block h-3 w-3 shrink-0 border', round && 'rounded-full', className)}
      style={{
        background: free ? `linear-gradient(90deg, ${FREE_TOWN.pale} 50%, ${FREE_TOWN.line} 50%)` : `color-mix(in srgb, ${ink} 30%, transparent)`,
        borderColor: free ? FREE_TOWN.line : ink,
        borderStyle: colour || free ? 'solid' : 'dashed',
        // A hairline of the text's colour around it, so a nation coloured near the panel's own (black on the dark panel) still shows.
        outline: '1px solid color-mix(in srgb, var(--color-ink-900) 18%, transparent)',
      }}
    />
  )
}
