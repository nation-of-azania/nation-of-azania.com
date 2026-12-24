'use client'

import Link from 'next/link'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { OWN } from '@/business/azeegle'
import { companyHref, TRADES } from '@/business/rules'
import { Shopfront, SignMark } from '@/components/business/Shopfront'
import type { Added, MapCompany, MapPlace, MapTown, Whose } from '@/maps/data'
import { isMayorOf, refOfOurs, startIn, townOf, type TownRef } from '@/maps/homes'
import { findCompanies, findOwners, knownPlayers, playerNamed, type Player } from '@/maps/owners'
import { sellsWares } from '@/maps/registry'
import { isOneOf, livesIn, ownerStanding } from '@/maps/standing'
import { placeHref } from '@/maps/url'

import { messageOf } from '../api'
import { useMaps } from '../context'
import { useStore } from '../hooks'
import { emptyEvent, emptyPlace, emptyRoad } from '../state'
import { EYEBROW, FIELD, Notice, TextButton } from '../ui/chrome'
import { Head } from '../ui/Head'
import { HintMark } from '../ui/Hint'
import { Icon } from '../ui/icons'
import { PlayerName } from '../ui/PlayerName'
import { AboutActions, useAbout, useMayWrite } from './About'
import type { Coming } from './coming'
import { CompanyLink } from './Companies'
import { EventsList } from './islands'
import { aboutOurs, PanelSection, PlaceRow } from './shared'

/**
 * Whose is what, in the panels: the town something is in, in any nation,
 * who added it, whose place it is (a player's or a company's), and what a
 * town's own people may do there (src/maps/standing.ts). All of it is worked out in the browser from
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
      // Both at once, so that a button `then` brings back can take the keyboard.
      .then(() => {
        setBusy(false)
        then?.()
      })
      .catch((caught: unknown) => {
        setBusy(false)
        setError(messageOf(caught))
      })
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
  'Whose place it is, as the town’s mayor says: someone who lives here, somebody from elsewhere (as with an embassy), or a company on Azeegle Business. The owner, or whoever looks after the company, writes its name, description and opening times here. It’s a note on this map and changes nothing in the game.'

const OWNER_LABEL = 'font-label text-[11px] uppercase tracking-[0.18em] text-ink-500'

/**
 * Whose place it is. Everyone sees the owner, a player or a company;
 * someone who lives in the town can say it's theirs, or a company's they
 * keep, and take that back; the mayor answers, or names someone outright,
 * from the town or from anywhere.
 */
export function Ownership({ place }: { place: MapPlace }) {
  const { data, world, rights, mayEdit, over, own } = useMaps()
  const { busy, ask, refusal } = useAsking()
  const [naming, setNaming] = useState(false)
  /** The picker has been open: the button it closes to takes the keyboard back. */
  const [named, setNamed] = useState(false)
  const close = () => {
    setNaming(false)
    setNamed(true)
  }
  // The answer is above the button that has the keyboard: on a phone, both are to be seen.
  const section = useRef<HTMLElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!named || naming) return
    opener.current?.focus({ preventScroll: true })
    intoView(section.current)
  }, [named, naming])
  /** An owner who lives here is asking for it to go to somebody else of theirs. */
  const [passing, setPassing] = useState(false)
  const passer = useRef<HTMLButtonElement>(null)
  const town = townOf(place, data, world)
  const names = rights.actsAs
  const { owner, ownerAsked } = place
  // A company owns it while it's in the register; one that has left is nobody to name.
  const firm = place.companyOwns ? (data.companies.find(({ id }) => id === place.company) ?? null) : null
  const lapsed = place.companyOwns && !firm
  const keeper = Boolean(firm && rights.keeps.includes(firm.id))
  const standing = ownerStanding(owner, town, place.ownerOutside)
  // An owner from elsewhere, and where that is; nothing for one the map doesn't know.
  const from = owner && standing === 'owner' && town && !livesIn([owner], town) ? playerNamed(owner, data, world) : null
  const mine = isOneOf(owner, names)
  const asked = isOneOf(ownerAsked, names)
  const askedFirm = place.companyAsked === null ? null : (data.companies.find(({ id }) => id === place.companyAsked) ?? null)
  const answers = Boolean(town && (isMayorOf(rights, town) || mayEdit(town.id)))
  // Someone else's ask stands while they live there; the mayor's answer comes first.
  const taken = Boolean(ownerAsked && !asked && town && livesIn([ownerAsked], town))
  const me = town?.settled && !answers && !asked && !taken ? (names.find((name) => livesIn([name], town)) ?? null) : null
  const kept = me ? data.companies.filter(({ id }) => rights.keeps.includes(id) && id !== firm?.id) : []
  const offers = Boolean(me && !mine && !keeper && standing !== 'owner' && !firm)
  // Theirs already, one way or the other: it may go to a company they keep, or from one to themselves.
  const passes = Boolean(me && (mine || keeper) && (keeper || kept.length))
  const shown = Boolean(owner || firm)
  if (!shown && !asked && !answers && !offers) return null
  const mayor = town?.ruler ? <strong className="font-semibold">{town.ruler}</strong> : 'The mayor'
  const sayWhose = (whose: Whose | null, then?: () => void) => ask(() => own(place, 'ask', whose ?? undefined), then)

  return (
    <section aria-label="Whose place it is" className="mt-4 border-y border-sand-300 px-4 py-3" ref={section}>
      {owner ? (
        <div className="flex items-center gap-3">
          <Head className={standing === 'former' ? 'opacity-60 grayscale' : undefined} name={owner} px={32} />
          <div className="min-w-0 flex-1">
            <p className={OWNER_LABEL}>
              {standing === 'former' ? 'Formerly' : 'Owner'}
              <HintMark label="About the owner" text={OWNER_HINT} />
            </p>
            <p className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold text-ink-900">
              {standing === 'former' ? <span className="min-w-0 break-words">{owner}’s</span> : <PlayerName className="min-w-0" name={owner} />}
              {mine && standing !== 'former' ? <span className="font-normal text-ink-500">you</span> : null}
            </p>
            {from?.town ? (
              <p className="text-[13px] leading-snug text-ink-500">
                of{' '}
                <Link className={LINK} href={from.town.href}>
                  {from.town.name}
                </Link>
                {from.nation ? (
                  <>
                    ,{' '}
                    <Link className={LINK} href={from.nation.href}>
                      {from.nation.name}
                    </Link>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
          {mine ? (
            <TextButton className={PRESS} disabled={busy} onClick={() => ask(() => own(place, 'release'))}>
              Not mine now
            </TextButton>
          ) : null}
        </div>
      ) : null}

      {firm ? (
        <>
          <p className={OWNER_LABEL}>
            {/* A town that's gone leaves nothing to own. */}
            {town === null ? 'Formerly' : 'Owner'}
            <HintMark label="About the owner" text={OWNER_HINT} />
          </p>
          <CompanyLink className="mt-1.5" company={firm} note={`${TRADES[firm.trade]} · on Azeegle Business`} />
          {keeper ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="min-w-0 flex-1 basis-48 text-[14px] leading-snug text-ink-500">
                You look after {firm.name}{over(place).change ? ', so this place’s name, description and opening times are yours to write' : ''}.
              </p>
              <TextButton aria-label={`${place.name} isn’t ${firm.name}’s now`} className={PRESS} disabled={busy} onClick={() => ask(() => own(place, 'release'))}>
                Not ours now
              </TextButton>
            </div>
          ) : null}
        </>
      ) : null}

      {asked ? (
        <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2', shown && 'mt-3')}>
          <p className="min-w-0 flex-1 basis-48 text-[14px] leading-snug text-ink-700">
            {place.companyAsked === null ? (
              <>You’ve said this place is yours. {mayor} still has to say yes.</>
            ) : askedFirm ? (
              <>
                You’ve said this place belongs to <strong className="font-semibold">{askedFirm.name}</strong>. {mayor} still has to say yes.
              </>
            ) : (
              'You said this place belongs to a company that has left the register since, so nobody can say yes.'
            )}
          </p>
          <TextButton className={PRESS} disabled={busy} onClick={() => ask(() => own(place, 'withdraw'))}>
            Never mind
          </TextButton>
        </div>
      ) : null}

      {offers && town && me ? (
        kept.length ? (
          <div className={cn(shown && 'mt-3')}>
            <p className="text-[14px] leading-snug text-ink-500">Is it yours, or a company’s you look after? {mayor} has the last word.</p>
            <SayWhose busy={busy} kept={kept} label="Whose it is" me={me} onSay={sayWhose} start={kept.some(({ id }) => id === place.company) ? place.company : null} />
          </div>
        ) : (
          <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2', shown && 'mt-3')}>
            <p className="min-w-0 flex-1 basis-48 text-[14px] leading-snug text-ink-500">
              Is it yours? Once {town.ruler ?? 'the mayor'} says yes,{' '}
              {over(place).change === 'all' ? 'your name goes here as its owner.' : 'you can write its name, description and opening times.'}
            </p>
            <TextButton className={PRESS} disabled={busy} onClick={() => sayWhose(null)}>
              {busy ? 'Asking…' : 'This is mine'}
            </TextButton>
          </div>
        )
      ) : null}

      {passes && me ? (
        passing ? (
          <div className="mt-3" ref={intoView}>
            <p className="text-[14px] font-semibold text-ink-900">Whose should it be?</p>
            <SayWhose
              busy={busy}
              focus
              kept={kept}
              label="Whose it should be"
              me={keeper ? me : null}
              onCancel={() => {
                setPassing(false)
                requestAnimationFrame(() => passer.current?.focus())
              }}
              onSay={sayWhose}
              start={null}
            />
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="min-w-0 flex-1 basis-48 text-[14px] leading-snug text-ink-500">
              {mine ? 'Should it be a company’s you look after instead?' : kept.length ? 'Should it be your own, or another company’s, instead?' : 'Should it be your own instead?'}
            </p>
            <TextButton className={PRESS} disabled={busy} onClick={() => setPassing(true)} ref={passer}>
              Pass it on
            </TextButton>
          </div>
        )
      ) : null}

      {answers && town ? (
        <>
          {ownerAsked ? <Ask className={shown ? 'mt-3' : undefined} place={place} town={town} /> : null}
          {naming ? (
            <NameOwner
              busy={busy}
              className={shown || ownerAsked ? 'mt-3' : undefined}
              onClose={close}
              onName={(whose) => ask(() => own(place, 'grant', whose), close)}
              place={place}
              town={town}
            />
          ) : (
            <div className={cn('flex flex-wrap items-center gap-2', (shown || ownerAsked) && 'mt-3')}>
              {shown || ownerAsked ? null : (
                <p className="min-w-0 flex-1 basis-40 text-[14px] leading-snug text-ink-500">
                  {lapsed ? 'The company that owned it has left the register, so nobody is named as its owner.' : 'Nobody is named as its owner.'}
                </p>
              )}
              <TextButton className={PRESS} disabled={busy} onClick={() => setNaming(true)} ref={opener}>
                <Icon className="h-3.5 w-3.5" name="user" /> {shown ? 'Change the owner' : 'Name its owner'}
              </TextButton>
              {(owner || place.companyOwns) && !mine && !keeper ? (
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

/**
 * A resident who keeps a company says whose the place is: their own (`me`,
 * their name here; null where that isn't to be chosen) or one of the
 * companies. Asking for a company puts their name beside it for all to see,
 * as asking for themselves does, and that's said before they ask.
 */
function SayWhose({
  me,
  kept,
  start,
  label,
  busy,
  focus = false,
  onSay,
  onCancel,
}: {
  me: string | null
  kept: MapCompany[]
  /** The company to offer first; null for the first there is. */
  start: number | null
  label: string
  busy: boolean
  /** Opened by a press: the keyboard goes to the choice. */
  focus?: boolean
  onSay: (whose: Whose | null, then?: () => void) => void
  onCancel?: () => void
}) {
  const [chosen, setChosen] = useState<number | null>(start ?? (me ? null : (kept[0]?.id ?? null)))
  const id = useId()
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          aria-describedby={chosen === null ? undefined : `${id}-seen`}
          aria-label={label}
          autoFocus={focus}
          className={cn(FIELD, 'h-11 min-w-0 flex-1 basis-40')}
          onChange={(event) => setChosen(event.target.value ? Number(event.target.value) : null)}
          value={chosen ?? ''}
        >
          {me ? <option value="">Mine · {me}</option> : null}
          {kept.map((company) => (
            <option key={company.id} value={company.id}>
              {company.name}
            </option>
          ))}
        </select>
        <TextButton className={PRESS} disabled={busy} onClick={() => onSay(chosen === null ? null : { company: chosen })}>
          {busy ? 'Asking…' : 'Ask the mayor'}
        </TextButton>
        {onCancel ? (
          <TextButton className={PRESS} disabled={busy} onClick={onCancel}>
            Cancel
          </TextButton>
        ) : null}
      </div>
      {chosen === null ? null : (
        <p className="mt-1.5 text-[13px] leading-snug text-ink-500" id={`${id}-seen`}>
          Everyone will see that you asked for it.
        </p>
      )}
    </>
  )
}

/** Someone's word that a place is theirs, or a company's, for the mayor to answer: yes, or no. */
function Ask({ place, town, link = false, className }: { place: MapPlace; town: TownRef; /** On the town's page: the place by name, and the way to it. */ link?: boolean; className?: string }) {
  const { data, own } = useMaps()
  const { busy, ask, refusal } = useAsking()
  const player = place.ownerAsked
  if (!player) return null
  const forFirm = place.companyAsked !== null
  const firm = forFirm ? (data.companies.find(({ id }) => id === place.companyAsked) ?? null) : null
  // A company is wherever it is: whoever asked for it may have moved since.
  const lives = forFirm || livesIn([player], town)
  const mayGrant = forFirm ? firm !== null : lives
  const called = link ? (
    <Link className={cn(LINK, 'font-semibold')} href={placeHref(place.id)}>
      {place.name}
    </Link>
  ) : (
    'this place'
  )
  return (
    <div className={className}>
      <div className="flex items-start gap-3">
        <Head className="mt-0.5" name={player} px={28} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-snug text-ink-900">
            <strong className="break-words font-semibold">{player}</strong>{' '}
            {firm ? (
              <>
                says {called} belongs to{' '}
                <Link className={cn(LINK, 'font-semibold')} href={companyHref(firm.slug)} prefetch={false}>
                  <SignMark className="mb-0.5 me-0.5 inline h-4 w-4" sign={firm.sign} />
                  {firm.name}
                </Link>
                .
              </>
            ) : forFirm ? (
              <>said {called} belongs to a company, which has left the register since.</>
            ) : (
              <>
                {lives ? 'says' : 'has moved away, but had said'} {called} {lives ? 'is theirs.' : 'was theirs.'}
              </>
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {mayGrant ? (
              <TextButton
                aria-label={firm ? `Yes, ${place.name} belongs to ${firm.name}` : `Yes, ${place.name} is ${player}’s`}
                className={PRESS}
                disabled={busy}
                onClick={() => ask(() => own(place, 'grant', firm ? { company: firm.id } : { player }))}
                tone="primary"
              >
                <Icon className="h-3.5 w-3.5" name="check" /> {firm ? 'Yes, it does' : 'Yes, it is'}
              </TextButton>
            ) : null}
            <TextButton
              aria-label={!mayGrant ? undefined : firm ? `No, ${place.name} doesn’t belong to ${firm.name}` : `No, ${place.name} isn’t ${player}’s`}
              className={PRESS}
              disabled={busy}
              onClick={() => ask(() => own(place, 'decline'))}
            >
              {!mayGrant ? 'Clear it' : firm ? 'No, it doesn’t' : 'No, it isn’t'}
            </TextButton>
          </div>
        </div>
      </div>
      {refusal}
    </div>
  )
}

/** What's said of a player in the list: whose town, whose nation, or that they're in none. */
function whereabouts({ town, nation, mayor, leads }: Player): string {
  if (!town) return 'In no town · online now'
  if (leads && nation) return `Leads ${nation.name}, from ${town.name}`
  return [`${mayor ? 'Mayor of ' : ''}${town.name}`, nation?.name].filter(Boolean).join(', ')
}

/** The heading over some of the list, which stays in sight while they pass under it. */
const GROUP = 'sticky top-0 z-10 border-b border-sand-300 bg-sand-100 px-3 py-1.5'
const MORE = 'px-3 py-2 text-[13px] text-ink-500'

/** One to choose in the list, by a key of its own: a player and a company may go by one name. */
type Choice = { key: string; whose: Whose }
const playerChoice = (name: string): Choice => ({ key: `player:${name.toLowerCase()}`, whose: { player: name } })
const companyChoice = (company: MapCompany): Choice => ({ key: `company:${company.id}`, whose: { company: company.id } })

/**
 * Names a place's owner: the company it's a shop of already, first, then
 * the town's residents, offered at once, and players and companies from
 * anywhere as the mayor types, by their own name or, for players, by their
 * town's or nation's (src/maps/owners.ts). A name nobody has can be used
 * too, since someone in no town is on no list, but it's said that the map
 * doesn't know it. The arrows walk the list; Enter takes only what's lit,
 * and nothing is lit of itself but the very name that was typed.
 */
function NameOwner({
  place,
  town,
  busy,
  onName,
  onClose,
  className,
}: {
  place: MapPlace
  town: TownRef
  busy: boolean
  onName: (whose: Whose) => void
  onClose: () => void
  className?: string
}) {
  const { data, world, worldStatus, liveStore, rights } = useMaps()
  const live = useStore(liveStore)
  // The players move every few seconds; who they are seldom changes.
  const online = live.status === 'live' ? live.players.map(({ name }) => name).join(' ') : ''
  const [query, setQuery] = useState('')
  /** What the arrows have lit, by its key; null while they haven't been used on what's typed. */
  const [walked, setWalked] = useState<string | null>(null)
  const id = useId()
  const found = useMemo(() => findOwners(query, town, knownPlayers(data, world), online ? online.split(' ') : []), [query, town, data, world, online])
  // Azeegle's own are kept by nobody, who could say no: they're the staff's to give (src/lib/ownership.ts).
  const nameable = useMemo(() => data.companies.filter(({ slug }) => rights.staff || !OWN.has(slug)), [data.companies, rights.staff])
  const firms = useMemo(() => findCompanies(query, nameable, { linked: place.company, townKey: place.townKey }), [query, nameable, place.company, place.townKey])

  // In the order they're drawn.
  const options: Choice[] = [
    ...(firms.linked ? [companyChoice(firms.linked)] : []),
    ...[...found.residents, ...found.elsewhere].map(({ name }) => playerChoice(name)),
    ...firms.others.map(companyChoice),
    ...found.groups.flatMap(({ people }) => people).map(({ name }) => playerChoice(name)),
    ...(found.unheard ? [playerChoice(found.unheard)] : []),
  ]
  const typedExactly = found.exact ? playerChoice(found.exact.name).key : firms.exact ? companyChoice(firms.exact).key : null
  const lit = options.find(({ key }) => key === walked) ?? options.find(({ key }) => key === typedExactly) ?? null
  const optionId = (key: string) => `${id}-${options.findIndex((choice) => choice.key === key)}`
  const walk = (step: 1 | -1) => {
    if (options.length === 0) return
    const at = lit === null ? (step === 1 ? -1 : options.length) : options.indexOf(lit)
    const next = options[Math.min(options.length - 1, Math.max(0, at + step))]
    setWalked(next.key)
    document.getElementById(optionId(next.key))?.scrollIntoView({ block: 'nearest' })
  }
  const pick = ({ whose }: Choice) => {
    if (!busy) onName(whose)
  }
  const option = (choice: Choice, children: ReactNode) => (
    <div
      aria-selected={choice.key === lit?.key}
      // Clear of the heading that stays at the top, when the arrows come back up to it.
      className={cn('flex min-h-11 scroll-mt-8 cursor-pointer items-center gap-2.5 px-3 py-1.5 text-left text-[15px]', choice.key === lit?.key ? 'bg-sea-100/70' : 'hover:bg-sand-100')}
      id={optionId(choice.key)}
      key={choice.key}
      onClick={() => pick(choice)}
      // The field keeps the keyboard.
      onMouseDown={(event) => event.preventDefault()}
      role="option"
    >
      {children}
    </div>
  )
  const person = (player: Player, here = false) =>
    option(
      playerChoice(player.name),
      <>
        <Head name={player.name} px={24} />
        <span className="min-w-0 flex-1">
          <PlayerName className="min-w-0" name={player.name} />
          {here ? null : <span className="block truncate text-[13px] leading-snug text-ink-500">{whereabouts(player)}</span>}
        </span>
        {here && player.name === town.ruler ? <span className={EYEBROW}>Mayor</span> : null}
      </>,
    )
  // A shopfront where a player has a face, and the word for it, so that neither is taken for the other.
  const company = (firm: MapCompany, note: string) =>
    option(
      companyChoice(firm),
      <>
        <Shopfront awning={firm.awning} className="h-7 w-auto shrink-0" low sign={firm.sign} trade={firm.trade} />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{firm.name}</span>
          <span className="block truncate text-[13px] leading-snug text-ink-500">Company · {note}</span>
        </span>
      </>,
    )
  const group = (title: string, children: ReactNode) => (
    <div aria-label={title} className="border-b border-sand-300 last:border-b-0" key={title} role="group">
      <p aria-hidden className={cn(GROUP, EYEBROW)}>
        {title}
      </p>
      <div className="divide-y divide-sand-300/70">{children}</div>
    </div>
  )

  const typed = query.trim() !== ''
  const unasked = worldStatus === 'down' ? 'The list of players everywhere isn’t here just now.' : 'The list of players everywhere is still on its way.'
  return (
    <div className={className} ref={intoView}>
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1" htmlFor={id}>
          <span className="text-[14px] font-semibold text-ink-900">Whose is it?</span>
          <input
            aria-activedescendant={lit ? optionId(lit.key) : undefined}
            aria-autocomplete="list"
            aria-controls={`${id}-list`}
            aria-describedby={`${id}-help`}
            aria-expanded={options.length > 0}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            // Opened by a press that asked for it: the keyboard goes where the answer is typed.
            autoFocus
            className={cn(FIELD, 'mt-1')}
            id={id}
            onChange={(event) => {
              setQuery(event.target.value)
              setWalked(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onClose()
              else if (event.key === 'ArrowDown') walk(1)
              else if (event.key === 'ArrowUp') walk(-1)
              else if (event.key === 'Enter') {
                if (lit) pick(lit)
              } else return
              event.preventDefault()
            }}
            placeholder="A player, company, town or nation"
            role="combobox"
            spellCheck={false}
            type="text"
            value={query}
          />
        </label>
        <TextButton className="h-[2.625rem]" onClick={onClose}>
          Cancel
        </TextButton>
      </div>
      <p className="mt-1.5 text-[13px] leading-snug text-ink-500" id={`${id}-help`}>
        A player from anywhere, or a company on Azeegle Business. For an embassy, try its nation’s name.
      </p>
      <div aria-label="Players and companies" className="mt-2 max-h-72 overflow-y-auto border border-sand-300" id={`${id}-list`} role="listbox">
        {firms.linked ? group('Its company', company(firms.linked, sellsWares(place.category) ? 'this place is its shop already' : 'this place is part of it already')) : null}
        {found.residents.length
          ? group(
              `In ${town.name}`,
              <>
                {found.residents.map((player) => person(player, true))}
                {found.more.residents ? <p className={MORE}>and {found.more.residents} more: type a name.</p> : null}
              </>,
            )
          : null}
        {found.elsewhere.length
          ? group(
              'From elsewhere',
              <>
                {found.elsewhere.map((player) => person(player))}
                {found.more.elsewhere ? <p className={MORE}>and {found.more.elsewhere} more: type a little further.</p> : null}
              </>,
            )
          : null}
        {firms.others.length
          ? group(
              typed ? 'Companies' : 'Companies at home here',
              <>
                {firms.others.map((firm) => company(firm, TRADES[firm.trade]))}
                {firms.more ? <p className={MORE}>and {firms.more} more: type a little further.</p> : null}
              </>,
            )
          : null}
        {found.groups.map(({ name, people, more }) =>
          group(
            `People of ${name}`,
            <>
              {people.map((player) => person(player))}
              {more ? <p className={MORE}>and {more} more: type their name.</p> : null}
            </>,
          ),
        )}
        {found.unheard
          ? option(
              playerChoice(found.unheard),
              <>
                <Icon className="mx-1 h-4 w-4 shrink-0 text-ink-400" name="user" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words">
                    Use “<span className="font-semibold">{found.unheard}</span>”
                  </span>
                  <span className="block text-[13px] leading-snug text-ink-500">
                    {world ? 'The map doesn’t know this player. Check the spelling.' : `${unasked} Check the spelling.`}
                  </span>
                </span>
              </>,
            )
          : null}
        {options.length === 0 ? (
          <p className="px-3 py-2.5 text-[14px] text-ink-500">
            {typed
              ? 'No player or company is called that. A player’s name has only letters, numbers and _, and a Bedrock one starts with a dot.'
              : 'Type a player’s name, or a company’s.'}
          </p>
        ) : null}
      </div>
      <p aria-live="polite" className="sr-only">
        {typed ? `${options.length} to choose from` : ''}
      </p>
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
export function EmptyNote({ town, about: given, papers }: { town: MapTown; about: Coming<string | null>; /** The papers have written nothing about it. */ papers: boolean }) {
  const { data, world, mayAdd } = useMaps()
  const of = aboutOurs(town)
  const about = useAbout(of, given)
  const mayWrite = useMayWrite(of)
  // The places and the events as this browser has them, the reader's own just now included.
  const missing = [
    ...(about === undefined || about ? [] : (['about'] as const)),
    ...(data.places.some((place) => place.town === town.id) ? [] : (['places'] as const)),
    ...(data.events.some((event) => event.town === town.id) ? [] : (['events'] as const)),
    ...(papers ? (['papers'] as const) : []),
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
  const describes = missing.includes('about') && mayWrite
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
          {describes ? <AboutActions about={null} of={of} /> : null}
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
