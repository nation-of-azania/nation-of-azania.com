/**
 * The Times' box, for a style that switches it on (src/components/styles/slots.ts
 * → DESIGN_BOXES): a post lies on a sheet of the style's own paper. Its
 * ground, its edge and how wide the edge runs are the style's `--box-*`.
 * In a listing the card is the sheet; on its own page the whole width of the
 * page is, from the masthead to the footer, with the edge along its head
 * and foot. Corners are square, as paper's are.
 */

/**
 * The card. The edge is painted as a background layer under a transparent
 * border rather than as the border's colour, so a style may make it an
 * image (Airmail's chevrons); the ground is clipped to the padding box, so
 * it never shows through.
 */
export const SHEET_CARD =
  'border-solid border-transparent border-(length:--box-rim) [background:linear-gradient(var(--box-ground),var(--box-ground))_padding-box,var(--box-edge)_border-box]'

/** The page's ground. */
export const SHEET_PAGE = 'bg-(--box-ground)'

/** The edge along the head or the foot of the page's sheet. */
export const SheetEdge = () => (
  <div aria-hidden="true" className="h-[calc(var(--box-rim)*1.5)] [background:var(--box-edge)]" />
)
