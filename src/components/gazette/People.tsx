import type { ReactNode } from 'react'

import { orderedClasses, whyOf } from '@/blocks/components/Sanctions/parts'
import { cn } from '@/blocks/components/shared'
import { bylineInitials, formatDate, minecraftHeadUrl } from '@/components/site/format'
import type { ListChangeView, SanctionList } from '@/lib/sanctions'
import { byPlayerName } from '@/lists/names'
import type { EntryChange, PlayerChange } from '@/lists/resolve'
import { spoken } from '@/maps/data'
import { isBedrockName } from '@/maps/players'

/**
 * The people of a sanction list and what changed on it, as the Gazette
 * prints them. The Government speaks here, so they are people, with a face,
 * a reason and a date; how the names are kept is the business of
 * src/lib/sanctions.ts. Server components: a list of fifty is fifty rows of
 * plain markup, which PeopleTools (its search and copy buttons) works on.
 */

export type Person = {
  name: string
  /** In a line: why they are on the list. */
  why: string | null
  classes: string[]
  /** When they came onto it (ISO). */
  since: string | null
}

/** Everyone on a list, or only those it has through one town or nation. */
export function peopleOf(list: SanctionList, through?: string | null): Person[] {
  const wanted = through?.trim().toLowerCase()
  return list.players
    .filter((player) => !wanted || player.via.some((via) => via.name.toLowerCase() === wanted))
    .map((player) => ({
      name: player.name,
      why: whyOf(player.via, list.entries) || null,
      classes: orderedClasses(player.classes, list),
      since: player.since ?? null,
    }))
}

function Head({ name }: { name: string }) {
  return isBedrockName(name) ? (
    <span aria-hidden="true" className="gz-face gz-initials">
      {bylineInitials(name)}
    </span>
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- a small head from the skin service, never through the image optimiser
    <img alt="" className="gz-face gz-pixels" height={64} loading="lazy" src={minecraftHeadUrl(name)} width={64} />
  )
}

type RollProps = {
  people: Person[]
  id?: string
  /** Across the page rather than in a column: reason and classes in columns of their own. */
  wide?: boolean
}

export function Roll({ people, id, wide = false }: RollProps) {
  return (
    <ul className={cn('gz-people', wide && 'gz-wide')} id={id}>
      {people.map((person) => (
        <li data-name={person.name} key={person.name}>
          <Head name={person.name} />
          <strong>{person.name}</strong>
          <p>{person.why}</p>
          <p className="gz-since">
            {person.classes.join(', ')}
            {person.since ? (
              <>
                {person.classes.length ? <br /> : null}
                Since <time dateTime={person.since}>{formatDate(person.since)}</time>
              </>
            ) : null}
          </p>
        </li>
      ))}
    </ul>
  )
}

const KINDS: Record<EntryChange['kind'], string | null> = { player: null, town: 'Town', nation: 'Nation' }
const ACTIONS: Record<EntryChange['action'], string | null> = { added: null, removed: 'Taken off the list', changed: 'Amended' }

const sentence = (parts: (string | null | undefined)[]) =>
  parts
    .filter(Boolean)
    .map((part) => (/[.!?]$/.test(part!) ? part : `${part}.`))
    .join(' ')

/** What an edit did to the list: each person, town or nation it named, with the reason and the classes. */
function Entries({ entries, list }: { entries: EntryChange[]; list: Pick<SanctionList, 'classes'> }) {
  if (entries.length === 0) return null
  return (
    <ul className="gz-people">
      {entries.map((entry, index) => {
        const except = [...entry.exceptTowns.map(spoken), ...entry.exceptPlayers]
        return (
          <li className={cn(entry.action === 'removed' && 'gz-gone')} key={`${entry.name}-${index}`}>
            {entry.kind === 'player' ? <Head name={entry.name} /> : <span aria-hidden="true" className="gz-face gz-initials">{spoken(entry.name).charAt(0)}</span>}
            <strong>{entry.kind === 'player' ? entry.name : spoken(entry.name)}</strong>
            <p>{sentence([ACTIONS[entry.action], KINDS[entry.kind], entry.reason, except.length ? `Except ${except.join(', ')}` : null])}</p>
            <p className="gz-since">{orderedClasses(entry.classes, list).join(', ')}</p>
          </li>
        )
      })}
    </ul>
  )
}

/** The people a change moved beyond those its own entries name: the residents a town or nation brought, or took. */
export const beyondEntries = (change: ListChangeView): PlayerChange[] =>
  change.entries.length ? change.players.filter((player) => !player.via.every((via) => via.kind === 'player')) : change.players

/** "New residents of Imperial Avalonia: …": the people of a change, together under what brought them. */
function Movements({ change }: { change: ListChangeView }) {
  const groups = new Map<string, { words: string; gone: boolean; people: PlayerChange[] }>()
  for (const person of beyondEntries(change)) {
    const where = person.via.find((via) => via.kind !== 'player')
    const gone = person.action !== 'added'
    const words = where
      ? `${gone ? 'No longer residents' : change.source === 'edit' ? 'Residents' : 'New residents'} of ${spoken(where.name)}`
      : gone
        ? 'Taken off the list'
        : 'Placed on the list'
    const group = groups.get(words) ?? { words, gone, people: [] }
    group.people.push(person)
    groups.set(words, group)
  }
  return [...groups.values()].map((group) => (
    <p key={group.words}>
      {group.words}:{' '}
      {group.people
        .sort((a, b) => byPlayerName(a.name, b.name))
        .map((person, index) => (
          <span key={person.name}>
            {index ? ', ' : null}
            <span className={cn('gz-named', group.gone && 'gz-struck')}>{person.name}</span>
          </span>
        ))}
      .
    </p>
  ))
}

/** One change, without its date: what an edit named, and whom it brought or took. */
export function Change({ change, list }: { change: ListChangeView; list: Pick<SanctionList, 'classes'> }) {
  return (
    <>
      <Entries entries={change.entries} list={list} />
      <div className="gz-moves">
        <Movements change={change} />
      </div>
    </>
  )
}

/** Every change with its date, the newest first. */
export function Changes({ changes, list, heading: Heading = 'h3' }: { changes: ListChangeView[]; list: Pick<SanctionList, 'classes'>; heading?: 'h3' | 'h4' }) {
  if (changes.length === 0) return <p>Nothing has changed yet.</p>
  return (
    <ol className="gz-changes">
      {changes.map((change) => (
        <li key={change.id}>
          <Heading>
            <time dateTime={change.at}>{formatDate(change.at)}</time>
          </Heading>
          {change.note ? <p>{change.note}</p> : null}
          <Change change={change} list={list} />
        </li>
      ))}
    </ol>
  )
}

/** Something a reader opens and closes again, without script: names under a button. */
export function Fold({ show, hide, children }: { show: string; hide: string; children: ReactNode }) {
  return (
    <details className="gz-fold">
      <summary className="gz-button">
        <span>{show}</span>
        <span>{hide}</span>
      </summary>
      <div>{children}</div>
    </details>
  )
}
