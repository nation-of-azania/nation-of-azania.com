'use client'

import Link from 'next/link'
import { useId, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { mayDescribe } from '@/maps/cartography'
import type { Added, MapPlace, MapTown } from '@/maps/data'
import { isMayorOf, refOfOurs, startIn, townOf, type TownRef } from '@/maps/homes'
import { isOneOf, livesIn, ownerStanding } from '@/maps/standing'
import { placeHref } from '@/maps/url'

import { messageOf } from '../api'
import { useMaps } from '../context'
import { emptyEvent, emptyPlace, emptyRoad } from '../state'
import { EYEBROW, FIELD, Notice, TextButton } from '../ui/chrome'
import { Head } from '../ui/Head'
import { HintMark } from '../ui/Hint'
import { Icon } from '../ui/icons'
import { PlayerName } from '../ui/PlayerName'
import { AboutActions, EventsList } from './islands'
import { PanelSection, PlaceRow } from './shared'

/**
 * Whose is what, in the panels: the town something is in, in any nation,
 * who added it, whose place it is, and what a town's own people may do
 * there (src/maps/standing.ts). All of it is worked out in the browser from
 * the nation's data and the world's reading, since the pages are cached for
 * everyone alike and may be from before the reader's own last change.
 */

const LINK = 'text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900'
/** A press for a thumb on a phone, a little lower beside a mouse. */
const PRESS = 'min-h-11 lg:min-h-10'

/** The town something is in, linked to its page; `none` for something in no town. */
export function TownOf({ entry, none, className }: { entry: Pick<Added, 'townKey'> & { town: number | null }; none: ReactNode; className?: string }) {
  const { data, world, worldStatus } = useMaps()
  const town = townOf(entry, data, world)
  if (town)
    return (
      <Link className={cn(LINK, className)} href={town.href}>
        {town.name}
      </Link>
    )
  if (town === undefined) return <span className="text-ink-400">{worldStatus === 'down' ? 'Not known just now' : '…'}</span>
  return entry.townKey === null ? none : 'A town no longer on the map'
}

/** Who put it on the map, by their name in the game: a quiet line at the foot of its page. Nothing while nobody is known. */
export function AddedBy({ entry, className }: { entry: Pick<Added, 'addedBy'>; className?: string }) {
  if (!entry.addedBy) return null
  return (
    <p className={cn('flex items-center gap-1.5 text-[13px] text-ink-500', className)}>
      Added by <Head name={entry.addedBy} px={16} /> <PlayerName className="min-w-0" name={entry.addedBy} />
    </p>
  )
}

/**
 * Something asked of the server from a button: whether it's on its way, and
 * its refusal, in the server's own words.
 */
function useAsking() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ask = (work: () => Promise<void>, then?: () => void) => {
    setBusy(true)
    setError(null)
    work()
      .then(then)
      .catch((caught: unknown) => setError(messageOf(caught)))
      .finally(() => setBusy(false))
  }
  const refusal = error ? (
    // Said under the buttons, which on a phone may be the sheet's last line.
    <div ref={intoView}>
      <Notice className="mt-2" tone="warning">
        {error}
      </Notice>
    </div>
  ) : null
  return { busy, ask, refusal }
}

/** Scrolls something just opened into the panel, no further than it takes. */
const intoView = (node: HTMLElement | null) => node?.scrollIntoView({ block: 'nearest' })

const OWNER_HINT =
  'Whose place it is, as the town’s mayor says. The owner writes its name, description and opening times here. It’s a note on this map and changes nothing in the game.'

/**
 * Whose place it is. Everyone sees the owner; someone who lives in the town
 * can say it's theirs, and take that back; the mayor answers, or names a
 * resident outright.
 */
export function Ownership({ place }: { place: MapPlace }) {
  const { data, world, rights, mayEdit, over, own } = useMaps()
  const { busy, ask, refusal } = useAsking()
  const [naming, setNaming] = useState(false)
  const town = townOf(place, data, world)
  const names = rights.actsAs
  const { owner, ownerAsked } = place
  const standing = ownerStanding(owner, town)
  const mine = isOneOf(owner, names)
  const asked = isOneOf(ownerAsked, names)
  const answers = Boolean(town && (isMayorOf(rights, town) || mayEdit(town.id)))
  // Someone else's ask stands while they live there; the mayor's answer comes first.
  const taken = Boolean(ownerAsked && !asked && town && livesIn([ownerAsked], town))
  const offers = Boolean(town?.settled && !answers && !mine && !asked && !taken && standing !== 'owner' && livesIn(names, town))
  if (!owner && !asked && !answers && !offers) return null

  return (
    <section aria-label="Whose place it is" className="mt-4 border-y border-sand-300 px-4 py-3">
      {owner ? (
        <div className="flex items-center gap-3">
          <Head className={standing === 'former' ? 'opacity-60 grayscale' : undefined} name={owner} px={32} />
          <div className="min-w-0 flex-1">
            <p className="font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">
              {standing === 'former' ? 'Formerly' : 'Owner'}
              <HintMark label="About the owner" text={OWNER_HINT} />
            </p>
            <p className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold text-ink-900">
              {standing === 'former' ? <span className="min-w-0 break-words">{owner}’s</span> : <PlayerName className="min-w-0" name={owner} />}
              {mine && standing !== 'former' ? <span className="font-normal text-ink-500">you</span> : null}
            </p>
          </div>
          {mine ? (
            <TextButton className={PRESS} disabled={busy} onClick={() => ask(() => own(place, 'release'))}>
              Not mine now
            </TextButton>
          ) : null}
        </div>
      ) : null}

      {asked ? (
        <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2', owner && 'mt-3')}>
          <p className="min-w-0 flex-1 basis-48 text-[14px] leading-snug text-ink-700">
            You’ve said this place is yours. {town?.ruler ? <strong className="font-semibold">{town.ruler}</strong> : 'The mayor'} still has to say yes.
          </p>
          <TextButton className={PRESS} disabled={busy} onClick={() => ask(() => own(place, 'withdraw'))}>
            Never mind
          </TextButton>
        </div>
      ) : null}

      {offers && town ? (
        <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2', owner && 'mt-3')}>
          <p className="min-w-0 flex-1 basis-48 text-[14px] leading-snug text-ink-500">
            Is it yours? Once {town.ruler ?? 'the mayor'} says yes,{' '}
            {over(place).change === 'all' ? 'your name goes here as its owner.' : 'you can write its name, description and opening times.'}
          </p>
          <TextButton className={PRESS} disabled={busy} onClick={() => ask(() => own(place, 'ask'))}>
            {busy ? 'Asking…' : 'This is mine'}
          </TextButton>
        </div>
      ) : null}

      {answers && town ? (
        <>
          {ownerAsked ? <Ask className={owner ? 'mt-3' : undefined} place={place} town={town} /> : null}
          {naming ? (
            <NameOwner
              className={owner || ownerAsked ? 'mt-3' : undefined}
              onClose={() => setNaming(false)}
              onName={(player) => ask(() => own(place, 'grant', player), () => setNaming(false))}
              town={town}
            />
          ) : (
            <div className={cn('flex flex-wrap items-center gap-2', (owner || ownerAsked) && 'mt-3')}>
              {owner || ownerAsked ? null : <p className="min-w-0 flex-1 basis-40 text-[14px] text-ink-500">Nobody’s place yet.</p>}
              <TextButton className={PRESS} disabled={busy} onClick={() => setNaming(true)}>
                <Icon className="h-3.5 w-3.5" name="user" /> {owner ? 'Change the owner' : 'Name its owner'}
              </TextButton>
              {owner && !mine ? (
                <TextButton className={PRESS} disabled={busy} onClick={() => ask(() => own(place, 'clear'))}>
                  Nobody’s now
                </TextButton>
              ) : null}
            </div>
          )}
        </>
      ) : null}
      {refusal}
    </section>
  )
}

/** Someone's word that a place is theirs, for the mayor to answer: yes, or no. */
function Ask({ place, town, link = false, className }: { place: MapPlace; town: TownRef; /** On the town's page: the place by name, and the way to it. */ link?: boolean; className?: string }) {
  const { own } = useMaps()
  const { busy, ask, refusal } = useAsking()
  const player = place.ownerAsked
  if (!player) return null
  const lives = livesIn([player], town)
  return (
    <div className={className}>
      <div className="flex items-start gap-3">
        <Head className="mt-0.5" name={player} px={28} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-snug text-ink-900">
            <strong className="break-words font-semibold">{player}</strong>{' '}
            {lives ? 'says' : 'has moved away, but had said'}{' '}
            {link ? (
              <Link className={cn(LINK, 'font-semibold')} href={placeHref(place.id)}>
                {place.name}
              </Link>
            ) : (
              'this place'
            )}{' '}
            {lives ? 'is theirs.' : 'was theirs.'}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {lives ? (
              <TextButton aria-label={`Yes, ${place.name} is ${player}’s`} className={PRESS} disabled={busy} onClick={() => ask(() => own(place, 'grant', player))} tone="primary">
                <Icon className="h-3.5 w-3.5" name="check" /> Yes, it is
              </TextButton>
            ) : null}
            <TextButton aria-label={lives ? `No, ${place.name} isn’t ${player}’s` : undefined} className={PRESS} disabled={busy} onClick={() => ask(() => own(place, 'decline'))}>
              {lives ? 'No, it isn’t' : 'Clear it'}
            </TextButton>
          </div>
        </div>
      </div>
      {refusal}
    </div>
  )
}

/** How many residents are offered before the mayor has typed: a screenful; the rest are found by name. */
const OFFERED = 30

/** The town's residents, to name one as a place's owner: found by name, chosen with a press. */
function NameOwner({ town, onName, onClose, className }: { town: TownRef; onName: (player: string) => void; onClose: () => void; className?: string }) {
  const [query, setQuery] = useState('')
  const id = useId()
  const everyone = [...new Set([...(town.ruler ? [town.ruler] : []), ...town.people])]
  const found = everyone.filter((name) => name.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <div className={className} ref={intoView}>
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1" htmlFor={id}>
          <span className="text-[14px] font-semibold text-ink-900">Whose is it?</span>
          <input
            // Opened by a press that asked for it: the keyboard goes where the answer is typed.
            autoFocus
            className={cn(FIELD, 'mt-1')}
            id={id}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                onClose()
              } else if (event.key === 'Enter' && found.length === 1) onName(found[0])
            }}
            placeholder={`Find someone in ${town.name}`}
            value={query}
          />
        </label>
        <TextButton className="h-[2.625rem]" onClick={onClose}>
          Cancel
        </TextButton>
      </div>
      <ul className="mt-2 max-h-60 divide-y divide-sand-300/70 overflow-y-auto border border-sand-300">
        {found.slice(0, OFFERED).map((name) => (
          <li key={name}>
            <button
              className="flex min-h-11 w-full items-center gap-2.5 px-3 text-left text-[15px] hover:bg-sand-100 focus-visible:outline-saffron-500"
              onClick={() => onName(name)}
              type="button"
            >
              <Head name={name} px={24} />
              <PlayerName className="min-w-0 flex-1" name={name} />
              {name === town.ruler ? <span className={EYEBROW}>Mayor</span> : null}
            </button>
          </li>
        ))}
        {found.length === 0 ? <li className="px-3 py-2.5 text-[14px] text-ink-500">Nobody in town has a name like that.</li> : null}
        {found.length > OFFERED ? <li className="px-3 py-2.5 text-[13px] text-ink-500">and {found.length - OFFERED} more: type a name.</li> : null}
      </ul>
    </div>
  )
}

/** A town by what a page has of it: Azania's by its own id and Towny's, another by Towny's. */
export type TownKeys = { id: number | null; key: string | null }

const isIn = (entry: Pick<Added, 'townKey'> & { town: number | null }, town: TownKeys): boolean =>
  (town.id !== null && entry.town === town.id) || (town.key !== null && entry.townKey === town.key)

/** The town of a page as the browser has it; undefined until the world has come, for one abroad. */
const useTown = ({ id, key }: TownKeys): TownRef | null | undefined => {
  const { data, world } = useMaps()
  return townOf({ town: id, townKey: key }, data, world)
}

/** The places in a town whose residents say they're theirs, for its mayor to answer: at the head of the town's page. */
export function WaitingAsks({ town: keys }: { town: TownKeys }) {
  const { data, rights, mayEdit } = useMaps()
  const town = useTown(keys)
  if (!town || !(isMayorOf(rights, town) || mayEdit(town.id))) return null
  const asks = data.places.filter((place) => place.ownerAsked && isIn(place, keys))
  if (asks.length === 0) return null
  return (
    <section className="mx-4 mt-4 border border-l-4 border-saffron-500/50 border-l-saffron-500 bg-saffron-100/40 px-3 py-3">
      <h2 className="font-display text-lg leading-tight text-sea-950">
        {asks.length === 1 ? 'One place is waiting for you' : `${asks.length} places are waiting for you`}
        <HintMark label="About these places" text={OWNER_HINT} />
      </h2>
      <ul className="divide-y divide-saffron-500/25">
        {asks.map((place) => (
          <li className="py-3 last:pb-0" key={place.id}>
            <Ask link place={place} town={town} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The places drawn in a town and what's on there, with the way to add to
 * them for those who may. Where a town abroad has neither, nobody who
 * couldn't add any is told so.
 */
export function PlacesHere({ town: keys, whenEmpty = false }: { town: TownKeys; /** Offer the first here, for those who may; Azania's towns say it at the foot of their page (EmptyNote). */ whenEmpty?: boolean }) {
  const { data, mayAdd } = useMaps()
  const town = useTown(keys)
  const places = data.places.filter((place) => isIn(place, keys)).sort((a, b) => a.name.localeCompare(b.name))
  const events = data.events.filter((event) => isIn(event, keys))
  const adds = Boolean(town && mayAdd(town))
  return (
    <>
      {places.length || (whenEmpty && adds) ? (
        <PanelSection flush title={places.length ? `Places here · ${places.length}` : 'Places here'}>
          {places.length ? (
            <ul className="divide-y divide-sand-300/70">
              {places.map((place) => (
                <li key={place.id}>
                  <PlaceRow place={place} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 text-[15px] leading-relaxed text-ink-500">Nothing on the map yet. The first place could be yours.</p>
          )}
          {adds && town ? <AddHere className="mt-2 px-4" town={town} /> : null}
        </PanelSection>
      ) : null}
      {events.length ? (
        <PanelSection flush title="Events">
          <EventsList emptyNote="Nothing on just now." ids={events.map((event) => event.id)} />
        </PanelSection>
      ) : null}
    </>
  )
}

/** Add something here: for those who may, in any town (../context.ts → mayAdd). */
export function AddHere({ town, className }: { town: TownRef; className?: string }) {
  const { mayAdd, edit, look } = useMaps()
  if (!mayAdd(town)) return null
  const start = () => {
    const at = startIn(town)
    if (at) look(at)
  }
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      <TextButton
        className={PRESS}
        onClick={() => {
          start()
          edit({ kind: 'place', id: null, draft: emptyPlace(), placing: true, tracing: false, vertex: null })
        }}
      >
        <Icon className="h-3.5 w-3.5" name="pin" /> Add a place
      </TextButton>
      <TextButton
        aria-label="Draw a road"
        className={PRESS}
        onClick={() => {
          start()
          edit({ kind: 'road', id: null, draft: emptyRoad(), drawing: true, vertex: null, junctions: {} })
        }}
      >
        <Icon className="h-3.5 w-3.5" name="road" /> A road
      </TextButton>
      <TextButton
        aria-label="Add an event"
        className={PRESS}
        onClick={() => edit({ kind: 'event', id: null, draft: { ...emptyEvent(), point: town.home }, picking: false })}
      >
        <Icon className="h-3.5 w-3.5" name="flag" /> An event
      </TextButton>
    </div>
  )
}

/**
 * What a town's page has nothing of yet, in one quiet line instead of a
 * sentence under each empty section: "no description, no places drawn,
 * nothing on, nothing in the papers". For those who may write and draw in
 * the town, the ways in sit beside it, since the empty sections that held
 * them aren't drawn.
 */
export function EmptyNote({ town, missing: lacking, about }: { town: MapTown; missing: ('about' | 'papers')[]; about: string | null }) {
  const { data, world, mayAdd, rights } = useMaps()
  // The places and the events as this browser has them, the reader's own just now included.
  const missing = [
    ...lacking.filter((what) => what === 'about'),
    ...(data.places.some((place) => place.town === town.id) ? [] : (['places'] as const)),
    ...(data.events.some((event) => event.town === town.id) ? [] : (['events'] as const)),
    ...lacking.filter((what) => what === 'papers'),
  ]
  if (!missing.length) return null
  const words: Record<(typeof missing)[number], string> = {
    about: 'no description',
    places: 'no places drawn',
    events: 'nothing on',
    papers: 'nothing in the papers',
  }
  const said = missing.map((what) => words[what])
  const line = said.length === 1 ? said[0] : `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}`
  const describes = missing.includes('about') && mayDescribe(rights.staff, rights.mayorOf, town.id)
  const ref = refOfOurs(town, world)
  // With places already listed, the ways to add another are with them (PlacesHere).
  const adds = missing.includes('places') && mayAdd(ref)
  return (
    <section className="mt-5 border-t border-sand-300 px-4 pt-3">
      <p className="az-arrive text-[14px] italic leading-relaxed text-ink-500">
        Nothing here yet: {line}.
      </p>
      {describes || adds ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {describes ? <AboutActions about={about} town={town} /> : null}
          {adds ? <AddHere town={ref} /> : null}
        </div>
      ) : null}
    </section>
  )
}

/**
 * The reader's own town, on the map's front: the way to it, and to putting
 * something in it. Nothing for a visitor or someone who lives in no town;
 * a player whose account names nobody is told where that's put right.
 */
export function YourTown() {
  const { data, homes, rights, rightsStatus } = useMaps()
  if (rightsStatus !== 'known' || !rights.user) return null
  if (rights.playsAs.length === 0 && !rights.staff && rights.towns.length === 0 && !rights.nation)
    return (
      <p className="mx-4 mt-4 border border-sand-300 bg-sand-100/60 px-3 py-2.5 text-[14px] leading-snug text-ink-700">
        To add to your own town, your account needs your name in the game.{' '}
        <Link className={cn(LINK, 'font-semibold')} href="/account">
          See your account
        </Link>
      </p>
    )
  return homes.map((town) => {
    const rules = isMayorOf(rights, town)
    const waiting = rules ? data.places.filter((place) => place.ownerAsked && isIn(place, town)).length : 0
    return (
      <section aria-label={town.name} className="mx-4 mt-4 border border-sand-300 bg-sand-100/60 px-3 py-3" key={town.href}>
        <p className={EYEBROW}>{rules ? 'You’re the mayor of' : 'You live in'}</p>
        <Link className="font-display text-xl leading-tight text-sea-900 hover:text-sea-700" href={town.href}>
          {town.name}
        </Link>
        {waiting ? (
          <p className="mt-1 text-[14px]">
            <Link className={cn(LINK, 'font-semibold')} href={town.href}>
              {waiting === 1 ? 'One place is waiting for your answer' : `${waiting} places are waiting for your answer`}
            </Link>
          </p>
        ) : null}
        <AddHere className="mt-2.5" town={town} />
      </section>
    )
  })
}
