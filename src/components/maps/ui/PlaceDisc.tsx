import { cn } from '@/blocks/components/shared'
import type { MapPlace } from '@/maps/data'
import { PlaceIcon } from '@/maps/icons'

import { placeColour } from '../layers/PlacesLayer'

/**
 * A place's pin, small, for a list or a heading: a disc in its group's
 * colour with the category's glyph, as the map draws it
 * (layers/PlacesLayer.tsx → PlacePin). One under construction is the pin in
 * outline, as the map has it too: pale, its glyph and a dashed rim in the
 * colour, so it's told by its shape and still says what it will be.
 */
export function PlaceDisc({
  place,
  className = 'h-5 w-5',
  glyph = 'h-3 w-3',
}: {
  place: Pick<MapPlace, 'category'> & { underConstruction?: boolean }
  /** Its size. */
  className?: string
  glyph?: string
}) {
  const colour = placeColour(place)
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-full', place.underConstruction ? 'border border-dashed bg-sand-50' : 'text-sand-50', className)}
      style={place.underConstruction ? { borderColor: colour, color: colour } : { background: colour }}
    >
      <PlaceIcon category={place.category} className={glyph} />
    </span>
  )
}

/** "Under construction", as a small tag in the same dashed outline; for a line of text, the words alone do. */
export function BuildingTag({ className }: { className?: string }) {
  return (
    <span className={cn('inline-block border border-dashed border-ink-400 px-1.5 py-0.5 font-label text-[11px] font-semibold uppercase leading-none tracking-[0.14em] text-ink-700', className)}>
      Under construction
    </span>
  )
}
