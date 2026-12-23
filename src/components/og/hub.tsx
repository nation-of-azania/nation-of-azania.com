import type { ArticleCard, PlaceCard } from './model'
import { AzeegleMark, Canvas, Caps, Standfirst, col, fitText, row, standfirstLines } from './shared'
import { COLOR, FACE } from './tokens'

/**
 * Azeegle News's card: the product's name on the company's blue, as the
 * maps' card has it, over a white sheet on its haze. An article says which
 * branch it is in and that it was passed for publication; a place (the
 * front, a branch, the list, a page) says its name. No crest, and nothing
 * of the Government's but those words.
 */

const WIDTH = 1200
const GUTTER = 56

export function HubCard({ card }: { card: ArticleCard | PlaceCard }) {
  return (
    <Canvas background={COLOR.azeegleHaze} color={COLOR.azeegleInk} fontFamily={FACE.sourceSans}>
      <div style={{ ...row, flexShrink: 0, justifyContent: 'space-between', height: 75, padding: `0 ${GUTTER}px`, background: COLOR.azeegleSea }}>
        <AzeegleMark color="#ffffff" height={41} product="News" productColor={COLOR.azeegleSky} />
        <Caps color={COLOR.azeegleSky} font={FACE.sourceSans} size={13} tracking={0.18}>
          Branches · Away · The Times
        </Caps>
      </div>
      <div style={{ ...col, flex: 1, padding: `34px ${GUTTER}px 40px` }}>
        <div style={{ ...col, flex: 1, justifyContent: 'center', padding: '36px 48px', background: '#ffffff', borderRadius: 32 }}>
          {card.kind === 'article' ? <Piece card={card} /> : <Place card={card} />}
        </div>
      </div>
    </Canvas>
  )
}

const Pill = ({ children }: { children: string }) => (
  <div style={{ ...row, alignSelf: 'flex-start', height: 36, padding: '0 18px', borderRadius: 18, background: COLOR.azeegleSea, color: '#ffffff', fontSize: 19, fontWeight: 700 }}>
    {children}
  </div>
)

function Piece({ card }: { card: ArticleCard }) {
  const column = WIDTH - GUTTER * 2 - 96
  const headline = fitText(card.title, { width: column, max: 64, min: 38, lines: 3, ratio: 0.5 })
  const spare = 630 - 75 - 74 - 72 - (36 + 22 + Math.round(headline.lines * headline.size * 1.1) + 26 + 30)
  const standfirst = standfirstLines(card.excerpt, spare, 36)
  const branch = card.chain[1]
  return (
    <div style={{ ...col }}>
      <div style={{ ...row, gap: 16 }}>
        <Pill>{branch ? `${branch} branch` : 'Azeegle News'}</Pill>
        <div style={{ fontSize: 21, fontWeight: 700 }}>{card.typeLabel}</div>
      </div>
      <div style={{ display: 'block', marginTop: 22, fontFamily: FACE.fredoka, fontWeight: 600, fontSize: headline.size, lineHeight: 1.1, letterSpacing: -0.6, lineClamp: 3 }}>
        {card.title}
      </div>
      {standfirst ? (
        <Standfirst color={COLOR.azeegleInk} lines={standfirst} size={27} style={{ marginTop: 18 }}>
          {card.excerpt}
        </Standfirst>
      ) : null}
      <div style={{ ...row, gap: 12, marginTop: 26, fontSize: 21, color: COLOR.azeegleMute }}>
        {card.byline ? <div style={{ color: COLOR.azeegleInk, fontWeight: 700 }}>{card.byline.title ?? card.byline.name}</div> : null}
        {card.byline && card.date ? <div>·</div> : null}
        {card.date ? <div>{`Passed for publication ${card.date}`}</div> : null}
      </div>
    </div>
  )
}

function Place({ card }: { card: PlaceCard }) {
  const branch = card.what === 'section'
  const title = card.what === 'home' ? (card.tagline ?? card.title) : card.what === 'archive' ? 'In the branches' : card.title
  const size = fitText(title, { width: WIDTH - GUTTER * 2 - 96, max: 84, min: 48, lines: 3, ratio: 0.5 }).size
  const line = branch
    ? 'Azeegle’s branch for licensed press firms from there. Each article speaks for its firm.'
    : card.what === 'home'
      ? 'Every headline says where it leads.'
      : card.what === 'archive'
        ? 'Every article by a licensed firm, newest first.'
        : null
  return (
    <div style={{ ...col }}>
      {branch ? <Pill>A branch of Azeegle News</Pill> : null}
      <div style={{ display: 'block', marginTop: branch ? 22 : 0, fontFamily: FACE.fredoka, fontWeight: 600, fontSize: size, lineHeight: 1.04, letterSpacing: -1, lineClamp: 3 }}>
        {title}
      </div>
      {line ? <div style={{ display: 'block', marginTop: 22, fontSize: 29, lineHeight: 1.35, color: COLOR.azeegleInk }}>{line}</div> : null}
    </div>
  )
}
