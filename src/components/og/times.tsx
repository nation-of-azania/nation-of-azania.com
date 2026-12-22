import type { ComponentType, ReactNode } from 'react'

import type { StyleId } from '@/contexts/styles'

import type { ArticleCard, CardByline, PlaceCard } from './model'
import {
  Avatar,
  BlossomMark,
  Canvas,
  EmblemImage,
  Picture,
  PlaneMark,
  Standfirst,
  col,
  fitSize,
  fitText,
  row,
  standfirstLines,
} from './shared'
import { COLOR, FACE, HEAD_PX, PICTURE } from './tokens'

/**
 * The Times' card, as its pages are set (src/components/times): newsprint
 * and black ink with one red. A story's has the quiet masthead of the inside
 * pages over it, the nameplate small between a red rule and a black one, and
 * nothing on it but the story: kicker, headline, standfirst, who wrote it
 * and when. The front page's is the full masthead, nameplate and red band
 * with its two boxes; a desk's its name in the nameplate's blackletter. A
 * story or a desk in a style lies on the style's own sheet, in its faces
 * and colours (src/components/styles): GirlieTea on pink in Fredoka, the
 * guest column on its envelope between chevrons.
 */

type Dress = {
  ground: string
  /** Along the head and the foot of the sheet; null for a sheet without an edge. */
  edge: string | null
  /** Headlines and text, names and dates, kickers, the rule, the wash behind a monogram. */
  ink: string
  quiet: string
  accentInk: string
  accent: string
  wash: string
  display: string
  displayWeight: 600 | 700
  /** The display face's average glyph width in em, its size beside Newsreader's and its tracking in em. */
  ratio: number
  scale: number
  tracking: number
  /** A desk's name, and a monogram. */
  plate: string
  plateWeight: 600 | 700
  label: string
  labelWeight: 600 | 700
  Mark: ComponentType<{ color: string; size: number }> | null
  /** The style's word before the kicker. */
  tag: string | null
}

const PLAIN: Dress = {
  ground: COLOR.news50,
  edge: null,
  ink: COLOR.news900,
  quiet: COLOR.news500,
  accentInk: COLOR.cinnabar,
  accent: COLOR.news900,
  wash: COLOR.news100,
  display: FACE.newsreader,
  displayWeight: 700,
  ratio: 0.5,
  scale: 1,
  tracking: -0.02,
  plate: FACE.grenzeGotisch,
  plateWeight: 700,
  label: FACE.archivo,
  labelWeight: 700,
  Mark: null,
  tag: null,
}

const BLOSSOM: Dress = {
  ...PLAIN,
  ground: COLOR.blossomTea,
  ink: COLOR.blossom900,
  quiet: COLOR.blossomMauve,
  accentInk: COLOR.blossomBerry,
  accent: COLOR.blossomBerry,
  wash: COLOR.blossom200,
  display: FACE.fredoka,
  displayWeight: 600,
  ratio: 0.55,
  scale: 0.86,
  tracking: 0,
  plate: FACE.fredoka,
  plateWeight: 600,
  label: FACE.fredoka,
  labelWeight: 600,
  Mark: BlossomMark,
}

/** The envelope's edge: the writer's cobalt and the paper's cinnabar taking turns, as the site draws it. */
const CHEVRONS = `repeating-linear-gradient(-45deg, ${[COLOR.airmail700, COLOR.airmailCream, COLOR.cinnabar, COLOR.airmailCream]
  // Every colour with both its stops written out: Satori blends between "a 0 18px" and the next.
  .map((color, at) => `${color} ${at * 18}px, ${color} ${(at + 1) * 18}px`)
  .join(', ')})`

const AIRMAIL: Dress = {
  ...PLAIN,
  ground: COLOR.airmailCream,
  edge: CHEVRONS,
  ink: COLOR.airmail900,
  quiet: COLOR.airmail500,
  accentInk: COLOR.airmail700,
  accent: COLOR.airmail800,
  wash: COLOR.airmail200,
  label: FACE.courierPrime,
  Mark: PlaneMark,
  tag: 'From abroad',
}

const DRESS: Record<StyleId, Dress> = { blossom: BLOSSOM, airmail: AIRMAIL }

const WIDTH = 1200
const GUTTER = 56
const COLUMN = WIDTH - GUTTER * 2
/** The masthead over a story: the red rule, the nameplate, the black one. */
const HEAD = 112
const EDGE = 14
/** What the sheet has inside its margins, top to bottom. */
const ROOM = 630 - HEAD - 35 - 35
const PICTURE_WIDTH = PICTURE.times.width

export function TimesCard({ card }: { card: ArticleCard | PlaceCard }) {
  if (card.kind === 'place' && card.what === 'home') return <FrontPage card={card} />
  const dress = (card.style && DRESS[card.style]) || PLAIN
  return (
    <Canvas background={dress.ground} color={dress.ink} fontFamily={FACE.newsreader}>
      <Masthead date={card.kind === 'article' ? card.date : null} name={card.top.name} />
      {dress.edge ? <div style={{ height: EDGE, flexShrink: 0, background: dress.edge }} /> : null}
      <div
        style={{
          ...row,
          flex: 1,
          alignItems: 'stretch',
          padding: `${dress.edge ? 35 - EDGE : 35}px ${GUTTER}px`,
          paddingBottom: dress.edge ? 35 - EDGE : 35,
        }}
      >
        {card.kind === 'article' ? <Story card={card} dress={dress} /> : <Desk card={card} dress={dress} />}
      </div>
      {dress.edge ? <div style={{ height: EDGE, flexShrink: 0, background: dress.edge }} /> : null}
    </Canvas>
  )
}

/** The quiet masthead of the inside pages: always the paper's own, whatever lies under it. */
function Masthead({ name, date }: { name: string; date: string | null }) {
  const size = fitSize(name, { width: date ? 800 : COLUMN, max: 58, min: 30, lines: 1, ratio: 0.42 })
  return (
    <div
      style={{
        ...row,
        justifyContent: 'space-between',
        height: HEAD,
        flexShrink: 0,
        padding: `0 ${GUTTER}px`,
        background: COLOR.news50,
        borderTop: `12px solid ${COLOR.cinnabar}`,
        borderBottom: `2px solid ${COLOR.news900}`,
      }}
    >
      <Blackletter color={COLOR.news900} size={size}>
        {name}
      </Blackletter>
      {date ? (
        <span style={{ fontFamily: FACE.archivo, fontSize: 24, color: COLOR.news500, whiteSpace: 'nowrap' }}>{date}</span>
      ) : null}
    </div>
  )
}

function Blackletter({ children, size, color, wrap = false }: { children: string; size: number; color: string; wrap?: boolean }) {
  return (
    <div
      style={{
        fontFamily: FACE.grenzeGotisch,
        fontWeight: 700,
        fontSize: size,
        letterSpacing: size * -0.01,
        lineHeight: wrap ? 0.95 : 1,
        color,
        ...(wrap ? { maxWidth: COLUMN, justifyContent: 'center', textAlign: 'center', textWrap: 'balance' } : { whiteSpace: 'nowrap' }),
      }}
    >
      {children}
    </div>
  )
}

/** "GirlieTea · Opinion", with a style's mark and word before it, in the label face. */
function Kicker({ words, dress }: { words: string[]; dress: Dress }) {
  return (
    <div
      style={{
        ...row,
        fontFamily: dress.label,
        fontWeight: dress.labelWeight,
        fontSize: 25,
        lineHeight: 1,
        color: dress.accentInk,
      }}
    >
      {dress.Mark ? (
        <div style={{ ...row, marginRight: 11 }}>
          <dress.Mark color={dress.accentInk} size={24} />
        </div>
      ) : null}
      <span>{[...(dress.tag ? [dress.tag] : []), ...words].join(' · ')}</span>
    </div>
  )
}

function Byline({ byline, dress, width }: { byline: CardByline; dress: Dress; width: number }) {
  return (
    <div style={{ ...row, gap: 18 }}>
      <div style={{ display: 'flex', width: HEAD_PX, flexShrink: 0 }}>
        <Avatar
          byline={byline}
          size={HEAD_PX}
          tone={{ mark: { background: dress.wash, color: dress.accentInk, font: dress.plate, weight: dress.plateWeight } }}
        />
      </div>
      <div style={{ ...col, gap: 9, width: width - HEAD_PX - 18, fontFamily: FACE.archivo, lineHeight: 1 }}>
        <span style={{ fontWeight: 700, fontSize: 26 }}>{byline.name}</span>
        {byline.title ? (
          <span style={{ display: 'block', fontSize: 22, lineHeight: 1.1, color: dress.quiet, lineClamp: 1 }}>{byline.title}</span>
        ) : null}
      </div>
    </div>
  )
}

const Rule = ({ color }: { color: string }) => <div style={{ height: 6, width: '100%', background: color }} />

function Story({ card, dress }: { card: ArticleCard; dress: Dress }) {
  const column = COLUMN - (card.image ? PICTURE_WIDTH + 44 : 0)
  const max = Math.round((card.image ? 72 : 92) * dress.scale)
  const headline = fitText(card.title, { width: column, max, min: 38, lines: card.image ? 5 : 4, ratio: dress.ratio })
  // The headline may fill the card down to the byline, and no further.
  const room = ROOM - 25 - 16 - (card.byline ? HEAD_PX + 26 : 0)
  let { size, lines } = headline
  while (size > 38 && lines * size * 1.02 > room) {
    ;({ size, lines } = fitText(card.title, { width: column, max: size - 2, min: 38, lines: 5, ratio: dress.ratio }))
  }
  const spare = room - Math.round(lines * size * 1.02)
  const standfirst = standfirstLines(card.excerpt, spare, 37)
  return (
    <div style={{ ...row, flex: 1, alignItems: 'stretch', justifyContent: 'space-between' }}>
      <div style={{ ...col, width: column, justifyContent: 'space-between' }}>
        <div style={{ ...col, width: column }}>
          <Kicker dress={dress} words={card.kicker} />
          <div
            style={{
              marginTop: 16,
              fontFamily: dress.display,
              fontWeight: dress.displayWeight,
              fontSize: size,
              lineHeight: 1.02,
              letterSpacing: size * dress.tracking,
              textWrap: 'balance',
              lineClamp: Math.max(lines, 3),
            }}
          >
            {card.title}
          </div>
          {standfirst ? (
            <Standfirst color={dress.ink} lines={standfirst} size={27} style={{ marginTop: 18 }}>
              {card.excerpt}
            </Standfirst>
          ) : null}
        </div>
        {card.byline ? <Byline byline={card.byline} dress={dress} width={column} /> : <Rule color={dress.accent} />}
      </div>
      {card.image ? <Picture src={card.image} style={{ width: PICTURE_WIDTH, flex: 'none' }} /> : null}
    </div>
  )
}

/** One of the two boxes beside the front page's nameplate, here under it. */
function Ear({ title, children }: { title: string; children: string }) {
  return (
    <div
      style={{
        ...col,
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 34px',
        border: `2px solid ${COLOR.news900}`,
        textAlign: 'center',
      }}
    >
      <span style={{ fontFamily: FACE.archivo, fontWeight: 700, fontSize: 24, color: COLOR.cinnabar }}>{title}</span>
      <span style={{ marginTop: 8, fontSize: 34, lineHeight: 1.18, textWrap: 'balance' }}>{children}</span>
    </div>
  )
}

/** The front page: the whole masthead, with its band and its boxes. */
function FrontPage({ card }: { card: PlaceCard }) {
  // On one line, or a long name on two.
  const one = fitSize(card.top.name, { width: COLUMN, max: 158, min: 44, lines: 1, ratio: 0.412 })
  const size = one >= 100 ? one : fitSize(card.top.name, { width: COLUMN, max: 104, min: 44, lines: 2, ratio: 0.45 })
  return (
    <Canvas background={COLOR.news50} color={COLOR.news900} fontFamily={FACE.newsreader}>
      <div style={{ ...row, flex: 1, justifyContent: 'center', borderTop: `12px solid ${COLOR.cinnabar}` }}>
        <Blackletter color={COLOR.news900} size={size} wrap={one < 100}>
          {card.top.name}
        </Blackletter>
      </div>
      <div
        style={{
          ...row,
          justifyContent: 'space-between',
          margin: `0 ${GUTTER}px`,
          padding: '15px 24px',
          background: COLOR.cinnabar,
          color: '#ffffff',
          fontFamily: FACE.archivo,
          fontWeight: 700,
          fontSize: 25,
          lineHeight: 1,
        }}
      >
        <Independence>{card.top.tagline || 'Independent of the Chancellery'}</Independence>
        <Independence>The free press of Port Azania</Independence>
      </div>
      <div style={{ ...row, alignItems: 'stretch', gap: 28, height: 222, padding: `28px ${GUTTER}px 40px`, flexShrink: 0 }}>
        <Ear title="Independent">The Chancellery reads this paper when you do.</Ear>
        <Ear title="Disclosure">Owned by Azeegle, which never asks us anything.</Ear>
      </div>
    </Canvas>
  )
}

const Independence = ({ children }: { children: ReactNode }) => <span style={{ whiteSpace: 'nowrap' }}>{children}</span>

/** A desk, the archive, a standing page: its name over a rule and its line, its emblem beside it. */
function Desk({ card, dress }: { card: PlaceCard; dress: Dress }) {
  const section = card.what === 'section'
  const archive = card.what === 'archive'
  const parent = card.chain.length > 2 ? card.chain[card.chain.length - 2] : null
  const above = section ? parent : card.what === 'page' && card.chain.length > 1 ? card.chain[card.chain.length - 1] : null
  const title = archive ? 'Archive' : card.title
  const line = archive ? 'Every story since the first issue' : section ? card.tagline : null
  const plate = archive || section
  const badge = section && (card.emblem || dress.Mark)
  const size = fitSize(title, {
    width: COLUMN - (badge ? 230 : 0),
    max: Math.round((plate ? 150 : 100) * dress.scale),
    min: 44,
    lines: plate ? 2 : 3,
    ratio: plate && dress.plate === FACE.grenzeGotisch ? 0.42 : dress.ratio,
  })
  return (
    <div style={{ ...row, flex: 1, gap: 40 }}>
      <div style={{ ...col, flex: 1, justifyContent: 'center', minWidth: 0 }}>
        {above ? (
          <div style={{ ...col, marginBottom: 18 }}>
            <span style={{ fontFamily: dress.label, fontWeight: dress.labelWeight, fontSize: 25, lineHeight: 1, color: dress.accentInk }}>
              {above}
            </span>
          </div>
        ) : null}
        <div
          style={{
            fontFamily: plate ? dress.plate : dress.display,
            fontWeight: plate ? dress.plateWeight : dress.displayWeight,
            fontSize: size,
            lineHeight: plate ? 0.94 : 1.02,
            letterSpacing: plate ? size * -0.01 : size * dress.tracking,
            textWrap: 'balance',
            lineClamp: 3,
          }}
        >
          {title}
        </div>
        <div style={{ ...col, marginTop: 30 }}>
          <Rule color={dress.accent} />
        </div>
        {line ? <div style={{ marginTop: 24, fontSize: 36, lineHeight: 1.3, lineClamp: 2 }}>{line}</div> : null}
      </div>
      {badge ? (
        card.emblem ? (
          <EmblemImage size={190} src={card.emblem} />
        ) : dress.Mark ? (
          <dress.Mark color={dress.accentInk} size={180} />
        ) : null
      ) : null}
    </div>
  )
}
