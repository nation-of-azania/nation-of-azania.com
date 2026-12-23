/**
 * The national crest of Azania, drawn by hand as inline SVG: the sun in an
 * open gate.
 *
 * An arch is two sides that would each fall alone and hold because they
 * lean on one another: the two peoples who were driven out and started
 * again together. Its stones, long and short, are the sun's rays, and they
 * are the same on either side; the keystone belongs to both. The sun is in
 * the gate, which has no doors (*portus omnibus*, a haven for all), and the
 * great river runs out of it through the land. Its two banks are what the
 * arch stands on.
 *
 * One colour, `currentColor`, so it reads as well in sea indigo on sand as
 * in saffron on sea. The river and the joints are simply left open.
 * Everything in it is a flat shape no thinner than 5 of its 64 units, and
 * the joints are 2.2, which is what keeps it a sun at 20 px.
 *
 * Decorative by default (`aria-hidden`) — always pair it with visible text.
 */
export function Crest({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 75"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <CrestShapes />
    </svg>
  )
}

/** The crest's drawing: 64 wide, 75 tall. */
export const CREST_BOX = { width: 64, height: 75 } as const

/** One side of the arch, from the crown down: three stones cut to the curve, then two square ones. */
const SIDE =
  'M17.9 12.6L25.6 8.9L27.2 15.7A17 17 0 0 0 22.3 18.1Z' +
  'M3.8 17.2L11.3 7.8L20.6 19.4A17 17 0 0 0 17.2 23.6Z' +
  'M8 30.9L9.9 22.6L16.2 25.6A17 17 0 0 0 15 30.9Z' +
  'M1 33.1H15V38.9H1ZM8 41.1H15V46.9H8Z'

/**
 * The shapes of the crest, in one colour: `currentColor` on the site, or a
 * literal colour where no stylesheet reaches — the link-preview cards
 * (src/components/og), which are drawn off the DOM.
 */
export function CrestShapes({ color = 'currentColor' }: { color?: string }) {
  return (
    <g fill={color}>
      <circle cx="32" cy="32" r="11.8" />
      {/* The arch: one side, the other, and the keystone that locks them. */}
      <path d={SIDE} />
      <path d={SIDE} transform="matrix(-1 0 0 1 64 0)" />
      <path d="M26 1H38L34.7 15.2A17 17 0 0 0 29.3 15.2Z" />
      {/* The land, and the river through it. */}
      <path d="M1 49.1H30.6C30.6 53.4 36.6 53.7 36.6 57.7C36.6 62.2 27 62.2 24.6 67.4C23.5 69.8 23.4 71.8 23.9 73.6A31 25.2 0 0 1 1 49.1Z" />
      <path d="M63 49.1H33.4C33.6 52 41.8 52.8 41.8 57.9C41.8 63.7 35.7 63.7 34.7 68.4C34.1 71 34.8 72.8 35.9 74.3A31 25.2 0 0 0 63 49.1Z" />
    </g>
  )
}
