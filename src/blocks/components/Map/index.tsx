import { MapEmbed } from '@/components/maps/embed/Embed'
import { SiteBadge } from '@/components/maps/layers/SiteMark'
import type { Subject } from '@/components/maps/layers/SubjectLayer'
import { MapsMark } from '@/components/maps/Mark'
import { MapStill, type Frame } from '@/components/maps/still/Still'
import { COLOR, STYLE_THEME } from '@/components/og/tokens'
import { BedrockMark } from '@/components/site/BedrockMark'
import { BylineAvatar, type AvatarTone } from '@/components/site/BylineAvatar'
import { formatDate, playerAvatar } from '@/components/site/format'
import { getMapData, getMapView, getTownByName } from '@/lib/maps'
import { worldSlug } from '@/maps/abroad'
import { around, mapView, type MapData, type MapViewData } from '@/maps/data'
import { isBedrockName } from '@/maps/players'
import { incomeWords, siteTerms, siteTitle, type SiteFacts } from '@/maps/sites'
import { routeFrom, spawnRoute, type SpawnRoute } from '@/maps/spawn'
import { abroadHref, ALL_LAYERS, mapsHref, townHref } from '@/maps/url'
import { clock } from '@/maps/time'
import { frameBounds, zoomForSpan } from '@/maps/view'
import {
  ASPECTS,
  isAspectName,
  isZoomName,
  liveMapUrl,
  townCentre,
  ZOOMS,
  type Town,
} from '@/lib/dynmap'
import type { StyleId } from '@/contexts/styles'
import type { MapBlockType } from '@/payload-types'

import { cn, type Tone, type Voice } from '../shared'
import { CopyCommand, MapClip } from './Client'

type MapProps = Pick<
  MapBlockType,
  | 'aspect'
  | 'caption'
  | 'claims'
  | 'facts'
  | 'interactive'
  | 'pin'
  | 'town'
  | 'view'
  | 'x'
  | 'z'
  | 'zoom'
> &
  Voice

/** The width the still's overlay is drawn for, and the zoom the mark's link opens at. */
const COLUMN_PX = 720

/**
 * How each paper mounts a map. The Gazette prints it under a rule of ink,
 * with the town's particulars on a plate under it; the Times prints it flat
 * on the newsprint, the plate in the paper's wash; the registry files it
 * behind a hairline with mono labels, as a registry card; an underground
 * paper pastes it in and types beneath it. Rules and labels
 * read the style slots, so GirlieTown's maps come out in rose.
 */
const VOICES: Record<
  Tone,
  {
    avatar: AvatarTone
    button: string
    caption: string
    captionPrefix: string | null
    frame: string
    label: string
    link: string
    /** A monogram's own ground, where the paper's would vanish into the plate. */
    monogram?: string
    name: string
    note: string
    /** The small plate in a still's corner while the Rulercraft map is down. */
    offline: string
    plate: string
    survey: string
    value: string
    well: string
  }
> = {
  gazette: {
    avatar: 'gazette',
    button: 'underline underline-offset-4 hover:decoration-[3px]',
    caption: 'mt-2.5 text-base leading-normal text-(--soft)',
    captionPrefix: null,
    frame: 'border-t-2 border-(--ink) bg-(--accent-wash)',
    label: 'text-sm leading-normal text-(--soft)',
    link: 'underline underline-offset-4 hover:decoration-[3px]',
    name: 'font-display text-xl leading-tight font-bold text-(--ink)',
    note: 'bg-(--accent-wash) text-(--soft)',
    offline: 'bg-white/95 text-(--gz-soft)',
    plate: 'px-4 pt-3.5 pb-4',
    survey: 'mt-2 tracking-normal! text-sm! normal-case! text-(--soft)',
    value: 'text-base leading-snug text-(--ink)',
    well: 'bg-(--accent-wash)',
  },
  times: {
    avatar: 'times',
    button: 'text-(--accent-ink) underline underline-offset-2 hover:text-(--story-ink)',
    caption: 'mt-[9px] font-desk text-sm leading-normal text-(--story-quiet)',
    captionPrefix: null,
    frame: 'overflow-hidden bg-(--accent-wash) font-desk',
    label: 'font-label text-[13px] leading-normal text-(--story-quiet)',
    link: 'text-(--accent-ink) underline underline-offset-2 hover:text-(--story-ink)',
    monogram: '[&>span]:bg-(--hairline)',
    name: 'font-news text-[length:calc(24px*var(--headline-size))] leading-[1.1] font-(--headline-weight) text-(--story-ink)',
    note: 'bg-(--accent-wash) text-(--story-quiet)',
    offline: 'bg-news-50/95 font-desk text-news-500',
    plate: 'px-4 pt-3.5 pb-4',
    survey: 'mt-1.5 font-desk! tracking-normal! text-[13px]! leading-normal text-(--story-quiet)',
    value: 'text-[15px] leading-snug text-(--story-ink)',
    well: 'bg-(--accent-wash)',
  },
  international: {
    avatar: 'international',
    button: 'text-verdigris-700 underline decoration-dotted underline-offset-2 hover:text-verdigris-800',
    caption: 'mt-2.5 text-xs leading-normal text-graphite-500',
    captionPrefix: 'Map — ',
    frame: 'border border-paper-200 bg-paper-100 p-1',
    label: 'font-mono text-[10px] uppercase tracking-[0.14em] text-graphite-500',
    link: 'text-verdigris-700 underline decoration-verdigris-300 underline-offset-2 hover:text-verdigris-800',
    name: 'font-record text-lg leading-tight font-medium text-graphite-900',
    note: 'bg-paper-200/60 text-graphite-500',
    offline: 'border border-paper-300 bg-paper-50/95 font-mono text-[10px] text-graphite-500',
    plate: 'mt-1 border-t border-paper-200 px-2 pt-3 pb-1.5 sm:px-3',
    survey: 'mt-1.5 text-graphite-500',
    value: 'text-sm text-graphite-900',
    well: 'bg-paper-200',
  },
  underground: {
    avatar: 'underground',
    button: 'text-aniline-700 underline decoration-dotted underline-offset-2 hover:text-aniline-900',
    caption: 'mt-2.5 font-typewriter text-sm leading-normal text-aniline-900',
    captionPrefix: null,
    frame: 'border-2 border-aniline-700 bg-stock-pulp',
    label: 'font-typewriter text-xs font-bold text-(--accent-ink)',
    link: 'text-aniline-700 underline decoration-(--accent) decoration-2 underline-offset-2 hover:text-aniline-900',
    name: 'font-stencil text-2xl font-extrabold leading-tight text-aniline-700',
    note: 'bg-stock-pulp font-typewriter text-aniline-900',
    offline: 'border border-aniline-700 bg-stock-pulp/95 font-typewriter text-aniline-900',
    plate: 'border-t-2 border-aniline-700 px-3 pt-3 pb-3 sm:px-4',
    survey: 'mt-1.5 text-aniline-500',
    value: 'font-typewriter text-sm text-aniline-900',
    well: 'bg-stock-onionskin',
  },
  // Azeegle News: flat and rounded, in its own blues.
  hub: {
    avatar: 'hub',
    button: 'text-azeegle-ink underline underline-offset-2 hover:decoration-2',
    caption: 'mt-[9px] font-body text-sm leading-normal text-azeegle-mute',
    captionPrefix: null,
    frame: 'overflow-hidden rounded-2xl bg-azeegle-haze font-body',
    label: 'font-body text-[13px] leading-normal text-azeegle-mute',
    link: 'text-azeegle-ink underline underline-offset-2 hover:decoration-2',
    monogram: '[&>span]:bg-azeegle-sky',
    name: 'font-azeegle text-[22px] leading-[1.1] font-bold text-azeegle-ink',
    note: 'bg-azeegle-haze text-azeegle-mute',
    offline: 'bg-white/95 font-body text-azeegle-mute',
    plate: 'px-4 pt-3.5 pb-4',
    survey: 'mt-1.5 font-body! tracking-normal! text-[13px]! leading-normal text-azeegle-mute',
    value: 'text-[15px] leading-snug text-azeegle-ink',
    well: 'bg-azeegle-haze',
  },
}

/**
 * The ink a paper draws claims in: it must hold against sea and savanna
 * alike, under a white halo, so each paper's "pressed-on" colour rather
 * than its ground — the Gazette's seal, the Times' cinnabar, the registry's
 * verdigris, the underground's violet. A style draws in its own
 * (GirlieTown's rose).
 */
const CLAIM_INK: Record<Tone, string> = {
  gazette: COLOR.coral600,
  times: COLOR.cinnabar,
  international: COLOR.verdigris600,
  underground: COLOR.aniline700,
  hub: COLOR.azeegleInk,
}

/** "Cape_Agulhas" as Towny spells it, "Cape Agulhas" as a reader says it. */
const spoken = (name: string) => name.replace(/_/g, ' ')

/**
 * Said in a still's corner while the Rulercraft map isn't answering, since
 * the layers then stand on a plain ground that would pass for sea: each
 * paper in its own voice, and Cherry Blossom in hers.
 */
const OFFLINE: Record<Tone, string> = {
  gazette: 'The ground can’t be drawn just now. The nation’s own marks stand.',
  times: 'Map pictures unavailable: the Rulercraft map isn’t answering. Our marks stay put.',
  international: 'Base map unavailable — the Rulercraft map is not answering. Features as filed.',
  underground: 'The map isn’t answering, so there’s no ground to show. Our marks were made by hand and are still here.',
  hub: 'The Rulercraft map isn’t answering, so the ground is blank. The marks are as drawn.',
}
const OFFLINE_BLOSSOM = 'The map’s having a little lie-down, so the ground’s gone plain for now. Our pins are still here.'

function OfflineNote({ tone, style }: { tone: Tone; style: StyleId | null }) {
  const blossom = style === 'blossom'
  return (
    <p
      className={cn(
        'absolute left-2 top-2 z-10 max-w-xs px-2.5 py-1.5 text-[11px] leading-snug',
        blossom ? 'rounded-lg border border-blossom-300 bg-blossom-100/95 text-blossom-800' : VOICES[tone].offline,
      )}
    >
      {blossom ? OFFLINE_BLOSSOM : OFFLINE[tone]}
    </p>
  )
}

/** The zoom, said in an alt text. */
const ZOOM_WORDS = {
  close: 'up close',
  street: 'at street level',
  town: 'at town scale',
  district: 'at district scale',
  region: 'at regional scale',
  country: 'at country scale',
} as const

/** "Oct 10 2026", as Towny writes it, in the site's own date form; the raw text if it won't parse. */
function foundedOn(raw: string | null): string | null {
  if (!raw) return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? raw : (formatDate(date.toISOString()) ?? raw)
}

/** "6 · IPaaat, RedYooschi, C9H13N03_ and 3 more". */
function residentsOf(town: Town): string {
  const names = town.residents
  if (names.length === 0) return 'None recorded'
  const shown = names.slice(0, 3)
  const rest = names.length - shown.length
  return `${names.length} · ${shown.join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`
}

/** A player's name in one piece, a Bedrock player's with the phone after it. */
function Player({ name }: { name: string }) {
  return (
    <span className="whitespace-nowrap">
      {name}
      {isBedrockName(name) ? <BedrockMark /> : null}
    </span>
  )
}

function Fact({
  label,
  value,
  voice,
  className,
}: {
  className?: string
  label: string
  value: React.ReactNode
  voice: (typeof VOICES)[Tone]
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className={voice.label}>{label}</dt>
      <dd className={cn('mt-0.5 break-words', voice.value)}>{value}</dd>
    </div>
  )
}

/**
 * Map — a clipping of the Rulercraft map, set as a figure: the picture, a
 * caption, the coordinates as a survey reference, and a quiet link to the
 * live map. Centred on a Towny town, it outlines the town's claims and may
 * add a plate of the town's facts from the map's own records, with the
 * ruler's head. A site the server runs (a quarry, a treasure ship) gets a
 * plate of its own instead: its mark, what it is and pays, and its terms,
 * since its ruler is a bot and nobody lives there. The clipping is drawn
 * by /mapclip (src/app/(frontend)/mapclip) and cached at the CDN; the
 * claims are outlined in the paper's colour, or the style's. Set to
 * interactive, the live map that takes the clipping's place keeps its
 * outline and pin (src/components/maps/layers/SubjectLayer.tsx).
 *
 * A server component, so the town is looked up at render time (cached an
 * hour in src/lib/dynmap.ts) and the page stays static. Whatever the map
 * server does, the frame renders: a town it doesn't know, or a map that
 * isn't answering, is said in the frame, never shown as a broken image.
 */
export async function MapBlock({
  town: townField,
  x,
  z,
  zoom,
  aspect,
  claims,
  pin,
  facts,
  caption,
  view: viewRef,
  interactive,
  tone,
  style,
}: MapProps) {
  const voice = VOICES[tone]
  const zoomName = isZoomName(zoom) ? zoom : 'town'
  const aspectName = isAspectName(aspect) ? aspect : 'wide'
  const { width, height } = ASPECTS[aspectName]

  const { frame } = voice

  // A map view drawn on Azania Maps: its frame, layers and highlights, in place of a clipping.
  if (viewRef != null) {
    const view = typeof viewRef === 'object' ? mapView(viewRef) : await getMapView(viewRef)
    return (
      <ViewFigure
        caption={caption}
        frame={frame}
        interactive={Boolean(interactive)}
        style={style}
        tone={tone}
        view={view}
        voice={voice}
      />
    )
  }

  const townName = townField?.trim() || null
  const lookup = townName ? await getTownByName(townName) : null
  const town = lookup && lookup !== 'offline' ? lookup : null
  // A site the server runs: the plate says what it is, not who rules it.
  const site: SiteFacts | null =
    town && town.kind !== 'town'
      ? { kind: town.kind, income: town.income, resource: town.resource, note: town.siteNote }
      : null
  const hasCoordinates = typeof x === 'number' && Number.isFinite(x) && typeof z === 'number' && Number.isFinite(z)
  const centre = hasCoordinates ? { x, z } : town ? townCentre(town) : null

  const note = (message: string) => (
    <div
      className={cn(
        'flex min-h-44 w-full items-center justify-center px-6 py-8 text-center text-sm leading-normal',
        voice.note,
      )}
    >
      <p className="max-w-md">{message}</p>
    </div>
  )

  // Nothing to centre on: the town is the subject, and the map can't place it.
  if (!centre) {
    const message =
      lookup === 'offline'
        ? `The Rulercraft map isn’t answering just now. ${spoken(townName ?? 'The map')} will appear here when it is.`
        : `The Rulercraft map has no town called “${townName}” just now.`
    return (
      <figure className="my-8">
        <div className={frame}>{note(message)}</div>
        {caption ? <figcaption className={voice.caption}>{caption}</figcaption> : null}
      </figure>
    )
  }

  // Claims and facts belong to a town; a clipping on coordinates has neither.
  const colour = (style && STYLE_THEME[style]) || CLAIM_INK[tone]
  const query = new URLSearchParams({ zoom: zoomName, aspect: aspectName, colour: colour.slice(1) })
  if (town) query.set('town', town.name)
  if (hasCoordinates) {
    query.set('x', String(Math.round(x)))
    query.set('z', String(Math.round(z)))
  }
  if (town && claims === false) query.set('claims', '0')
  if (pin) query.set('pin', '1')
  const src = `/mapclip?${query}`

  // The survey reference: the home block has a height; coordinates have
  // none, as the map knows nothing above sea level.
  const atHome = Boolean(town?.home) && !hasCoordinates
  const cx = Math.round(centre.x)
  const cz = Math.round(centre.z)
  const cy = atHome ? Math.round(town!.home!.y) : null
  const reference = [
    ['X', String(cx)],
    ...(cy != null ? [['Y', String(cy)]] : []),
    ['Z', String(cz)],
  ] as const
  const live = liveMapUrl({ x: cx, z: cz, zoom: zoomName })

  const alt = town
    ? `${spoken(town.name)} on the Rulercraft map, ${ZOOM_WORDS[zoomName]}${claims === false ? '' : ', its claims outlined'}`
    : `The Rulercraft map around x ${cx}, z ${cz}, ${ZOOM_WORDS[zoomName]}`

  const showFacts = Boolean(town) && facts !== false
  const ruler = town?.ruler ?? null

  // The same piece on Azania Maps: the mark opens it there, and a reader may move it here.
  const preset = ZOOMS[zoomName]
  const span = width / ((preset.upscale * 2) / 2 ** preset.level)
  const nation = await getMapData()
  const azanian = town
    ? nation.towns.find((candidate) => candidate.name.toLowerCase() === town.name.toLowerCase())
    : null
  const mapsFrame: Frame = {
    centre: [cx, cz],
    span,
    aspect: aspectName,
    map: 'flat',
    layers: ALL_LAYERS,
    drawings: [],
    town: azanian?.id ?? null,
  }
  const at = { centre: [cx, cz] as [number, number], zoom: zoomForSpan(span, COLUMN_PX) }
  // Azania's own town opens its page; another nation's, its page abroad; a spot, just the spot.
  const mapsLink = azanian
    ? mapsHref({ at }, townHref(azanian.slug))
    : town
      ? mapsHref({ at }, abroadHref(worldSlug(town.name)))
      : mapsHref({ at })
  const now = clock()

  // The way there as a player has it: the town's own spawn, or, from
  // coordinates or for a site (which is nobody's spawn), the spawn of the
  // town whose claims they are in, else the nearest public one, and the
  // walk from it (src/maps/spawn.ts → spawnRoute).
  const route =
    town && !site
      ? routeFrom(
        { name: town.name, home: town.home ? [town.home.x, town.home.z] : null, publicSpawn: town.publicSpawn },
        [cx, cz],
      )
    : spawnRoute([cx, cz], nation.towns)
  const still = (
    <MapClip
      alt={alt}
      className="block h-auto w-full"
      fallback={note('The Rulercraft map isn’t answering just now; the clipping will appear when it is.')}
      height={height}
      src={src}
      width={width}
    />
  )
  // What the clipping draws of its own, for the live map to keep when it takes the still's place.
  const subject: Subject = {
    ink: colour,
    claims: town && claims !== false ? town.outlines : [],
    pin: pin ? [cx, cz] : null,
  }

  return (
    <figure className="my-8">
      <div className={frame}>
        <div className={cn('relative overflow-hidden', voice.well)}>
          {interactive ? (
            <div className="relative w-full" style={{ aspectRatio: `${width} / ${height}` }}>
              <MapEmbed
                data={around(nation, frameBounds(mapsFrame.centre, span, aspectName))}
                frame={mapsFrame}
                href={mapsLink}
                now={now}
                subject={subject}
              >
                {still}
              </MapEmbed>
            </div>
          ) : (
            <>
              {still}
              <MapsMark href={mapsLink} />
            </>
          )}
        </div>

        {showFacts && town && site ? (
          <div className={voice.plate}>
            <div className="flex items-start gap-3">
              {/* The site's mark where a ruler's head would go, rimmed in the paper's ink (or the style's). */}
              <SiteBadge className="h-10 w-10 shrink-0 text-(--accent-ink)" facts={site} ring="currentColor" />
              <div className="min-w-0 flex-1">
                <p className={voice.name}>{spoken(town.name)}</p>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-5">
                  <Fact label="Site" value={siteTitle(site)} voice={voice} />
                  <Fact label="Pays" value={incomeWords(site.income) ?? 'Not recorded'} voice={voice} />
                  <Fact
                    label="Held by"
                    value={azanian ? 'Azania' : town.nation ? spoken(town.nation) : 'No one'}
                    voice={voice}
                  />
                  <Fact className="col-span-2 sm:col-span-5" label="Terms" value={siteTerms(site).join(' ')} voice={voice} />
                </dl>
              </div>
            </div>
          </div>
        ) : showFacts && town ? (
          <div className={voice.plate}>
            <div className="flex items-start gap-3">
              <BylineAvatar
                byline={{
                  name: ruler ?? town.name,
                  avatar: ruler ? playerAvatar(ruler) : undefined,
                }}
                className={voice.monogram}
                size={40}
                tone={voice.avatar}
              />
              <div className="min-w-0 flex-1">
                <p className={voice.name}>{spoken(town.name)}</p>
                {/* The ruler's column gives a long name the room it needs, rather than break it. */}
                <dl className="mt-1.5 grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-[minmax(max-content,1fr)_repeat(4,minmax(0,1fr))]">
                  <Fact className="col-span-2 sm:col-span-1" label="Ruler" value={ruler ? <Player name={ruler} /> : 'None recorded'} voice={voice} />
                  <Fact
                    className="col-span-2"
                    label={town.residents.length === 1 ? 'Resident' : 'Residents'}
                    value={residentsOf(town)}
                    voice={voice}
                  />
                  <Fact label="Nation" value={town.nation ? spoken(town.nation) : 'None'} voice={voice} />
                  <Fact label="Founded" value={foundedOn(town.founded) ?? 'Not recorded'} voice={voice} />
                </dl>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <figcaption>
        {caption ? (
          <p className={voice.caption}>
            {voice.captionPrefix ? <span className="font-mono">{voice.captionPrefix}</span> : null}
            {caption}
          </p>
        ) : null}
        {townName && !town ? (
          <p className={cn(voice.caption, 'italic')}>
            {lookup === 'offline'
              ? `The map isn’t answering just now, so ${townName}’s claims aren’t drawn.`
              : `The map has no town called “${townName}” just now, so no claims are drawn.`}
          </p>
        ) : null}
        <p
          className={cn(
            'flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono text-[11px] tracking-[0.06em] tabular-nums',
            voice.survey,
          )}
        >
          <span className="inline-flex gap-x-2">
            {reference.map(([axis, value], index) => (
              <span key={axis}>
                {index > 0 ? <span aria-hidden="true" className="mr-2 opacity-50">/</span> : null}
                <span className="opacity-70">{axis}</span> {value}
              </span>
            ))}
          </span>
          {route ? <SpawnLine route={route} voice={voice} /> : null}
          {/* Kept together, so a narrow screen wraps the links as one line under the reference. */}
          <span className="inline-flex items-baseline gap-x-3">
            <a className={voice.link} href={mapsLink}>
              Azeegle Maps
            </a>
            <span aria-hidden="true" className="opacity-50">
              ·
            </span>
            <a className={voice.link} href={live} rel="noopener noreferrer" target="_blank">
              Rulercraft <span aria-hidden="true">&#8599;</span>
            </a>
          </span>
        </p>
      </figcaption>
    </figure>
  )
}

type VoiceOf = (typeof VOICES)[Tone]

/**
 * How a player gets there: `/t spawn <Town>` to copy — the command players
 * have, where `/tp` is staff's — then the walk from the home block, and a
 * word when only the town's residents may use its spawn. A spot in one of
 * a town's outposts starts at the outpost's spawn (`/t outpost 1`), whose
 * command doesn't name the town, so the word does.
 */
function SpawnLine({ route, voice }: { route: SpawnRoute; voice: VoiceOf }) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <span>
        {route.command}
        {route.then ? <span className="opacity-70">, {route.then}</span> : null}
      </span>
      <CopyCommand className={voice.button} text={route.command} />
      {route.publicSpawn === false ? (
        <span className="italic opacity-70">
          {route.outpost ? `${spoken(route.town.name)}’s outpost, for its residents` : 'spawn is private'}
        </span>
      ) : null}
    </span>
  )
}

/**
 * A map view in the figure's frame: the article's piece of Azania Maps,
 * with the layers its author chose and the highlights they drew. Still by
 * default (the clipping under an SVG overlay, no map library); set to
 * interactive, the live map takes its place once the reader scrolls near,
 * starting from the same frame. A view since deleted is said in the frame.
 */
async function ViewFigure({
  view,
  voice,
  tone,
  style,
  frame,
  caption,
  interactive,
}: {
  view: MapViewData | null
  voice: VoiceOf
  tone: Tone
  style: StyleId | null
  frame: string
  caption: string | null | undefined
  interactive: boolean
}) {
  const captionLine = caption ? (
    <p className={voice.caption}>
      {voice.captionPrefix ? <span className="font-mono">{voice.captionPrefix}</span> : null}
      {caption}
    </p>
  ) : null
  if (!view) {
    return (
      <figure className="my-8">
        <div className={frame}>
          <div
            className={cn(
              'flex min-h-44 w-full items-center justify-center px-6 py-8 text-center text-sm leading-normal',
              voice.note,
            )}
          >
            <p className="max-w-md">This map view is no longer on Azeegle Maps.</p>
          </div>
        </div>
        {captionLine ? <figcaption>{captionLine}</figcaption> : null}
      </figure>
    )
  }

  const nation: MapData = await getMapData()
  const mapsFrame: Frame = {
    centre: view.centre,
    span: view.span,
    aspect: view.aspect,
    map: view.map,
    layers: view.layers,
    drawings: view.drawings,
  }
  const data = around(nation, frameBounds(view.centre, view.span, view.aspect))
  const now = clock()
  const [cx, cz] = view.centre.map(Math.round)
  const href = mapsHref({ at: { centre: view.centre, zoom: zoomForSpan(view.span, COLUMN_PX) }, view: view.id })
  const route = spawnRoute([cx, cz], nation.towns)
  const alt = `Azeegle Maps around x ${cx}, z ${cz}, ${Math.round(view.span).toLocaleString('en-GB')} blocks across${view.drawings.length ? ', with highlights' : ''}`
  const still = (
    <MapStill
      alt={alt}
      data={data}
      frame={mapsFrame}
      note={<OfflineNote style={style} tone={tone} />}
      now={now}
    >
      {interactive ? null : <MapsMark href={href} />}
    </MapStill>
  )
  const { width, height } = ASPECTS[view.aspect]

  return (
    <figure className="my-8">
      <div className={frame}>
        <div className={cn('relative overflow-hidden', voice.well)}>
          {interactive ? (
            <div className="relative w-full" style={{ aspectRatio: `${width} / ${height}` }}>
              <MapEmbed data={data} frame={mapsFrame} href={href} now={now}>
                {still}
              </MapEmbed>
            </div>
          ) : (
            still
          )}
        </div>
      </div>
      <figcaption>
        {captionLine}
        <p
          className={cn(
            'flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono text-[11px] tracking-[0.06em] tabular-nums',
            voice.survey,
          )}
        >
          <span className="inline-flex gap-x-2">
            <span>
              <span className="opacity-70">X</span> {cx}
            </span>
            <span>
              <span aria-hidden="true" className="mr-2 opacity-50">
                /
              </span>
              <span className="opacity-70">Z</span> {cz}
            </span>
          </span>
          {route ? <SpawnLine route={route} voice={voice} /> : null}
          <a className={voice.link} href={href}>
            Open on Azeegle Maps
          </a>
        </p>
      </figcaption>
    </figure>
  )
}
