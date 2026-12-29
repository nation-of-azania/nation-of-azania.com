import { useId, type CSSProperties, type ReactNode } from 'react'

import { AWNING_COLOUR, INK, SIGN_PATH } from '@/components/business/look'
import { ICONS } from '@/maps/icons'
import type { StampBook } from '@/pass/books'
import { fitName, inkOf, isLatin, PAPER, widthOf } from '@/pass/look'

/**
 * A stamp book of Azeegle Pass as a thing to hold (src/pass/books.ts): a
 * small clothbound book, its title on a paper label. A town's is bound in
 * the town's ink, a theme's has a look of its own, and a company's tour
 * hangs the company's awning over its sign.
 *
 * How to use it: give it the book and a width, and it keeps its shape
 * (5 by 7, a little more for the ribbon):
 *
 *   <BookCover book={book} className="w-24" />                     on show: as it is where it's given out
 *   <BookCover book={book} className="w-24" state="unfound" />     not picked up yet: its outline, waiting
 *   <BookCover book={book} className="w-24" state="held" />        in a pass: a ribbon marks the place
 *   <BookCover book={book} className="w-24" state="sealed" number={seal.number} />   full: its seal and number
 *
 * `book` is any StampBook, or as little as { key, name } for one whose town
 * or tour is gone (a HeldBook): the kind is read from the key. It says its
 * name and state to a screen reader; where the name stands beside it, pass
 * `hidden`. One SVG with no filters, drawn by the server too, and legible
 * from a 3 rem thumbnail to a hero.
 */

export type CoverBook = Pick<StampBook, 'key' | 'name'> & Partial<Pick<StampBook, 'kind' | 'company' | 'cover'>>

export type BookCoverProps = {
  book: CoverBook
  /** None: on show. 'unfound': not picked up yet. 'held': in a pass. 'sealed': full, for good. */
  state?: 'unfound' | 'held' | 'sealed'
  /** The seal's number, for a sealed one: 1 is the first pass that filled the book. */
  number?: number
  className?: string
  style?: CSSProperties
  /** Read by nobody: its name stands beside it. */
  hidden?: boolean
}

const SANS = 'var(--font-encode)'
const LAMP = '#f6a81f'

/** The themes' own cloth and foil; a theme not drawn yet is bound in plain slate. */
const THEME_LOOK: Record<string, { cloth: string; foil: string }> = {
  portals: { cloth: '#3b1c63', foil: '#ead9ff' },
  stargates: { cloth: '#10293f', foil: '#cfe6f3' },
}

export const coverKind = (book: CoverBook): StampBook['kind'] => book.kind ?? (book.key.startsWith('town-') ? 'town' : book.key.startsWith('book-') ? 'company' : 'theme')

/** What a cover is bound in: the cloth, and what's printed on it. */
export function coverInks(book: CoverBook): { cloth: string; foil: string } {
  const kind = coverKind(book)
  if (kind === 'town') return { cloth: inkOf(book.name), foil: PAPER.page }
  if (kind === 'theme') return THEME_LOOK[book.key] ?? { cloth: '#2e333c', foil: PAPER.page }
  const { stripe, pale } = AWNING_COLOUR[book.cover?.awning ?? 'sea'] ?? AWNING_COLOUR.sea
  return { cloth: stripe, foil: pale ? INK : '#fff' }
}

/** One line of lettering, held to `max`: squeezed a little, and past that cut short. */
function Words({ x, y, text, size, max, anchor = 'middle', weight = 700, spacing = 0.14, fill }: { x: number; y: number; text: string; size: number; max: number; anchor?: 'start' | 'middle'; weight?: number; spacing?: number; fill: string }) {
  const wide = (line: string) => widthOf(line, size, 100, spacing)
  let line = text
  if (wide(line) > max * 1.3) {
    const chars = [...line]
    while (chars.length > 1 && wide(`${chars.join('')}…`) > max * 1.3) chars.pop()
    line = `${chars.join('').trimEnd()}…`
  }
  const held = wide(line) > max || !isLatin(line) ? Math.min(wide(line), max) : undefined
  return (
    <text
      fill={fill}
      fontFamily={SANS}
      fontSize={size}
      fontWeight={weight}
      lengthAdjust={held ? 'spacingAndGlyphs' : undefined}
      style={{ letterSpacing: `${spacing}em` }}
      textAnchor={anchor}
      textLength={held ? Math.round(held) : undefined}
      x={x}
      y={y}
    >
      {line}
    </text>
  )
}

const SEAL = (() => {
  const bumps = 16
  const at = (index: number) => {
    const angle = (2 * Math.PI * index) / bumps
    return `${(27 * Math.cos(angle)).toFixed(1)} ${(27 * Math.sin(angle)).toFixed(1)}`
  }
  return `M${at(0)}${Array.from({ length: bumps }, (_, index) => `A5.6 5.6 0 0 1 ${at((index + 1) % bumps)}`).join('')}Z`
})()

/** The nine chevrons round a stargate's ring. */
const CHEVRONS = Array.from({ length: 9 }, (_, index) => {
  const angle = (2 * Math.PI * index) / 9 - Math.PI / 2
  return { x: 38 * Math.cos(angle), y: 38 * Math.sin(angle), turn: (angle * 180) / Math.PI + 90 }
})

/** What's on the cloth above the label, around 0,0: 100 across and 92 high at most. */
function Emblem({ book, foil, ghost, id }: { book: CoverBook; foil: string; ghost: boolean; id: string }): ReactNode {
  const kind = coverKind(book)
  const line = { fill: 'none', stroke: foil, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  if (kind === 'company') {
    const sign = SIGN_PATH[book.cover?.sign ?? 'book'] ?? SIGN_PATH.book
    return (
      <>
        {/* The shop's window, its sign in it, and the sun on the sill as in Azeegle's name. */}
        <rect fill={ghost ? 'none' : '#fff'} height={64} rx={7} stroke={ghost ? foil : INK} strokeWidth={2.5} width={84} x={-42} y={-26} />
        {ghost ? null : <path d="M14 38A13 13 0 0 1 40 38Z" fill={LAMP} />}
        <path d={sign} fill="none" stroke={ghost ? foil : INK} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} transform="translate(0 5) scale(1.55)" />
        <path d="M-50 38H50" stroke={ghost ? foil : INK} strokeLinecap="round" strokeWidth={3.5} />
      </>
    )
  }
  if (book.key === 'portals') {
    return (
      <>
        {/* A portal's frame of blocks, and what swirls in it. */}
        <rect fill={ghost ? 'none' : '#a855f7'} fillOpacity={0.55} height={56} width={34} x={-17} y={-26} />
        <path {...line} d="M-31-40H31V44H-31ZM-17-26H17V30H-17Z" strokeWidth={3} />
        <path {...line} d="M-31-12H-17M-31 16H-17M17-12H31M17 16H31M-3-40V-26M3 30V44" strokeWidth={1.5} />
        <path {...line} d="M-9-14Q0-22 8-12Q13-2 2 2Q-8 6-6 14Q-2 22 9 18M-10 2Q-6-6 2-6M4 12Q10 10 10 4" strokeWidth={2} />
      </>
    )
  }
  if (book.key === 'stargates') {
    return (
      <>
        {/* The ring with its nine chevrons, the pool inside, and the steps up to it. */}
        <circle fill={ghost ? 'none' : '#7cc0e6'} fillOpacity={0.5} r={27} />
        <circle {...line} r={38} strokeWidth={3} />
        <circle {...line} r={27} strokeWidth={1.5} />
        <path {...line} d="M-14-4Q-7-10 0-4T14-4M-14 8Q-7 2 0 8T14 8" strokeWidth={1.8} />
        {CHEVRONS.map(({ x, y, turn }, index) => (
          <path d="M-4.5-4.5H4.5L0 4.5Z" fill={ghost ? 'none' : foil} key={index} stroke={foil} strokeLinejoin="round" strokeWidth={1.2} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)})`} />
        ))}
        <path {...line} d="M-26 44H26M-36 50H36" strokeWidth={2.5} />
      </>
    )
  }
  const glyph = ICONS[kind === 'town' ? 'townhall' : 'other']
  const arc = (r: number, sweep: 0 | 1) => `M${-r} 0A${r} ${r} 0 0 ${sweep} ${r} 0`
  return (
    <>
      {/* A town's medallion: its hall, in a ring. */}
      <circle {...line} r={44} strokeWidth={3} />
      <circle {...line} r={27} strokeWidth={1.5} />
      <path d={arc(32.5, 1)} fill="none" id={`${id}a`} />
      <path d={arc(39, 0)} fill="none" id={`${id}b`} />
      <text fill={foil} fontFamily={SANS} fontSize={8.5} fontWeight={800} style={{ letterSpacing: '0.2em' }} textAnchor="middle">
        <textPath href={`#${id}a`} startOffset="50%">
          {kind === 'town' ? 'TOWN BOOK' : 'STAMP BOOK'}
        </textPath>
      </text>
      <text fill={foil} fontFamily={SANS} fontSize={8.5} fontWeight={800} style={{ letterSpacing: '0.2em' }} textAnchor="middle">
        <textPath href={`#${id}b`} startOffset="50%">
          AZANIA
        </textPath>
      </text>
      <circle cx={-35.5} cy={0} fill={foil} r={1.8} />
      <circle cx={35.5} cy={0} fill={foil} r={1.8} />
      <path {...line} d={glyph.d} fill={glyph.fill ? foil : 'none'} strokeWidth={1.7} transform="translate(-17 -18) scale(1.42)" />
    </>
  )
}

export function BookCover({ book, state, number, className, style, hidden }: BookCoverProps) {
  const id = useId()
  const kind = coverKind(book)
  const ghost = state === 'unfound'
  const inks = coverInks(book)
  // Not found yet: no cloth, only where it would be, in its own colour (a pale awning's in ink, to be seen on paper).
  const foil = ghost ? (inks.foil === INK ? INK : inks.cloth) : inks.foil
  const title = fitName(book.name, { width: 122, height: 44, size: 17, stretch: 82, most: 3 })
  const lead = title.size * 1.1
  const top = 181 - ((title.lines.length - 1) * lead) / 2
  const company = kind === 'company'
  const foot = company ? (book.company?.name ?? 'A tour').toUpperCase() : kind === 'theme' ? 'THEME BOOK' : 'AZEEGLE PASS'
  const says = `${book.name}: a stamp book${state === 'sealed' ? `, sealed${number ? `, number ${number}` : ''}` : state === 'held' ? ', picked up' : ghost ? ', not picked up yet' : ''}`
  const naming = hidden ? ({ 'aria-hidden': true } as const) : ({ role: 'img', 'aria-label': says } as const)
  const board = 'M12 6H182A8 8 0 0 1 190 14V248A8 8 0 0 1 182 256H12A4 4 0 0 1 8 252V10A4 4 0 0 1 12 6Z'

  return (
    <svg {...naming} className={className} data-book={state ?? 'shown'} style={{ display: 'block', height: 'auto', overflow: 'visible', ...style }} viewBox="0 0 200 276" xmlns="http://www.w3.org/2000/svg">
      {ghost ? (
        <>
          <path d={board} fill={inks.cloth} fillOpacity={0.09} />
          <path d={board} fill="none" opacity={0.75} stroke={foil} strokeDasharray="7 6" strokeLinejoin="round" strokeWidth={2.5} />
          <path d="M28 8V254" opacity={0.75} stroke={foil} strokeDasharray="7 6" strokeWidth={1.5} />
        </>
      ) : (
        <>
          {/* Its shadow, the pages' edge, the ribbon between them, and the board. */}
          <path d={board} fill="#0b2a40" opacity={0.2} transform="translate(3 7)" />
          <path d="M14 12H186A8 8 0 0 1 194 20V252A8 8 0 0 1 186 260H14Z" fill={PAPER.page} stroke={PAPER.line} strokeWidth={1} />
          <path d="M20 258.5H190M192.5 22V250" stroke={PAPER.line} strokeWidth={0.8} />
          {state === 'held' ? <path d="M148 250H164V274L156 267L148 274Z" fill={LAMP} stroke={INK} strokeLinejoin="round" strokeWidth={1.5} /> : null}
          <path d={board} fill={inks.cloth} />
          <path d="M12 6H28V256H12A4 4 0 0 1 8 252V10A4 4 0 0 1 12 6Z" fill="#000" opacity={0.22} />
          <path d="M28 6V256" opacity={0.35} stroke="#fff" strokeWidth={1} />
          <path d="M18 22V240" opacity={0.5} stroke={inks.foil} strokeDasharray="2 9" strokeLinecap="round" strokeWidth={2} />
          {/* The cloth catches the light at its top edge. */}
          <path d="M30 7.5H182A6.5 6.5 0 0 1 188.5 14" fill="none" opacity={0.3} stroke="#fff" strokeLinecap="round" strokeWidth={1.5} />
        </>
      )}

      <g opacity={ghost ? 0.75 : 1}>
        {company ? (
          // The awning over the shop: seven flaps, the company's colour and white by turns.
          Array.from({ length: 7 }, (_, index) => {
            const x = 32 + index * 22
            return (
              <path
                d={`M${x} 14H${x + 22}V34A11 11 0 0 1 ${x} 34Z`}
                fill={ghost ? 'none' : index % 2 ? '#fff' : inks.cloth}
                key={index}
                stroke={ghost ? foil : INK}
                strokeDasharray={ghost ? '4 4' : undefined}
                strokeLinejoin="round"
                strokeWidth={1.6}
              />
            )
          })
        ) : (
          <>
            <path d="M38 16H180V246H38Z" fill="none" opacity={0.55} stroke={foil} strokeWidth={1.2} />
            {kind === 'theme' ? <Words fill={foil} max={120} size={8} spacing={0.24} text="AZEEGLE PASS" weight={800} x={109} y={32} /> : null}
          </>
        )}
        <g transform={`translate(109 ${company ? 96 : kind === 'theme' ? 90 : 84})`}>
          <Emblem book={book} foil={foil} ghost={ghost} id={id} />
        </g>

        {/* The label, pasted on: the title in the pass's own lettering. */}
        <rect fill={ghost ? 'none' : PAPER.page} height={62} rx={3} stroke={ghost ? foil : company ? INK : PAPER.line} strokeDasharray={ghost ? '5 5' : undefined} strokeWidth={ghost ? 1.5 : company ? 1.6 : 1} width={142} x={38} y={150} />
        {ghost ? null : <rect fill="none" height={54} rx={1.5} stroke={PAPER.ink} strokeWidth={0.8} width={134} x={42} y={154} />}
        {title.lines.map((line, index) => {
          const wide = widthOf(line, title.size, 82)
          const held = wide > 122 || !isLatin(line) ? Math.min(wide, 122) : undefined
          return (
            <text
              fill={ghost ? foil : PAPER.ink}
              fontFamily={SANS}
              fontSize={title.size}
              fontWeight={800}
              key={index}
              lengthAdjust={held ? 'spacingAndGlyphs' : undefined}
              style={{ fontStretch: '82%', letterSpacing: '0.04em' }}
              textAnchor="middle"
              textLength={held ? Math.round(held) : undefined}
              x={109}
              y={Math.round((top + index * lead + title.size * 0.36) * 10) / 10}
            >
              {line}
            </text>
          )
        })}

        <Words anchor={state === 'sealed' ? 'start' : 'middle'} fill={foil} max={state === 'sealed' ? 80 : 134} size={8} spacing={company ? 0.1 : 0.24} text={foot} weight={800} x={state === 'sealed' ? 40 : 109} y={236} />
      </g>

      {state === 'sealed' ? (
        // The seal: it's full, and this is its number.
        <g transform="translate(160 232)">
          {/* A group of its own about the seal's middle, so the moment it comes down can be drawn (pass.css → .az-sealing). */}
          <g className="az-seal">
          <path d="M-12 14L-17 43L-8 37L-2 44L2 18ZM12 14L17 43L8 37L2 44L-2 18Z" fill="#c9820a" stroke={INK} strokeLinejoin="round" strokeWidth={1.5} />
          <path d={SEAL} fill="#0b2a40" opacity={0.2} transform="translate(1.5 3)" />
          <path d={SEAL} fill={LAMP} stroke={INK} strokeLinejoin="round" strokeWidth={1.5} />
          <circle fill="none" r={20.5} stroke={INK} strokeDasharray="1.5 3" strokeLinecap="round" strokeWidth={1.2} />
          {number ? (
            <>
              <text fill={INK} fontFamily={SANS} fontSize={8} fontWeight={800} style={{ letterSpacing: '0.12em' }} textAnchor="middle" y={-7}>
                No.
              </text>
              <text fill={INK} fontFamily={SANS} fontSize={String(number).length > 3 ? 12 : String(number).length > 2 ? 15 : 19} fontWeight={800} style={{ fontStretch: '85%' }} textAnchor="middle" y={11}>
                {number}
              </text>
            </>
          ) : (
            <path d="M-9 1L-3 7L9-6" fill="none" stroke={INK} strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} />
          )}
          </g>
        </g>
      ) : null}
    </svg>
  )
}
