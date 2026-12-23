import { Changes, Fold, peopleOf, Roll } from '@/components/gazette/People'
import { PeopleTools } from '@/components/gazette/PeopleTools'
import { Crest } from '@/components/site/Crest'
import { formatDate } from '@/components/site/format'
import { Link } from '@/components/site/Link'
import { orderedClasses } from '@/blocks/components/Sanctions/parts'
import { titleSize } from '@/components/gazette/parts'
import { cn } from '@/blocks/components/shared'
import { people } from '@/gazette/words'
import { contextHref } from '@/lib/site'
import type { SanctionList as List } from '@/lib/sanctions'
import { spoken } from '@/maps/data'

import type { SanctionListProps } from '../types'

const ROLL = 'people'

/** How many changes are printed before the rest fold away. */
const CHANGES = 8

/** The grounds a list gives, each with what it means where its keeper has said so. */
function Classes({ list }: { list: List }) {
  const explained = list.classes.some((item) => item.description)
  return (
    <div className="gz-margin">
      <h2 className="gz-label">Classes</h2>
      {explained ? (
        <dl className="gz-defs">
          {list.classes.map((item) => (
            <div key={item.name}>
              <dt>{item.name}</dt>
              {item.description ? <dd>{item.description}</dd> : null}
            </div>
          ))}
        </dl>
      ) : (
        <p>{list.classes.map((item) => item.name).join(', ')}</p>
      )}
    </div>
  )
}

/** The towns and nations a list takes in with everyone who lives there, and how many that is today. */
function Places({ list }: { list: List }) {
  const places = list.entries.filter((entry) => entry.kind !== 'player')
  if (places.length === 0) return null
  return (
    <section aria-labelledby="places" className="gz-row gz-block">
      <div className="gz-main">
        <h2 className="gz-h2" id="places">
          Towns and nations it names
        </h2>
        <p className="gz-caption gz-text">Whoever lives there is on the list, for as long as they live there.</p>
        <ul className="gz-people gz-wide gz-of-places">
          {places.map((entry) => {
            const count = list.players.filter((player) => player.via.some((via) => via.entry === entry.id)).length
            const except = [...(entry.exceptTowns ?? []).map(spoken), ...(entry.exceptPlayers ?? [])]
            return (
              <li key={entry.id}>
                <strong>{spoken(entry.name)}</strong>
                <p>
                  {[
                    `${entry.kind === 'town' ? 'Town' : 'Nation'}, ${people(count)}.`,
                    entry.reason ? (/[.!?]$/.test(entry.reason) ? entry.reason : `${entry.reason}.`) : null,
                    except.length ? `Except ${except.join(', ')}.` : null,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                </p>
                <p className="gz-since">{orderedClasses(entry.classes, list).join(', ')}</p>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/**
 * A sanction list: red beside it from top to bottom, since it is in force,
 * and no number, since it is not an entry but what the entries made of it.
 * What the list asks, everyone on it with the reason and the date (its
 * purpose: a mayor enforcing it copies the commands here), the towns and
 * nations it names, what its classes mean, and every change.
 */
export function SanctionList({ top, context, list, changes, changedAt }: SanctionListProps) {
  const on = peopleOf(list)
  const recent = changes.slice(0, CHANGES)
  const older = changes.slice(CHANGES)
  return (
    <div className={cn('gz-paper gz-red gz-fill', titleSize(list.name))}>
      <header className="gz-row gz-head gz-place">
        <div className="gz-side gz-sign">
          <Crest />
        </div>
        <p className="gz-kind">
          <strong>Sanction list</strong>
          <span className="gz-force">In force</span>
          {context.id === top.id ? null : (
            <Link className="gz-link" href={contextHref(context)}>
              {context.name}
            </Link>
          )}
        </p>
        <h1 className="gz-title">{list.name}</h1>
        <div className="gz-main gz-opening">
          <p className="gz-excerpt">
            {people(list.players.length)}, last changed{' '}
            <time className="gz-date" dateTime={changedAt}>
              {formatDate(changedAt)}
            </time>
            .
          </p>
          {list.description || list.classes.length ? (
            <div className="gz-cols gz-place-cols">
              {list.description ? <p className="gz-terms">{list.description}</p> : <div />}
              {list.classes.length ? <Classes list={list} /> : null}
            </div>
          ) : null}
        </div>
      </header>

      <section aria-labelledby="people-on-it" className="gz-row gz-block">
        <div className="gz-main">
          <h2 className="gz-h2" id="people-on-it">
            People on the list
          </h2>
          <p className="gz-caption gz-text">
            Towns enforce the list by outlawing everyone on it. The commands are copied one to a line, to be given one at
            a time.
          </p>
          {on.length ? (
            <>
              <PeopleTools count={on.length} of={ROLL} />
              <Roll id={ROLL} people={on} wide />
            </>
          ) : (
            <p>Nobody is on the list.</p>
          )}
        </div>
      </section>

      <Places list={list} />

      <section aria-labelledby="changes" className="gz-row gz-block">
        <div className="gz-main">
          <div className="gz-text">
            <h2 className="gz-h2" id="changes">
              Changes
            </h2>
            <Changes changes={recent} list={list} />
            {older.length ? (
              <Fold hide="Hide the earlier changes" show="Show the earlier changes">
                <Changes changes={older} list={list} />
              </Fold>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  )
}
