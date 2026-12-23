import type { Awning, Sign, Trade } from '@/business/rules'

import { AWNING_COLOUR, INK, ROOF, SIGN_PATH } from './look'

/**
 * A company's shopfront: its awning in its colour, its sign in the window,
 * a sun on the sill as in Azeegle's name, and a building that goes by its
 * trade. Drawn, never fetched, and the same on the register, the company's
 * page, the map and the desk's live preview. Decorative: the name stands
 * beside it. A closed one has its shutter down and its lamp out.
 */

type Props = {
  awning: Awning
  sign: Sign
  trade: Trade
  closed?: boolean
  /** Only the shop under its awning, without the storey above: for small places. */
  low?: boolean
  className?: string
}

const STROKE = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' as const }

function Upper({ trade, lit }: { trade: Trade; lit: boolean }) {
  const roof = ROOF[trade]
  const pane = lit ? '#fff0c4' : '#eef6fa'
  if (roof === 'gable') {
    return (
      <>
        <path d="M24 30V2L100-30L176 2V30Z" fill="#fff" {...STROKE} />
        <path d="M16 6L100-30L184 6" fill="none" {...STROKE} strokeLinecap="round" strokeWidth={3} />
        <circle cx="100" cy="2" fill={pane} r="10" {...STROKE} />
        <path d="M90 2H110M100-8V12" stroke={INK} strokeWidth={1.5} />
      </>
    )
  }
  if (roof === 'round') {
    return (
      <>
        <path d="M24 30V0H50A50 34 0 0 1 150 0H176V30Z" fill="#fff" {...STROKE} />
        <path d="M18 0H50M150 0H182" stroke={INK} strokeLinecap="round" strokeWidth={3} />
        <path d="M84 16V2A16 16 0 0 1 116 2V16Z" fill={pane} {...STROKE} />
        <path d="M100-14V16" stroke={INK} strokeWidth={1.5} />
      </>
    )
  }
  return (
    <>
      <rect fill="#fff" height="46" width="152" x="24" y="-16" {...STROKE} />
      <path d="M18-16H182" stroke={INK} strokeLinecap="round" strokeWidth={3} />
      <path d="M30-8H170" stroke={INK} strokeDasharray="1 7" strokeLinecap="round" strokeWidth={2} />
      {[52, 122].map((x) => (
        <g key={x}>
          <rect fill={pane} height="18" rx="2" width="26" x={x} y="0" {...STROKE} />
          <path d={`M${x + 13} 0V18`} stroke={INK} strokeWidth={1.5} />
        </g>
      ))}
    </>
  )
}

export function Shopfront({ awning, sign, trade, closed = false, low = false, className }: Props) {
  const { stripe, pale } = AWNING_COLOUR[awning] ?? AWNING_COLOUR.sea
  return (
    <svg
      aria-hidden="true"
      className={className}
      data-closed={closed || undefined}
      viewBox={low ? '0 18 200 98' : '0 -36 200 152'}
      xmlns="http://www.w3.org/2000/svg"
    >
      {low ? null : <Upper lit={!closed} trade={trade} />}
      <rect fill="#fff" height="80" width="152" x="24" y="30" {...STROKE} />
      {/* The window, its sign, and the sun on the sill. */}
      <rect fill={closed ? '#eef6fa' : '#cfe6f3'} height="34" rx="3" width="76" x="38" y="62" {...STROKE} />
      {closed ? (
        <path d="M38 69H114M38 76H114M38 83H114M38 90H114" stroke={INK} strokeOpacity={0.45} strokeWidth={1.5} />
      ) : (
        <>
          <path className="az-shop-sun" d="M94 96A9 9 0 0 1 112 96Z" fill="#f6a81f" />
          <g
            className="az-shop-sign"
            fill="none"
            stroke={INK}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2.6}
            transform="translate(68 79) scale(0.82)"
          >
            <path d={SIGN_PATH[sign] ?? SIGN_PATH.sun} />
          </g>
        </>
      )}
      <path d="M32 96H120" stroke={INK} strokeLinecap="round" strokeWidth={3} />
      {/* The door. */}
      <path d="M132 110V72A14 14 0 0 1 160 72V110" fill={closed ? '#eef6fa' : pale ? '#fff0c4' : '#eef6fa'} {...STROKE} />
      <circle cx="153" cy="92" fill={INK} r="2" />
      {closed ? <path d="M139 80H153" stroke={INK} strokeLinecap="round" strokeWidth={2} /> : null}
      {/* The awning: eight flaps, the company's colour and white by turns. */}
      <g className="az-shop-awning">
        {Array.from({ length: 8 }, (_, i) => {
          const x = 16 + i * 21
          return (
            <path
              d={`M${x} 26H${x + 21}V44A10.5 10.5 0 0 1 ${x} 44Z`}
              fill={i % 2 ? '#fff' : stripe}
              key={i}
              stroke={INK}
              strokeLinejoin="round"
              strokeWidth={1.5}
            />
          )
        })}
      </g>
      <path d="M10 110H190" stroke={INK} strokeLinecap="round" strokeWidth={3} />
    </svg>
  )
}

/** A sign alone, for a picker or a small mark. */
export function SignMark({ sign, className }: { sign: Sign; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="-17 -17 34 34" xmlns="http://www.w3.org/2000/svg">
      <path d={SIGN_PATH[sign]} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} />
    </svg>
  )
}
