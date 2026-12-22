import { useId } from 'react'

import { TIMES_T } from './mark'

/** The two stars between the seal's halves, on the ring the letters stand on. */
const STARS =
  'M173.7 145.8Q168.9 144.6 165.2 147.8Q166.4 143.1 163.2 139.3Q168 140.5 171.7 137.3Q170.5 142.1 173.7 145.8Z' +
  'M15.6 120.4Q19.9 117.9 20.2 113Q22.8 117.2 27.7 117.5Q23.5 120.1 23.1 125Q20.6 120.8 15.6 120.4Z'

/**
 * The seal of independence, issued by the paper's owner: two rings, the
 * words running round between them and the nameplate's T in the middle. In
 * `currentColor`; the letters are the paper's own Archivo, already on the
 * page.
 */
export function Seal({ className }: { className?: string }) {
  const ring = useId()
  return (
    <svg
      aria-label="Seal: certified independent by its owner"
      className={className}
      role="img"
      viewBox="0 0 200 200"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M26 100a74 74 0 1 1 148 0a74 74 0 1 1 -148 0" fill="none" id={ring} />
      <g fill="none" stroke="currentColor">
        <circle cx="100" cy="100" r="97" strokeWidth="3" />
        <circle cx="100" cy="100" r="60" strokeWidth="1.5" />
      </g>
      <g fill="currentColor">
        <text className="font-desk font-bold" fontSize="19" letterSpacing="3.14">
          <textPath href={`#${ring}`}>Certified independent</textPath>
          <textPath href={`#${ring}`} startOffset="289.2">
            by its owner
          </textPath>
        </text>
        <path d={STARS} />
        <path d={TIMES_T} />
      </g>
    </svg>
  )
}
