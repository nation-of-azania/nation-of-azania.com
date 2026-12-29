'use client'

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type MouseEvent } from 'react'

import { homeNationOf, relationWith, sameNation, worldSlug, type Abroad } from '@/maps/abroad'
import { siteFacts } from '@/maps/sites'
import { heartland, spoken, type MapData, type MapRights, type MapViewData, type Relation } from '@/maps/data'
import { roundPoint, type Bounds, type Outline, type Point } from '@/maps/geo'
import type { Insets } from '@/maps/globe'
import type { TownRef } from '@/maps/homes'
import { siegesOnMap } from '@/maps/besieged'
import { azaniaSide, type HomeSide } from '@/maps/sieges'
import { DIPLOMACY_VEIL, FREE_TOWN, GROUND, nationInk, pixelsPerBlock, STANCE_COLOURS } from '@/maps/palette'
import { CLOSE_ROOM, PRESS_ROOM, pressed as pressedAt } from '@/maps/press'
import type { MapLayer, Stance, ViewAspect } from '@/maps/registry'
import { clampToWorld, copyNearest, WORLD_WIDTH, wrapPoint } from '@/maps/source'
import type { EventPhase } from '@/maps/time'
import type { MapPosition, MapSelection } from '@/maps/url'
import { frameInViewport, zoomForSpan } from '@/maps/view'
import type { Siege, War, WorldTown } from '@/maps/world'

import type { EditorUpdate } from './context'

import { EdgeNote, type EdgeStop } from './editor/EdgeNote'
import { joinedTo, worldOfTools, type OnEdge } from './editor/edge'
import { finished } from './editor/finish'
import { PointChip } from './editor/PointChip'
import { drawnRoad, otherRoads, snappedPoint } from './editor/road'
import { Tools } from './editor/Tools'
import type { GlobePull } from './globe/types'
import { createStore, useLatest, useMediaQuery, type Store } from './hooks'
import { AbroadClaims, AbroadMarks, abroadTargets, HomeGlow, NATIONS_BELOW, StanceGlow, type HomeNation, type NationStyle } from './layers/AbroadLayer'
import { BattleZones } from './layers/BattleZones'
import { DrawingsLayer } from './layers/DrawingsLayer'
import { EdgeArrows } from './layers/EdgeArrows'
import { eventMarks, EventsLayer, eventTargets } from './layers/EventsLayer'
import { HomeGround } from './layers/HomeGround'
import { AbroadHover, HoverReach } from './layers/hover'
import { planLabels, type LabelPlan } from './layers/labels'
import { PlaceGrounds, PlacesLayer, placeTargets } from './layers/PlacesLayer'
import { PlayersLayer, type WarHeads } from './layers/PlayersLayer'
import { PressLayer, type Opens, type Target } from './layers/PressLayer'
import { LabelPlacer, type Projection } from './layers/projection'
import type { LiveState } from './live'
import { NationReach, type Reach } from './layers/ReachLayer'
import { RoadsLayer } from './layers/RoadsLayer'
import { SiegeCard } from './layers/SiegeCard'
import { SpotMenu } from './layers/SpotMenu'
import { SiegesLayer, siegeTargets, type SiegeToDraw } from './layers/SiegesLayer'
import { TownLabels, TownsLayer, townTargets } from './layers/TownsLayer'
import { echoesIn, echoProjection, Seams, SheetVeil } from './layers/WorldEdge'
import {
  fitBounds,
  flyTo,
  L,
  MapCanvas,
  MAX_ZOOM,
  MIN_ZOOM,
  OnTop,
  OWN_MOVE,
  toLatLng,
  toPoint,
  useLeaflet,
  useProjection,
} from './leaflet/canvas'
import { worldAt, worldOf } from './leaflet/copies'
import { editorWantsClicks, type Editor } from './state'

export type LookTarget =
  | {
      centre: Point
      zoom?: number
      /** Only zoom in as far as `zoom`; never out. */ minZoom?: boolean
    }
  | { bounds: Bounds }
  | { centre: Point; span: number; aspect: ViewAspect }

export type SceneApi = {
  /**
   * Look somewhere; `cover` is the height of a sheet covering the map's foot, or how much of its head and foot is
   * covered (a phone's search and sheet), so the spot stays in view.
   */
  look: (target: LookTarget, cover?: number | Insets) => void
  zoomBy: (delta: number) => void
  /** The frame a map view would save just now: its centre and how many blocks it spans. */
  frame: (aspect: ViewAspect) => { centre: Point; span: number } | null
  /**
   * How many times the reader has moved the map themselves, by a drag, a
   * pinch, the wheel, the keys or the zoom buttons; the map's own looks and
   * placings aren't counted. Compared before and after a wait, it says
   * whether they moved it meanwhile.
   */
  moves: () => number
  /**
   * The map as it stands this moment, mid-gesture too (mid-way through an
   * animated zoom, where it's going): its centre as Leaflet has it (in an
   * echo, past the world's edge), its zoom and its size. What the globe
   * hands over to and from (../globe).
   */
  view: () => { centre: Point; zoom: number; width: number; height: number } | null
  /** Stand the map at a spot at once, without a flight, the spot landing at a point of the container (the middle, unless `at` says). */
  place: (position: MapPosition, at?: [number, number]) => void
  /** The world as one picture, as the map holds it (leaflet/sheet.ts): the server's, else the one made from the tiles so far; null before either. */
  picture: () => HTMLImageElement | HTMLCanvasElement | null
  /** Gives the map the keyboard's focus. */
  focus: () => void
  /**
   * Veils the map's own picture of the world and what's drawn over it, or
   * lifts the veil: while the globe draws the flat map's twin and curls it
   * up, the original stands aside beneath, so the reader sees one map, not
   * two (maps.css → .az-veiled).
   */
  veil: (on: boolean) => void
}

/** Leaflet's own record of an animated zoom under way. */
type AnimatingMap = { _animatingZoom?: boolean; _animateToCenter?: L.LatLng; _animateToZoom?: number }

export type SceneProps = {
  data: MapData
  rights: MapRights
  /** The towns the reader lives in, in any nation, and the ground they may draw on (src/maps/homes.ts). */
  homes: readonly TownRef[]
  grounds: Outline[][] | null
  layers: MapLayer[]
  /** The rest of the world, once it has arrived (/maps/world.json), whether it's drawn, and whether tinted by Azania's diplomacy. */
  world: Abroad | null
  showWorld: boolean
  diplomacy: boolean
  /** The sieges on the server, always drawn; the one whose card is open, by its town's Towny id; and opening one. */
  sieges: Siege[]
  siegeOpen: string | null
  onSiege: (townId: string | null) => void
  /** Every nation's capital (/maps/war), a nation's reach about it, and whether it's drawn (with the diplomacy layer). */
  capitals: War['capitals']
  radius: number
  showReach: boolean
  /** The viewer's own nation (../viewer.ts), Azania's included, glowing softly on the map; null for a visitor, whose map favours nobody. */
  mine: string | null
  /** The same as a side in a siege. */
  sides: HomeSide
  /** Every town known and who lives there, for whose player is whose. */
  people: Pick<WorldTown, 'name' | 'nation' | 'people' | 'home'>[]
  /** Whether the players online are shown, and the feed they're read from. */
  live: boolean
  liveStore: Store<LiveState>
  /** Names beside every head at every zoom: the viewer's setting. */
  named: boolean
  /** A player picked from the list: their card opens beside their head. */
  pickStore: Store<{ name: string } | null>
  /** What covers the map's head and foot on a phone, for a player's card to keep clear of; null on a wide screen. */
  covered: () => Insets | null
  /** GovSec's layer of where players are usually seen, for a cleared reader who has it open (../govsec/map.tsx); null for everyone else. */
  govsec?: ComponentType | null
  /**
   * The war view (panels/WarPanel.tsx), while it's on: the siege it's on,
   * whose zones are drawn stronger; the nations whose reach is named; and
   * what it asks of the heads. Places and events step aside for it, and
   * the claims fade (maps.css → [data-war]).
   */
  war: { siege: string | null; nations: string[]; heads: WarHeads } | null
  showPast: boolean
  now: number
  selection: MapSelection | null
  viewing: MapViewData | null
  editor: Editor | null
  initial: MapPosition | { bounds: Bounds; padding?: number }
  onApi: (api: SceneApi) => void
  onMove: (position: MapPosition) => void
  onPointer: (point: Point | null) => void
  /** Something clicked to open; `focus`, where to look instead of at it: the outpost of a town, or its detached claims, clicked. */
  onSelect: (selection: MapSelection, focus?: Bounds) => void
  /** A click on the map itself, on nothing that opens: what's open closes. None while nothing should (no selection, a tool, the war view). */
  onClear?: () => void
  /** A change to the editor; `press` numbers the drag it belongs to, so undo takes the drag as one step. */
  onEditor: (update: EditorUpdate, press?: number) => void
  /** The map pulled out past its farthest zoom, to curl it up into the globe (leaflet/canvas.tsx); none while it may not be. */
  onPull?: (pull: GlobePull) => void
}

/** How long a click on the map waits before it closes what's open: longer than a double click's two halves are apart. */
const CLEAR_AFTER_MS = 280

/** Sends the map to look at a target: its bounds fitted, a view's span framed, or a spot flown to, clear of what covers the map. */
function lookAt(map: L.Map, target: LookTarget, inset?: number | Insets): void {
  const cover = typeof inset === 'number' ? { top: 0, bottom: inset } : inset
  if ('bounds' in target) return fitBounds(map, target.bounds, 48, cover)
  if ('span' in target) {
    const size = map.getSize()
    const frame = frameInViewport({ width: size.x, height: size.y }, target.aspect)
    return flyTo(map, target.centre, Math.min(MAX_ZOOM, zoomForSpan(target.span, frame.width)))
  }
  const zoom = target.zoom == null ? undefined : target.minZoom ? Math.max(target.zoom, map.getZoom()) : target.zoom
  flyTo(map, target.centre, zoom, cover)
}

/** The target in the copy of the world where it lies nearest to `near`, an x on the map: the map goes there the short way, over an edge if need be. */
function nearby(target: LookTarget, near: number): LookTarget {
  const x = 'bounds' in target ? (target.bounds.minX + target.bounds.maxX) / 2 : target.centre[0]
  const shift = copyNearest(x, near) * WORLD_WIDTH
  if (!shift) return target
  if ('bounds' in target) {
    const { minX, maxX, minZ, maxZ } = target.bounds
    return { bounds: { minX: minX + shift, maxX: maxX + shift, minZ, maxZ } }
  }
  return { ...target, centre: [target.centre[0] + shift, target.centre[1]] }
}

/**
 * The map on /maps: the canvas, the nation's layers drawn on it, an
 * article's highlights when one is being shown, and the editor's own
 * marks while someone draws. The shell (./MapsShell.tsx) holds the state;
 * this turns it into the picture and sends back what the map says.
 */
export function MapScene(props: SceneProps) {
  const { initial, editor, onApi, onMove, onPointer, onEditor, live, liveStore, named, war, pickStore, covered, data, mine, sides, people } = props
  const { world, sieges, siegeOpen, onSiege, govsec: GovSecLayer } = props
  const mapRef = useRef<L.Map | null>(null)
  const editorRef = useLatest(editor)
  const dataRef = useLatest(data)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  // The nation under the pointer: changing as the pointer moves, so kept out of the layers' props.
  const hover = useMemo(() => createStore<string | null>(null), [])

  // Every move a view starts with (Leaflet's movestart) is the reader's, unless the map is looking somewhere, or placed by the globe, itself.
  const moves = useRef(0)
  const owning = useRef(false)
  /** Moves the map on the map's own account, so the move it starts with isn't counted as the reader's. */
  const own = (move: () => void) => {
    owning.current = true
    try {
      move()
    } finally {
      owning.current = false
    }
  }

  // Where the reader last pressed the map, as an x counted from the world it opened in (leaflet/copies.ts), and how many
  // moves of theirs there had been.
  const pressed = useRef<{ x: number; moves: number } | null>(null)
  /**
   * Where the reader is looking, as an x on the map: the spot they last pressed, as long as they haven't moved the map
   * since, else the middle of the page. The world may be on the page more than once, and what they pressed there is
   * opened, and looked at, in the copy they pressed it in.
   */
  const eye = useCallback((): number => {
    const map = mapRef.current
    if (!map) return 0
    const at = pressed.current
    return at && at.moves === moves.current ? at.x - worldOf(map) * WORLD_WIDTH : map.getCenter().lng
  }, [])

  const api = useMemo<SceneApi>(
    () => ({
      look: (target, inset) => {
        const map = mapRef.current
        if (!map) return
        const near = nearby(target, eye())
        pressed.current = null
        // A flight starts at once, so the move it begins with is known for the map's own.
        own(() => lookAt(map, near, inset))
      },
      zoomBy: (delta) => {
        const map = mapRef.current
        if (!map) return
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        map.setZoom(map.getZoom() + delta, { animate: !reduced })
      },
      frame: (aspect) => {
        const map = mapRef.current
        if (!map) return null
        const size = map.getSize()
        const frame = frameInViewport({ width: size.x, height: size.y }, aspect)
        const centre = map.containerPointToLatLng(
          L.point(frame.left + frame.width / 2, frame.top + frame.height / 2),
        )
        // A frame drawn over an echo of the world is the same frame over the real one.
        return {
          centre: roundPoint(wrapPoint(toPoint(centre))),
          span: Math.round(frame.width / pixelsPerBlock(map.getZoom())),
        }
      },
      moves: () => moves.current,
      view: () => {
        const map = mapRef.current as (L.Map & AnimatingMap) | null
        if (!map) return null
        const size = map.getSize()
        // Mid-way through an animated zoom (a pinch let go past the farthest springs back by one), where it's going.
        if (map._animatingZoom && map._animateToCenter && map._animateToZoom != null)
          return { centre: toPoint(map._animateToCenter), zoom: map._animateToZoom, width: size.x, height: size.y }
        return { centre: toPoint(map.getCenter()), zoom: map.getZoom(), width: size.x, height: size.y }
      },
      place: (position, at) => {
        const map = mapRef.current
        if (!map) return
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, position.zoom))
        const half = map.getSize().divideBy(2)
        const anchor = at ? L.point(at[0], at[1]) : half
        // The spot's pixel at that zoom, less its offset from the middle: the centre that puts it at `at`.
        const centre = map.project(toLatLng(position.centre), zoom).subtract(anchor).add(half)
        pressed.current = null
        own(() => map.setView(map.unproject(centre, zoom), zoom, { animate: false }))
      },
      picture: () => {
        const container = mapRef.current?.getContainer()
        if (!container) return null
        const image = container.querySelector<HTMLImageElement>('img.az-sheet')
        if (image?.complete && image.naturalWidth) return image
        return container.querySelector<HTMLCanvasElement>('canvas.az-sheet')
      },
      focus: () => mapRef.current?.getContainer().focus({ preventScroll: true }),
      veil: (on) => mapRef.current?.getContainer().classList.toggle('az-veiled', on),
    }),
    [eye],
  )

  const onReady = useCallback(
    (map: L.Map) => {
      mapRef.current = map
      map.on('movestart', () => {
        if (!owning.current && !(map as L.Map & { [OWN_MOVE]?: boolean })[OWN_MOVE]) moves.current++
      })
      // Every press on the map, on whatever stands there, before the mark pressed has it and may open something.
      const container = map.getContainer()
      const press = (event: PointerEvent) => {
        pressed.current = { x: map.mouseEventToLatLng(event).lng + worldOf(map) * WORLD_WIDTH, moves: moves.current }
      }
      container.addEventListener('pointerdown', press, true)
      map.on('unload', () => container.removeEventListener('pointerdown', press, true))
      const size = map.getSize()
      setViewport({ width: size.x, height: size.y })
      map.on('resize', () => {
        const next = map.getSize()
        setViewport({ width: next.x, height: next.y })
      })
      onApi(api)
    },
    [api, onApi],
  )

  // A click on the map itself closes what's open, unless what was clicked opens something of its own or the
  // click is half of a double click (a zoom). A mark may open on the press, before the click, or on the click
  // after Leaflet has heard it; so the closing waits a moment, a mark's opening calls it off (or, just before,
  // stops it being asked), and so does the double click.
  const clearing = useRef(0)
  // When a mark last opened something: some open on the press, before the click (which then closes nothing).
  const opened = useRef(0)
  const onClearRef = useLatest(props.onClear)
  const keepOpen = useCallback(() => {
    window.clearTimeout(clearing.current)
    clearing.current = 0
    opened.current = performance.now()
  }, [])
  useEffect(() => keepOpen, [keepOpen])
  const onSelectProp = props.onSelect
  const select = useCallback(
    (selection: MapSelection, focus?: Bounds) => {
      keepOpen()
      onSelectProp(selection, focus)
    },
    [keepOpen, onSelectProp],
  )
  const siege = useCallback(
    (townId: string | null) => {
      keepOpen()
      onSiege(townId)
    },
    [keepOpen, onSiege],
  )

  // The copy of the world the tools last drew in, which what's drawn stands in as long as it's on the page
  // (editor/edge.ts); and where a tool last stopped at the world's edge, for the note beside it.
  const [held, setHeld] = useState<number | null>(null)
  const heldRef = useLatest(held)
  const [stop, setStop] = useState<EdgeStop | null>(null)
  const onEdge = useCallback<OnEdge>((at, world, what) => setStop({ at, world, what }), [])
  const onHold = useCallback((world: number) => {
    setHeld(world)
    setStop(null)
  }, [])
  /** Whether a click there would take what's drawn over the world's edge, and what: to add it to nothing, and say so. */
  const overEdge = useCallback(
    (map: L.Map, current: Editor, latlng: L.LatLng) => {
      const what = joinedTo(current)
      return what && worldAt(map, latlng) !== worldOfTools(map, current, dataRef.current, heldRef.current) ? what : null
    },
    [dataRef, heldRef],
  )

  // A click on the map, while a tool wants one; else, perhaps, to close what's open.
  const onClick = useCallback(
    (point: Point, event: L.LeafletMouseEvent) => {
      const current = editorRef.current
      if (!current) {
        // By when the click was made, not when it got here: on a slow phone the drawing of what it opened can take longer
        // than the wait, and the same tap would then close it again.
        if (!onClearRef.current || event.originalEvent.timeStamp - opened.current < CLEAR_AFTER_MS) return
        window.clearTimeout(clearing.current)
        clearing.current = window.setTimeout(() => {
          clearing.current = 0
          onClearRef.current?.()
        }, CLEAR_AFTER_MS)
        return
      }
      const map = mapRef.current
      if (!map || !editorWantsClicks(current)) return
      // The pen has the whole press to itself (editor/Tools.tsx); a click only follows it.
      if (current.kind === 'view' && current.tool === 'pen') return
      const world = worldAt(map, event.latlng)
      const stopped = overEdge(map, current, event.latlng)
      if (stopped) return onEdge(point, world, stopped)
      onHold(world)
      const at = clampToWorld(roundPoint(point))
      const nearFirst = (points: Point[]) => {
        if (points.length < 3) return false
        const a = map.latLngToContainerPoint(toLatLng(points[0]))
        const b = map.latLngToContainerPoint(toLatLng(at))
        return a.distanceTo(b) < 12
      }
      switch (current.kind) {
        case 'place':
          if (current.placing)
            onEditor({ ...current, placing: false, draft: { ...current.draft, point: at } })
          else if (current.tracing) {
            if (nearFirst(current.draft.outline)) onEditor({ ...current, tracing: false })
            else
              onEditor({
                ...current,
                vertex: null,
                draft: { ...current.draft, outline: [...current.draft.outline, at] },
              })
          }
          return
        case 'road':
          // Clicked onto another road, the point is set on it, as the server will set it.
          if (current.drawing)
            onEditor({
              ...current,
              vertex: null,
              draft: {
                ...current.draft,
                line: [...current.draft.line, snappedPoint(at, current.id, otherRoads(dataRef.current.roads, current.id))],
              },
            })
          return
        case 'event':
          if (current.picking)
            onEditor({
              ...current,
              picking: false,
              draft: { ...current.draft, point: at, place: null },
            })
          return
        case 'view':
          switch (current.tool) {
            case 'line':
            case 'area':
              onEditor({ ...current, pending: [...current.pending, at] })
              return
            case 'pin':
              onEditor({
                ...current,
                selected: current.draft.drawings.length,
                vertex: null,
                draft: {
                  ...current.draft,
                  drawings: [...current.draft.drawings, { kind: 'pin', at, ink: current.ink }],
                },
              })
              return
            case 'text':
              onEditor({
                ...current,
                selected: current.draft.drawings.length,
                vertex: null,
                draft: {
                  ...current.draft,
                  drawings: [
                    ...current.draft.drawings,
                    { kind: 'text', at, ink: current.ink, text: '' },
                  ],
                },
              })
              return
            default:
              return
          }
        default:
          return
      }
    },
    [onEditor, editorRef, dataRef, onClearRef, overEdge, onEdge, onHold],
  )

  // A double click finishes a line, less the double it leaves. (Its second click mostly lands on the handle the first one
  // made, which finishes the line itself: editor/Tools.tsx.) Or it zooms, and closes nothing.
  const onDoubleClick = useCallback((_: Point, event: L.LeafletMouseEvent) => {
    keepOpen()
    const current = editorRef.current
    const map = mapRef.current
    // Over the world's edge its clicks added nothing, and it finishes nothing: the line is still in hand.
    if (!current || !map || overEdge(map, current, event.latlng)) return
    const done = finished(current)
    if (done) onEditor(done)
    else if (current.kind === 'view' && current.pending.length) onEditor({ ...current, pending: [] })
  }, [onEditor, editorRef, keepOpen, overEdge])

  // The siege whose card is open, with Azania's side in it and the town besieged, when it's on the map.
  const open = useMemo(() => {
    const siege = siegeOpen ? sieges.find((candidate) => candidate.townId === siegeOpen) : null
    if (!siege) return null
    const own = data.towns.find((town) => town.townyId === siege.townId)
    const abroad = world?.towns.find((town) => town.id === siege.townId)
    const town: MapSelection | null = own
      ? { kind: 'town', slug: own.slug }
      : abroad
        ? { kind: 'abroad', slug: abroad.slug }
        : null
    return { siege, side: azaniaSide(siege, sides), town }
  }, [siegeOpen, sieges, data.towns, world, sides])

  const wantsClicks = editorWantsClicks(editor)
  const frame =
    editor?.kind === 'view' && viewport.width
      ? frameInViewport(viewport, editor.draft.aspect)
      : null

  // Dragging the map in pen mode draws instead; the pen handles its own pointer.
  const penning = editor?.kind === 'view' && editor.tool === 'pen'

  return (
    <MapCanvas
      chrome={
        <>
          {frame ? (
            <div
              aria-hidden="true"
              className="az-frame pointer-events-none absolute z-[450] border-2 border-saffron-300/90"
              style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
            >
              <span className="absolute -top-6 left-0 font-label text-[10px] uppercase tracking-[0.2em] text-sand-50 drop-shadow">
                The article’s frame
              </span>
            </div>
          ) : null}
          {editor ? <PointChip data={data} editor={editor} held={held} onEditor={onEditor} /> : null}
          {editor ? <EdgeNote onDone={() => setStop(null)} stop={stop} /> : null}
          {open ? (
            <SiegeCard
              key={open.siege.townId}
              near={eye}
              onClose={() => onSiege(null)}
              onOpen={select}
              side={open.side}
              siege={open.siege}
              town={open.town}
              us={mine ? spoken(mine) : undefined}
            />
          ) : null}
          {/* A spot asked about by a right click or a long press: its coordinates, the way there, and in the war view its distance to the banner. */}
          <SpotMenu data={data} onOpen={war ? undefined : select} siege={war ? (sieges.find((siege) => siege.townId === war.siege) ?? null) : null} watch={war?.heads.watch ?? null} world={props.showWorld || props.diplomacy ? world : null} />
          {/* The war view: the fighters off the edge of the map, marked on its border. */}
          {war ? <EdgeArrows allegiance={war.heads.allegiance} onPick={war.heads.onPick} store={liveStore} watch={war.heads.watch} /> : null}
          {/* The players online: Leaflet markers of their own, moved per frame, outside the overlay and its renders. */}
          <PlayersLayer covered={covered} data={data} enabled={live} mine={mine} named={named} people={people} pick={pickStore} store={liveStore} war={war?.heads ?? null} />
          {GovSecLayer ? <GovSecLayer /> : null}
        </>
      }
      className="absolute inset-0 z-0"
      cursor={wantsClicks ? 'crosshair' : undefined}
      initial={initial}
      interactive={!penning}
      names="live"
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onMove={onMove}
      onPointer={onPointer}
      onPull={props.onPull}
      onReady={onReady}
      wrap
    >
      <Layers {...props} held={held} hover={hover} onEdge={onEdge} onHold={onHold} onSelect={select} onSiege={siege} />
      <AbroadHover store={hover} />
    </MapCanvas>
  )
}

/**
 * The nation, in order: claims under roads under places under events under
 * highlights under the editor. The world repeats east and west, so the
 * same layers are drawn again for each echo on the page, the same as the
 * real world's, and the seams go over everything. Memoised, so the shell's
 * own re-renders (a sheet dragged, the clock's tick) don't redraw the
 * overlay; it redraws when the view settles (useProjection) or when what
 * it shows changes.
 */
const Layers = memo(function Layers({
  data,
  rights,
  homes,
  grounds,
  layers,
  world: abroad,
  showWorld,
  diplomacy,
  sieges,
  siegeOpen,
  onSiege,
  capitals,
  radius,
  showReach,
  mine,
  sides,
  war,
  showPast,
  now,
  selection,
  viewing,
  editor,
  onSelect: open,
  onEditor,
  held,
  onHold,
  onEdge,
  hover,
}: SceneProps & {
  hover: Store<string | null>
  /** The copy of the world the tools last drew in, and drawing in another. */
  held: number | null
  onHold: (world: number) => void
  onEdge: OnEdge
}) {
  const projection = useProjection('maps')
  // The room a press is given round a mark: a finger's, or a pointer's.
  const room = useMediaQuery('(pointer: coarse)', false) ? PRESS_ROOM.touch : PRESS_ROOM.mouse
  const { map, world } = useLeaflet()
  // A drag that began on a pin ends on it too, since the pin moves with the
  // map, and the browser then calls that a click; Leaflet knows better.
  const onSelect = (selection: MapSelection, focus?: Bounds) => {
    const dragging = map.dragging as L.Handler & { moved?: () => boolean }
    if (!dragging.moved?.()) open(selection, focus)
  }
  const phases: EventPhase[] = showPast ? ['upcoming', 'now', 'past'] : ['upcoming', 'now']
  const selectedTown =
    selection?.kind === 'town'
      ? (data.towns.find((town) => town.slug === selection.slug)?.id ?? null)
      : null
  const drawing = Boolean(
    editor && (editor.kind === 'place' || editor.kind === 'road' || editor.kind === 'event'),
  )
  // Where they may draw, in gold: Azania's towns by their rank or by living there, and their towns abroad (HomeGround).
  const emphasised =
    drawing && !rights.anywhere
      ? rights.nation
        ? data.towns.map((town) => town.id)
        : [...rights.towns, ...homes.flatMap((town) => town.id ?? [])]
      : undefined
  const homesAbroad = drawing && !rights.anywhere ? homes.filter((town) => town.id === null) : []
  const viewLayers = viewing?.layers
  const show = (layer: MapLayer) =>
    layers.includes(layer) && (!viewLayers || viewLayers.includes(layer))
  // What's being edited is drawn by the tools, not by its layer.
  const places =
    editor?.kind === 'place' && editor.id
      ? data.places.filter((place) => place.id !== editor.id)
      : data.places
  const roads =
    editor?.kind === 'road' && editor.id
      ? data.roads.filter((road) => road.id !== editor.id)
      : data.roads
  const events =
    editor?.kind === 'event' && editor.id
      ? data.events.filter((event) => event.id !== editor.id)
      : data.events
  const selectedPlace = selection?.kind === 'place' ? selection.id : null
  const selectedEvent = selection?.kind === 'event' ? selection.id : null
  // An article's highlights, shown or being drawn, outrank the map's own names.
  const drawings =
    editor?.kind === 'view' ? editor.draft.drawings : viewing ? viewing.drawings : []
  // In the war view the places and the events step aside: nothing a fighter needs, and in the way of the heads.
  const fighting = war !== null
  // Where a nation's land opens it: far out, where only nations are named, and anywhere in the war view, where a press chooses the nation to look at.
  const landOpens = fighting || projection.zoom < NATIONS_BELOW
  // The world around the nation, drawn for itself or for the diplomacy; never in an article's view, which is the nation's own.
  const worldShown = abroad && (showWorld || diplomacy) && !viewLayers ? abroad : null
  const home = useHome(data, mine)
  const styleOf = useNationStyles(abroad, diplomacy ? data.relations : null)
  // The viewer's own nation glows: Azania in its saffron, another in its own colour; with the diplomacy drawn, the
  // stances have the glow to themselves but for Azania's, whose they are.
  const own = !home?.led && mine ? (abroad?.nationByName.get(mine) ?? null) : null
  const ownInk = own && !diplomacy ? nationInk(own.colour).line : null
  // On anybody else's map Azania is one of the nations, and from far out its towns wait as theirs do: a capital's dot and
  // the sites' badges, and every name nearer in. Unless Azania is what's being looked at.
  const azaniaOpen =
    Boolean(home) &&
    selection !== null &&
    (selection.kind === 'nation' ? selection.slug === worldSlug(home!.name) : selection.kind !== 'abroad' && selection.kind !== 'world')
  const plain = Boolean(home) && !home!.led && !viewLayers && !editor && !azaniaOpen && projection.zoom < HOME_TOWNS_FROM
  const seat = plain ? capitals.find((each) => sameNation(each.nation, home!.name)) : null
  const markedTowns = plain
    ? data.towns.filter((town) => projection.zoom >= SEATS_FROM && (siteFacts(town) || (seat && spoken(town.name) === spoken(seat.town))))
    : data.towns
  const shown = {
    towns: show('towns') && !plain ? data.towns : [],
    roads: show('roads') ? roads : [],
    places: show('places') && !fighting ? places : [],
    events: show('events') && !fighting ? events : [],
  }
  // The pin the editor draws itself, for the others to give way to; the one it takes the place of still counts among them all.
  const crowd = { allPlaces: data.places, drawnPin: editor?.kind === 'place' ? editor.draft.point : null }
  const glow = home?.led ? (show('towns') ? { towns: data.towns } : null) : own && ownInk ? { towns: own.members, line: ownInk, light: ownInk } : null
  const selectedAbroad = {
    town: selection?.kind === 'abroad' ? selection.slug : null,
    nation: selection?.kind === 'nation' ? selection.slug : null,
  }
  const plannedWorld = worldShown ? { world: worldShown, home: show('towns') ? home : null, styleOf: diplomacy ? styleOf : undefined } : null
  const towns = data.towns
  const relations = diplomacy ? data.relations : null
  const drawnSieges = useMemo<SiegeToDraw[]>(
    () => siegesOnMap(sieges, { towns }, abroad, sides).map((entry) => ({ ...entry, ring: relations ? ringOf(entry.siege, relations) : null })),
    [sieges, towns, abroad, sides, relations],
  )
  // The reach of the wars: Azania's (with its layer on; in the war view, when it's in the fight), and another nation's while it's open or hovered.
  const reachOf = useReaches(capitals, abroad, styleOf)
  const homeName = home?.name ?? null
  const openNation = selection?.kind === 'nation' ? (abroad?.nationBySlug.get(selection.slug)?.name ?? null) : null
  // In the war view Azania's own reach is drawn only when Azania is in the fight it's on (a side of its siege, or the nation
  // it's looking at): a siege elsewhere is about others, and Azania's ring there would only be in the way.
  const homeInView = !war || war.nations.some((nation) => sameNation(nation, homeName))
  const homeReach = showReach && homeName && homeInView ? reachOf(homeName, { home: true }) : null
  const openReach = showReach && openNation && openNation !== homeName ? reachOf(openNation, { named: true }) : null
  // The war view's own: the nation it's looking at, and the two sides of the siege it's on, each named along its ring.
  const warReaches = (war?.nations ?? [])
    .filter((nation, index, all) => nation !== homeName && nation !== openNation && all.indexOf(nation) === index)
    .map((nation) => reachOf(nation, { named: true }))
    .filter((reach): reach is Reach => reach !== null)
  const hoverReach = (nation: string) =>
    nation === homeName || nation === openNation || warReaches.some((reach) => reach.nation === nation) ? null : reachOf(nation)
  // The copy of the world the tools draw in, as it is to the map just now. The highlights being drawn are the tools' own
  // there; in the other copies they're drawn as an article's are, and picked by a click, which takes the tools there.
  const toolsCopy = editor ? worldOfTools(map, editor, data, held) - world : 0
  const viewEditor = editor?.kind === 'view' ? editor : null
  const pickIn = (copy: number) =>
    viewEditor?.tool === 'select'
      ? (index: number) => {
          onHold(world + copy)
          onEditor({ ...viewEditor, selected: index, vertex: null })
        }
      : undefined
  // One placer for the real world and its echoes, so no name lands on another across a seam; and what lost is
  // kept in reserve, for the names to be placed again as the map moves (leaflet/placing.ts).
  const placer = new LabelPlacer()
  const labels = planLabels(
    projection,
    { drawings, ...shown, ...crowd, now, phases, selectedPlace, selectedEvent, abroad: plannedWorld, sieges: drawnSieges, reserve: true },
    placer,
  )
  const copies = [
    { copy: 0, at: projection, labels },
    ...echoesIn(projection).map((copy) => {
      const at = echoProjection(projection, copy)
      return {
        copy,
        at,
        labels: planLabels(
          at,
          { drawings, ...shown, ...crowd, now, phases, selectedPlace, selectedEvent, abroad: plannedWorld, sieges: drawnSieges, reserve: true },
          placer,
        ),
      }
    }),
  ]

  // What a press on a mark or a name opens, of everything marked on the page, the echoes' too: asked by arithmetic of where
  // the plan put it all, once, when the press comes, so in a crowd the nearest has it (src/maps/press.ts).
  const targetsOf = (at: Projection, plan: LabelPlan): Target[] => [
    ...placeTargets(plan.pins, plan.places),
    ...eventTargets(eventMarks(at, shown.events, now, phases, selectedEvent), plan.events),
    ...(show('towns') ? townTargets(at, markedTowns, plan) : []),
    ...(worldShown ? abroadTargets(at, worldShown, plan.abroad, home, selectedAbroad.town) : []),
    ...siegeTargets(plan.sieges.marks, plan.sieges.names),
  ]
  const pressables = copies.map(({ at, labels: plan }) => targetsOf(at, plan))
  const openPressed = (what: Opens) => {
    if ('siege' in what) onSiege(what.siege)
    else open(what.selection, what.focus)
  }
  const onPress = (event: MouseEvent) => {
    const dragging = map.dragging as L.Handler & { moved?: () => boolean }
    if (dragging.moved?.()) return
    const [x, y] = projection.project(toPoint(map.mouseEventToLatLng(event.nativeEvent)))
    const all = pressables.flat()
    // Beside a mark may be a nation's land that opens too: that's what lies under the room the mark is given.
    const land = landOpens ? landUnder(event) : null
    const what = pressedAt(all, x, y, land !== null ? CLOSE_ROOM : room)
    // A siege's press is its own, as a player's head's is: the map's own click, which closes cards, never sees it, or it would close the one opened here.
    if (what && 'siege' in what) event.stopPropagation()
    if (what) return openPressed(what)
    const nation = land === '' ? (home?.name ?? null) : land
    if (nation) open({ kind: 'nation', slug: abroad?.nationByName.get(nation)?.slug ?? worldSlug(nation) })
  }

  /**
   * The nation's ground over one projection, the real world's or an
   * echo's: what grows and shrinks with a zoom, drawn in the overlay's
   * first SVG, which mid-zoom is scaled whole as a picture.
   */
  const ground = (at: Projection) => (
    <>
      {/* The rings of the wars' reach, under everything: long, calm lines across the map. */}
      {homeReach ? <NationReach part="ring" projection={at} radius={radius} reach={homeReach} /> : null}
      {openReach ? <NationReach part="ring" projection={at} radius={radius} reach={openReach} /> : null}
      {warReaches.map((reach) => (
        <NationReach key={reach.nation} part="ring" projection={at} radius={radius} reach={reach} />
      ))}
      {showReach ? <HoverReach projection={at} radius={radius} reachOf={hoverReach} store={hover} /> : null}
      {/* The diplomacy: the sheet veiled, and the friends' and foes' towns aglow, under the claims. */}
      {worldShown && diplomacy ? <SheetVeil colour={DIPLOMACY_VEIL.colour} opacity={DIPLOMACY_VEIL.opacity} projection={at} /> : null}
      {worldShown && diplomacy ? <StanceGlow abroad={worldShown} projection={at} styleOf={styleOf} /> : null}
      {worldShown ? (
        <AbroadClaims
          abroad={worldShown}
          hover={hover}
          landOpens={landOpens}
          onSelect={onSelect}
          projection={at}
          selected={selectedAbroad}
          styleOf={styleOf}
        />
      ) : null}
      {worldShown && glow ? <HomeGlow {...glow} part="casing" projection={at} /> : null}
      {show('towns') ? (
        <TownsLayer
          emphasised={emphasised}
          onLand={landOpens && home ? () => onSelect({ kind: 'nation', slug: worldSlug(home.name) }) : undefined}
          projection={at}
          selected={selectedTown}
          towns={data.towns}
        />
      ) : null}
      {homesAbroad.length ? <HomeGround homes={homesAbroad} projection={at} /> : null}
      <PlaceGrounds onSelect={(place) => onSelect({ kind: 'place', id: place.id })} places={shown.places} projection={at} />
      {show('roads') && !plain ? (
        <RoadsLayer
          onSelect={(road) => onSelect({ kind: 'road', id: road.id })}
          // A waterway being drawn is the tools' to draw, but those here meet it as they will once it's kept.
          beside={editor?.kind === 'road' && editor.draft.kind === 'canal' && editor.draft.line.length >= 2 ? [drawnRoad(editor.draft)] : undefined}
          part="roads"
          projection={at}
          roads={roads}
          selected={selection?.kind === 'road' ? selection.id : null}
        />
      ) : null}
      {/* The war view: each siege's zones about its banner, to scale, over the claims. */}
      {war ? <BattleZones part="rings" projection={at} selected={war.siege} sieges={sieges} /> : null}
    </>
  )

  /**
   * And what's drawn over it: names, pins and marks, which keep their size
   * on the page mid-zoom, in the overlay's second SVG (OnTop).
   */
  const marks = (at: Projection, plan: LabelPlan) => (
    <>
      {worldShown && glow ? <HomeGlow {...glow} part="discs" projection={at} /> : null}
      {homeReach ? <NationReach part="name" projection={at} radius={radius} reach={homeReach} /> : null}
      {openReach ? <NationReach part="name" projection={at} radius={radius} reach={openReach} /> : null}
      {warReaches.map((reach) => (
        <NationReach key={reach.nation} part="name" projection={at} radius={radius} reach={reach} />
      ))}
      {war ? <BattleZones part="names" projection={at} selected={war.siege} sieges={sieges} /> : null}
      {show('roads') ? <RoadsLayer labels={plan.roads} part="names" projection={at} roads={roads} /> : null}
      {show('places') ? (
        <PlacesLayer
          interactive
          labels={plan.places}
          pins={plan.pins}
          places={shown.places}
          projection={at}
          selected={selectedPlace}
        />
      ) : null}
      {show('events') ? (
        <EventsLayer
          events={events}
          interactive
          labels={plan.events}
          now={now}
          phases={phases}
          projection={at}
          selected={selectedEvent}
        />
      ) : null}
      {show('towns') ? (
        <TownLabels
          interactive
          labels={plan.towns}
          outposts={plan.outposts}
          projection={at}
          selected={selectedTown}
          towns={markedTowns}
        />
      ) : null}
      {worldShown ? (
        <AbroadMarks
          abroad={worldShown}
          home={home}
          hover={hover}
          interactive
          labels={plan.abroad}
          mine={own?.slug ?? null}
          projection={at}
          selected={selectedAbroad}
          styleOf={styleOf}
        />
      ) : null}
      {/* The sieges, whatever else is shown: news, over everything. */}
      <SiegesLayer
        interactive
        labels={plan.sieges.names}
        marks={plan.sieges.marks}
        projection={at}
        selected={siegeOpen}
      />
    </>
  )

  return (
    <>
      {/*
        The real world and its echoes on the page: the same nation, drawn the
        same in each, and a click on anything opens it, looked at where it was
        clicked. Each copy is keyed by which copy of the world it is to the
        reader, not to the map, so when the map re-bases a world over
        (leaflet/home.ts) the copy under the reader keeps its group, and so
        does the one they came from, and nothing is seen to change. Its ground
        and its marks are drawn apart, in a group of each kind; the marks'
        says whether it's an echo's, whose names give way to the real world's
        (leaflet/placing.ts).
      */}
      {copies.map(({ copy, at }) => (
        <g className="az-world" key={world + copy}>
          {ground(at)}
        </g>
      ))}
      <OnTop>
        {copies.map(({ copy, at, labels: plan }, index) => (
          <g className="az-world" data-echo={copy ? '' : undefined} key={world + copy} onClick={onPress}>
            <PressLayer room={room} targets={pressables[index]} />
            {marks(at, plan)}
          </g>
        ))}
        {drawings.length
          ? copies.map(({ copy, at }) =>
              viewEditor && copy === toolsCopy ? null : (
                <g className={viewEditor ? 'az-tools' : undefined} key={`highlights-${world + copy}`}>
                  <DrawingsLayer drawings={drawings} onSelect={pickIn(copy)} projection={at} />
                </g>
              ),
            )
          : null}
        {editor ? (
          <Tools
            data={data}
            editor={editor}
            grounds={grounds}
            onEdge={onEdge}
            onEditor={onEditor}
            onHold={onHold}
            projection={toolsCopy ? echoProjection(projection, toolsCopy) : projection}
            world={world + toolsCopy}
          />
        ) : null}
        <Seams projection={projection} />
      </OnTop>
    </>
  )
})

/**
 * Azania among the nations far out: its Towny name, set across its
 * heartland like any other nation's, in the deep sea of its own claims; and
 * set apart (`led`) on an Azanian's map.
 */
/** From here in Azania's towns are named on a map that isn't an Azanian's, as the other nations' are; and from here in the capital is marked, and the sites. */
const HOME_TOWNS_FROM = -3.5
const SEATS_FROM = -5.5

/** Whose land lies under a press, beneath the marks: a nation's name, '' for Azania's, null where the land opens nothing. */
function landUnder({ clientX, clientY }: MouseEvent): string | null {
  for (const element of document.elementsFromPoint(clientX, clientY)) {
    const land = element.closest('.az-ground .az-hit')
    if (land) return land.classList.contains('az-towns') ? '' : element.closest('[data-nation]')?.getAttribute('data-nation') || null
  }
  return null
}

function useHome(data: MapData, mine: string | null): HomeNation | null {
  return useMemo(() => {
    const name = homeNationOf(data.towns)
    const extent = heartland(data.towns)
    if (!name || !extent) return null
    return {
      name,
      extent,
      heart: [(extent.minX + extent.maxX) / 2, (extent.minZ + extent.maxZ) / 2],
      chunks: data.towns.reduce((sum, town) => sum + town.chunks, 0),
      led: sameNation(name, mine),
    }
  }, [data.towns, mine])
}

/**
 * Each nation's style, worked out once per world: its own colour tempered
 * (src/maps/palette.ts), or, with the diplomacy layer on (`relations`
 * given), where Azania stands with it — allies washed green, enemies red
 * and, at war, hatched, the neutral receding in grey.
 */
function useNationStyles(abroad: Abroad | null, relations: Relation[] | null): (nation: string | null) => NationStyle {
  return useMemo(() => {
    const styleOf = (name: string, colour: string | null): NationStyle => {
      if (!relations) return { ...nationInk(colour), fill: 0.08 }
      const stance = relationWith(name, relations)?.stance ?? 'neutral'
      const voice = stance === 'neutral' ? 'quiet' : 'loud'
      return { ...STANCE_COLOURS[stance], hatch: stance === 'war', voice, stance }
    }
    const styles = new Map<string, NationStyle>(
      (abroad?.nations ?? []).map((nation) => [nation.name, styleOf(nation.name, nation.colour)]),
    )
    const none: NationStyle = relations
      ? // The same look in the neutral grey, well back: on the veil the dark would be the loudest line there.
        { line: STANCE_COLOURS.neutral.text, text: STANCE_COLOURS.neutral.text, fill: 0.08, pale: { ink: FREE_TOWN.pale, dash: FREE_TOWN.dash, opacity: 0.6 }, stance: 'neutral' }
      : { line: FREE_TOWN.line, text: FREE_TOWN.text, fill: FREE_TOWN.fill, pale: { ink: FREE_TOWN.pale, dash: FREE_TOWN.dash, opacity: 0.95 } }
    return (nation) => (nation ? (styles.get(nation) ?? styleOf(nation, null)) : none)
  }, [abroad, relations])
}

/** The stances in the order a siege is ringed by: the one Azania must mind most first. */
const RING_ORDER: Stance[] = ['war', 'hostile', 'ally', 'tense', 'friendly']

/**
 * The colour a siege's mark is ringed in while the diplomacy is drawn: the
 * stance Azania holds toward a nation in it, by its attacker, its defender
 * or the besieged town's nation; of two, the one Azania must mind most.
 * Null for a siege between neutral nations, which stays as it is; Azania's
 * own sieges wear their saffron whatever this says.
 */
function ringOf(siege: Siege, relations: Relation[]): string | null {
  const stances = [siege.attacker, siege.defender, siege.townNation]
    .map((nation) => relationWith(nation, relations)?.stance)
    .filter((stance): stance is Stance => Boolean(stance))
  const stance = RING_ORDER.find((candidate) => stances.includes(candidate))
  return stance ? STANCE_COLOURS[stance].line : null
}

/**
 * A nation's reach, ready to draw: its capital (from /maps/war, else
 * the world's reading) and its colour — Azania's the deep sea of its own
 * claims, another's as the nations are drawn just now. Null for a nation
 * with no capital on the map.
 */
function useReaches(
  capitals: War['capitals'],
  abroad: Abroad | null,
  styleOf: (nation: string | null) => NationStyle,
): (nation: string, how?: { home?: boolean; named?: boolean }) => Reach | null {
  return useMemo(() => {
    const byName = new Map(capitals.map((capital) => [capital.nation, { town: capital.town, home: capital.home }]))
    return (nation, how = {}) => {
      const capital = byName.get(nation) ?? abroad?.nationByName.get(nation)?.capital ?? null
      if (!capital) return null
      const home = Boolean(how.home)
      return { nation, capital, colour: home ? GROUND.sea800 : styleOf(nation).line, home, named: home || Boolean(how.named) }
    }
  }, [capitals, abroad, styleOf])
}
