'use client'

import { useId, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { PlaceIcon } from '@/maps/icons'
import { FREE_TOWN, GROUP_COLOURS, GROUND, nationInk, ROAD_STYLES } from '@/maps/palette'
import {
  MAP_LAYERS,
  PLACE_CATEGORIES,
  PLACE_GROUPS,
  ROAD_KINDS,
  type MapLayer,
  type PlaceGroup,
} from '@/maps/registry'
import { SERVER_INKS } from '@/maps/trading'
import { DEFAULT_EXTRAS, type ExtraLayer, type Extras } from '@/maps/url'
import type { Appearance } from '../hooks'
import { CAPITAL_WAR_RADIUS } from '@/maps/world'

import { useStore, type Store } from '../hooks'
import { FreeMark } from '../layers/AbroadLayer'
import { EventMark } from '../layers/EventsLayer'
import { SiegeMarkGlyph } from '../layers/SiegesLayer'
import { SiteMark } from '../layers/SiteMark'
import { PartSample } from '../layers/TownsLayer'
import { TradingMark } from '../layers/TradingMark'
import type { LiveState } from '../live'
import type { WorldState } from '../world'
import { EYEBROW, IconButton, Popover } from './chrome'
import { STANCE_ORDER, StanceSwatch, stanceLabel } from './Diplomacy'
import { Hint, HintMark } from './Hint'
import { Icon } from './icons'

/** The game's pixel heart (the one under the heads, ui/Vitals.tsx), drawn as one path on an 8-unit grid for the legend. */
const LEGEND_HEART = 'M1 1h2v1H1zM4 1h2v1H4zM0 2h7v2H0zM1 4h5v1H1zM2 5h3v1H2zM3 6h1v1H3z'

const LAYER_WORDS: Record<MapLayer, string> = {
  towns: 'Azania’s towns and held sites',
  places: 'Places',
  roads: 'Roads',
  events: 'Events',
}

/** The live layer's row: what the feed says, in a few words beside its name. */
function LiveWords({ store }: { store: Store<LiveState> }) {
  const live = useStore(store)
  const words =
    live.status === 'live'
      ? `${live.online ?? live.players.length} online`
      : live.status === 'down'
        ? 'offline'
        : live.status === 'asking'
          ? 'asking…'
          : live.status === 'resting'
            ? 'paused till you’re back'
            : null
  return words ? <span className="ml-auto text-[13px] text-ink-500">{words}</span> : null
}

/** One of the layers beyond the nation's own: a checkbox, its name, what it is as a hint on the mark beside, and a few words of state. */
function ExtraRow({
  checked,
  onChange,
  label,
  state,
  note,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  state?: ReactNode
  note: ReactNode
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 px-2 py-1.5 hover:bg-sand-100">
      <input
        checked={checked}
        className="h-4 w-4 accent-sea-800"
        onChange={(e) => onChange(e.target.checked)}
        type="checkbox"
      />
      <span>
        {label}
        <HintMark label={`About ${label.toLowerCase()}`} text={note} />
      </span>
      {state}
    </label>
  )
}

/** The world layer's state in a word, while it isn't simply there. */
const WORLD_WORDS: Partial<Record<WorldState['status'], string>> = {
  waiting: 'soon',
  asking: 'loading…',
  saved: 'as last saved',
  down: 'offline',
}

/**
 * Which of the map's own layers show, whether past events do, and the
 * layers beyond the nation's own: the rest of the world, the diplomacy,
 * the players online (with the viewer's own setting for names beside the
 * heads), and the war view.
 */
export function LayerMenu({
  layers,
  onChange,
  showPast,
  onShowPast,
  extras,
  onExtra,
  named,
  onNamed,
  appearance,
  onAppearance,
  liveStore,
  worldStatus,
}: {
  layers: MapLayer[]
  onChange: (layers: MapLayer[]) => void
  showPast: boolean
  onShowPast: (value: boolean) => void
  extras: Extras
  onExtra: (layer: ExtraLayer, on: boolean) => void
  /** Names beside every head at every zoom: the viewer's own setting, kept in their browser. */
  named: boolean
  onNamed: (value: boolean) => void
  /** How the chrome and the panels are drawn: light, dark, or light with the war view dark (the viewer's own setting). */
  appearance: Appearance
  onAppearance: (value: Appearance) => void
  liveStore: Store<LiveState>
  worldStatus: WorldState['status']
}) {
  const toggle = (layer: MapLayer) =>
    onChange(
      layers.includes(layer) ? layers.filter((other) => other !== layer) : [...layers, layer],
    )
  const changed = (Object.keys(DEFAULT_EXTRAS) as ExtraLayer[]).some((layer) => extras[layer] !== DEFAULT_EXTRAS[layer])
  const worldWords = extras.world ? WORLD_WORDS[worldStatus] : undefined
  const layerRow = (layer: MapLayer) => (
    <li key={layer}>
      <label className="flex cursor-pointer items-center gap-2.5 px-2 py-1.5 hover:bg-sand-100">
        <input
          checked={layers.includes(layer)}
          className="h-4 w-4 accent-sea-800"
          onChange={() => toggle(layer)}
          type="checkbox"
        />
        <span>{LAYER_WORDS[layer]}</span>
      </label>
      {layer === 'events' && layers.includes('events') ? (
        <label className="flex cursor-pointer items-center gap-2.5 px-2 py-1.5 pl-9 text-[13px] text-ink-500 hover:bg-sand-100">
          <input
            checked={showPast}
            className="h-3.5 w-3.5 accent-sea-800"
            onChange={(e) => onShowPast(e.target.checked)}
            type="checkbox"
          />
          <span>Past events too</span>
        </label>
      ) : null}
    </li>
  )
  return (
    <Popover icon="layers" label="Layers" pressed={layers.length < 4 || changed} width="w-72">
      {/* The viewer's own settings first, then the layers; the whole scrolls within a short window. */}
      <div className="max-h-[var(--az-own,calc(100vh-7rem))] overflow-y-auto">
      <p className={cn(EYEBROW, 'px-2 pt-1')}>
        Appearance
        <HintMark
          label="About the appearance"
          text="How the panels and the controls are drawn. Automatic is light, and dark in the war view. Kept in this browser; the map’s own ground stays as it is."
        />
      </p>
      <div aria-label="Appearance" className="mt-1.5 flex px-2" role="group">
        {(
          [
            ['auto', 'Automatic'],
            ['light', 'Light'],
            ['dark', 'Dark'],
          ] as const
        ).map(([choice, label], index) => (
          <button
            aria-pressed={appearance === choice}
            className={cn(
              'flex-1 border px-2 py-1.5 text-[14px] font-semibold transition-colors focus-visible:outline-saffron-500',
              appearance === choice ? 'border-sea-800 bg-sea-800 text-sand-50' : 'border-sand-300 bg-sand-50 text-sea-900 hover:bg-sand-100',
              index ? '-ml-px' : null,
            )}
            key={choice}
            onClick={() => onAppearance(choice)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      <p className={cn(EYEBROW, 'mt-2.5 border-t border-sand-300/70 px-2 pt-2.5')}>The world</p>
      <ul className="mt-1.5">
        <li>
          <ExtraRow
            checked={extras.world}
            label="Other nations"
            note="Every other nation’s towns, each in its nation’s colour, with the towns of no nation and the server’s own places. Azania’s towns have a switch of their own, below."
            onChange={(on) => onExtra('world', on)}
            state={worldWords ? <span className="ml-auto text-[13px] text-ink-500">{worldWords}</span> : null}
          />
        </li>
        <li>
          <ExtraRow
            checked={extras.players}
            label="Players (live)"
            note="Who’s on the server and where, read every few seconds while you’re about; left alone for ten minutes, it pauses until you touch the map. Nothing is kept."
            onChange={(on) => onExtra('players', on)}
            state={extras.players ? <LiveWords store={liveStore} /> : null}
          />
          {extras.players ? (
            <label className="flex cursor-pointer items-center gap-2.5 px-2 py-1.5 pl-9 text-[13px] text-ink-500 hover:bg-sand-100">
              <input
                checked={named}
                className="h-3.5 w-3.5 accent-sea-800"
                onChange={(e) => onNamed(e.target.checked)}
                type="checkbox"
              />
              <span>
                Names beside the heads
                <HintMark label="About the names" text="At every zoom but the whole world’s, where they’d hide it. Off, a name shows on hover, on the chosen player, and close in. Kept in this browser." />
              </span>
            </label>
          ) : null}
        </li>
        <li>
          <ExtraRow
            checked={extras.war}
            label="War view"
            note="The map for the hour of a battle: the sieges’ zones to scale, the fighters with their health and armour, and a sidebar with the score and who’s where. The swords button is the same switch."
            onChange={(on) => onExtra('war', on)}
          />
        </li>
      </ul>
      {/* What players draw, in any nation's towns, apart from the towns of the nation the map keeps itself. */}
      <p className={cn(EYEBROW, 'mt-1.5 border-t border-sand-300/70 px-2 pt-2.5')}>Drawn by players</p>
      <ul className="mt-1.5">{(Object.keys(MAP_LAYERS) as MapLayer[]).filter((layer) => layer !== 'towns').map(layerRow)}</ul>
      <p className={cn(EYEBROW, 'mt-1.5 border-t border-sand-300/70 px-2 pt-2.5')}>Azania</p>
      <ul className="mt-1.5">
        {layerRow('towns')}
        <li>
          <ExtraRow
            checked={extras.diplomacy}
            label="Azania’s diplomacy"
            note="Where Azania stands with the other nations, allies green and enemies red, with each nation’s reach: how far from its capital it may besiege. The pennant button is the same switch."
            onChange={(on) => onExtra('diplomacy', on)}
          />
        </li>
      </ul>
      </div>
    </Popover>
  )
}

/**
 * One entry of the legend: its sample, a label of a few words beside it,
 * and, where the sample doesn't say it all, the rest as a hint on a mark
 * after the label, so the list stays a list and the explanation is a tap
 * away. Each entry has the sample's words for a screen reader in its label
 * and hint together; the sample itself is decoration.
 */
function LegendRow({ sample, label, hint }: { sample: ReactNode; label: string; hint?: string }) {
  return (
    <li className="flex items-center gap-2.5 px-1 py-0.5 text-[13px] leading-snug">
      {sample}
      <span className="min-w-0">
        {label}
        {hint ? <HintMark className="-my-1" label={`About: ${label}`} text={hint} /> : null}
      </span>
    </li>
  )
}

const SAMPLE = 'h-5 w-12 shrink-0'

/**
 * What the marks mean: the road classes, the place groups, a town's claims
 * and a held site's, the event mark; and the way out to the globe, where
 * the browser can draw one (`globe`). Each entry is a sample and a label
 * of a few words, in two columns so the whole is seen with little
 * scrolling; what a sample can't say on its own is its entry's hint.
 */
export function Legend({ globe }: { globe: boolean }) {
  const hatch = `${useId()}-hatch`
  const groups = Object.keys(PLACE_GROUPS) as PlaceGroup[]
  const sample = (group: PlaceGroup) =>
    (Object.entries(PLACE_CATEGORIES).find(([, c]) => c.group === group)?.[0] ??
      'other') as keyof typeof PLACE_CATEGORIES
  const reach = CAPITAL_WAR_RADIUS.toLocaleString('en-GB')
  return (
    <Popover icon="info" label="Legend" width="w-[28rem] max-w-[calc(100vw-1.5rem)]">
      <div className="max-h-[var(--az-own,70vh)] overflow-y-auto px-1 pb-1">
        <p className={cn(EYEBROW, 'px-1 pt-1')}>Roads</p>
        <ul className="mt-1 grid grid-cols-2 gap-x-2">
          {(Object.keys(ROAD_KINDS) as (keyof typeof ROAD_KINDS)[]).map((kind) => {
            const style = ROAD_STYLES[kind]
            return (
              <LegendRow
                key={kind}
                label={ROAD_KINDS[kind].label}
                sample={
                  <svg aria-hidden="true" className="h-3 w-12 shrink-0" viewBox="0 0 48 12">
                    {style.casing ? (
                      <line
                        stroke={style.casing}
                        strokeLinecap="round"
                        strokeWidth={7}
                        x1={3}
                        x2={45}
                        y1={6}
                        y2={6}
                      />
                    ) : null}
                    <line
                      stroke={style.fill}
                      strokeDasharray={
                        style.dash ? style.dash.map((n) => n * 5).join(' ') : undefined
                      }
                      strokeLinecap={style.dash ? 'butt' : 'round'}
                      strokeWidth={5}
                      x1={3}
                      x2={45}
                      y1={6}
                      y2={6}
                    />
                    {style.over ? (
                      <line
                        stroke={style.over.colour}
                        strokeDasharray={style.over.dash.map((n) => n * 5).join(' ')}
                        strokeWidth={2.2}
                        x1={3}
                        x2={45}
                        y1={6}
                        y2={6}
                      />
                    ) : null}
                  </svg>
                }
              />
            )
          })}
        </ul>
        <p className={cn(EYEBROW, 'mt-2.5 px-1')}>Places</p>
        <ul className="mt-1 grid grid-cols-2 gap-x-2">
          {groups.map((group) => (
            <li className="flex items-center gap-2 px-1 py-0.5 text-[13px]" key={group}>
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-sand-50"
                style={{ background: GROUP_COLOURS[group] }}
              >
                <PlaceIcon category={sample(group)} className="h-3 w-3" />
              </span>
              <span className="truncate">{PLACE_GROUPS[group]}</span>
            </li>
          ))}
        </ul>
        <p className={cn(EYEBROW, 'mt-2.5 px-1')}>Towns and events</p>
        <ul className="mt-1 grid grid-cols-2 gap-x-2">
          <LegendRow
            label="A town’s claims"
            sample={
              <svg aria-hidden="true" className="h-4 w-12 shrink-0" viewBox="0 0 48 16">
                <rect
                  fill={GROUND.sea700}
                  fillOpacity={0.12}
                  height={12}
                  stroke={GROUND.sea700}
                  strokeWidth={1.5}
                  width={40}
                  x={4}
                  y={2}
                />
              </svg>
            }
          />
          <LegendRow
            hint="Claims apart from the town, with a spawn of their own; striped, with the spawn marked."
            label="A town’s outpost"
            sample={
              <svg aria-hidden="true" className={SAMPLE} viewBox="0 0 48 20">
                <PartSample role="outpost" />
              </svg>
            }
          />
          <LegendRow
            hint="Claims joined to neither the town nor an outpost, drawn thinner and fainter."
            label="Detached claims"
            sample={
              <svg aria-hidden="true" className={SAMPLE} viewBox="0 0 48 20">
                <PartSample role="detached" />
              </svg>
            }
          />
          <LegendRow
            hint="A quarry, a wasteland or a treasure ship the server runs, hatched in the treasury’s gold; its mark says which kind."
            label="A site Azania holds"
            sample={
              <svg aria-hidden="true" className={SAMPLE} viewBox="0 0 48 20">
                <defs>
                  <pattern height={6} id={hatch} patternTransform="rotate(45)" patternUnits="userSpaceOnUse" width={6}>
                    <line stroke={GROUND.saffronDeep} strokeOpacity={0.55} strokeWidth={1.2} x1={0} x2={0} y1={0} y2={6} />
                  </pattern>
                </defs>
                <rect fill={GROUND.saffron} fillOpacity={0.08} height={14} width={40} x={4} y={3} />
                <rect
                  fill={`url(#${hatch})`}
                  height={14}
                  stroke={GROUND.saffronDeep}
                  strokeDasharray="4 2"
                  strokeWidth={1.5}
                  width={40}
                  x={4}
                  y={3}
                />
                <SiteMark facts={{ kind: 'quarry', resource: 'Diamond' }} scale={0.7} x={24} y={10} />
              </svg>
            }
          />
          <LegendRow
            label="Players online; your nation’s ringed"
            sample={
              <svg aria-hidden="true" className={SAMPLE} viewBox="0 0 48 20">
                <rect fill={GROUND.sea500} height={12} rx={1} stroke={GROUND.saffron} strokeWidth={2} width={12} x={8} y={4} />
                <rect fill={GROUND.inkSoft} height={12} rx={1} stroke={GROUND.whitewash} strokeWidth={2} width={12} x={28} y={4} />
              </svg>
            }
          />
          <LegendRow
            label="An event: coming, and past"
            sample={
              <svg aria-hidden="true" className={SAMPLE} viewBox="0 0 48 20">
                <EventMark phase="upcoming" scale={0.8} x={14} y={10} />
                <EventMark phase="past" scale={0.8} x={34} y={10} />
              </svg>
            }
          />
        </ul>
        <p className={cn(EYEBROW, 'mt-2.5 px-1')}>The world</p>
        <ul className="mt-1 grid grid-cols-2 gap-x-2">
          <LegendRow
            label="Another nation’s towns, in its colour"
            sample={
              <svg aria-hidden="true" className="h-4 w-12 shrink-0" viewBox="0 0 48 16">
                <rect fill={NATION_SAMPLE.line} fillOpacity={0.12} height={12} stroke={NATION_SAMPLE.line} strokeWidth={1} width={19} x={3} y={2} />
                <rect fill={OTHER_SAMPLE.line} fillOpacity={0.12} height={12} stroke={OTHER_SAMPLE.line} strokeWidth={1} width={19} x={26} y={2} />
              </svg>
            }
          />
          <LegendRow
            hint="The larger are marked and named from far out, having no nation’s name across them."
            label="A town of no nation"
            sample={
              <svg aria-hidden="true" className="h-4 w-12 shrink-0" viewBox="0 0 48 16">
                <rect fill={FREE_TOWN.pale} fillOpacity={0.6} height={11} stroke={FREE_TOWN.line} strokeWidth={2.5} width={40} x={4} y={2.5} />
                <rect fill="none" height={11} stroke={FREE_TOWN.pale} strokeDasharray={FREE_TOWN.dash} strokeWidth={1.25} width={40} x={4} y={2.5} />
                <FreeMark r={2.5} x={24} y={8} />
              </svg>
            }
          />
          <LegendRow
            label="A capital, and a town"
            sample={
              <svg aria-hidden="true" className="h-4 w-12 shrink-0" viewBox="0 0 48 16">
                <circle cx={14} cy={8} fill={GROUND.whitewash} r={5.5} stroke={NATION_SAMPLE.line} strokeWidth={1.25} />
                <circle cx={14} cy={8} fill={NATION_SAMPLE.line} r={3} />
                <circle cx={34} cy={8} fill={NATION_SAMPLE.line} r={2.75} stroke={GROUND.whitewash} strokeWidth={1} />
              </svg>
            }
          />
          <LegendRow
            hint="Rimmed in the holding nation’s colour."
            label="A site another nation holds"
            sample={
              <svg aria-hidden="true" className={SAMPLE} viewBox="0 0 48 20">
                <SiteMark facts={{ kind: 'quarry', resource: 'Iron' }} ring={NATION_SAMPLE.line} scale={0.7} x={24} y={10} />
              </svg>
            }
          />
          <LegendRow
            hint="The server’s own: nobody holds it, and it’s no town’s."
            label="A trading outpost"
            sample={
              <svg aria-hidden="true" className={SAMPLE} viewBox="0 0 48 20">
                <rect
                  fill={SERVER_INKS.trading.edge}
                  fillOpacity={0.06}
                  height={14}
                  stroke={SERVER_INKS.trading.edge}
                  strokeDasharray="0.5 3.5"
                  strokeLinecap="round"
                  strokeWidth={1.75}
                  width={40}
                  x={4}
                  y={3}
                />
                <TradingMark kind="trading" scale={0.75} x={24} y={10} />
              </svg>
            }
          />
          <LegendRow
            label="One of the server’s landmarks"
            sample={
              <svg aria-hidden="true" className={SAMPLE} viewBox="0 0 48 20">
                <TradingMark kind="landmark" scale={0.7} x={24} y={10} />
              </svg>
            }
          />
          <LegendRow
            hint="At the siege’s banner: crossed swords while a battle is on, a flame while it’s quiet."
            label="A siege: a battle on, and quiet"
            sample={
              <svg aria-hidden="true" className="h-6 w-12 shrink-0" viewBox="0 0 48 24">
                <SiegeMarkGlyph battle breathe={false} scale={0.8} side={null} x={13} y={12} />
                <SiegeMarkGlyph battle={false} breathe={false} scale={0.8} side={null} x={35} y={12} />
              </svg>
            }
          />
          <LegendRow
            label="A siege your nation’s in, ringed"
            sample={
              <svg aria-hidden="true" className="h-6 w-12 shrink-0" viewBox="0 0 48 24">
                <SiegeMarkGlyph battle breathe={false} scale={0.7} side="defending" x={24} y={12} />
              </svg>
            }
          />
          <LegendRow
            hint={`How far from its capital a nation may besiege: ${reach} blocks. Shown with Azania’s diplomacy on, and in the war view.`}
            label={`A nation’s reach: ${reach} blocks`}
            sample={
              <svg aria-hidden="true" className="h-6 w-12 shrink-0" viewBox="0 0 48 24">
                <path d="M2 22A30 30 0 0 1 46 22" fill="none" stroke={GROUND.whitewash} strokeOpacity={0.7} strokeWidth={4} />
                <path d="M2 22A30 30 0 0 1 46 22" fill="none" stroke={GROUND.sea800} strokeDasharray="5 3" strokeWidth={2} />
              </svg>
            }
          />
          <LegendRow
            hint="To scale, in the war view: the banner zone, where five minutes takes the banner, within the siege zone, where a death costs a hundred points."
            label="A siege’s zones, in the war view"
            sample={
              <svg aria-hidden="true" className="h-6 w-12 shrink-0" viewBox="0 0 48 24">
                <circle cx={24} cy={12} fill={GROUND.coral} fillOpacity={0.06} r={11} stroke={GROUND.coralDeep} strokeDasharray="4 3" strokeWidth={1.5} />
                <circle cx={24} cy={12} fill={GROUND.coral} fillOpacity={0.2} r={3.5} stroke={GROUND.coralDeep} strokeWidth={1.5} />
              </svg>
            }
          />
          <LegendRow
            hint="In the war view, each fighter is ringed in their side’s colour, attackers coral and defenders sea, with their hearts and armour under the name."
            label="Its fighters: attackers coral, defenders sea"
            sample={
              <svg aria-hidden="true" className="h-6 w-12 shrink-0" viewBox="0 0 48 24">
                <rect fill={GROUND.sea500} height={10} rx={1} stroke={GROUND.coral} strokeWidth={2} width={10} x={7} y={1} />
                <rect fill="#701e14" height={8} rx={1} width={20} x={2} y={14} />
                <rect fill={GROUND.inkSoft} height={10} rx={1} stroke={GROUND.sea500} strokeWidth={2} width={10} x={31} y={1} />
                <rect fill="#103658" height={8} rx={1} width={20} x={26} y={14} />
                {[4, 9, 14, 28, 33].map((x) => (
                  <path d={LEGEND_HEART} fill="#ff4d4d" key={x} transform={`translate(${x} 16) scale(0.5)`} />
                ))}
              </svg>
            }
          />
          {globe ? (
            <LegendRow
              hint="Zoom out past the whole world and the map becomes a globe."
              label="Zoomed right out: a globe"
              sample={<Icon className="mx-3.5 h-5 w-5 shrink-0 text-sea-800" name="globe" />}
            />
          ) : null}
        </ul>
        <p className={cn(EYEBROW, 'mt-2.5 px-1')}>
          Azania’s diplomacy, when it’s on
          <HintMark
            label="About Azania’s diplomacy"
            text="Each nation is washed in Azania’s stance toward it; a friend’s or foe’s name wears a pennant, and a siege one is in is ringed in its colour. Set from a nation’s page by Azania’s diplomats."
          />
        </p>
        <ul className="mt-1 grid grid-cols-3 gap-x-2">
          {STANCE_ORDER.map((stance) => (
            <li className="flex items-center gap-1.5 px-1 py-0.5 text-[13px]" key={stance}>
              <StanceSwatch stance={stance} />
              <span className="truncate">{stanceLabel(stance)}</span>
            </li>
          ))}
        </ul>
      </div>
    </Popover>
  )
}

/** Two nations' colours for the legend's samples, as the map tempers them. */
const NATION_SAMPLE = nationInk('#00008B')
const OTHER_SAMPLE = nationInk('#FF0000')

/**
 * The zoom, and under it the world as a globe and back, since the globe is
 * the zoom's own last step out (`globe`, where the browser can draw one).
 * The globe's code is fetched the moment the pointer comes to its button,
 * or it's focused, so a click opens it at once. The button is a toggle: its
 * name stays the same and it says whether it's pressed, so a screen reader
 * hears the globe shown or not, never a name that reads as the other way.
 */
export function ZoomButtons({
  onZoom,
  globe,
}: {
  onZoom: (delta: number) => void
  globe?: { on: boolean; disabled: boolean; onToggle: () => void; onWarm: () => void } | null
}) {
  return (
    <>
      <div className="flex flex-col" role="group" aria-label="Zoom">
        <IconButton icon="plus" label="Zoom in" onClick={() => onZoom(1)} />
        <IconButton className="-mt-px" icon="minus" label="Zoom out" onClick={() => onZoom(-1)} />
      </div>
      {globe ? (
        <IconButton
          className="az-globe-button relative"
          disabled={globe.disabled}
          icon="globe"
          label="Show the world as a globe"
          onClick={globe.onToggle}
          onFocus={globe.onWarm}
          onPointerEnter={globe.onWarm}
          pressed={globe.on}
        />
      ) : null}
    </>
  )
}

/**
 * The diplomacy layer's own button, beside the layers: where Azania stands
 * with the other nations is the question the map is most often asked, and
 * a row in the layers menu was too easy to miss. A toggle, pressed while
 * the layer is on.
 */
export function DiplomacyButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <IconButton
      icon="diplomacy"
      label={on ? 'Hide Azania’s diplomacy' : 'Show Azania’s diplomacy: where it stands with the other nations'}
      onClick={onToggle}
      pressed={on}
    />
  )
}

/**
 * The war view's button, beside the diplomacy's: the swords of the siege
 * mark. A toggle, pressed while the view is on; its row in the layers
 * menu is the same switch.
 */
export function WarButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <IconButton
      icon="war"
      label={on ? 'Leave the war view' : 'War view: the sieges, their zones, the fighters and the score'}
      onClick={onToggle}
      pressed={on}
    />
  )
}

export type DrawChoice = 'place' | 'road' | 'event' | 'view' | 'views'

/** What the signed-in person may add: offered only to those who may. What each is, in a few words, is each item's hint. */
export function DrawMenu({
  canDraw,
  canViews,
  home = null,
  onChoose,
  active,
}: {
  canDraw: boolean
  canViews: boolean
  /** The town they add to, for someone who draws only where they live. */
  home?: string | null
  onChoose: (choice: DrawChoice) => void
  active: boolean
}) {
  const items: {
    choice: DrawChoice
    label: string
    icon: 'pin' | 'road' | 'flag' | 'frame' | 'list'
    hint: string
    show: boolean
  }[] = [
    {
      choice: 'place',
      label: 'Add a place',
      icon: 'pin',
      hint: 'A pin, with a name and a category',
      show: canDraw,
    },
    {
      choice: 'road',
      label: 'Draw a road',
      icon: 'road',
      hint: 'Point by point, with a name and a class',
      show: canDraw,
    },
    {
      choice: 'event',
      label: 'Add an event',
      icon: 'flag',
      hint: 'At a place or a point, with a time',
      show: canDraw,
    },
    {
      choice: 'view',
      label: 'New map view',
      icon: 'frame',
      hint: 'Frame and highlight a piece for an article',
      show: canViews,
    },
    {
      choice: 'views',
      label: 'My map views',
      icon: 'list',
      hint: 'Open one again, rename or redraw it',
      show: canViews,
    },
  ]
  return (
    <Popover icon="pencil" label={home ? `Add to ${home}` : 'Draw on the map'} pressed={active} width="w-72">
      {(close) => (
        <>
          {home ? (
            <p className="border-b border-sand-300 px-2 pb-2 pt-1 text-[13px] leading-snug text-ink-500">
              <span className="block font-display text-base text-sea-950">Add to {home}</span>
              Anywhere inside its claims.
            </p>
          ) : null}
          <ul role="menu">
            {items
              .filter((item) => item.show)
              .map((item) => (
                <li key={item.choice} role="none">
                  <Hint text={item.hint}>
                    <button
                      className="flex min-h-11 w-full items-center gap-3 px-2 py-2 text-left font-semibold text-ink-900 hover:bg-sand-100 focus-visible:outline-saffron-500 lg:min-h-10"
                      onClick={() => {
                        close()
                        onChoose(item.choice)
                      }}
                      role="menuitem"
                      type="button"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-sea-700" name={item.icon} />
                      {item.label}
                    </button>
                  </Hint>
                </li>
              ))}
          </ul>
        </>
      )}
    </Popover>
  )
}
