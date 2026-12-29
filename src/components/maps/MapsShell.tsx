'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ComponentType,
  type ReactNode,
} from 'react'

import { cn } from '@/blocks/components/shared'
import { abroadOf, abroadTownPage, homeNationOf, isOldSpawnTown, nationFit, sameNation, worldSlug, type Abroad } from '@/maps/abroad'
import { alliedBy } from '@/maps/alliances'
import { RULES, claimsNear, tickPhaseOf } from '@/maps/battle'
import {
  heartland,
  townFit,
  isSite,
  mapRightsOf,
  mayAddHere,
  mayEditIn,
  rightsOver,
  roadPoints,
  spoken,
  type MapData,
  type MapEvent,
  type MapPlace,
  type MapRights,
  type MapRoad,
  type MapTown,
  type MapViewData,
  type Relation,
} from '@/maps/data'
import { boundsOf, type Bounds, type Point } from '@/maps/geo'
import type { Insets } from '@/maps/globe'
import { groundsOf, homesOf, isAzanias, isMayorOf, startIn, townOf, type TownRef } from '@/maps/homes'
import type { AbroadOwner } from '@/maps/photos'
import type { LivePlayer } from '@/maps/players'
import { PLACE_CATEGORIES, ROAD_KINDS, type MapLayer } from '@/maps/registry'
import { azaniaSide, bySiegeWeight, siegeHeadline, siegeTitle, type HomeSide } from '@/maps/sieges'
import { settlements, siteFacts, siteTitle } from '@/maps/sites'
import { FLAT_MIN_ZOOM, WORLD_EAST, WORLD_NORTH, WORLD_SOUTH, WORLD_WEST, wrapPoint } from '@/maps/source'
import { eventPhase, toLocalInput } from '@/maps/time'
import {
  ALL_LAYERS,
  decodeAt,
  decodeDraw,
  decodeExtras,
  decodeGlobe,
  decodeLayers,
  DEFAULT_EXTRAS,
  MAPS_PATH,
  mapsQuery,
  sameSelection,
  selectionHref,
  selectionOf,
  type ExtraLayer,
  type Extras,
  type MapPosition,
  type MapSelection,
} from '@/maps/url'

import { GovSecButton, GovSecKey, useGovSec } from '../govsec/gate'
import { alliancesKnown } from './alliances'
import { api, ApiError, messageOf } from './api'
import { CHANGE_MS, COLLECTIONS, withChange, withChanges, type Change, type Feature, type FeatureKind } from './changes'
import { MapsContext, type EditorUpdate, type MapsActions, type RightsStatus } from './context'
import { useFighters } from './fighters'
import { EditorPanel } from './editor/EditorPanel'
import type { GlobeHostProps, HostApi } from './globe/GlobeHost'
import { loadGlobe, useGlobeSupport, warmGlobe } from './globe/support'
import type { GlobeEntry, GlobePull, LeaveRequest } from './globe/types'
import { createStore, useAppearance, useHydrated, useLatest, useMediaQuery, useNamesSetting, useSearch } from './hooks'
import { abroadTownTarget } from './layers/AbroadLayer'
import type { WarHeads } from './layers/PlayersLayer'
import { useLivePlayers } from './live'
import type { LookTarget, SceneApi, SceneProps } from './MapScene'
import { Preview } from './panels/Preview'
import { playerPoint, WarHandle, WarPanel } from './panels/WarPanel'
import {
  editorWantsClicks,
  emptyEvent,
  emptyPlace,
  emptyRoad,
  rowsOf,
  sameSnapshot,
  savedPhoto,
  snapshotOf,
  viewEditor,
  withSnapshot,
  type Editor,
  type Snapshot,
} from './state'
import { Notice, PopoverSide, TextButton } from './ui/chrome'
import { DiplomacyButton, DrawMenu, LayerMenu, Legend, WarButton, ZoomButtons, type DrawChoice } from './ui/Controls'
import { DiplomacyKey } from './ui/DiplomacyKey'
import { Hint } from './ui/Hint'
import { Icon } from './ui/icons'
import { RemovedNote } from './ui/Removing'
import { PlayersButton, PlayersDock } from './ui/PlayersList'
import { StatusNote, type MapStatus } from './ui/Readouts'
import { Search } from './ui/Search'
import { Sheet, type SheetState } from './ui/Sheet'
import { WhatsOnStrip } from './ui/WhatsOn'
import { Wordmark } from './ui/Wordmark'
import { AzeegleSymbol } from '@/components/azeegle/Wordmark'
import { Crest } from '@/components/site/Crest'
import { Swatch } from './ui/Swatch'
import { nationsByPeople, totalsOf } from './panels/world'
import { SiegeBadge } from './ui/Siege'
import { nationOf, useRemembered, useViewer, type Viewer } from './viewer'
import { useWar } from './war'
import { useMotionTracking } from './motion'
import { allegiancesFor, sidesFor, useCaptures, type WarFocus } from './warView'
import { useWorld } from './world'

import './maps.css'

/** The height a player's head and the card hung from it take, and the map's width from which the card fits beside the head (layers/PlayersLayer.tsx → placeCard). */
const PLAYER_CARD_ROOM = 290
const CARD_BESIDE_FROM = 564

/**
 * The map's JavaScript (Leaflet and the scene) is loaded only in the
 * browser, only on /maps, and never with any other page's bundle.
 */
const MapScene = dynamic<SceneProps>(() => import('./MapScene').then((module) => module.MapScene), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="absolute inset-0 bg-sea-900" />,
})

type ShellProps = {
  data: MapData
  /** The page's panel: a town, a place, …, or the map's own front. */
  children: ReactNode
}

/** How a selection is named in the panel's head, before the page arrives. */
function describe(
  data: MapData,
  world: Abroad | null,
  selection: MapSelection | null,
): { title: string; kind: string } | null {
  if (!selection) return null
  switch (selection.kind) {
    case 'town': {
      const found = data.towns.find((candidate) => candidate.slug === selection.slug)
      if (!found) return null
      const site = siteFacts(found)
      return { title: spoken(found.name), kind: site ? siteTitle(site) : found.nation ? `Town · ${spoken(found.nation)}` : 'Town · no nation' }
    }
    case 'place': {
      const found = data.places.find((candidate) => candidate.id === selection.id)
      if (!found) return null
      const town = townOf(found, data, world)
      return { title: found.name, kind: `${PLACE_CATEGORIES[found.category].label}${town ? ` · ${town.name}` : ''}` }
    }
    case 'road': {
      const found = data.roads.find((candidate) => candidate.id === selection.id)
      return found
        ? { title: found.name ?? 'Unnamed road', kind: ROAD_KINDS[found.kind].label }
        : null
    }
    case 'event': {
      const found = data.events.find((candidate) => candidate.id === selection.id)
      return found ? { title: found.title, kind: 'Event' } : null
    }
    case 'abroad': {
      const found = world?.townBySlug.get(selection.slug)
      if (!found) return null
      return { title: spoken(found.name), kind: found.nation ? `Town · ${spoken(found.nation)}` : 'Town · no nation' }
    }
    case 'nation': {
      const home = homeNationOf(data.towns)
      if (home && worldSlug(home) === selection.slug) return { title: `${spoken(home)} at a glance`, kind: 'Nation' }
      const found = world?.nationBySlug.get(selection.slug)
      if (found) return { title: spoken(found.name), kind: 'Nation' }
      // Gone from the map, but still on Azania's list: its page says so.
      const listed = world ? data.relations.find((relation) => worldSlug(relation.nation) === selection.slug) : null
      return listed ? { title: spoken(listed.nation), kind: 'Nation · not on the map' } : null
    }
    case 'world':
      return { title: 'The world in numbers', kind: 'Rulercraft' }
  }
}

/**
 * A page the reader has opened that hasn't arrived yet: what it is (null
 * for the map's front), its address, whether it has been sent for (it
 * isn't while the browser is offline), and whether the reader came to it
 * by back or forward, when asking again must not add a step to the
 * history. Each asking has a number of its own, so a timer set for one
 * can't speak for the next.
 */
type Asked = {
  selection: MapSelection | null
  href: string
  sent: boolean
  traversed?: boolean
  id: number
}

/** How long a page may take before the panel says it's slow in coming and offers to ask again. */
const SLOW_MS = 8000

/** How long to wait before asking the Registry again who the visitor is, attempt by attempt. */
const RIGHTS_RETRIES = [0, 1500, 4000]

/** Nobody signed in. */
const VISITOR = { user: null as unknown, keeps: [] as number[] }

/** Steps of undo kept for one editing session. */
const HISTORY_LIMIT = 100

/** How long a diplomat's own copy of the diplomacy outranks the server's, at most: the pages' own minute. */
const LOCAL_RELATIONS_MS = 60_000

/** Whether two readings of the diplomacy say the same, nation for nation. */
const sameRelations = (a: Relation[], b: Relation[]): boolean =>
  a.length === b.length &&
  a.every((relation, i) => relation.nation === b[i].nation && relation.stance === b[i].stance && (relation.note ?? null) === (b[i].note ?? null) && relation.statement?.id === b[i].statement?.id)

/**
 * What a signed-in person may do on the map, in a few words beside their
 * name, so nobody has to guess their rights: "draws anywhere" for staff and
 * the world rank, "draws in Azania's towns" for the nation rank, "Mayor of
 * GirlieTown" or "draws in Luixville" (a town they live in) below that,
 * "map views only" for a writer; and for anyone else who lives in a town,
 * in any nation, "adds to Varna". Nobody is mayor of a held site, so someone
 * given one to draw in "draws in Africa Quarry".
 */
function standingOf(rights: MapRights, towns: MapTown[], homes: readonly TownRef[]): string {
  if (rights.anywhere) return 'draws anywhere'
  if (rights.nation) return 'draws in Azania’s towns'
  if (rights.towns.length) {
    const named = (ids: number[]) =>
      ids.map((id) => towns.find((town) => town.id === id)).filter((town): town is MapTown => Boolean(town))
    const mayorOf = named(rights.mayorOf).filter((town) => !isSite(town)).map((town) => spoken(town.name))
    // Held sites a mayorship was given for, and the towns they draw in as a resident.
    const drawsAt = named(rights.towns.filter((id) => !rights.mayorOf.includes(id)))
      .concat(named(rights.mayorOf).filter(isSite))
      .map((town) => spoken(town.name))
    const words = [
      ...(mayorOf.length ? [`Mayor of ${mayorOf.join(' and ')}`] : []),
      ...(drawsAt.length ? [`draws in ${drawsAt.join(' and ')}`] : []),
    ]
    return words.length ? words.join(' · ') : 'draws in their towns'
  }
  if (homes.length) return homes.map((town) => (isMayorOf(rights, town) ? `Mayor of ${town.name}` : `adds to ${town.name}`)).join(' · ')
  if (rights.views) return 'map views only'
  return 'reader'
}

/**
 * The map's spot as an address names it: the world repeats east and west
 * on the live map, and a centre in an echo of it is given as the same spot
 * in the real world, so a shared link opens there.
 */
const realPosition = (position: MapPosition | null): MapPosition | null =>
  position && { centre: wrapPoint(position.centre), zoom: position.zoom }

/**
 * Azania Maps: the page around the map. A panel beside it on a wide
 * screen (a sheet drawn up over it on a phone) holds the page's content —
 * the front, a town, a place, an event — and the editor when someone with
 * rights is drawing. The shell owns the state the map and the panel
 * share: where the map is (also in the URL, to share), which layers show,
 * what's selected (the path), what's being drawn, and the clock the events
 * are judged by. The page itself is cached for everyone; the visitor's own
 * rights are fetched here. The map itself is in ./MapScene.tsx, loaded
 * only here.
 */
export function MapsShell({ data: served, children }: ShellProps) {
  const router = useRouter()
  const pathname = usePathname() ?? '/'
  const hydrated = useHydrated()
  const search = useSearch()
  // The panel stands beside the map on a wide screen; on a phone it's a sheet. One or the other, never both.
  const wide = useMediaQuery('(min-width: 1024px)', true)
  const [, startTransition] = useTransition()

  // The nation as served, with the visitor's own changes over it until the server catches up (./changes.ts).
  const [changes, setChanges] = useState<Change[]>([])
  const edited = useMemo(() => withChanges(served, changes), [served, changes])
  const [lastServed, setLastServed] = useState(served)
  // The diplomacy as a diplomat has just set it (panels/Stance.tsx), ahead of the cached pages: it wins over
  // what the server sends until the server sends the same (two saves close together each ask for the pages
  // afresh, and the first's answer may land after the second's save), or at most for the pages' own minute.
  const [local, setLocal] = useState<{ relations: Relation[]; at: number } | null>(null)
  if (served !== lastServed) {
    setLastServed(served)
    if (local && sameRelations(local.relations, served.relations)) setLocal(null)
  }
  const keepChange = useCallback((change: Change) => {
    setChanges((current) => withChange(current, change))
    // By then no page can be from before it.
    window.setTimeout(() => setChanges((current) => current.filter((other) => other !== change)), CHANGE_MS)
  }, [])
  const data = useMemo(() => (local ? { ...edited, relations: local.relations } : edited), [edited, local])

  // Who the visitor is on the map: asked of the server once the page is here,
  // since the page is the same for everyone. A flaky connection is no answer:
  // the question is asked again, with a pause between tries, and only the
  // Registry's own word turns a signed-in person into a visitor.
  // The account as /session gave it, and the companies it keeps; the rights are worked out from them and Azania's towns (the ones they live in).
  const [{ user: session, keeps }, setSession] = useState<{ user: unknown; keeps: number[] }>(VISITOR)
  const rights = useMemo<MapRights>(() => mapRightsOf(session, data.towns, keeps), [session, data.towns, keeps])
  const [rightsStatus, setRightsStatus] = useState<RightsStatus>('asking')
  const [rightsAttempt, setRightsAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    let handle: number | undefined
    const ask = (attempt: number) =>
      api
        .me()
        .then((found) => {
          if (cancelled) return
          setSession(found)
          setRightsStatus('known')
        })
        .catch((error: unknown) => {
          if (cancelled) return
          // The Registry answered, and said no: a visitor.
          if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
            setSession(VISITOR)
            setRightsStatus('known')
          } else if (attempt + 1 < RIGHTS_RETRIES.length) {
            handle = window.setTimeout(() => ask(attempt + 1), RIGHTS_RETRIES[attempt + 1])
          } else setRightsStatus('unreachable')
        })
    ask(0)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [rightsAttempt])
  const retryRights = useCallback(() => {
    setRightsStatus('asking')
    setRightsAttempt((attempt) => attempt + 1)
  }, [])
  // Back online: ask again of our own accord.
  useEffect(() => {
    if (rightsStatus !== 'unreachable') return
    window.addEventListener('online', retryRights)
    return () => window.removeEventListener('online', retryRights)
  }, [rightsStatus, retryRights])
  const rightsKnown = rightsStatus === 'known'

  // The page the reader has opened, from the moment they open it until it
  // arrives: meanwhile the panel is drawn from what the browser already
  // holds (panels/Preview.tsx), the map marks it, and the page is on its
  // way. It has arrived when the address moves, to it or to wherever the
  // server sent the reader instead (a page that isn't on the map).
  const [asked, setAsked] = useState<Asked | null>(null)
  // Whether the panel holds a page that came after its preview: what it brought fades in.
  const [handedOver, setHandedOver] = useState(false)
  const [seenPath, setSeenPath] = useState(pathname)
  if (pathname !== seenPath) {
    setSeenPath(pathname)
    if (asked) {
      setAsked(null)
      setHandedOver(true)
    }
  }
  const landed = useMemo(() => selectionOf(pathname), [pathname])
  // What's open: the page asked for, ahead of the address.
  const selection = asked ? asked.selection : landed
  const query = useMemo(() => new URLSearchParams(search), [search])

  // The address names the layers until the visitor chooses.
  const [chosenLayers, setLayers] = useState<MapLayer[] | null>(null)
  const layers = chosenLayers ?? decodeLayers(query.get('layers')) ?? ALL_LAYERS
  // The layers that aren't the nation's own data (the players online, the world around it), at their defaults unless said otherwise.
  const [chosenExtras, setExtras] = useState<Extras | null>(null)
  const extras = chosenExtras ?? decodeExtras(query.get('layers')) ?? DEFAULT_EXTRAS
  const setExtra = useCallback(
    (layer: ExtraLayer, on: boolean) => setExtras({ ...extras, [layer]: on }),
    [extras],
  )
  // The war view (panels/WarPanel.tsx), on by its button or by the address: the feeds go fast while it is.
  const warOn = extras.war
  const warRef = useLatest(warOn)
  // The players online are polled only while their layer is on and the tab is seen; every two seconds in the war view.
  const live = extras.players
  const liveStore = useLivePlayers(live, { fast: warOn })
  // Names beside the heads at every zoom: the viewer's own setting, kept in their browser.
  const [named, setNamed] = useNamesSetting()
  // How the chrome and the panels are drawn: the viewer's choice, or, left to the map, light and dark in the war view.
  const [appearance, setAppearance] = useAppearance()
  const theme = appearance === 'auto' ? (warOn ? 'dark' : 'light') : appearance
  const [editor, setEditorState] = useState<Editor | null>(null)

  // The world as a globe (./globe): offered where the browser can draw it,
  // asked for by the address on arrival (unless it names a view or the
  // editor, which outrank it) and from then on by the reader alone, so back
  // and forward never open or close it. Its state lives here; its drawing
  // and its gestures in the globe itself, fetched only when it's wanted.
  const globeSupport = useGlobeSupport()
  const [chosenGlobe, setChosenGlobe] = useState<boolean | null>(null)
  // Mounted from the moment it's first wanted: how, and on arrival by the address, where it faces.
  const [globeSeen, setGlobeSeen] = useState<Pick<GlobeHostProps, 'entry' | 'arrival'> | null>(null)
  if (hydrated && chosenGlobe === null) {
    const asked = decodeGlobe(query.get('globe')) && !query.get('draw') && !query.get('view')
    setChosenGlobe(asked)
    if (asked && globeSupport)
      setGlobeSeen({ entry: 'fade', arrival: { at: decodeAt(query.get('at')) } })
  }
  const globe = globeSupport && !editor && Boolean(chosenGlobe)
  // The globe's keeper (./globe), and three.js with it: fetched only once someone means to open the globe
  // (./globe/support.ts → warmGlobe), so the map's own first load carries none of it. Should it not come (the
  // connection dropped, a deploy replaced it), the flat map carries on, the button stays for another try, and a
  // reader who asked for the globe, by hand or by the address, is told.
  const [GlobeHost, setGlobeHost] = useState<ComponentType<GlobeHostProps> | null>(null)
  const [globeUnfetched, setGlobeUnfetched] = useState(false)
  // The globe covers the flat map: the flat map is inert, and the address and the readout follow the globe.
  const [globeCover, setGlobeCover] = useState(false)
  const globeStore = useMemo(() => createStore<MapPosition | null>(null), [])
  // A pull on the flat map past its farthest zoom, which the globe follows as it curls the map up (onPull, below).
  const pullStore = useMemo(() => createStore<GlobePull | null>(null), [])
  const globeHost = useRef<HostApi | null>(null)
  // What a page opened just now carries in its address: set first thing on the way in or out, ahead of the state.
  const globeFlag = useRef(false)
  useEffect(() => {
    globeFlag.current = globe
  }, [globe])

  // The rest of the world: asked for once the map has settled, at once when the page is a town or a nation abroad, or for the globe, whose borders it is.
  const [mapReady, setMapReady] = useState(false)
  const foreign = selection?.kind === 'abroad' || selection?.kind === 'nation'
  // The world view is made of the world: asked for at once, like a page abroad, though the map needn't wait for it.
  const worldState = useWorld(mapReady || globe, foreign || globe || selection?.kind === 'world')
  const world = useMemo(
    () => (worldState.world ? abroadOf(worldState.world, data.towns) : null),
    [worldState.world, data.towns],
  )
  // The towns they live in, in any nation, and the ground that and their rank let them draw on: known here from the
  // same reading, with nothing asked of the server.
  const homes = useMemo(() => homesOf(rights, data, world), [rights, data, world])
  const grounds = useMemo(() => groundsOf(rights, data, homes), [rights, data, homes])
  // Whose map it is (./viewer.ts): the account's names against the residents of the world just fetched, all in the browser.
  const homeNation = useMemo(() => homeNationOf(data.towns), [data.towns])
  const { viewer, settled: viewerSettled } = useViewer({
    account: session,
    rights,
    rightsStatus,
    towns: data.towns,
    home: homeNation,
    world,
    worldStatus: worldState.status,
  })
  const mine = nationOf(viewer, homeNation)
  // The viewer's own nation as a side in a siege: Azania with its towns, which SiegeWar may name instead of it.
  const sides = useMemo<HomeSide>(
    () => (viewer.kind === 'azania' ? { nation: homeNation, towns: data.towns } : { nation: mine, towns: [] }),
    [viewer.kind, homeNation, mine, data.towns],
  )
  // The war: asked for at once and every few minutes while the tab is seen, every half minute in the war view during a battle; a siege is always shown.
  // The sieges come with the players too, every fifteen seconds, from the map's live feed (./live.ts): the war store takes them up.
  const war = useWar({ live: warOn, feed: liveStore })
  const [chosenSiege, setSiegeOpen] = useState<string | null>(null)
  // A siege that has ended takes its card with it.
  const siegeOpen = chosenSiege && war.sieges.some((siege) => siege.townId === chosenSiege) ? chosenSiege : null
  // The sieges in the order they matter: the viewer's own nation's first, its towns besieged before those it presses, battles before quiet ones.
  const rankedSieges = useMemo(() => bySiegeWeight(war.sieges.map((siege) => ({ siege, side: azaniaSide(siege, sides) }))), [war.sieges, sides])
  // Theirs alone: what the map's alert and the sheet's line say. A visitor has none; the front lists the server's.
  const ourSieges = useMemo(() => rankedSieges.filter((entry) => entry.side !== null), [rankedSieges])
  // What the war sidebar is looking at, and the siege the view is on: the one last looked at, else the battle that matters most.
  const [warFocus, setWarFocus] = useState<WarFocus | null>(null)
  const [warSiege, setWarSiege] = useState<string | null>(null)
  // Whether the map follows the player watched, reading by reading.
  const [following, setFollowing] = useState(false)
  const viewSiege = useMemo(() => {
    if (warSiege && war.sieges.some((siege) => siege.townId === warSiege)) return warSiege
    return (rankedSieges.find((entry) => entry.siege.battle) ?? rankedSieges[0])?.siege.townId ?? null
  }, [warSiege, war.sieges, rankedSieges])
  const [showPast, setShowPast] = useState(false)
  const [viewing, setViewing] = useState<MapViewData | null>(null)
  const [viewProblem, setViewProblem] = useState<string | null>(null)
  const [viewAttempt, setViewAttempt] = useState(0)
  const [status, setStatus] = useState<MapStatus | null>(null)

  // Every change to the editor goes through here, so the step it takes can
  // be undone. A drag sends many changes under one gesture number; they
  // make one step. The record is taken from what React commits (below),
  // never from a possibly stale copy, so quick successive changes can't
  // lose each other.
  const gestureRef = useRef<number | null>(null)
  const restoringRef = useRef(false)
  const history = useRef<{
    past: Snapshot[]
    future: Snapshot[]
    /** The snapshot of the editor as last committed. */
    last: Snapshot | null
    /** The gesture the latest step belongs to, while it goes on. */
    gesture: number | null
  }>({ past: [], future: [], last: null, gesture: null })
  const historyStore = useMemo(() => createStore({ canUndo: false, canRedo: false }), [])
  const setEditor = useCallback((update: EditorUpdate, gesture?: number) => {
    gestureRef.current = gesture ?? null
    setEditorState((current) => (typeof update === 'function' ? update(current) : update))
  }, [])
  useEffect(() => {
    const record = history.current
    const next = snapshotOf(editor)
    const previous = record.last
    const gesture = gestureRef.current
    record.last = next
    gestureRef.current = null
    const publish = () =>
      historyStore.set({ canUndo: record.past.length > 0, canRedo: record.future.length > 0 })
    if (restoringRef.current) {
      // An undo or redo landing: not a step of its own.
      restoringRef.current = false
      record.gesture = null
      return publish()
    }
    if (!next || !previous || next.kind !== previous.kind) {
      // A new editing session, or none.
      record.past = []
      record.future = []
      record.gesture = null
      return publish()
    }
    if (sameSnapshot(previous, next)) return
    if (gesture != null && gesture === record.gesture) return publish()
    record.gesture = gesture
    record.past = [...record.past.slice(-(HISTORY_LIMIT - 1)), previous]
    record.future = []
    publish()
  }, [editor, historyStore])
  const undo = useCallback(() => {
    const record = history.current
    const target = record.past[record.past.length - 1]
    if (!target || !record.last) return
    record.past = record.past.slice(0, -1)
    record.future = [...record.future, record.last]
    restoringRef.current = true
    setEditorState((current) => (current ? withSnapshot(current, target) : current))
  }, [])
  const redo = useCallback(() => {
    const record = history.current
    const target = record.future[record.future.length - 1]
    if (!target || !record.last) return
    record.future = record.future.slice(0, -1)
    record.past = [...record.past, record.last]
    restoringRef.current = true
    setEditorState((current) => (current ? withSnapshot(current, target) : current))
  }, [])
  const [now, setNow] = useState(() => Date.now())
  const [sheet, setSheet] = useState<SheetState>(selection ? 'half' : 'peek')
  // Where the map is and what's under the pointer: changing with every move, kept out of React state.
  const centreStore = useMemo(() => createStore<MapPosition | null>(null), [])
  // Where the map is, as the address and the readout say it: the globe's while it covers the flat map.
  const shownStore = globeCover ? globeStore : centreStore
  const pointerStore = useMemo(() => createStore<Point | null>(null), [])
  const sceneApi = useRef<SceneApi | null>(null)
  const pendingLook = useRef<LookTarget | null>(null)
  const lastSelection = useRef<MapSelection | null | undefined>(undefined)
  const panelRef = useRef<HTMLDivElement>(null)

  // On a phone the sheet covers the foot of the map; what's looked at lands above it. Handing back to the flat
  // map, the globe says what covered the map as it rested (a phone's search and its sheet, as far up as it is,
  // or a wide map's foot: ./globe/GlobeHost.tsx), so what it hands over lands where the globe let go of it.
  const flatLook = useCallback(
    (target: LookTarget, cover?: Insets) => {
      const inset = cover ?? (wide ? 0 : window.innerHeight * 0.5)
      if (sceneApi.current) {
        pendingLook.current = null
        sceneApi.current.look(target, inset)
      } else pendingLook.current = target
    },
    [wide],
  )

  /** Back to the flat map, by any way: the globe hands back, and the flat map then looks at `request.to`. */
  const leaveGlobe = useCallback(
    (request?: LeaveRequest) => {
      globeFlag.current = false
      setChosenGlobe(false)
      if (globeHost.current) return globeHost.current.leave(request)
      // Its code still on its way: there is nothing to hand back from.
      setGlobeSeen(null)
      setGlobeCover(false)
      if (request?.to) flatLook(request.to)
    },
    [flatLook],
  )

  /**
   * Somewhere to look. On the flat map, it flies there. On the globe, a
   * page that has just arrived (`stay`: the reader opened it from the
   * search, or by the address) turns the globe towards it, and anything
   * else asked of the map hands back to the flat map, which then looks; a
   * look asked for while the globe hands back waits for it, the latest
   * winning.
   */
  const look = useCallback(
    (target: LookTarget, how?: { stay?: boolean; cover?: Insets }) => {
      if (!globeHost.current?.look(target, Boolean(how?.stay))) flatLook(target, how?.cover)
    },
    [flatLook],
  )

  const onSceneApi = useCallback((scene: SceneApi) => {
    // Kept, not cleared: a scene that mounts again (development's double mount) must look at the same place.
    sceneApi.current = scene
    if (pendingLook.current) scene.look(pendingLook.current)
    setMapReady(true)
  }, [])

  /**
   * The war sidebar's choice: a siege (the map frames its zone, and the
   * view is on it from then on), a nation (the map fits it), a player
   * (the map flies to them and follows them), or back to the overview.
   */
  const focusWar = useCallback(
    (focus: WarFocus | null, how?: { stay?: boolean }) => {
      setWarFocus(focus)
      if (!focus || focus.kind !== 'player') setFollowing(false)
      if (!focus) return
      // On a phone the sheet comes up for what was chosen, as it does for a page opened.
      if (!wide) setSheet('half')
      if (focus.kind === 'siege') setWarSiege(focus.townId)
      else if (focus.kind === 'player') setFollowing(true)
      // The map goes to it, unless the reader arrived at a spot of their own (`stay`).
      if (how?.stay) return
      if (focus.kind === 'siege') {
        const siege = war.sieges.find((candidate) => candidate.townId === focus.townId)
        if (!siege) return
        const r = RULES.siegeZoneRadius * 1.15
        look({ bounds: { minX: siege.at[0] - r, maxX: siege.at[0] + r, minZ: siege.at[1] - r, maxZ: siege.at[1] + r } })
      } else if (focus.kind === 'nation') {
        const nation = world?.nationByName.get(focus.name)
        const bounds = nation ? nationFit(nation) : sameNation(focus.name, homeNationOf(data.towns)) ? heartland(data.towns) : null
        if (bounds) look({ bounds })
      } else {
        const player = liveStore.get().players.find((candidate) => candidate.name.toLowerCase() === focus.name.toLowerCase())
        if (player) look({ centre: playerPoint(player), zoom: 1, minZoom: true })
      }
    },
    [war.sieges, world, data.towns, liveStore, look, wide],
  )
  /** The war view, entered: nothing else in hand, the heads on, the globe put away, and on a phone the sheet up. */
  const enterWar = useCallback(() => {
    setEditor(null)
    setSiegeOpen(null)
    setViewing(null)
    setExtras({ ...extras, war: true, players: true })
    if (globeFlag.current) leaveGlobe()
    if (!wide) setSheet('half')
  }, [extras, leaveGlobe, wide, setEditor])
  // Whether the players docked at the map's edge (a wide war view) are unfolded: kept here, so the zoom sits beside them.
  const [dockOpen, setDockOpen] = useState(false)
  const leaveWar = useCallback(() => {
    setExtras({ ...extras, war: false })
    setWarFocus(null)
    setFollowing(false)
    setDockOpen(false)
  }, [extras])
  // Opened, by the button or by the address, the view goes straight to the battle Azania is in, if there is one,
  // once the war has answered; otherwise to the overview, or to the nation whose page was open. Arriving by an
  // address that names a spot as well, the map stays at that spot: the sidebar opens on the battle all the same.
  const warOpened = useRef(false)
  // Whether the reader arrived in the war view at a spot the address named: judged on arrival, before the map writes its own spot.
  const arrivedInWar = useRef(false)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    arrivedInWar.current = Boolean(decodeExtras(params.get('layers'))?.war) && Boolean(decodeAt(params.get('at')))
  }, [])
  const warOpenedBefore = useRef(false)
  useEffect(() => {
    if (!warOn) {
      warOpened.current = false
      return
    }
    if (warOpened.current || war.status === 'asking') return
    warOpened.current = true
    const stay = !warOpenedBefore.current && arrivedInWar.current
    warOpenedBefore.current = true
    const battle = rankedSieges.find((entry) => entry.siege.battle && entry.side) ?? rankedSieges.find((entry) => entry.siege.battle)
    const nation = selection?.kind === 'nation' ? (world?.nationBySlug.get(selection.slug)?.name ?? null) : null
    // Once, as the view opens, in answer to the war's first answer: not a render loop.
    if (battle) focusWar({ kind: 'siege', townId: battle.siege.townId }, { stay })
    else if (nation) focusWar({ kind: 'nation', name: nation }, { stay })
    else if (!wide) setSheet('half')
  }, [warOn, war.status, rankedSieges, focusWar, selection, world, wide])
  // A siege's mark clicked: its card, or in the war view the sidebar.
  const onSiegeMark = useCallback(
    (townId: string | null) => {
      if (warRef.current && townId) return focusWar({ kind: 'siege', townId })
      setSiegeOpen(townId)
    },
    [warRef, focusWar],
  )
  // What the war view asks of the map: the siege it's on, the nations whose reach is named, and the heads as fighters.
  const sideTowns = useMemo(
    () => world?.reading.towns ?? data.towns.map((town) => ({ name: town.name, nation: town.nation, people: town.names, home: town.home })),
    [world, data.towns],
  )
  const viewSiegeObject = useMemo(() => war.sieges.find((siege) => siege.townId === viewSiege) ?? null, [war.sieges, viewSiege])
  // Who is allied with whom (./alliances.ts): Azania's own diplomacy at once, the rest with the records, asked for as the view opens,
  // since SiegeWar counts a mutual ally's soldiers for either side and the map would otherwise call them nobody's.
  const fighters = useFighters(warOn)
  const allied = useMemo(() => alliedBy(alliancesKnown(homeNation, data.relations, fighters.alliances)), [homeNation, data.relations, fighters.alliances])
  // The siege the heads, the lists and the edge arrows take their sides from: with a siege, a nation or a player chosen,
  // the view's siege, which the sidebar's distances are to as well; in the overview, which is about every siege, only a
  // battle on, the one the map frames, and the players list names it. Never a quiet siege the view picked by itself: a
  // dashed ring there said someone was the ally of a side nobody had looked at.
  const markSiege = warFocus || viewSiegeObject?.battle ? viewSiegeObject : null
  const allegianceOfName = useMemo(() => allegiancesFor(markSiege, sideTowns, allied), [markSiege, sideTowns, allied])
  const sideOfName = useMemo(() => sidesFor(viewSiegeObject, sideTowns, allied), [viewSiegeObject, sideTowns, allied])
  // The captures of the view's siege, run on the live positions SiegeWar's way (battle.ts → stepCaptures), on the checks the points show.
  const viewPhase = useMemo(() => tickPhaseOf(viewSiege ? (war.readings[viewSiege] ?? []) : []), [war.readings, viewSiege])
  // The towns' claims by the banner: SiegeWar counts a capture only in the wild (battle.ts → inBannerZone).
  const viewClaims = useMemo(() => (viewSiegeObject ? claimsNear(viewSiegeObject.at, sideTowns) : []), [viewSiegeObject, sideTowns])
  const captures = useCaptures(liveStore, warOn ? viewSiegeObject : null, viewPhase, sideOfName, viewClaims)
  // How the players have been moving, for their own pace back to the banner and the lock after a death (./motion.ts).
  useMotionTracking(liveStore, warOn)
  const pickPlayer = useCallback((name: string) => focusWar({ kind: 'player', name }), [focusWar])
  // A player picked from the list (ui/PlayersList.tsx): in the war view the sidebar takes them; otherwise the map
  // flies to them and their card opens beside their head.
  const pickStore = useMemo(() => createStore<{ name: string } | null>(null), [])
  const controlsRef = useRef<HTMLDivElement>(null)
  /** What covers the map on a phone: the search and the row of controls at its head, the sheet, as far up as it rests, at its foot. */
  const covered = useCallback(
    (at: SheetState = sheet): Insets | null =>
      wide
        ? null
        : {
            top: controlsRef.current?.getBoundingClientRect().bottom ?? 104,
            bottom: at === 'peek' ? 76 : at === 'half' ? window.innerHeight * 0.5 : window.innerHeight - 72,
          },
    [wide, sheet],
  )
  const pickOnline = useCallback(
    (player: LivePlayer) => {
      if (warRef.current) return focusWar({ kind: 'player', name: player.name })
      pickStore.set({ name: player.name })
      const target = { centre: playerPoint(player), zoom: 1, minZoom: true }
      let cover = covered()
      if (!cover) return look(target)
      // The sheet steps down where the head and its card wouldn't both show over it.
      if (window.innerHeight - cover.top - cover.bottom < PLAYER_CARD_ROOM) {
        setSheet('peek')
        cover = covered('peek') ?? cover
      }
      // On a narrow map the card hangs below the head, so the head comes to rest that much higher.
      const free = window.innerHeight - cover.top - cover.bottom
      const hung = window.innerWidth < CARD_BESIDE_FROM ? Math.max(0, Math.min(240, free - 60)) : 0
      look(target, { cover: { top: cover.top, bottom: cover.bottom + hung } })
    },
    [warRef, focusWar, pickStore, look, covered],
  )
  const followBroken = useCallback(() => setFollowing(false), [])
  const watched = warFocus?.kind === 'player' ? warFocus.name : null
  const focusedNation = warFocus?.kind === 'nation' ? warFocus.name : null
  // On a phone the sheet covers the foot of the map: the player followed is kept in the middle of what's left.
  const sheetCover = !wide && hydrated ? (sheet === 'half' ? window.innerHeight * 0.5 : sheet === 'full' ? window.innerHeight - 72 : 0) : 0
  const warHeads = useMemo<WarHeads>(
    () => ({
      allegiance: allegianceOfName,
      watch: watched,
      follow: following,
      onPick: pickPlayer,
      onFollowBroken: followBroken,
      cover: sheetCover,
      captures: captures.at ? captures : null,
      phase: viewPhase,
    }),
    [allegianceOfName, watched, following, pickPlayer, followBroken, sheetCover, captures, viewPhase],
  )
  const warScene = useMemo<SceneProps['war']>(
    () =>
      warOn
        ? {
            siege: viewSiege,
            nations: [focusedNation, viewSiegeObject?.attacker ?? null, viewSiegeObject?.defender ?? null].filter((name): name is string => Boolean(name)),
            heads: warHeads,
          }
        : null,
    [warOn, viewSiege, focusedNation, viewSiegeObject, warHeads],
  )

  // A page abroad says where its town or nation is (panels/AbroadPanel.tsx → Arrival), since
  // the world it's in arrives after the page; the map waits a moment for it before opening.
  const [arrival, setArrival] = useState<LookTarget | null>(null)
  // Said at once as well, for the first look's sake, which runs before the state does.
  const arrived = useRef(false)
  const arrive = useCallback((target: LookTarget) => {
    arrived.current = true
    setArrival((current) => current ?? target)
  }, [])
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    if (!hydrated || !foreign) return
    const handle = window.setTimeout(() => setWaited(true), 1200)
    return () => window.clearTimeout(handle)
  }, [hydrated, foreign])

  /** Where the map opens: the address's spot, else the selected thing, else the viewer's own nation or, for a visitor, the world. Fixed once the page is in the browser. */
  const [opening, setOpening] = useState<SceneProps['initial'] | null>(null)
  const remembered = useRemembered()
  /** Whose view it opened on, when nothing in the address said where; null when something did. */
  const [openedFor, setOpenedFor] = useState<Viewer | null>(null)
  const awaiting = foreign && !arrival && !world && !waited && !decodeAt(query.get('at'))
  if (hydrated && !opening && !awaiting) {
    const at = decodeAt(query.get('at'))
    const target = selection ? (lookFor(data, world, selection) ?? arrival) : null
    const heart = heartland(data.towns)
    // Nothing named: home, for whoever this browser last knew, so a player who comes back sees no flight; else the world.
    const own = remembered ? homeOf(remembered, data) : null
    // Azania's own page, on a phone: its towns in the half of the map the sheet leaves clear.
    const south = !wide && isHomeNation(data, selection) && heart ? heart.maxZ - heart.minZ : 0
    setOpening(at ?? (south && heart ? { bounds: { ...heart, maxZ: heart.maxZ + south }, padding: 24 } : target ? initialOf(target) : null) ?? (own ? { bounds: own, padding: 64 } : worldView(wide)))
    // The spot was ours to choose, and may be bettered once it's known who's looking (below).
    if (!at && !selection && !query.get('view') && !query.get('siege') && !query.get('draw') && !decodeExtras(query.get('layers'))?.war && !decodeGlobe(query.get('globe')))
      setOpenedFor(remembered ?? { kind: 'visitor' })
  }

  // On arrival at a spot the address named, the selection is left where it is.
  useEffect(() => {
    if (!hydrated || lastSelection.current !== undefined) return
    if (decodeAt(query.get('at'))) lastSelection.current = landed
    // Arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated])

  // An article's view named in the address: its highlights, its frame.
  const viewParam = query.get('view')
  useEffect(() => {
    const id = Number(viewParam)
    if (!Number.isInteger(id) || id <= 0) return
    // Whether the address also named a spot, judged now: by the time the view
    // arrives, the map's first settling will have written its own.
    const placed = Boolean(decodeAt(new URLSearchParams(window.location.search).get('at')))
    let cancelled = false
    api
      .view(id)
      .then((view) => {
        if (cancelled) return
        if (!view) return setViewProblem('That map view is no longer on the map.')
        setViewProblem(null)
        setViewing(view)
        setLayers(view.layers)
        if (!placed) look({ centre: view.centre, span: view.span, aspect: view.aspect })
      })
      .catch((error: unknown) => !cancelled && setViewProblem(messageOf(error)))
    return () => {
      cancelled = true
    }
  }, [viewParam, viewAttempt, look])

  // The clock, and whether the Rulercraft map is answering.
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 60_000)
    const check = () =>
      fetch('/maps/status', { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((body: MapStatus | null) => body && setStatus(body))
        .catch(() => {})
    check()
    const poll = window.setInterval(check, 5 * 60_000)
    return () => {
      window.clearInterval(tick)
      window.clearInterval(poll)
    }
  }, [])

  const selectRef = useRef<((selection: MapSelection) => void) | null>(null)
  // Azeegle GovSec (../govsec/gate.tsx), for an account cleared to read it: null, and nothing of it, for anyone else.
  const govsec = useGovSec({
    session,
    away: warOn || Boolean(editor),
    busy: asked !== null,
    onOpen: () => {
      if (warOn) leaveWar()
      if (globeFlag.current) leaveGlobe()
    },
    onOver: () => setSheet('half'),
    onArrive: ({ kind, name }) => {
      const own = data.towns.find((town) => sameNation(town.name, name))
      selectRef.current?.(kind === 'nation' ? { kind, slug: worldSlug(name) } : own ? { kind: 'town', slug: own.slug } : { kind: 'abroad', slug: worldSlug(name) })
    },
  })
  // What lies over the page in the panel, by name, and the way back to the page.
  const overPage = govsec?.title ?? null
  const uncover = govsec?.leave
  // While it's open the address doesn't say where the map stands: that would be where someone was seen.
  const discreet = Boolean(govsec?.on)

  // The map's spot in the address, so it can be shared, written quietly after each move: the globe's while it covers the map.
  // Written again after each page opened too (`pathname`): the router may put back the address the map was first
  // opened at, which by then says where the map no longer is, and that the globe was asked for when it no longer is.
  useEffect(() => {
    let handle: number | undefined
    const write = () => {
      const position = shownStore.get()
      if (!position) return
      window.clearTimeout(handle)
      handle = window.setTimeout(() => {
        const next = `${window.location.pathname}${mapsQuery({ at: discreet ? null : realPosition(position), layers, extras, view: viewing?.id ?? null, globe })}`
        if (next !== `${window.location.pathname}${window.location.search}`)
          window.history.replaceState(window.history.state, '', next)
      }, 300)
    }
    write()
    const unsubscribe = shownStore.subscribe(write)
    return () => {
      unsubscribe()
      window.clearTimeout(handle)
    }
  }, [shownStore, layers, extras, viewing, globe, pathname, discreet, overPage])

  // Opening something draws the sheet up on a phone, and starts the panel at its top, at once.
  const [sheetFor, setSheetFor] = useState(selection)
  if (!sameSelection(sheetFor, selection)) {
    setSheetFor(selection)
    if (selection) setSheet('half')
  }
  const page = selectionHref(selection)
  // A form opens at its top too, and so does the page it's closed to.
  const tool = editor?.kind ?? ''
  // And so does the war sidebar for whatever it's turned to.
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 })
  }, [page, warFocus, overPage, tool])
  // The map looks at it once its page has arrived, as it always has. Flown
  // the moment it's opened, the map's new tiles would share a slow
  // connection with the page and the code it needs, and keep the panel's
  // placeholders up for seconds longer; the map marks it at once instead.
  // A town or a nation abroad opened before the world arrived is looked at once it has.
  // Unless the reader moved the map themselves while it came: then the map is
  // where they want it, and it stays there.
  // On the flat map or the globe: a turn of the globe is a move of the map as much as a drag of the flat one.
  const globeMoves = useRef(0)
  const countGlobeMove = useCallback(() => {
    globeMoves.current++
  }, [])
  const movesNow = () => (sceneApi.current?.moves() ?? 0) + globeMoves.current
  // The reader's moves of the map so far, counted when a page was asked for (null: none is coming).
  const movesAsked = useRef<number | null>(null)
  const owedLook = useRef<{ selection: MapSelection; moves: number } | null>(null)
  /**
   * Where to look once a page opened by a click on part of a town lands:
   * the outpost clicked, or the claims detached from it, rather than the
   * town (lookFor). Set by `select`.
   */
  const focusFor = useRef<{ selection: MapSelection; target: LookTarget } | null>(null)
  /** The look a click on part of a town asked for (focusFor), if it's for this page; asked once. */
  const focusedLook = (page: MapSelection): LookTarget | null => {
    const focus = focusFor.current
    if (!focus || !sameSelection(focus.selection, page)) return null
    focusFor.current = null
    return focus.target
  }
  useEffect(() => {
    if (lastSelection.current !== undefined && sameSelection(lastSelection.current, landed)) return
    const first = lastSelection.current === undefined
    lastSelection.current = landed
    owedLook.current = null
    const since = movesAsked.current ?? movesNow()
    movesAsked.current = null
    if (first) {
      // The map opened before anything said where a page abroad is: it looks once the world arrives,
      // unless the address named a spot, which is where the reader asked to be.
      const placed = Boolean(decodeAt(new URLSearchParams(window.location.search).get('at')))
      if (landed && !placed && !arrived.current && !lookFor(data, world, landed)) {
        owedLook.current = { selection: landed, moves: since }
      }
      return
    }
    if (landed && movesNow() <= since) {
      const target = focusedLook(landed) ?? lookFor(data, world, landed)
      // A page arriving is looked at, on the globe as on the flat map; staying, it never hands the globe back.
      if (target) look(target, { stay: true })
      else owedLook.current = { selection: landed, moves: since }
    }
  }, [landed, data, world, look])
  useEffect(() => {
    const owed = owedLook.current
    if (!world || !owed || !sameSelection(owed.selection, landed)) return
    owedLook.current = null
    if (movesNow() > owed.moves) return
    const target = lookFor(data, world, owed.selection)
    if (target) look(target, { stay: true })
  }, [world, landed, data, look])

  // A player signed in on a browser that didn't know them: the map opened on the world, and once it's known where they
  // live it goes there, the once, and only while the map is as it opened: nothing opened, nothing asked of it, not moved.
  const homeSought = useRef(false)
  const frontOpened = useRef(false)
  useEffect(() => {
    if (!openedFor || !viewerSettled || !mapReady || homeSought.current) return
    homeSought.current = true
    if (sameHome(openedFor, viewer) || selection || editor || warOn || globe || frontOpened.current || siegeOpen || movesNow() > 0) return
    const own = homeOf(viewer, data)
    // Only the search and the sheet's edge are over the map as it opens, not the half a page opened covers.
    if (own) flatLook({ bounds: own }, wide ? undefined : { top: 112, bottom: 96 })
    // Signed out since: whoever's nation it opened on is nobody's here now.
    else flatLook({ bounds: WORLD_BOUNDS }, wide ? undefined : { top: 112, bottom: 96 })
  }, [openedFor, viewerSettled, viewer, mapReady, selection, editor, warOn, globe, siegeOpen, data, flatLook, wide])

  const askedRef = useLatest(asked)
  const pathRef = useLatest(pathname)
  const askings = useRef(0)
  /**
   * Open a page: its panel at once, the page itself sent for now, or, while
   * the browser is offline, once it's back (asked for offline, the router
   * would have the browser leave the map for its own error page). The same
   * page opened twice is sent for once. The page already open needs
   * nothing, unless another is on its way, which it must overtake.
   */
  const go = useCallback(
    (chosen: MapSelection | null) => {
      const next = settle(chosen, data, world)
      const waiting = askedRef.current
      if (waiting && sameSelection(waiting.selection, next)) return void uncover?.()
      // While the globe covers the map, the spot is the globe's; once it hands back, the flat map already stands where it lands.
      const at = discreet ? null : realPosition(shownStore.get() ?? centreStore.get())
      const href = `${selectionHref(next)}${mapsQuery({ at, layers, extras, view: viewing?.id ?? null, globe: globeFlag.current })}`
      const here = next ? sameSelection(next, selectionOf(pathRef.current)) : pathRef.current === MAPS_PATH
      // Opened from what lay over a page, it takes that step's place in the history.
      const instead = uncover?.(!here) && !here
      const push = () => startTransition(() => (instead ? router.replace(href, { scroll: false }) : router.push(href, { scroll: false })))
      if (here) {
        setAsked(null)
        if (waiting?.sent) push()
        return
      }
      const sent = navigator.onLine
      setHandedOver(false)
      setAsked({ selection: next, href, sent, id: ++askings.current })
      movesAsked.current = movesNow()
      if (sent) push()
    },
    [router, centreStore, shownStore, layers, extras, viewing, askedRef, pathRef, data, world, discreet, uncover],
  )

  // A click on part of a town: where to look once its page lands (focusFor), or, for the town already open, at once.
  // The panel, on a wide screen, folded to a strip while nothing is open (see `folded`); unfolded by hand to the
  // front, until the map is clicked or something is opened and closed again.
  const [frontOpen, setFrontOpen] = useState(false)
  // Opened once, the front is being read, and the map doesn't go anywhere of its own accord.
  useEffect(() => {
    if (frontOpen) frontOpened.current = true
  }, [frontOpen])

  const select = useCallback(
    (next: MapSelection | null, focus?: Bounds) => {
      // In the war view a click on the map chooses for the sidebar and opens no page: a town's nation, or the nation itself.
      if (warRef.current) {
        const name =
          next?.kind === 'nation'
            ? (world?.nationBySlug.get(next.slug)?.name ?? null)
            : next?.kind === 'abroad'
              ? (world?.townBySlug.get(next.slug)?.nation ?? null)
              : next?.kind === 'town'
                ? homeNationOf(data.towns)
                : null
        if (name) focusWar({ kind: 'nation', name })
        return
      }
      setEditor(null)
      setFrontOpen(false)
      const settled = settle(next, data, world)
      const open = Boolean(settled && sameSelection(settled, selectionOf(pathRef.current)) && !askedRef.current)
      focusFor.current = settled && focus && !open ? { selection: settled, target: { bounds: focus } } : null
      if (focus && open) look({ bounds: focus })
      go(next)
    },
    [go, setEditor, data, world, pathRef, askedRef, look, warRef, focusWar],
  )
  useEffect(() => {
    selectRef.current = select
  }, [select])

  // Back and forward: the page the browser goes to is drawn at once too,
  // while the router fetches it. One it still holds replaces it within a
  // frame, before any placeholder shows.
  useEffect(() => {
    const onPop = () => {
      const path = window.location.pathname
      const next = selectionOf(path)
      if (path === pathRef.current || (!next && path !== MAPS_PATH)) return
      setHandedOver(false)
      setAsked({
        selection: next,
        href: `${path}${window.location.search}`,
        sent: true,
        traversed: true,
        id: ++askings.current,
      })
      movesAsked.current = movesNow()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [pathRef])

  // A page held while the browser was offline is sent for once it's back.
  useEffect(() => {
    if (!asked || asked.sent) return
    const send = () => {
      setAsked((current) => (current?.id === asked.id ? { ...current, sent: true } : current))
      startTransition(() => router.push(asked.href, { scroll: false }))
    }
    window.addEventListener('online', send)
    return () => window.removeEventListener('online', send)
  }, [asked, router])

  // A page slow in coming is said to be, with a way to ask again, rather than left shimmering for ever.
  const [stalled, setStalled] = useState<number | null>(null)
  useEffect(() => {
    if (!asked?.sent) return
    const id = asked.id
    const handle = window.setTimeout(() => setStalled(id), SLOW_MS)
    return () => window.clearTimeout(handle)
  }, [asked])
  const slow = asked?.sent === true && stalled === asked.id
  // Slow, or held offline: its placeholders stop shimmering, and the panel says why.
  const held = asked != null && (slow || !asked.sent)
  const askAgain = () => {
    if (!asked) return
    const sent = navigator.onLine
    setAsked({ ...asked, sent, id: ++askings.current })
    if (!sent) return
    // Reached by back or forward, the address is already the page's own.
    if (asked.traversed) startTransition(() => router.replace(asked.href, { scroll: false }))
    else startTransition(() => router.push(asked.href, { scroll: false }))
  }

  // A link to another of the map's pages, anywhere in the shell (a place in
  // a town's panel, the wordmark), opens it as everything else does: the
  // panel at once, the map's state kept. Like the link it was, it leaves an
  // editor open, drawing and all. A link with its own query, or one opened
  // in a new tab, goes its own way.
  const followLink = (event: React.MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const anchor = (event.target as Element).closest('a[href]')
    if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute('download')) return
    if (anchor.target && anchor.target !== '_self') return
    const url = new URL(anchor.href)
    if (url.origin !== window.location.origin || url.search || url.hash) return
    const next = selectionOf(url.pathname)
    if (!next && url.pathname !== MAPS_PATH) return
    event.preventDefault()
    go(next)
  }

  const mayEdit = useCallback((town: number | null) => mayEditIn(rights, town), [rights])
  const mayAdd = useCallback((town: TownRef) => town.settled ? mayAddHere(rights, town.id, town) : mayEditIn(rights, town.id), [rights])
  const over = useCallback<MapsActions['over']>((entry) => rightsOver(rights, entry, townOf(entry, data, world) ?? null), [rights, data, world])

  // The pages are cached for everyone: have them regenerated now, then fetch the fresh one. Photos abroad name their page.
  const refresh = useCallback((abroad?: AbroadOwner) => {
    fetch('/maps/revalidate', { method: 'POST', credentials: 'include', body: abroad ? JSON.stringify({ abroad }) : undefined })
      .catch(() => {})
      .finally(() => startTransition(() => router.refresh()))
  }, [router])
  // After a change to something on the map: every page of it for those a rank lets draw there, and for everyone else
  // only the few that show it (/maps/revalidate says which), since all of them for every player's every change would
  // be most of the site's compute.
  const refreshFor = useCallback(
    (kind: FeatureKind, item: Feature) => {
      if (mayEditIn(rights, item.town)) return refresh()
      fetch('/maps/revalidate', { method: 'POST', credentials: 'include', body: JSON.stringify({ feature: { collection: COLLECTIONS[kind], id: item.id } }) })
        .catch(() => {})
        .finally(() => startTransition(() => router.refresh()))
    },
    [rights, refresh, router],
  )

  const openEditor = useCallback(
    (next: Editor) => {
      setEditor(next)
      const phone = window.innerWidth < 1024
      // On a phone the sheet comes up over the foot of the map: what's being edited lands above it.
      if (phone) setSheet('half')
      const target = phone ? editorTarget(next) : null
      // Drawing is done on the flat map: a globe that's up, or on its way, fades away first, and the map looks once it has.
      if (globeFlag.current) leaveGlobe({ fade: true, to: target })
      else if (target) flatLook(target)
    },
    [setEditor, flatLook, leaveGlobe],
  )

  const choose = (choice: DrawChoice) => {
    // Someone who draws only where they live starts there, wherever they'd got to on the map.
    const ranked = rights.nation || rights.towns.length > 0
    const at = centreStore.get()
    const start = homes[0] ? startIn(homes[0]) : null
    if (!ranked && start && choice !== 'view' && choice !== 'views') {
      const near = at && at.zoom >= -1 && homes.some((town) => town.home && Math.hypot(town.home[0] - at.centre[0], town.home[1] - at.centre[1]) < 400)
      if (!near) look(start)
    }
    switch (choice) {
      case 'place':
        return openEditor({
          kind: 'place',
          id: null,
          draft: emptyPlace(),
          placing: true,
          tracing: false,
          vertex: null,
        })
      case 'road':
        return openEditor({
          kind: 'road',
          id: null,
          draft: emptyRoad(),
          drawing: true,
          vertex: null,
          junctions: {},
        })
      case 'event':
        return openEditor({ kind: 'event', id: null, draft: emptyEvent(), picking: false })
      case 'view':
        return openEditor({ ...viewEditor(null, layers), createdBy: rights.user?.id ?? null })
      case 'views':
        return openEditor({ kind: 'views', everyone: false })
    }
  }

  // Sent from the admin's Map block ("Draw a new view", "Edit this view"):
  // the view editor opens on arrival, on the named view once it has loaded.
  const drawOnArrival = decodeDraw(query.get('draw'))
  const drawOpened = useRef(false)
  useEffect(() => {
    if (drawOpened.current || drawOnArrival !== 'view' || !rightsKnown || !rights.views) return
    if (viewParam) {
      if (viewing?.id !== Number(viewParam)) return
      drawOpened.current = true
      // Once, on arrival, in answer to the address and the view's arrival: not a render loop.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      openEditor(viewEditor(viewing, layers))
      return
    }
    drawOpened.current = true
    choose('view')
    // Arrival only: `choose` is rebuilt each render and needs no watching.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawOnArrival, rightsKnown, rights.views, viewParam, viewing, openEditor])

  // Something just taken off the map, for as long as the note at the map's foot offers it back.
  const [removed, setRemoved] = useState<{ kind: FeatureKind; item: Feature } | null>(null)
  const forgetRemoved = useCallback(() => setRemoved(null), [])
  const remove = useCallback(
    async (kind: FeatureKind, id: number) => {
      const item = (data[COLLECTIONS[kind]] as Feature[]).find((candidate) => candidate.id === id)
      await api.remove(COLLECTIONS[kind], id)
      setEditor(null)
      go(null)
      if (!item) return refresh()
      keepChange({ kind, id, item: null, known: item.updatedAt ?? '' })
      setRemoved({ kind, item })
      refreshFor(kind, item)
    },
    [data, go, keepChange, refresh, refreshFor, setEditor],
  )
  const putBack = useCallback(async () => {
    if (!removed) return
    const { kind, item } = removed
    await api.restore(COLLECTIONS[kind], item.id)
    keepChange({ kind, id: item.id, item, known: item.updatedAt ?? '' })
    setRemoved(null)
    go({ kind, id: item.id })
    refreshFor(kind, item)
  }, [removed, go, keepChange, refreshFor])

  /** Whose place it is: asked, answered or given up, and shown at once as the server now has it. */
  const own = useCallback<MapsActions['own']>(
    async (place, act, whose) => {
      const now = await api.ownership(place.id, act, whose)
      // The place's own page is made again by the route itself; the rest say it within their quarter of an hour.
      keepChange({ kind: 'place', id: place.id, item: { ...place, ...now }, known: place.updatedAt ?? '' })
    },
    [keepChange],
  )

  const editPlace = useCallback(
    (place: MapPlace) =>
      openEditor({
        kind: 'place',
        id: place.id,
        draft: {
          name: place.name,
          category: place.category,
          description: place.description ?? '',
          hours: place.hours ?? '',
          wares: rowsOf(place.wares),
          company: place.company,
          underConstruction: place.underConstruction,
          y: place.y != null ? String(place.y) : '',
          point: place.point,
          outline: place.outline ?? [],
          areaColour: place.areaColour,
          photos: place.photos.map(savedPhoto),
        },
        placing: false,
        tracing: false,
        vertex: null,
      }),
    [openEditor],
  )
  const editWords = useCallback(
    (place: MapPlace) =>
      openEditor({ kind: 'words', id: place.id, name: place.name, description: place.description ?? '', hours: place.hours ?? '', wares: rowsOf(place.wares), company: place.company, underConstruction: place.underConstruction }),
    [openEditor],
  )
  const building = useCallback(
    async (place: MapPlace, on: boolean) => {
      const item = await api.savePlaceBuilding(place.id, on)
      keepChange({ kind: 'place', id: item.id, item, known: item.updatedAt ?? '' })
      refreshFor('place', item)
    },
    [keepChange, refreshFor],
  )
  const editRoad = useCallback(
    (road: MapRoad) =>
      openEditor({
        kind: 'road',
        id: road.id,
        draft: {
          name: road.name ?? '',
          kind: road.kind,
          line: road.line,
          shape: road.shape,
          corners: road.corners,
          lanes: road.lanes,
          built: road.built && { stretches: road.built, on: { line: road.line, course: roadPoints(road) } },
          openEnded: road.openEnded,
          widths: road.widths && { spots: road.widths, on: { line: road.line, course: roadPoints(road) } },
        },
        drawing: false,
        vertex: null,
        junctions: {},
      }),
    [openEditor],
  )
  const editEvent = useCallback(
    (event: MapEvent) =>
      openEditor({
        kind: 'event',
        id: event.id,
        draft: {
          title: event.title,
          description: event.description ?? '',
          startsAt: toLocalInput(event.startsAt),
          endsAt: toLocalInput(event.endsAt),
          host: event.host ?? '',
          place: event.place,
          point: event.place == null ? event.point : null,
          // Kept as it is unless it's changed: the map knows the article by its number, not its title.
          article: event.article == null ? null : { id: event.article, title: 'The article linked now' },
        },
        picking: false,
      }),
    [openEditor],
  )
  const setRelations = useCallback((relations: Relation[]) => {
    const at = Date.now()
    setLocal({ relations, at })
    window.setTimeout(() => setLocal((current) => (current?.at === at ? null : current)), LOCAL_RELATIONS_MS)
  }, [])
  const closeEditor = useCallback(() => setEditor(null), [setEditor])
  /** A siege's card, opened from a panel or the alert: the map comes to its banner, close enough to see the town. In the war view, the sidebar takes it. */
  const openSiege = useCallback(
    (townId: string) => {
      const siege = war.sieges.find((candidate) => candidate.townId === townId)
      if (!siege) return
      setEditor(null)
      if (warRef.current) return focusWar({ kind: 'siege', townId })
      setSiegeOpen(townId)
      look({ centre: siege.at, zoom: -1.5, minZoom: true })
    },
    [war.sieges, setEditor, look, warRef, focusWar],
  )
  // Sent from a siege alert in Discord (src/lib/siegeAlerts.ts, `?siege=<the besieged town's Towny id>`): the
  // siege's card opens on arrival, once the war has come, and once only. Kept on arrival, since the map soon
  // writes its own address; a siege over by then opens nothing, and the page beneath still shows its town.
  const siegeParam = query.get('siege')
  const siegeAsked = useRef<{ townId: string; opened: boolean } | null>(null)
  useEffect(() => {
    if (siegeParam && !siegeAsked.current) siegeAsked.current = { townId: siegeParam, opened: false }
    const asked = siegeAsked.current
    if (!asked || asked.opened || war.status === 'asking') return
    asked.opened = true
    openSiege(asked.townId)
  }, [siegeParam, war.status, openSiege])
  const showView = useCallback(
    (view: MapViewData) => {
      setEditor(null)
      setViewing(view)
      setLayers(view.layers)
      look({ centre: view.centre, span: view.span, aspect: view.aspect })
    },
    [setEditor, look],
  )

  /**
   * The world as a globe, opened: by its button, the zoom out at the flat
   * map's farthest, or the map pulled out past it (`entry` says which, and
   * whether the map curls up or the globe fades in is the globe's to
   * decide). Whatever was on the flat map stays open in the
   * panel; a siege's card, which belongs to a spot on the flat map,
   * closes, and a phone's sheet folds to its peek, so the globe has the
   * screen.
   */
  const enterGlobe = useCallback(
    (entry: GlobeEntry) => {
      if (!globeSupport || editor) return
      globeFlag.current = true
      setChosenGlobe(true)
      setSiegeOpen(null)
      if (!wide) setSheet('peek')
      if (globeHost.current) globeHost.current.enter(entry)
      else setGlobeSeen((seen) => seen ?? { entry })
    },
    [globeSupport, editor, wide],
  )
  /**
   * The flat map pulled out past its farthest zoom: the globe's code is
   * fetched, and the globe follows the pull, curling the map a little, and
   * opens once it's pulled far enough, or let go far enough; short of that
   * it springs back (./globe/Globe.tsx).
   */
  const onPull = useCallback(
    (pull: GlobePull) => {
      pullStore.set(pull)
      // Mounting the globe fetches its code; mounted already, it follows the pull itself. Pulled on, or let
      // go, once it's opening, the pull has nothing more to open.
      setGlobeSeen((seen) => seen ?? { entry: 'pull' })
      if (pull.opens && !globeFlag.current) enterGlobe('pull')
    },
    [pullStore, enterGlobe],
  )
  // Fetched as the globe is first wanted. A fetch that fails answers every ask waiting on it alike, so whichever
  // ask it was, the globe is no longer wanted; the note stays a few seconds, as the globe's own do.
  useEffect(() => {
    if (!globeSeen || GlobeHost) return
    loadGlobe().then(
      (module) => setGlobeHost(() => module.GlobeHost),
      () => {
        if (globeFlag.current && globeSeen.entry !== 'pull') {
          setGlobeUnfetched(true)
          window.setTimeout(() => setGlobeUnfetched(false), 4000)
        }
        leaveGlobe()
      },
    )
  }, [globeSeen, GlobeHost, leaveGlobe])
  const onGlobeHost = useCallback((api: HostApi) => {
    globeHost.current = api
  }, [])
  const onGlobeZoom = (delta: number) => {
    if (globeHost.current?.zoomBy(delta)) return
    // Zooming out from the flat map's farthest: the world becomes a globe (where it may; else nothing, as at any floor).
    if (delta < 0 && (centreStore.get()?.zoom ?? 0) <= FLAT_MIN_ZOOM + 0.01) return enterGlobe('curl')
    sceneApi.current?.zoomBy(delta)
  }

  const actions = useMemo<MapsActions>(
    () => ({
      data,
      rights,
      rightsStatus,
      viewer,
      mine,
      sides,
      retryRights,
      selection,
      editor,
      layers,
      now,
      select,
      look,
      edit: openEditor,
      closeEditor,
      showView,
      mayEdit,
      mayAdd,
      over,
      own,
      homes,
      grounds,
      editWords,
      building,
      editPlace,
      editRoad,
      editEvent,
      remove,
      refresh,
      undo,
      redo,
      historyStore,
      world,
      viewerSettled,
      worldStatus: worldState.status,
      arrive,
      extras,
      setExtra,
      war,
      openSiege,
      pickOnline,
      setRelations,
      liveStore,
      govsec,
    }),
    [
      world,
      viewerSettled,
      worldState.status,
      arrive,
      extras,
      setExtra,
      war,
      openSiege,
      pickOnline,
      viewer,
      mine,
      sides,
      setRelations,
      liveStore,
      govsec,
      data,
      rights,
      rightsStatus,
      retryRights,
      selection,
      editor,
      layers,
      now,
      select,
      look,
      openEditor,
      closeEditor,
      showView,
      mayEdit,
      mayAdd,
      over,
      own,
      homes,
      grounds,
      editWords,
      building,
      editPlace,
      editRoad,
      editEvent,
      remove,
      refresh,
      undo,
      redo,
      historyStore,
    ],
  )

  /** After a save: keep the visitor's copy current, then let the server confirm. */
  const saved = (kind: FeatureKind, item: Feature) => {
    keepChange({ kind, id: item.id, item, known: item.updatedAt ?? '' })
    setEditor(null)
    go({ kind, id: item.id })
    refreshFor(kind, item)
  }

  // Escape steps out of the editor, then out of the selection. ⌘Z and ⌃Z
  // undo a step of drawing, with Shift (or ⌃Y) redo; a field keeps its own.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const target = event.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      const key = event.key.toLowerCase()
      if ((event.metaKey || event.ctrlKey) && (key === 'z' || key === 'y')) {
        if (!snapshotOf(editor)) return
        event.preventDefault()
        if (key === 'y' || event.shiftKey) redo()
        else undo()
        return
      }
      if (event.key !== 'Escape') return
      // The globe first: Escape hands back to the flat map, or, asked for but not yet up (its code still on its
      // way), it isn't to come after all; only the next one goes on to the selection.
      if (globeHost.current?.escape()) return event.preventDefault()
      if (globeFlag.current) {
        event.preventDefault()
        return leaveGlobe()
      }
      if (editor) return // the editor handles its own steps
      // In the war view, a step back to the overview; the view itself is left by its button.
      if (warOn) {
        if (warFocus) focusWar(null)
        return
      }
      if (overPage) uncover?.()
      else if (viewing) setViewing(null)
      else if (selection) select(null)
      else if (frontOpen) setFrontOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editor, selection, viewing, select, undo, redo, leaveGlobe, warOn, warFocus, focusWar, frontOpen, overPage, uncover])

  const totals = useMemo(() => (world ? totalsOf(world) : null), [world])
  const ownFigures = useMemo(
    () => (viewer.kind === 'nation' && world ? (nationsByPeople(world).find((nation) => sameNation(nation.name, viewer.name)) ?? null) : null),
    [viewer, world],
  )
  const described = describe(data, world, selection)
  const canDraw = rights.nation || rights.towns.length > 0 || homes.length > 0
  const ownEvents = data.events.filter(isAzanias)
  const liveEvents = ownEvents.filter((event) => eventPhase(event, now) === 'now').length
  const upcoming = ownEvents.filter((event) => eventPhase(event, now) === 'upcoming').length
  // While a view is drawn, the map shows the view's own layers.
  const sceneLayers = editor?.kind === 'view' ? editor.draft.layers : layers

  // It lies over the page, which is kept as it was beneath it: scrolled, unfolded and all.
  const laid = overPage && govsec?.report ? govsec.chunk : null
  const content = warOn ? (
    <WarPanel
      captures={captures}
      focus={warFocus}
      follow={following}
      onFocus={focusWar}
      onFollow={setFollowing}
      onLeave={leaveWar}
      phase={viewPhase}
      siege={viewSiege}
    />
  ) : editor ? (
    <EditorPanel
      editor={editor}
      onChange={setEditor}
      onClose={closeEditor}
      onSaved={saved}
      onViewSaved={setViewing}
      sceneApi={sceneApi}
    />
  ) : (
    <>
      {laid ? <laid.Panel /> : null}
      {laid ? null : viewing ? (
        <div className="flex items-center gap-2 border-b border-saffron-400/50 bg-saffron-100/70 px-4 py-2 text-[13px] text-saffron-600">
          <Icon className="h-3.5 w-3.5 shrink-0" name="frame" />
          <span className="min-w-0 flex-1 truncate">
            Showing an article’s highlights: {viewing.title}
          </span>
          <button
            className="font-semibold underline underline-offset-2 hover:text-saffron-500"
            onClick={() => setViewing(null)}
            type="button"
          >
            Clear
          </button>
        </div>
      ) : viewProblem ? (
        <Notice className="m-3 flex items-center gap-3" tone="warning">
          <span className="min-w-0 flex-1">{viewProblem}</span>
          <TextButton
            className="shrink-0 px-2 py-1"
            onClick={() => {
              setViewProblem(null)
              setViewAttempt((attempt) => attempt + 1)
            }}
          >
            Retry
          </TextButton>
        </Notice>
      ) : null}
      {/* The page, or until it arrives its preview: busy meanwhile, still once it's slow or held. */}
      <div
        aria-busy={asked ? true : undefined}
        className="az-panel flex-1"
        data-arrived={handedOver ? '' : undefined}
        data-stalled={held ? '' : undefined}
        hidden={Boolean(laid)}
      >
        {asked && held ? (
          <div className="mx-4 mt-3 flex items-center gap-3 border border-sand-300 bg-sand-100/70 px-3 py-2 text-[14px] leading-snug text-ink-700">
            <Icon className="h-4 w-4 shrink-0 text-saffron-600" name={asked.sent ? 'clock' : 'offline'} />
            <span className="min-w-0 flex-1">
              {asked.sent
                ? 'Still on its way: the connection is slow.'
                : 'You’re offline. It opens as soon as the connection is back.'}
            </span>
            {asked.sent ? (
              <TextButton className="shrink-0 px-2.5 py-1" onClick={askAgain}>
                Try again
              </TextButton>
            ) : null}
          </div>
        ) : null}
        {asked ? <Preview selection={asked.selection} /> : children}
      </div>
    </>
  )

  // What the front is called, folded away or on its way, by whose it is (panels/Front.tsx), and a line of what's in it.
  const us = mine ? spoken(mine) : undefined
  const front = frontWords({
    viewer,
    us,
    totals,
    own: ownFigures,
    events: liveEvents ? `${liveEvents} on now` : upcoming ? `${upcoming} coming up` : null,
    azanianTowns: settlements(data.towns).length,
  })
  const drawShown = canDraw || rights.views
  const controls = (
    <>
      <LayerMenu
        extras={extras}
        layers={layers}
        liveStore={liveStore}
        appearance={appearance}
        named={named}
        onAppearance={setAppearance}
        onChange={setLayers}
        onExtra={(layer, on) => (layer === 'war' ? (on ? enterWar() : leaveWar()) : setExtra(layer, on))}
        onNamed={setNamed}
        onShowPast={setShowPast}
        showPast={showPast}
        worldStatus={worldState.status}
      />
      {/* On a wide war view the list is docked at the map's edge instead (below). */}
      {warOn && wide ? null : <PlayersButton home={mine} onPick={pickOnline} store={liveStore} towns={sideTowns} war={warOn ? { allegiance: allegianceOfName, siege: markSiege } : null} />}
      <DiplomacyButton on={extras.diplomacy} onToggle={() => setExtra('diplomacy', !extras.diplomacy)} />
      <GovSecButton govsec={govsec} />
      <WarButton on={warOn} onToggle={() => (warOn ? leaveWar() : enterWar())} />
      <Legend globe={globeSupport} />
      {/* Nothing is drawn in the war view: the sidebar is the war's. */}
      {drawShown && !warOn ? (
        <DrawMenu
          active={Boolean(editor)}
          canDraw={canDraw}
          canViews={rights.views}
          // Whose ground it is, for someone who draws only where they live.
          home={!rights.nation && !rights.towns.length ? (homes[0]?.name ?? null) : null}
          onChoose={choose}
        />
      ) : null}
    </>
  )

  // Nothing until the visitor is known, so a signed-in reader never sees
  // "Sign in" flash; when the Registry can't be reached, that is said
  // instead, with a way to ask again, since the person may well be signed in.
  const account =
    rightsStatus === 'unreachable' ? (
      <Hint text="The Registry couldn’t be reached, so who you are isn’t known yet.">
        <button
          className="inline-flex max-w-[60%] items-center gap-1.5 text-left text-[12px] leading-tight text-saffron-600 hover:text-saffron-500 focus-visible:outline-saffron-500"
          onClick={retryRights}
          type="button"
        >
          <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-saffron-500" />
          <span>
            Couldn’t reach the Registry · <span className="font-semibold underline">Retry</span>
          </span>
        </button>
      </Hint>
    ) : !rightsKnown ? null : rights.user ? (
      <Link
        className="inline-flex min-w-0 items-center gap-1.5 text-[12px] uppercase tracking-[0.16em] text-ink-700 hover:text-sea-900 focus-visible:outline-saffron-500"
        href="/account"
        title={`Your account · ${standingOf(rights, data.towns, homes)}`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" name="user" />
        <span className="truncate">{rights.user.name}</span>
      </Link>
    ) : (
      <Link
        className="text-[12px] uppercase tracking-[0.16em] text-sea-700 hover:text-sea-900"
        href="/login?next=/maps"
      >
        Sign in
      </Link>
    )

  /**
   * The sheet's own line: at a peek, what it holds; drawn up, just the pill, since the page's head is right below.
   * With the globe asked for, it says to tap the globe only once the globe covers the flat map; until then, while
   * its code comes and it opens, a tap is still the flat map's, and the line says the globe is on its way.
   */
  const peek =
    (overPage ? { kind: 'GovSec', title: overPage } : null) ??
    described ??
    (globe
      ? {
          kind: 'The world as a globe',
          title: globeCover ? 'Tap a spot to open the map there' : 'Opening the globe…',
        }
      : null)
  const handle =
    sheet !== 'peek' ? null : warOn ? (
      <WarHandle />
    ) : peek ? (
      <span className="min-w-0 flex-1">
        <span className="block font-label text-[11px] uppercase tracking-[0.2em] text-saffron-600">
          {peek.kind}
        </span>
        <span className="block truncate font-display text-lg leading-tight text-sea-950">
          {peek.title}
        </span>
      </span>
    ) : editor ? (
      <span className="min-w-0 flex-1 truncate font-semibold text-sea-900">Drawing on the map</span>
    ) : ourSieges.length ? (
      // A siege the viewer's nation is in leads the front, even folded away.
      <span className="min-w-0 flex-1">
        <span className="block font-label text-[11px] font-semibold uppercase tracking-[0.2em] text-coral-700">
          Siege{ourSieges.length > 1 ? ` · ${ourSieges.length} of ${spoken(mine ?? '')}’s` : ''}
        </span>
        <span className="block truncate font-display text-lg leading-tight text-coral-700">
          {siegeHeadline(ourSieges[0].siege, ourSieges[0].side, us)}
        </span>
      </span>
    ) : (
      <span className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className="shrink-0 font-display text-lg leading-tight text-sea-950">{front.title}</span>
        <span className="truncate text-[13px] text-ink-500">{front.line}</span>
      </span>
    )

  // Said to a screen reader as a page is opened, while the panel is busy with it.
  const askedName = asked ? (described?.title ?? (asked.selection ? 'the page' : front.title)) : null
  const announcement = !asked
    ? ''
    : !asked.sent
      ? `You’re offline: ${askedName} opens as soon as the connection is back.`
      : slow
        ? `Still loading ${askedName}: the connection is slow.`
        : `Loading ${askedName}…`

  // On a wide screen in the regular view, the panel folds to a strip while nothing is open, so the world has the
  // room; a press on the strip unfolds the front. The war view, the diplomacy layer, drawing and an article's
  // highlights keep it open: there the panel is what they're about.
  const folded =
    wide && !warOn && !editor && !selection && !asked && !viewing && !viewProblem && !extras.diplomacy && !frontOpen && !overPage
  // Another nation's front opens on its sieges: while it's open, the map needn't say them again beside it.
  const toldInFront = viewer.kind === 'nation' && !selection && !editor && (wide ? !folded : sheet !== 'peek')

  return (
    <MapsContext.Provider value={actions}>
      <div
        className="az-maps fixed inset-0 flex bg-sea-900 text-ink-900"
        data-theme={hydrated ? theme : undefined}
        data-tool={editor ? editor.kind : undefined}
        data-waits={editorWantsClicks(editor) ? '' : undefined}
        data-war={warOn ? '' : undefined}
        onClickCapture={followLink}
      >
        <p aria-live="polite" className="sr-only" role="status">
          {announcement}
        </p>
        {/* The panel, beside the map on a wide screen. */}
        {wide ? (
          <aside
            aria-label="Panel"
            className={cn(
              'az-aside relative z-30 flex shrink-0 flex-col overflow-hidden rounded-r-[1.75rem] bg-sand-50 shadow-[2px_0_12px_rgba(22,25,31,0.22)]',
              folded ? 'w-14' : 'w-[26rem]',
            )}
            data-float={warOn || folded ? undefined : ''}
          >
            {folded ? (
              // Folded: a strip down the map's left, whose front it is set along it, unfolding it.
              <Hint text={front.hint}>
                <button
                  aria-expanded={false}
                  aria-label={`Open the panel: ${front.title}`}
                  className="group flex h-full w-full flex-col items-center gap-5 pt-5 text-sea-900 hover:bg-sand-100 focus-visible:outline-saffron-500"
                  onClick={() => setFrontOpen(true)}
                  type="button"
                >
                  {viewer.kind === 'azania' ? (
                    <Crest className="h-7 w-auto shrink-0 text-sea-800 transition-colors group-hover:text-sea-600" />
                  ) : viewer.kind === 'nation' ? (
                    <Swatch className="mt-1 h-5 w-5 border-2" colour={world?.nationBySlug.get(viewer.slug)?.colour} />
                  ) : (
                    <AzeegleSymbol className="h-7 w-7 shrink-0 text-azeegle-sea" />
                  )}
                  <span className="max-h-[60vh] rotate-180 truncate font-mark text-[15px] uppercase tracking-[0.4em] [writing-mode:vertical-rl]">
                    {viewer.kind === 'visitor' ? 'The world' : us}
                  </span>
                  <Icon className="mb-6 mt-auto h-4 w-4 rotate-180 text-ink-400 group-hover:text-sea-900" name="back" />
                </button>
              </Hint>
            ) : (
              <div className="az-scroll min-h-0 flex-1 overflow-y-auto" ref={panelRef}>
                <div className="flex min-h-full flex-col">{content}</div>
              </div>
            )}
          </aside>
        ) : null}

        {/*
          The search, floating: over the panel's head while it's open (a page's header photo runs up under it,
          maps.css → .az-header-photo), over the map beside the strip while it's folded. The war sidebar has a head
          of its own, and no search: nothing a fighter needs.
        */}
        {wide && !warOn ? (
          <div className={cn('absolute top-3 z-40 w-[24.5rem]', folded ? 'left-[4.25rem]' : 'left-3')}>
            <Search azanian={viewer.kind === 'azania'} data={data} floating liveStore={liveStore} more={govsec?.more} onPick={select} onPlayer={pickOnline} world={world} />
          </div>
        ) : null}

        {/* The map: on a wide screen it runs on under the panel's rounded corners. */}
        <div className={cn('relative min-w-0 flex-1', wide && '-ml-7')}>
          {/* Under the globe, the flat map is out of the keyboard's and the screen reader's way. */}
          <div aria-hidden={globeCover || undefined} inert={globeCover || undefined}>
            {opening ? (
              <MapScene
                data={data}
                diplomacy={extras.diplomacy}
                editor={editor}
                initial={opening}
                layers={sceneLayers}
                live={live && !globeCover}
                liveStore={liveStore}
                mine={mine}
                named={named}
                people={sideTowns}
                now={now}
                onApi={onSceneApi}
                onEditor={setEditor}
                onMove={centreStore.set}
                onPointer={pointerStore.set}
                onSelect={select}
                // A click on the map itself closes the page open beside it, or folds the front unfolded by hand.
                onClear={
                  editor || warOn ? undefined : overPage ? () => uncover?.() : selection ? () => select(null) : frontOpen ? () => setFrontOpen(false) : undefined
                }
                grounds={grounds}
                homes={homes}
                rights={rights}
                selection={selection}
                showPast={showPast}
                showWorld={extras.world}
                sides={sides}
                siegeOpen={siegeOpen}
                sieges={war.sieges}
                onSiege={onSiegeMark}
                pickStore={pickStore}
                covered={covered}
                govsec={govsec?.on && govsec.status === 'ready' ? (govsec.chunk?.Layer ?? null) : null}
                onPull={globeSupport && !editor ? onPull : undefined}
                capitals={war.capitals}
                radius={war.radius}
                showReach={extras.diplomacy || warOn}
                viewing={viewing}
                war={warScene}
                world={world}
              />
            ) : null}
          </div>
          {globeSeen && GlobeHost ? (
            <GlobeHost
              {...globeSeen}
              flat={sceneApi}
              leave={leaveGlobe}
              liveStore={liveStore}
              look={flatLook}
              onApi={onGlobeHost}
              onCover={setGlobeCover}
              onPointer={pointerStore.set}
              onSettle={globeStore.set}
              onGesture={countGlobeMove}
              pull={pullStore}
              wanted={globe}
              sheet={sheet}
              wide={wide}
            />
          ) : null}

          {/* Phone: the name and the search float over the map. */}
          {!wide ? (
            <div className="absolute left-3 right-3 top-3 z-20 flex items-center gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2 border border-sand-300 bg-sand-50 py-1 pl-2.5 pr-1 shadow-[0_1px_2px_rgba(22,25,31,0.08)]">
                <Wordmark />
                <Search azanian={viewer.kind === 'azania'} className="min-w-0 flex-1" data={data} liveStore={liveStore} more={govsec?.more} onPick={select} onPlayer={pickOnline} world={world} />
              </div>
            </div>
          ) : null}

          {/*
            The map's own notes, top left, clear of the controls: a siege the viewer's nation is in, which
            nobody should miss (the war sidebar says it instead while the view is on), and the
            diplomacy layer's key.
          */}
          {(ourSieges.length && !warOn && !toldInFront) || extras.diplomacy || govsec?.on ? (
            <div
              className={cn(
                'pointer-events-none az-map-notes absolute z-10 flex flex-col items-start gap-2',
                // Clear of the controls: beside their column on a wide map; on a phone, where their row takes the
                // width under the search, beneath that row and beside the zoom's column.
                wide
                  ? cn('left-10 max-w-[calc(100%-18rem)]', folded ? 'top-[4.5rem]' : 'top-3')
                  : 'left-3 top-[7.25rem] max-w-[calc(100%-4.75rem)]',
              )}
            >
              {(warOn || toldInFront ? [] : ourSieges.slice(0, wide ? 2 : 1)).map(({ siege, side }) => (
                <div
                  className="az-siege-alert pointer-events-auto flex w-[22rem] max-w-full items-center gap-2.5 border border-l-4 border-coral-600/50 border-l-coral-600 bg-sand-50/95 py-2 pl-2.5 pr-2 shadow-[0_2px_8px_rgba(22,25,31,0.18)]"
                  key={siege.townId}
                  role="status"
                >
                  <SiegeBadge className="h-7 w-7" side={side} siege={siege} />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-display text-[15px] font-semibold leading-tight text-coral-700">
                      {siegeHeadline(siege, side, us)}
                    </p>
                    <p className="truncate text-[13px] text-ink-500">
                      {siegeTitle(siege)}
                      {siege.progress ? ` · ${siege.progress.done} of ${siege.progress.of} fought` : ''}
                      {siege.battle ? ' · a battle on' : ''}
                    </p>
                  </div>
                  <TextButton className="shrink-0 px-2.5 py-1" onClick={() => openSiege(siege.townId)}>
                    Show
                  </TextButton>
                </div>
              ))}
              {!warOn && !toldInFront && ourSieges.length > (wide ? 2 : 1) ? (
                <p className="pointer-events-auto border border-sand-300 bg-sand-50/95 px-2.5 py-1 text-[13px] text-coral-700">
                  and {ourSieges.length - (wide ? 2 : 1)} more of {us}’s sieges: see the front
                </p>
              ) : null}
              <GovSecKey compact={!wide} onRoom={() => setSheet('peek')} room={sheet === 'peek'} />
              {extras.diplomacy ? (
                <DiplomacyKey
                  className="pointer-events-auto"
                  // Beside GovSec's key there isn't the height for both of them whole.
                  compact={!wide || Boolean(govsec?.on)}
                  onHide={() => setExtra('diplomacy', false)}
                  relations={data.relations}
                />
              ) : null}
            </div>
          ) : null}

          {(() => {
            // Kept on the page, empty, from the first, so a note put in it is read out as it comes.
            const notes = (
              <div data-globe-notes="" role="status">
                {globeUnfetched ? (
                  <Notice live={false}>The globe couldn’t be loaded; reloading the page should bring it.</Notice>
                ) : null}
              </div>
            )
            const zoom = (
              <ZoomButtons
                globe={
                  globeSupport
                    ? {
                        on: globe,
                        disabled: Boolean(editor),
                        onToggle: () => (globe ? leaveGlobe() : enterGlobe('curl')),
                        onWarm: warmGlobe,
                      }
                    : null
                }
                onZoom={onGlobeZoom}
              />
            )
            if (!wide)
              return (
                // On a phone, the controls in a row under the search, the zoom beneath; the box lets presses
                // through to the map (it spans the map's top corner, where a road's lane may lie under a finger).
                // The box itself takes no layer: the row has its own, which rises over the search and the sheet while
                // one of its panels is open. Seven buttons close up on the narrowest phone; large text wraps them.
                <div className="pointer-events-none absolute left-3 right-3 top-16 flex flex-col items-end gap-2 [&>*]:pointer-events-auto [&>*]:relative [&>*]:z-10">
                  {notes}
                  <div
                    className="flex flex-wrap items-start justify-end gap-2 has-[[aria-expanded=true]]:z-40 max-[22rem]:has-[>:nth-child(7)]:gap-x-0.5"
                    ref={controlsRef}
                  >
                    {controls}
                  </div>
                  {zoom}
                </div>
              )
            return (
              <>
                {/*
                  Top right, as a guide's map has it: the map's name, and who is signed in (their account a press
                  away), on a veil of the panel's paper; under them the globe's notes, and in the war view the
                  players docked.
                */}
                <div className="pointer-events-none absolute right-3 top-3 z-10 flex flex-col items-end gap-2 [&>*]:pointer-events-auto">
                  <div className="flex max-w-[26rem] items-center gap-3 rounded-full border border-sand-300/60 bg-sand-50/70 py-1.5 pl-3 pr-4 shadow-[0_1px_4px_rgba(22,25,31,0.12)] backdrop-blur-sm">
                    <Wordmark />
                    {account ? (
                      <>
                        <span aria-hidden="true" className="h-4 w-px shrink-0 bg-sand-300" />
                        {account}
                      </>
                    ) : null}
                  </div>
                  {notes}
                  {warOn ? (
                    <PlayersDock
                      className="pointer-events-auto"
                      home={mine}
                      onOpen={setDockOpen}
                      onPick={pickOnline}
                      open={dockOpen}
                      store={liveStore}
                      towns={sideTowns}
                      war={{ allegiance: allegianceOfName, siege: markSiege, watch: warFocus }}
                    />
                  ) : null}
                </div>
                {/* Bottom right: the controls in a column over the zoom, their menus opening to the left. */}
                <PopoverSide.Provider value="left">
                  <div className="pointer-events-none absolute bottom-3 right-3 z-10 flex flex-col items-end gap-2 [&>*]:pointer-events-auto">
                    <div className="flex flex-col items-end gap-2">{controls}</div>
                    {zoom}
                  </div>
                </PopoverSide.Provider>
              </>
            )
          })()}

          {/*
            The foot of the map, measured against the map's own width (a container, since the
            panel takes its share of the window): the What's-on strip at the right, taking under
            half of a wide map's width and all of a narrower one's, its rows scrolling within it.
            A spot's coordinates and the way there are asked for with a right click now
            (layers/SpotMenu.tsx), and who's online is the players button's list.
          */}
          <div
            className={cn(
              'pointer-events-none absolute bottom-3 z-10 flex flex-col items-start gap-2 @container',
              // On a wide map, clear of the panel's corner and of the controls' column at the right.
              wide ? 'left-10 right-[4.5rem]' : 'left-3 right-3',
            )}
            data-globe-foot=""
          >
            <StatusNote className="pointer-events-auto max-w-md" status={status} />
            {wide ? (
              <div className="flex w-full justify-end">
                {/* What's on steps aside for the war view: nothing a fighter needs on the map's foot. */}
                {!warOn ? (
                  <WhatsOnStrip
                    // Azania's calendar: open for an Azanian, a line on anybody else's map.
                    key={viewer.kind === 'azania' ? 'home' : 'away'}
                    home={viewer.kind === 'azania'}
                    className="pointer-events-auto w-full max-w-2xl @4xl:w-[45%] @4xl:shrink-0"
                    data={data}
                    now={now}
                    onOpen={(event) => select({ kind: 'event', id: event.id })}
                    selected={selection?.kind === 'event' ? selection.id : null}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <RemovedNote item={removed} key={removed ? `${removed.kind}:${removed.item.id}` : 'none'} onClose={forgetRemoved} onUndo={putBack} />

        {/* Phone: the panel as a sheet. */}
        {!wide ? (
          <Sheet
            className={warOn ? 'az-war' : undefined}
            handle={handle}
            onState={setSheet}
            page={warOn ? `war:${warFocus ? `${warFocus.kind}:${'townId' in warFocus ? warFocus.townId : warFocus.name}` : ''}` : overPage ? `over:${overPage}` : `${page}${tool && `#${tool}`}`}
            state={sheet}
          >
            {/* One line over the page: the account (a tap on the map closes what's open). The war sidebar has its own head. */}
            {!warOn ? (
              <div className="flex items-center justify-end gap-3 border-b border-sand-300 px-4 py-1.5">{account}</div>
            ) : null}
            <div className="flex min-h-full flex-col">{content}</div>
          </Sheet>
        ) : null}
      </div>
    </MapsContext.Provider>
  )
}

/** Where to look when an editor opens on something already drawn: a road's course, a pin. */
function editorTarget(editor: Editor): LookTarget | null {
  switch (editor.kind) {
    case 'road': {
      const bounds = editor.draft.line.length >= 2 ? pad(boundsOf(roadPoints(editor.draft))) : null
      return bounds ? { bounds } : null
    }
    case 'place':
      return editor.draft.point ? { centre: editor.draft.point, zoom: 1, minZoom: true } : null
    case 'event':
      return editor.draft.point ? { centre: editor.draft.point, zoom: 1, minZoom: true } : null
    default:
      return null
  }
}

/** Where the map opens for something to look at: its bounds filled, or its spot at its zoom. */
function initialOf(target: LookTarget): SceneProps['initial'] | null {
  if ('bounds' in target) return { bounds: target.bounds, padding: 64 }
  if ('centre' in target && 'zoom' in target && target.zoom != null)
    return { centre: target.centre, zoom: target.zoom }
  return null
}

/**
 * Where a selection's page really is, when the browser can tell: a town
 * named abroad that is Azania's own has a page of its own, and the
 * server's old spawn town is the map's front. The
 * server would send the reader on from the other, after a round trip and a
 * blank panel between.
 */
function settle(selection: MapSelection | null, data: MapData, world: Abroad | null): MapSelection | null {
  if (selection?.kind === 'abroad' && isOldSpawnTown(selection.slug)) return null
  if (selection?.kind === 'abroad' && world && !world.townBySlug.has(selection.slug)) {
    const page = abroadTownPage(world, selection.slug, null)
    const own = page?.kind === 'own' ? data.towns.find((town) => town.townyId === page.townyId) : null
    if (own) return { kind: 'town', slug: own.slug }
  }
  return selection
}

/** The whole of the world, once over. */
const WORLD_BOUNDS: Bounds = { minX: WORLD_WEST, maxX: WORLD_EAST, minZ: WORLD_NORTH, maxZ: WORLD_SOUTH }

/** The world as the map opens on it: all of it on a wide screen; on a phone, held upright, as much as still reads. */
const worldView = (wide: boolean): SceneProps['initial'] =>
  wide ? { bounds: WORLD_BOUNDS, padding: 0 } : { centre: [0, -3000], zoom: -6.6 }

/** Where a viewer's map is at home: Azania's heartland, their nation's, nowhere in particular for a visitor. */
const homeOf = (viewer: Viewer, data: MapData): Bounds | null =>
  viewer.kind === 'azania' ? heartland(data.towns) : viewer.kind === 'nation' ? viewer.fit : null

/** Whether what's open is Azania's own page. */
const isHomeNation = (data: MapData, selection: MapSelection | null): boolean => {
  const home = homeNationOf(data.towns)
  return selection?.kind === 'nation' && home !== null && worldSlug(home) === selection.slug
}

const sameHome = (a: Viewer, b: Viewer): boolean => a.kind === b.kind && (a.kind !== 'nation' || a.slug === (b as typeof a).slug)

/** The front by name, for the strip, the sheet's line and the screen reader: whose it is, what's in it, and a few figures. */
function frontWords({
  viewer,
  us,
  totals,
  own,
  events,
  azanianTowns,
}: {
  viewer: Viewer
  us: string | undefined
  totals: ReturnType<typeof totalsOf> | null
  own: { towns: number; residents: number } | null
  events: string | null
  azanianTowns: number
}): { title: string; line: string; hint: string } {
  if (viewer.kind === 'azania') {
    return { title: `${us} at a glance`, line: `${azanianTowns} towns${events ? ` · ${events}` : ''}`, hint: `${us} at a glance: its towns, people and holdings.` }
  }
  if (viewer.kind === 'nation') {
    return {
      title: `${us} at a glance`,
      line: own ? `${own.towns} town${own.towns === 1 ? '' : 's'} · ${own.residents} people` : '',
      hint: `${us} at a glance: its sieges, who’s on, its allies and towns.`,
    }
  }
  return {
    title: 'The world at a glance',
    line: totals ? `${totals.nations} nations · ${totals.towns} towns` : '',
    hint: 'The world at a glance: who’s on, the sieges and the largest nations.',
  }
}

/** Where to look for a selection: a town's main claim, a road's course, a point up close, a nation's heartland. */
function lookFor(data: MapData, world: Abroad | null, selection: MapSelection): LookTarget | null {
  switch (selection.kind) {
    case 'abroad': {
      const town = world?.townBySlug.get(selection.slug)
      return town ? abroadTownTarget(town) : null
    }
    case 'nation': {
      const home = homeNationOf(data.towns)
      const nation = world?.nationBySlug.get(selection.slug)
      // Azania is its heartland, known before the world has come.
      const bounds = home && worldSlug(home) === selection.slug ? heartland(data.towns) : nation ? nationFit(nation) : null
      return bounds ? { bounds } : null
    }
    case 'town': {
      const town = data.towns.find((candidate) => candidate.slug === selection.slug)
      const bounds = town ? townFit(town) : null
      return bounds ? { bounds } : town?.home ? { centre: town.home, zoom: 0 } : null
    }
    case 'place': {
      const place = data.places.find((candidate) => candidate.id === selection.id)
      return place ? { centre: place.point, zoom: 1, minZoom: true } : null
    }
    case 'road': {
      const road = data.roads.find((candidate) => candidate.id === selection.id)
      const bounds = road ? pad(boundsOf(roadPoints(road))) : null
      return bounds ? { bounds } : null
    }
    case 'event': {
      const event = data.events.find((candidate) => candidate.id === selection.id)
      return event ? { centre: event.point, zoom: 1, minZoom: true } : null
    }
    case 'world':
      // The world in numbers: the map pulls out to the whole of it.
      return { bounds: WORLD_BOUNDS }
  }
}

/** A road is a line; give its bounds some body so a straight one isn't zoomed to a sliver. */
function pad(bounds: Bounds | null): Bounds | null {
  if (!bounds) return null
  const margin = Math.max(48, (bounds.maxX - bounds.minX + bounds.maxZ - bounds.minZ) * 0.1)
  return {
    minX: bounds.minX - margin,
    maxX: bounds.maxX + margin,
    minZ: bounds.minZ - margin,
    maxZ: bounds.maxZ + margin,
  }
}
