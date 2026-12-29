import { useId, type CSSProperties, type ReactNode } from 'react'

import { ICONS } from '@/maps/icons'
import type { PlaceCategory } from '@/maps/registry'
import { fitName, inkOf, kindLabel, isLatin, kindWord, PAPER, shapeOf, spokenDate, stampDate, wearOf, widthOf, type StampShape } from '@/pass/look'

/**
 * A stamp of Azeegle Pass, drawn from what it's of (src/pass/look.ts): the
 * shape from the place's kind, the ink from its town, the date its
 * holder's; and the way it was pressed from the stamp's number, so it's
 * the same stamp every time. One small SVG of a dozen paths and three or
 * four lines of text. The rubber's texture is three filters shared by a
 * whole page (./Inks.tsx), and left off with `plain`.
 *
 * No hooks but an id, so the server draws it too.
 */

const SANS = 'var(--font-encode)'
const MONO = 'var(--font-typewriter)'

type Art = { w: number; h: number; /** The outline alone: what a stamp not yet made shows. */ out: ReactNode; art: ReactNode }
type Kind = PlaceCategory | 'event'
type Said = { id: string; name: string; kind: string; town: string; date: string; category: Kind }

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
const Line = ({ d, w = 1.5, dash }: { d: string; w?: number; dash?: string }) => <path d={d} strokeDasharray={dash} strokeLinecap="round" strokeLinejoin="round" strokeWidth={w} />
const Dot = ({ x, y, r = 2.8 }: { x: number; y: number; r?: number }) => <circle cx={x} cy={y} fill="currentColor" r={r} stroke="none" />

function Glyph({ category, x, y, size }: { category: Kind; x: number; y: number; size: number }) {
  const icon = (category === 'event' ? null : ICONS[category]) ?? ICONS.landmark
  return <path d={icon.d} fill={icon.fill ? 'currentColor' : 'none'} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} transform={`translate(${x} ${y}) scale(${size / 24})`} />
}

/** A line of lettering; squeezed to `max` where it would run past it, and held to its width in a script the face hasn't. */
function Words({
  x,
  y,
  text,
  size,
  max,
  weight = 800,
  stretch = 85,
  spacing = 0.04,
  anchor = 'middle',
  mono,
}: {
  x: number
  y: number
  text: string
  size: number
  max?: number
  weight?: number
  stretch?: number
  spacing?: number
  anchor?: 'start' | 'middle'
  mono?: boolean
}) {
  const wide = mono ? text.length * size * 0.6 : widthOf(text, size, stretch, spacing)
  const held = max !== undefined && (wide > max || !isLatin(text)) ? Math.min(wide, max) : undefined
  return (
    <text
      fill="currentColor"
      fontFamily={mono ? MONO : SANS}
      fontSize={size}
      fontWeight={weight}
      lengthAdjust={held ? 'spacingAndGlyphs' : undefined}
      stroke="none"
      style={{ fontStretch: mono ? undefined : `${stretch}%`, letterSpacing: `${mono ? 0 : spacing}em` }}
      textAnchor={anchor}
      textLength={held ? Math.round(held) : undefined}
      x={x}
      y={y}
    >
      {text}
    </text>
  )
}

/** Lettering round a rim. Only for what's known to fit: a kind, a town, a short name. */
function Rim({ id, d, text, size, max, weight = 800, stretch = 90, spacing = 0.08 }: { id: string; d: string; text: string; size: number; max: number; weight?: number; stretch?: number; spacing?: number }) {
  let fitted = size
  while (fitted > 7 && widthOf(text, fitted, stretch, spacing) > max) fitted -= 0.5
  return (
    <>
      <path d={d} fill="none" id={id} stroke="none" />
      <text fill="currentColor" fontFamily={SANS} fontSize={fitted} fontWeight={weight} stroke="none" style={{ fontStretch: `${stretch}%`, letterSpacing: `${spacing}em` }} textAnchor="middle">
        <textPath href={`#${id}`} startOffset="50%">
          {text}
        </textPath>
      </text>
    </>
  )
}

/** The place's name, on as many lines as it needs, centred on `y`. */
function Name({ x, y, name, width, height, size, stretch = 82, most = 3 }: { x: number; y: number; name: string; width: number; height: number; size: number; stretch?: number; most?: number }) {
  const fitted = fitName(name, { width, height, size, stretch, most })
  const lead = fitted.size * 1.08
  const top = y - ((fitted.lines.length - 1) * lead) / 2
  return (
    <>
      {fitted.lines.map((line, index) => (
        <Words key={index} max={width} size={fitted.size} stretch={stretch} text={line} x={x} y={Math.round((top + index * lead + fitted.size * 0.36) * 10) / 10} />
      ))}
    </>
  )
}

const Town = (props: { x: number; y: number; text: string; max: number; size?: number; anchor?: 'start' | 'middle' }) => (
  <Words anchor={props.anchor} max={props.max} size={props.size ?? 11.5} spacing={0.15} stretch={100} text={props.text} weight={700} x={props.x} y={props.y} />
)
const Day = (props: { x: number; y: number; text: string; max: number; size?: number; anchor?: 'start' | 'middle' }) => (
  <Words anchor={props.anchor} max={props.max} mono size={props.size ?? 13.5} text={props.text} weight={700} x={props.x} y={props.y} />
)

/** Whether a name can go round a rim of this length: short, and in the face's own letters. */
const rimmed = (name: string, max: number) => isLatin(name) && widthOf(name.toUpperCase(), 11.5, 90, 0.08) <= max

/** A ring with lettering above and below, and the middle for the rest: food and drink (plain), the outdoors (scalloped). */
function ringed(s: Said, rim: string, rimWidth: number, inner: number, top: { r: number; max: number; size: number }, low: { r: number; max: number; size: number }): Art {
  const out = <path d={rim} strokeLinejoin="round" strokeWidth={rimWidth} />
  const onRim = rimmed(s.name, top.max)
  const arc = (r: number, sweep: 0 | 1) => `M${100 - r} 100A${r} ${r} 0 0 ${sweep} ${100 + r} 100`
  return {
    w: 200,
    h: 200,
    out,
    art: (
      <>
        {out}
        <Line d={circle(100, 100, inner)} />
        <Line d={circle(100, 100, low.r - 22)} w={2} />
        <Rim d={arc(top.r, 1)} id={`${s.id}a`} max={top.max} size={top.size} text={onRim ? s.name.toUpperCase() : s.kind} />
        <Rim d={arc(low.r, 0)} id={`${s.id}b`} max={low.max} size={low.size} spacing={0.14} stretch={100} text={s.town} weight={700} />
        <Dot x={100 - (top.r + low.r) / 2} y={100} />
        <Dot x={100 + (top.r + low.r) / 2} y={100} />
        {onRim ? (
          <>
            <Glyph category={s.category} size={36} x={82} y={58} />
            <Line d="M60 103H140" />
          </>
        ) : (
          <>
            <Name height={40} name={s.name} size={15} stretch={78} width={(low.r - 22) * 1.62} x={100} y={84} />
            <Line d="M66 110H134" />
          </>
        )}
        <Day max={(low.r - 22) * 1.62} size={13} text={s.date} x={100} y={onRim ? 123 : 126} />
      </>
    ),
  }
}

const SCALLOP = (() => {
  const bumps = 18
  const radius = 88
  const at = (index: number) => {
    const angle = (2 * Math.PI * index) / bumps - Math.PI / 2
    return `${(100 + radius * Math.cos(angle)).toFixed(1)} ${(100 + radius * Math.sin(angle)).toFixed(1)}`
  }
  const bump = (radius * Math.sin(Math.PI / bumps) * 1.06).toFixed(1)
  return `M${at(0)}${Array.from({ length: bumps }, (_, index) => `A${bump} ${bump} 0 0 1 ${at((index + 1) % bumps)}`).join('')}Z`
})()

const RAYS = Array.from({ length: 24 }, (_, index) => {
  const angle = (2 * Math.PI * index) / 24
  const reach = index % 2 ? 89 : 95
  const point = (r: number) => `${(100 + r * Math.cos(angle)).toFixed(1)} ${(100 + r * Math.sin(angle)).toFixed(1)}`
  return `M${point(79)}L${point(reach)}`
}).join('')

const SHAPES: Record<Exclude<StampShape, 'event'>, (s: Said) => Art> = {
  round: (s) => ringed(s, circle(100, 100, 94), 5, 85, { r: 65, max: 172, size: 17 }, { r: 79, max: 150, size: 13 }),
  scallop: (s) => ringed(s, SCALLOP, 4.5, 78, { r: 57, max: 150, size: 15.5 }, { r: 71, max: 136, size: 12 }),
  arch: (s) => {
    const out = <path d="M12 212V92A78 78 0 0 1 168 92V212Z" strokeLinejoin="round" strokeWidth={5} />
    return {
      w: 180,
      h: 224,
      out,
      art: (
        <>
          {out}
          <Line d="M23 201V92A67 67 0 0 1 157 92V201Z" />
          <Rim d="M38 92A52 52 0 0 1 142 92" id={`${s.id}a`} max={132} size={15} spacing={0.14} text={s.kind} />
          <Glyph category={s.category} size={34} x={73} y={54} />
          <Name height={46} name={s.name} size={19} stretch={80} width={118} x={90} y={118} />
          <Line d="M40 146H140" />
          <Town max={118} text={s.town} x={90} y={164} />
          <Day max={112} size={14} text={s.date} x={90} y={188} />
        </>
      ),
    }
  },
  oval: (s) => {
    const out = <ellipse cx={120} cy={76} rx={115} ry={71} strokeWidth={5} />
    return {
      w: 240,
      h: 152,
      out,
      art: (
        <>
          {out}
          <ellipse cx={120} cy={76} rx={105.5} ry={61.5} strokeWidth={1.5} />
          <Glyph category={s.category} size={21} x={109.5} y={20} />
          <Name height={38} name={s.name} size={27} width={176} x={120} y={65} />
          <Line d="M62 87H178" />
          <Town max={150} text={s.town} x={120} y={103} />
          <Day max={120} text={s.date} x={120} y={123} />
        </>
      ),
    }
  },
  box: (s) => {
    const out = <path d="M17 4H243L256 17V133L243 146H17L4 133V17Z" strokeLinejoin="round" strokeWidth={5} />
    return {
      w: 260,
      h: 150,
      out,
      art: (
        <>
          {out}
          <Line d="M21 14H239L246 21V129L239 136H21L14 129V21Z" />
          <Line d="M72 14V136" />
          <Glyph category={s.category} size={38} x={24} y={34} />
          <Dot r={3} x={43} y={104} />
          <Name height={56} name={s.name} size={23} stretch={80} width={156} x={159} y={50} />
          <Town max={150} text={s.town} x={159} y={97} />
          <Line d="M84 106H234" />
          <Day max={150} size={14} text={s.date} x={159} y={126} />
        </>
      ),
    }
  },
  plate: (s) => {
    const out = <path d="M26 4H214A22 22 0 0 1 236 26V124A22 22 0 0 1 214 146H26A22 22 0 0 1 4 124V26A22 22 0 0 1 26 4Z" strokeLinejoin="round" strokeWidth={5} />
    return {
      w: 240,
      h: 150,
      out,
      art: (
        <>
          {out}
          <Line d="M28 14H212A14 14 0 0 1 226 28V122A14 14 0 0 1 212 136H28A14 14 0 0 1 14 122V28A14 14 0 0 1 28 14Z" />
          <Glyph category={s.category} size={24} x={26} y={24} />
          <Words anchor="start" max={150} size={11} spacing={0.2} stretch={100} text={s.kind} weight={700} x={60} y={41} />
          <Line d="M26 56H214" />
          <Name height={38} name={s.name} size={22} stretch={80} width={186} x={120} y={78} />
          <Line d="M26 101H214" dash="2 5" />
          <Town anchor="start" max={86} text={s.town} x={28} y={122} />
          <Day anchor="start" max={88} size={13} text={s.date} x={124} y={122.5} />
        </>
      ),
    }
  },
  hex: (s) => {
    const out = <path d="M57 6H163L216 100L163 194H57L4 100Z" strokeLinejoin="round" strokeWidth={5} />
    return {
      w: 220,
      h: 200,
      out,
      art: (
        <>
          {out}
          <Line d="M62.5 16H157.5L205 100L157.5 184H62.5L15 100Z" />
          <Glyph category={s.category} size={32} x={94} y={25} />
          <Name height={50} name={s.name} size={23} stretch={80} width={158} x={110} y={92} />
          <Line d="M52 123H168" />
          <Town max={140} text={s.town} x={110} y={141} />
          <Day max={120} text={s.date} x={110} y={165} />
        </>
      ),
    }
  },
  ticket: (s) => {
    const out = (
      <path
        d="M12 4H248A8 8 0 0 1 256 12V58A13 13 0 0 0 256 84V130A8 8 0 0 1 248 138H12A8 8 0 0 1 4 130V84A13 13 0 0 0 4 58V12A8 8 0 0 1 12 4Z"
        strokeLinejoin="round"
        strokeWidth={5}
      />
    )
    return {
      w: 260,
      h: 142,
      out,
      art: (
        <>
          {out}
          <Line d="M26 15H234V127H26Z" dash="5 4" />
          <Glyph category={s.category} size={30} x={34} y={27} />
          <Name height={46} name={s.name} size={21} stretch={78} width={150} x={148} y={43} />
          <Line d="M36 73H224" />
          <Town anchor="start" max={136} text={s.town} x={40} y={94} />
          <Day anchor="start" max={136} size={14} text={s.date} x={40} y={116} />
          <Line d={circle(205, 100, 15)} />
          <path d="M190 100A15 15 0 0 1 220 100Z" fill="currentColor" stroke="none" />
        </>
      ),
    }
  },
  lozenge: (s) => {
    const out = <path d="M42 4H238L276 66L238 128H42L4 66Z" strokeLinejoin="round" strokeWidth={5} />
    return {
      w: 280,
      h: 132,
      out,
      art: (
        <>
          {out}
          <Line d="M47 14H233L265 66L233 118H47L15 66Z" />
          <Glyph category={s.category} size={28} x={30} y={52} />
          <Dot r={3} x={240} y={66} />
          <Name height={48} name={s.name} size={22} stretch={80} width={150} x={148} y={44} />
          <Town max={140} text={s.town} x={148} y={85} />
          <Line d="M78 93H218" />
          <Day max={130} text={s.date} x={148} y={111} />
        </>
      ),
    }
  },
  sun: (s) => {
    const out = (
      <>
        <path d={circle(100, 100, 71)} strokeWidth={5} />
        <path d={RAYS} strokeLinecap="round" strokeWidth={4.5} />
      </>
    )
    return {
      w: 200,
      h: 200,
      out,
      art: (
        <>
          {out}
          <Line d={circle(100, 100, 62)} />
          <Glyph category={s.category} size={24} x={88} y={46} />
          <Name height={42} name={s.name} size={19} stretch={78} width={106} x={100} y={95} />
          <Town max={96} size={10.5} text={s.town} x={100} y={128} />
          <Day max={80} size={11.5} text={s.date} x={100} y={145} />
        </>
      ),
    }
  },
}

/** A burst of forty points, and a band across it that runs out past them on both sides: no place's stamp has either. */
const BURST = `M${Array.from({ length: 80 }, (_, index) => {
  const angle = (2 * Math.PI * index) / 80 - Math.PI / 2
  const r = index % 2 ? 84 : 93
  return `${(110 + r * Math.cos(angle)).toFixed(1)} ${(100 + r * Math.sin(angle)).toFixed(1)}`
}).join('L')}Z`
const BAND = 'M4 86H216L208 102L216 118H4L12 102Z'

/** An event's: the day is the thing, so it has the band; the name above it, where it was below. */
function eventArt(s: Said): Art {
  const out = (
    <>
      <path d={BURST} strokeLinejoin="round" strokeWidth={3.5} />
      <path d={BAND} strokeLinejoin="round" strokeWidth={3.5} />
    </>
  )
  return {
    w: 220,
    h: 200,
    out,
    art: (
      <>
        <path d={BURST} strokeLinejoin="round" strokeWidth={3.5} />
        <Line d={circle(110, 100, 75)} />
        <Rim d="M49 100A61 61 0 0 1 171 100" id={`${s.id}a`} max={150} size={12.5} spacing={0.2} stretch={100} text="I WAS THERE" weight={700} />
        <Name height={30} most={2} name={s.name} size={17} stretch={78} width={112} x={110} y={66} />
        {/* The band, inked solid, with the day left in the paper's own colour. */}
        <path d={BAND} fill="currentColor" strokeLinejoin="round" strokeWidth={3.5} />
        <text fill={PAPER.page} fontFamily={MONO} fontSize={19} fontWeight={700} stroke="none" textAnchor="middle" x={110} y={108.5}>
          {s.date}
        </text>
        <Town max={104} size={10.5} text={s.town} x={110} y={137} />
        <path d="M110 147l2.2 4.6 5 .7-3.6 3.5.8 5L110 158.4l-4.4 2.4.8-5-3.6-3.5 5-.7z" fill="currentColor" stroke="none" />
      </>
    ),
  }
}

export type StampProps = {
  name: string
  category: Kind
  town: string | null
  /** The day ("2026-12-29"), the month ("2026-12") in a pass that's shown, or null for a stamp nobody has made: the place's own, with the date still to come. */
  date: string | null
  /** The stamp's number: how it was pressed follows from it. A place's number does for a specimen. */
  seed: number | string
  /** Not made yet: the outline alone, dashed, in the paper's own line. */
  ghost?: boolean
  /** Without the rubber's texture and the tilt: for a row of small ones, or where the filters aren't on the page. */
  plain?: boolean
  /** Straight, whatever its number says. */
  level?: boolean
  className?: string
  style?: CSSProperties
  /** Read by nobody: it's beside the words that say the same. */
  hidden?: boolean
}

/** What a screen reader hears of one. */
export const stampLabel = ({ name, category, town, date }: Pick<StampProps, 'name' | 'category' | 'town' | 'date'>): string =>
  [name, kindLabel(category), town?.replace(/_/g, ' ') ?? 'between towns', date ? spokenDate(date) : null].filter(Boolean).join(', ')

export function Stamp({ name, category, town, date, seed, ghost, plain, level, className, style, hidden }: StampProps) {
  const id = useId()
  const shape = shapeOf(category)
  const said: Said = {
    id,
    name,
    kind: kindWord(category),
    town: (town?.replace(/_/g, ' ').trim() || 'Between towns').toUpperCase(),
    date: date ? stampDate(date) : category === 'event' ? 'THE DAY' : 'YOUR DAY',
    category,
  }
  const { w, h, out, art } = shape === 'event' ? eventArt(said) : SHAPES[shape](said)
  const wear = wearOf(seed)
  const label = stampLabel({ name, category, town, date })
  const box = `-4 -4 ${w + 8} ${h + 8}`
  const naming = hidden ? ({ 'aria-hidden': true } as const) : ({ role: 'img', 'aria-label': ghost ? `${label}: not stamped yet` : label } as const)
  const turn = level || !wear.tilt ? undefined : `rotate(${wear.tilt.toFixed(1)}deg)`

  if (ghost) {
    return (
      <svg {...naming} className={className} data-stamp="ghost" style={{ color: PAPER.line, transform: turn, ...style }} viewBox={box} xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="currentColor" strokeDasharray="7 6">
          {out}
        </g>
        <g fill="none" stroke="currentColor">
          <Glyph category={category} size={34} x={w / 2 - 17} y={h / 2 - 17} />
        </g>
      </svg>
    )
  }
  const fade = !plain && wear.fade !== null ? `linear-gradient(${wear.fade}deg, #000 45%, rgba(0, 0, 0, 0.3))` : undefined
  return (
    <svg
      {...naming}
      className={className}
      data-stamp={shape}
      style={{ color: inkOf(town), transform: turn, opacity: plain ? undefined : wear.press, maskImage: fade, WebkitMaskImage: fade, ...style }}
      viewBox={box}
      xmlns="http://www.w3.org/2000/svg"
    >
      <g fill="none" filter={plain ? undefined : `url(#az-ink-${wear.grain})`} stroke="currentColor">
        {art}
        {wear.twice && !plain ? (
          <g opacity={0.28} transform={`translate(2.6 -1.8) rotate(0.8 ${w / 2} ${h / 2})`}>
            {out}
          </g>
        ) : null}
      </g>
    </svg>
  )
}
