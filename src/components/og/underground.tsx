import type { CSSProperties, ReactNode } from 'react'

import { drumOf } from '@/components/underground/inks'
import { SHEETS, sheetOf } from '@/components/underground/sheets'

import type { ArticleCard, CardByline, PlaceCard } from './model'
import {
  Avatar,
  type AvatarTone,
  Canvas,
  EmblemImage,
  Picture,
  Standfirst,
  col,
  fitSize,
  fitText,
  row,
  standfirstLines,
} from './shared'
import { COLOR, DRUM_COLOR, FACE, HEAD_PX, PICTURE, STOCK_COLOR } from './tokens'

/**
 * An underground paper's card. An article is the sheet itself: the stock its
 * type is printed on, the paper's name stencilled across the head with its
 * second ink out of register, and that ink running out in dots along the
 * foot. A place (the front, a section, the back issues) is a sheet pinned to
 * the board's cork. An unsigned article's writer is struck out here as on the
 * page, so a pasted link gives nobody away.
 */

const AVATAR: AvatarTone = {
  mark: {
    background: COLOR.aniline700,
    color: STOCK_COLOR.leaflet,
    font: FACE.stickNoBills,
    weight: 900,
  },
}

const WIDTH = 1200
const GUTTER = 56

const stencil: CSSProperties = {
  fontFamily: FACE.stickNoBills,
  fontWeight: 800,
  color: COLOR.aniline700,
}
/** The second pull of a line, a little off, scaled to its size. */
const overprint = (size: number, ink: string): CSSProperties => ({
  textShadow: `${Math.max(2, Math.round(size * 0.05))}px ${Math.max(2, Math.round(size * 0.04))}px 0 ${ink}`,
})

export function UndergroundCard({ card }: { card: ArticleCard | PlaceCard }) {
  const context = card.kind === 'article' ? (card.section ?? card.top) : card.context
  const ink = DRUM_COLOR[drumOf(context.slug)]
  if (card.kind === 'place') {
    return (
      <Canvas background={COLOR.cork} fontFamily={FACE.courierPrime} color={COLOR.aniline900}>
        <Cork />
        <Place card={card} ink={ink} />
      </Canvas>
    )
  }
  return (
    <Canvas
      background={STOCK_COLOR[sheetOf(card)]}
      fontFamily={FACE.courierPrime}
      color={COLOR.aniline900}
    >
      <Sheet card={card} ink={ink} />
      <Halftone ink={ink} />
    </Canvas>
  )
}

/** The board's cork: flat grains of two tones, scattered by a fixed rule so every card is the same. */
function Cork() {
  const grains = { [COLOR.corkDark]: '', [COLOR.corkLight]: '' }
  let seed = 11
  const next = (max: number) => {
    seed = (seed * 16807) % 2147483647
    return seed % max
  }
  for (let index = 0; index < 420; index += 1) {
    const size = 5 + next(13)
    const d = `M${next(WIDTH)} ${next(630)}l${size} ${next(size) - 4} ${next(6)} ${size} -${size} ${next(7)} -${3 + next(8)} -${size - 2}z`
    grains[index % 2 ? COLOR.corkDark : COLOR.corkLight] += d
  }
  return (
    <div style={{ ...row, position: 'absolute', left: 0, top: 0 }}>
      <svg
        width={WIDTH}
        height={630}
        viewBox={`0 0 ${WIDTH} 630`}
        xmlns="http://www.w3.org/2000/svg"
      >
        {Object.entries(grains).map(([fill, d]) => (
          <path key={fill} d={d} fill={fill} />
        ))}
      </svg>
    </div>
  )
}

/** The second ink running up from the foot of the sheet, its dots shrinking row by row. */
function Halftone({ ink }: { ink: string }) {
  const pitch = 16
  const rows = 9
  const height = (rows * pitch) / 2
  const dots: ReactNode[] = []
  for (let index = 0; index < rows; index += 1) {
    const r = 9 * (1 - index / rows) ** 0.8
    const cy = height - (index * pitch) / 2
    for (const cx of index % 2 ? [0, pitch] : [pitch / 2]) {
      dots.push(<circle key={`${index}-${cx}`} cx={cx} cy={cy} r={r.toFixed(1)} fill={ink} />)
    }
  }
  return (
    <div style={{ ...row, position: 'absolute', left: 0, bottom: 0 }}>
      <svg
        width={WIDTH}
        height={height}
        viewBox={`0 0 ${WIDTH} ${height}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="dots" width={pitch} height={height} patternUnits="userSpaceOnUse">
            {dots}
          </pattern>
        </defs>
        <rect width={WIDTH} height={height} fill="url(#dots)" />
      </svg>
    </div>
  )
}

/** The paper's name across the head, and whose approval it lacks. */
function Head({ name, ink }: { name: string; ink: string }) {
  const size = fitSize(name, { width: 760, max: 58, min: 30, lines: 1, ratio: 0.47 })
  return (
    <div style={{ ...row, justifyContent: 'space-between', padding: `34px ${GUTTER}px 0` }}>
      <div
        style={{
          ...stencil,
          ...overprint(size, ink),
          fontSize: size,
          lineHeight: 1,
          textTransform: 'uppercase',
        }}
      >
        {name}
      </div>
      <div style={{ fontSize: 20 }}>Not approved by Azeegle</div>
    </div>
  )
}

/** What kind of sheet it is, reversed out of a block of ink. */
function Kind({ children }: { children: string }) {
  return (
    <div
      style={{
        ...row,
        padding: '8px 12px 4px',
        background: COLOR.aniline700,
        color: '#ffffff',
        fontFamily: FACE.stickNoBills,
        fontWeight: 800,
        fontSize: 30,
        lineHeight: 1,
        textTransform: 'uppercase',
      }}
    >
      {children}
    </div>
  )
}

/** Who wrote it: a byline's head and name, or a barred head, a name struck out and the line that goes with it. */
function Credit({
  byline,
  unsigned,
  ink,
}: {
  byline: CardByline | null
  unsigned: string
  ink: string
}) {
  return (
    <div style={{ ...row, gap: 18 }}>
      {byline ? (
        <Avatar byline={byline} size={HEAD_PX} tone={AVATAR} />
      ) : (
        <svg
          width={HEAD_PX}
          height={HEAD_PX}
          viewBox="0 0 8 8"
          xmlns="http://www.w3.org/2000/svg"
          shapeRendering="crispEdges"
        >
          <path d="M0 0h8v8H0z" fill={COLOR.aniline900} />
          <path d="M2 2h4v5H2zM1 3h6v3H1z" fill={COLOR.aniline500} />
          <path d="M3 6h2v1H3zM1 2h1v1H1zM6 2h1v1H6z" fill={COLOR.aniline700} />
          <path d="M0 3h7v1H0z" fill={ink} />
          <path d="M1 4h7v1H1z" fill={COLOR.aniline900} />
        </svg>
      )}
      <div style={{ ...col, gap: 8 }}>
        <div style={{ ...row, fontWeight: 700, fontSize: 25, lineHeight: 1 }}>
          <span>By</span>
          {byline ? (
            <span style={{ marginLeft: 14 }}>{byline.name}</span>
          ) : (
            <div style={{ ...row, marginLeft: 14, gap: 12 }}>
              <div style={{ width: 96, height: 27, background: COLOR.aniline900 }} />
              <div style={{ width: 132, height: 27, background: COLOR.aniline900 }} />
            </div>
          )}
        </div>
        <div style={{ fontSize: 20, lineHeight: 1.1 }}>
          {byline ? (byline.title ?? '') : unsigned}
        </div>
      </div>
    </div>
  )
}

function Sheet({ card, ink }: { card: ArticleCard; ink: string }) {
  const sheet = sheetOf(card)
  const picture = PICTURE.underground
  const column = WIDTH - GUTTER * 2 - (card.image ? picture.width + 56 : 0)
  // A leak keeps the typewriting of its carbon copy, which runs wider than the stencil.
  const typed = sheet === 'leak'
  const headline = typed
    ? fitText(card.title, { width: column, max: 64, min: 38, lines: 4, ratio: 0.62 })
    : fitText(card.title, {
        width: column,
        max: card.image ? 84 : 96,
        min: 48,
        lines: 3,
        ratio: sheet === 'manifesto' ? 0.52 : 0.46,
      })
  // The room under the headline once the head, the kicker, the credit and the halftone have theirs.
  const spare =
    630 -
    92 -
    34 -
    42 -
    20 -
    Math.round(headline.lines * headline.size * (typed ? 1.08 : 0.94)) -
    24 -
    HEAD_PX -
    78
  const standfirst = standfirstLines(card.excerpt, spare, 34)
  return (
    <div style={{ ...col, flex: 1 }}>
      <Head name={card.top.name} ink={ink} />
      <div
        style={{
          ...row,
          flex: 1,
          alignItems: 'flex-start',
          gap: 56,
          padding: `34px ${GUTTER}px 78px`,
        }}
      >
        <div style={{ ...col, flex: 1, minWidth: 0, height: '100%' }}>
          <div style={{ ...row, gap: 20, fontSize: 22 }}>
            <Kind>{card.typeLabel}</Kind>
            {card.section ? <span style={{ fontWeight: 700 }}>{card.section.name}</span> : null}
            {card.date ? <span>{card.date}</span> : null}
          </div>
          <div
            style={{
              ...(typed
                ? { color: COLOR.aniline700, fontWeight: 700, lineHeight: 1.08 }
                : { ...stencil, ...overprint(headline.size, ink), lineHeight: 0.94 }),
              marginTop: 20,
              fontSize: headline.size,
              textTransform: sheet === 'manifesto' ? 'uppercase' : 'none',
              textWrap: 'balance',
              lineClamp: typed ? 4 : 3,
            }}
          >
            {card.title}
          </div>
          {standfirst ? (
            <Standfirst
              lines={standfirst}
              size={25}
              color={COLOR.aniline900}
              style={{ marginTop: 18 }}
            >
              {card.excerpt}
            </Standfirst>
          ) : null}
          <div style={{ ...row, marginTop: 'auto' }}>
            <Credit byline={card.byline} unsigned={SHEETS[sheet].unsigned} ink={ink} />
          </div>
        </div>
        {card.image ? (
          <div
            style={{
              ...row,
              position: 'relative',
              width: picture.width,
              height: picture.height,
              flexShrink: 0,
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: 12,
                top: 12,
                width: picture.width,
                height: picture.height,
                background: ink,
              }}
            />
            <Picture
              src={card.image}
              style={{ flex: 'none', width: picture.width, height: picture.height }}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** A drawing pin in the second ink. */
function Pin({ ink, style }: { ink: string; style: CSSProperties }) {
  return (
    <div style={{ ...row, position: 'absolute', ...style }}>
      <svg width="40" height="42" viewBox="0 0 40 42" xmlns="http://www.w3.org/2000/svg">
        <circle cx="22" cy="25" r="16" fill={COLOR.aniline900} opacity="0.3" />
        <circle cx="17" cy="17" r="14.5" fill={ink} stroke={COLOR.aniline900} strokeWidth="4" />
        <circle cx="12.5" cy="12" r="4" fill="#ffffff" />
      </svg>
    </div>
  )
}

/** The board itself, a section of it, the back issues, a standing page: the name on a sheet pinned to the cork. */
function Place({ card, ink }: { card: PlaceCard; ink: string }) {
  const front = card.what === 'home'
  const title = card.what === 'archive' ? 'Back issues' : card.title
  const tagline =
    card.what === 'archive'
      ? 'Everything that ever hung on this board.'
      : front
        ? card.top.tagline
        : card.tagline
  const paper = { left: 70, top: 62, width: WIDTH - 140, height: 498 }
  const column = paper.width - GUTTER * 2 - (card.emblem ? 190 : 0)
  const size = fitSize(title, {
    width: column,
    max: front ? 190 : 160,
    min: 60,
    lines: 2,
    ratio: front ? 0.49 : 0.43,
  })
  return (
    <div style={{ ...row, flex: 1, position: 'relative' }}>
      <div
        style={{
          position: 'absolute',
          ...paper,
          left: paper.left + 9,
          top: paper.top + 11,
          background: COLOR.aniline900,
          opacity: 0.22,
          transform: 'rotate(-1deg)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          ...paper,
          background: front ? STOCK_COLOR.leaflet : COLOR.stockPulp,
          transform: 'rotate(-1deg)',
        }}
      />
      <Pin ink={ink} style={{ left: 92, top: 84 }} />
      <Pin ink={ink} style={{ left: WIDTH - 126, top: 66 }} />
      <div style={{ ...col, position: 'absolute', ...paper, padding: `38px ${GUTTER}px 40px` }}>
        <div style={{ ...row, justifyContent: 'center', gap: 28, fontSize: 21 }}>
          {front ? null : <span style={{ fontWeight: 700 }}>{card.top.name}</span>}
          <span>Not approved by Azeegle</span>
        </div>
        <div style={{ ...row, flex: 1, gap: 36 }}>
          <div style={{ ...col, flex: 1, minWidth: 0 }}>
            <div
              style={{
                ...stencil,
                ...overprint(size, ink),
                fontSize: size,
                lineHeight: 0.88,
                textTransform: front ? 'uppercase' : 'none',
                textWrap: 'balance',
                lineClamp: 2,
              }}
            >
              {title}
            </div>
            {tagline ? (
              <div
                style={{
                  marginTop: 26,
                  fontWeight: 700,
                  fontSize: 29,
                  lineHeight: 1.35,
                  lineClamp: 2,
                }}
              >
                {tagline}
              </div>
            ) : null}
          </div>
          {card.emblem ? <EmblemImage src={card.emblem} size={154} /> : null}
        </div>
      </div>
    </div>
  )
}
