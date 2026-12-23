import type { CSSProperties, ReactNode } from 'react'

import { setNumber } from '@/gazette/figures'
import type { EntryNumber } from '@/gazette/record'
import { CREED } from '@/gazette/words'

import type { ArticleCard, PlaceCard } from './model'
import {
  Avatar,
  type AvatarTone,
  BlossomMark,
  Canvas,
  CrestMark,
  EmblemImage,
  Picture,
  Standfirst,
  SunMark,
  col,
  fitText,
  row,
  standfirstLines,
} from './shared'
import { CARD, COLOR, FACE, HEAD_PX, PICTURE } from './tokens'

/**
 * The Gazette's card: the name on its red, with the sun rising beside it
 * from a yellow bar, and under it a page of the Gazette, the painted strip
 * with the entry's number down the left and its title large beside it. Red
 * paint is a decree in force, orange the record, yellow who Azania is, in the
 * paints of the site (src/components/gazette/gazette.css); the sun alone is
 * the flag's own orange. The front page's own card is the flag in the same
 * paints, with the name above the sun. An office in a style keeps
 * its paper, its inks and its title face: the strip stays the Government's.
 */

type Dress = {
  ground: string
  ink: string
  quiet: string
  accent: string
  /** The titles' face, its weight, tracking and average glyph width. */
  title: { font: string; weight: 600 | 800; tracking: number; ratio: number; leading: number }
  blossom: boolean
}

const PLAIN: Dress = {
  ground: COLOR.white,
  ink: COLOR.sea950,
  quiet: COLOR.gazetteSoft,
  accent: COLOR.sea950,
  title: { font: FACE.encodeSansWide, weight: 800, tracking: -0.02, ratio: 0.535, leading: 1.05 },
  blossom: false,
}

const BLOSSOM: Dress = {
  ground: COLOR.blossom100,
  ink: COLOR.blossom900,
  quiet: COLOR.blossomMauve,
  accent: COLOR.blossom800,
  title: { font: FACE.fredoka, weight: 600, tracking: 0, ratio: 0.52, leading: 1.1 },
  blossom: true,
}

const AVATAR: AvatarTone = {
  mark: { background: COLOR.sea950, color: COLOR.white, font: FACE.encodeSans, weight: 700 },
}

const STRIP = 300
const INNER = 32
const PAD = { left: 48, right: 52, top: 42, bottom: 40 }
const TOP = 120
/** The sun over the strip: as wide as the year under a number (`Mark`). */
const SUN = 190
const ROOM = 630 - TOP - PAD.top - PAD.bottom

export function GazetteCard({ card }: { card: ArticleCard | PlaceCard }) {
  const dress = card.style === 'blossom' ? BLOSSOM : PLAIN
  if (card.kind === 'place' && card.what === 'home') return <Front />
  return (
    <Canvas background={dress.ground} fontFamily={FACE.encodeSans} color={dress.ink}>
      <Masthead />
      {card.kind === 'article' ? <Entry card={card} dress={dress} /> : <Place card={card} dress={dress} />}
    </Canvas>
  )
}

const Name = ({ size, children = 'Azania Gazette', style }: { size: number; children?: string; style?: CSSProperties }) => (
  <div
    style={{
      fontFamily: FACE.encodeSansWidest,
      fontWeight: 900,
      fontSize: size,
      lineHeight: 1,
      textTransform: 'uppercase',
      whiteSpace: 'nowrap',
      color: COLOR.white,
      ...style,
    }}
  >
    {children}
  </div>
)

function Masthead() {
  return (
    <div style={{ ...col, flexShrink: 0, height: TOP, background: COLOR.gazetteRed }}>
      <div style={{ ...row, flex: 1 }}>
        {/* In the strip's column, over the year. */}
        <div style={{ ...row, alignSelf: 'stretch', alignItems: 'flex-end', justifyContent: 'flex-end', width: STRIP, paddingRight: INNER }}>
          <SunMark risen size={SUN} />
        </div>
        <Name size={46} style={{ marginLeft: PAD.left }} />
      </div>
      <div style={{ height: 14, background: COLOR.gazetteYellow }} />
    </div>
  )
}

/** The strip and the paper beside it. */
function Sheet({ paint, side, children }: { paint: string; side: ReactNode; children: ReactNode }) {
  return (
    <div style={{ ...row, flex: 1, alignItems: 'stretch' }}>
      <div style={{ ...col, width: STRIP, flexShrink: 0, alignItems: 'flex-end', padding: `${PAD.top}px ${INNER}px 0 0`, background: paint }}>
        {side}
      </div>
      {children}
    </div>
  )
}

/** A line of the number, set by its ink: Encode Sans' figures are 0.75 em high, and stand 0.06 em into a line this tight. */
const Figures = ({ children, size, font, edge, above = 0, color }: { children: string; size: number; font: string; edge: number; above?: number; color?: string }) => (
  <div
    style={{
      fontFamily: font,
      fontWeight: 800,
      fontSize: size,
      lineHeight: 0.81,
      whiteSpace: 'nowrap',
      marginTop: Math.round(above - size * 0.06),
      marginRight: -Math.round(size * edge),
      ...(color ? { color } : {}),
    }}
  >
    {children}
  </div>
)

function Mark({ entry, color, figure }: { entry: EntryNumber; color: string; figure: string }) {
  const { size, narrow, edge } = setNumber(entry.number)
  return (
    <div style={{ ...col, alignItems: 'flex-end', color }}>
      <Figures edge={0.037} font={FACE.encodeSansWidest} size={42}>
        No.
      </Figures>
      <Figures above={34} color={figure} edge={edge} font={narrow ? FACE.encodeSansNarrow : FACE.encodeSansWidest} size={Math.round(326 * size)}>
        {String(entry.number)}
      </Figures>
      <Figures above={36} edge={0.033} font={FACE.encodeSansWidest} size={72}>
        {String(entry.year)}
      </Figures>
    </div>
  )
}

function Title({ children, size, dress, lines }: { children: string; size: number; dress: Dress; lines: number }) {
  return (
    <div
      style={{
        // Satori clamps only a block.
        display: 'block',
        fontFamily: dress.title.font,
        fontWeight: dress.title.weight,
        fontSize: size,
        lineHeight: dress.title.leading,
        letterSpacing: size * dress.title.tracking,
        textWrap: 'balance',
        lineClamp: lines,
      }}
    >
      {children}
    </div>
  )
}

/** The strip's paint for each way an entry can stand, and what is printed on it: a withdrawn decree's figure is painted over. */
const PAINT = {
  'in-force': { paint: COLOR.gazetteRed, on: COLOR.white, figure: COLOR.white },
  'on-record': { paint: COLOR.gazetteOrange, on: COLOR.sea950, figure: COLOR.sea950 },
  withdrawn: { paint: COLOR.gazetteOrange, on: COLOR.sea950, figure: COLOR.gazetteOver },
  draft: { paint: COLOR.gazetteOrange, on: COLOR.sea950, figure: COLOR.sea950 },
}

function Entry({ card, dress }: { card: ArticleCard; dress: Dress }) {
  const picture = card.image ? PICTURE.gazette.width : 0
  const width = 1200 - STRIP - PAD.left - (picture ? picture + 40 : PAD.right)
  const max = picture ? 60 : 78
  const title = fitText(card.title, { width, max, min: 34, lines: picture ? 7 : 4, ratio: dress.title.ratio })
  const kind = 27
  const foot = card.byline ? 28 + HEAD_PX : 0
  // The kind and the office may take a line each beside a picture.
  const spare = ROOM - (kind * 1.35 + (picture && card.section ? kind * 1.35 : 0)) - 10 - title.lines * title.size * dress.title.leading - foot
  const standfirst = standfirstLines(card.excerpt, spare, 38, 16)
  const { paint, on, figure } = PAINT[card.standing ?? 'on-record']
  return (
    <Sheet
      paint={paint}
      side={card.entry ? <Mark color={on} entry={card.entry} figure={figure} /> : <CrestMark color={on} height={150} />}
    >
      <div style={{ ...col, flex: 1, justifyContent: 'space-between', padding: `${PAD.top - 6}px ${picture ? 40 : PAD.right}px ${PAD.bottom}px ${PAD.left}px`, minWidth: 0 }}>
        <div style={{ ...col }}>
          <div style={{ ...row, flexWrap: 'wrap', fontSize: kind, lineHeight: 1.35 }}>
            <span style={{ fontWeight: 700, marginRight: 22 }}>{card.typeLabel}</span>
            {card.stands ? (
              <span
                style={{
                  marginRight: 22,
                  fontWeight: card.standing === 'on-record' ? 400 : 700,
                  color: card.standing === 'in-force' ? COLOR.gazetteRed : dress.ink,
                }}
              >
                {card.stands}
              </span>
            ) : null}
            {card.section ? (
              <div style={{ ...row, gap: 10, color: dress.accent, fontFamily: dress.blossom ? FACE.fredoka : FACE.encodeSans, fontWeight: dress.blossom ? 600 : 400 }}>
                {dress.blossom ? <BlossomMark color={dress.accent} size={25} /> : null}
                <span>{card.section.name}</span>
              </div>
            ) : null}
          </div>
          <div style={{ ...col, marginTop: 10 }}>
            <Title dress={dress} lines={title.lines + 1} size={title.size}>
              {card.title}
            </Title>
          </div>
          {standfirst ? (
            <Standfirst color={dress.ink} lines={standfirst} size={28} style={{ marginTop: 16 }}>
              {card.excerpt}
            </Standfirst>
          ) : null}
        </div>
        {card.byline ? (
          <div style={{ ...row, gap: 18 }}>
            <Avatar byline={card.byline} size={HEAD_PX} tone={AVATAR} />
            <div style={{ ...col, gap: 7, lineHeight: 1 }}>
              <span style={{ fontSize: 28, fontWeight: 700 }}>{card.byline.name}</span>
              {card.byline.title ? <span style={{ fontSize: 23, color: dress.quiet }}>{card.byline.title}</span> : null}
            </div>
          </div>
        ) : null}
      </div>
      {card.image ? <Picture src={card.image} style={{ flex: 'none', width: picture }} /> : null}
    </Sheet>
  )
}

/** The register, an office, a standing page: its sign on the strip, its name, and what it is. A standing page has no line of its own, and says who Azania is, as its yellow does. */
function Place({ card, dress }: { card: PlaceCard; dress: Dress }) {
  const page = card.what === 'page'
  const register = card.what === 'archive'
  const title = register ? 'Register' : card.title
  const said = register ? 'Everything the Government of Azania has entered into the record, by year and number.' : page ? CREED : card.tagline
  const width = 1200 - STRIP - PAD.left - PAD.right
  const fitted = fitText(title, { width, max: 104, min: 48, lines: 3, ratio: dress.title.ratio })
  const signs = card.sections.length && !page && !register ? card.sections.join(', ') : null
  return (
    <Sheet
      paint={page ? COLOR.gazetteYellow : COLOR.gazetteOrange}
      side={
        card.emblem ? (
          <EmblemImage size={200} src={card.emblem} />
        ) : dress.blossom ? (
          <BlossomMark color={COLOR.sea950} size={190} />
        ) : (
          <CrestMark color={COLOR.sea950} height={220} />
        )
      }
    >
      <div style={{ ...col, flex: 1, minWidth: 0, padding: `${PAD.top - 8}px ${PAD.right}px ${PAD.bottom}px ${PAD.left}px` }}>
        <Title dress={dress} lines={fitted.lines + 1} size={fitted.size}>
          {title}
        </Title>
        {said ? <div style={{ display: 'block', marginTop: 20, fontSize: 36, lineHeight: 1.35, lineClamp: 4 }}>{said}</div> : null}
        {signs ? (
          <div style={{ display: 'block', marginTop: 24, fontSize: 28, lineHeight: 1.4, color: dress.quiet, lineClamp: 2 }}>{signs}</div>
        ) : null}
      </div>
    </Sheet>
  )
}

/**
 * The front page: the flag, with the name on its red and who Azania is on
 * its yellow. The sun is in the very middle and as large as on the flag, so
 * what is written keeps to the room over and under it.
 */
function Front() {
  const half = CARD.height / 2
  const sun = Math.round(CARD.height * 0.594)
  const words: CSSProperties = { ...col, flexShrink: 0, height: half, padding: '0 56px' }
  return (
    <Canvas background={COLOR.gazetteRed} fontFamily={FACE.encodeSans} color={COLOR.sea950}>
      <div style={{ ...words, background: COLOR.gazetteRed }}>
        <Name size={104} style={{ marginTop: 16, marginLeft: -2 }} />
      </div>
      <div style={{ ...words, justifyContent: 'flex-end', background: COLOR.gazetteYellow }}>
        <div style={{ display: 'block', marginBottom: 24, fontSize: 28, fontWeight: 700, lineHeight: 1.3 }}>{CREED}</div>
      </div>
      <div style={{ ...row, position: 'absolute', left: (CARD.width - sun) / 2, top: half - sun / 2 }}>
        <SunMark size={sun} />
      </div>
    </Canvas>
  )
}
