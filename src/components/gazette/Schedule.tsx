import type { ReactNode } from 'react'

import { orderedClasses } from '@/blocks/components/Sanctions/parts'
import { formatDate } from '@/components/site/format'
import { Link } from '@/components/site/Link'
import { listed, people } from '@/gazette/words'
import {
  getLastChange,
  getListChange,
  getListChanges,
  getSanctionList,
  lastChangeOf,
  sanctionListHref,
  type ListChangeView,
} from '@/lib/sanctions'
import { spoken } from '@/maps/data'
import type { SanctionsBlockType } from '@/payload-types'

import { beyondEntries, Change, Changes, Fold, peopleOf, Roll } from './People'

/**
 * A sanction list in an entry (the Sanction list block): in a decree a
 * numbered schedule after its paragraphs, with what it holds said in a line
 * and the names folded under a button, so that the law can be read without
 * scrolling past fifty people. Read as a visitor (src/lib/sanctions.ts), so
 * only a public list is ever shown.
 */

type Props = Pick<SanctionsBlockType, 'list' | 'show' | 'change' | 'through' | 'limit' | 'caption'>

type Contents = {
  title: string
  caption: string
  /** Dates and counts, in a line; null when there's nothing to say. */
  line: ReactNode
  /** What is folded, with the words of its button. */
  body: { show: string; hide: string; content: ReactNode } | null
}

const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : ((value as { id?: number } | null | undefined)?.id ?? null)

const On = ({ at }: { at: string }) => (
  <time className="gz-date" dateTime={at}>
    {formatDate(at)}
  </time>
)

const NAMES = { show: 'Show the names', hide: 'Hide the names' }

/** "10 people and Imperial Avalonia added", "2 people taken off": what a change did, counted. */
function countChange(change: ListChangeView): string {
  const did = (action: 'added' | 'removed' | 'changed') => {
    const entries = change.entries.filter((entry) => entry.action === action)
    const named = entries.filter((entry) => entry.kind === 'player').length
    const places = entries.filter((entry) => entry.kind !== 'player').map((entry) => spoken(entry.name))
    const moved = action === 'changed' ? 0 : beyondEntries(change).filter((person) => (action === 'added') === (person.action === 'added')).length
    return [
      named ? people(named) : null,
      ...places,
      moved ? (places.length ? `${moved.toLocaleString('en-GB')} ${moved === 1 ? 'resident' : 'residents'}` : people(moved)) : null,
    ].filter((part): part is string => part !== null)
  }
  const said = [
    [did('added'), 'added'],
    [did('removed'), 'taken off'],
    [did('changed'), 'amended'],
  ] as const
  return said
    .filter(([what]) => what.length)
    .map(([what, verb]) => `${listed([...what])} ${verb}`)
    .join(', ')
}

/** What a schedule says and holds; `days` is the level of the dates in a changelog, one under its title's. */
async function contentsOf(
  { list: listRef, show, change: changeRef, through, limit, caption }: Props,
  number: number | null,
  days: 'h3' | 'h4' = 'h3',
): Promise<Contents> {
  const listId = idOf(listRef)
  const list = listId == null ? null : await getSanctionList({ id: listId })
  const title = (fallback: string) => (number === null ? fallback : `Schedule ${number}`)
  if (!list) {
    return { title: title('Sanction list'), caption: caption ?? 'This list is not public, or is no longer kept.', line: null, body: null }
  }
  const href = await sanctionListHref(list)
  const read = href ? (
    <Link className="gz-link gz-ink" href={href}>
      Read the list
    </Link>
  ) : null
  const place = through?.trim() || null

  if (show === 'change') {
    const changeId = idOf(changeRef)
    const found = changeId == null ? null : await getListChange(changeId)
    const change = found?.list.id === list.id ? found.change : null
    if (!change) return { title: title(list.name), caption: caption ?? 'This change is no longer on the record.', line: read, body: null }
    const classes = orderedClasses([...new Set(change.entries.flatMap((entry) => entry.classes))], list)
    return {
      title: title(list.name),
      caption: caption || change.note || `An amendment to the ${list.name}.`,
      line: (
        <>
          {countChange(change)} on <On at={change.at} />.{classes.length ? ` Classes: ${classes.join(', ')}.` : null}
        </>
      ),
      body: { ...NAMES, content: <Change change={change} list={list} /> },
    }
  }

  const stands = (at: string) => (
    <>
      The whole list stands at {people(list.players.length)}, last changed <On at={at} />. {read}
    </>
  )

  if (show === 'log') {
    const changes = await getListChanges(list.id, { name: place, limit: limit ?? 30 })
    return {
      title: title(list.name),
      caption: caption || (place ? `Residents of ${spoken(place)}, with the dates they came onto the list and left it.` : `Every change to the ${list.name}, the newest first.`),
      line: stands(place ? await getLastChange(list) : lastChangeOf(list, changes)),
      body: { ...NAMES, content: <Changes changes={changes} heading={days} list={list} /> },
    }
  }

  const on = peopleOf(list, place)
  return {
    title: title(list.name),
    caption: caption || (place ? `Residents of ${spoken(place)} on the ${list.name}.` : `Everyone on the ${list.name}, as it stands today.`),
    line: place ? (
      <>
        {people(on.length)} here. {stands(await getLastChange(list))}
      </>
    ) : (
      stands(await getLastChange(list))
    ),
    body: on.length ? { ...NAMES, content: <Roll people={on} /> } : null,
  }
}

/** On the strip, under a rule. */
export async function Schedule({ number, ...block }: Props & { number: number | null }) {
  const { title, caption, line, body } = await contentsOf(block, number)
  return (
    <section className="gz-row gz-ruled" id={number === null ? undefined : `schedule-${number}`}>
      <div className="gz-main">
        <div className="gz-rule">
          <div className="gz-text">
            <h2 className="gz-h3">{title}</h2>
            <p className="gz-caption">{caption}</p>
            {line ? <p className="gz-fine">{line}</p> : null}
          </div>
          {body ? (
            <Fold hide={body.hide} show={body.show}>
              {body.content}
            </Fold>
          ) : null}
        </div>
      </div>
    </section>
  )
}

/** The same in a column, where a panel holds one. */
export async function ScheduleInText(block: Props) {
  const { title, caption, line, body } = await contentsOf(block, null, 'h4')
  return (
    <section className="gz-callout gz-decree">
      <h3>{title}</h3>
      <p>{caption}</p>
      {line ? <p className="gz-fine">{line}</p> : null}
      {body ? (
        <Fold hide={body.hide} show={body.show}>
          {body.content}
        </Fold>
      ) : null}
    </section>
  )
}
