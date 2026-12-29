/**
 * The rubber's texture, once for a whole page of stamps (./Stamp.tsx):
 * specks where the ink didn't take, an uneven press, a ragged edge. Three,
 * so neighbours differ. A stamp is filtered when it's first painted and
 * not again while it's scrolled or turned with its page.
 */
const RUBBERS = [
  { seed: 3, grain: 0.85, press: 0.016, k: -4.2, c: 3.25 },
  { seed: 11, grain: 1.1, press: 0.022, k: -4.6, c: 3.45 },
  { seed: 27, grain: 0.7, press: 0.012, k: -3.8, c: 3.05 },
]

export function Inks() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0" focusable="false">
      <defs>
        {RUBBERS.map(({ seed, grain, press, k, c }, index) => (
          <filter colorInterpolationFilters="sRGB" height="108%" id={`az-ink-${index + 1}`} key={seed} width="108%" x="-4%" y="-4%">
            <feTurbulence baseFrequency={grain} numOctaves={2} result="grain" seed={seed} type="fractalNoise" />
            <feColorMatrix in="grain" result="specks" type="matrix" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${k} 0 0 0 ${c}`} />
            <feTurbulence baseFrequency={press} numOctaves={2} result="press" seed={seed + 5} type="fractalNoise" />
            <feColorMatrix in="press" result="patch" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 -1.6 0 0 1.82" />
            <feComposite in="SourceGraphic" in2="specks" operator="in" result="a" />
            <feComposite in="a" in2="patch" operator="in" result="b" />
            <feTurbulence baseFrequency={0.05} numOctaves={2} result="wob" seed={seed + 9} type="fractalNoise" />
            <feDisplacementMap in="b" in2="wob" scale={2.4} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        ))}
      </defs>
    </svg>
  )
}
