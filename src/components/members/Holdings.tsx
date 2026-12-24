import Link from 'next/link'
import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { BedrockMark } from '@/components/site/BedrockMark'
import type { Holdings as HoldingsOf, Owned } from '@/lib/playerPage'
import { PlaceIcon } from '@/maps/icons'
import { isBedrockName } from '@/maps/players'

import { Answer, LetGo, StopAsking } from './RowActions'

/**
 * Places that are somebody's (src/lib/ownership.ts): a mayor's questions to
 * answer first, since someone is waiting on them, then the player's own
 * and those of the companies they keep, and the ones they've asked for,
 * for themselves or for a company.
 */

const heading = 'text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500'

function Row({ place, children, action, waiting = false }: { place: Owned; children: ReactNode; action: ReactNode; waiting?: boolean }) {
  return (
    <li className="flex min-w-0 flex-col gap-3 border-b border-sand-300 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="flex min-w-0 items-center gap-4">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full',
            waiting ? 'border-2 border-dashed border-saffron-500 text-saffron-600' : 'bg-sea-800 text-sand-50',
          )}
        >
          <PlaceIcon category={place.category} className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-lg leading-snug [overflow-wrap:anywhere]">
            <Link className="text-sea-950 decoration-sea-700/40 decoration-1 underline-offset-4 hover:underline" href={place.href} prefetch={false}>
              {place.name}
            </Link>
          </p>
          <p className="text-[13px] leading-snug text-ink-500 [overflow-wrap:anywhere]">{children}</p>
        </div>
      </div>
      <div className="shrink-0 max-sm:ps-14">{action}</div>
    </li>
  )
}

/** Who asks, by their name in the game. */
function Asker({ name }: { name: string | null }) {
  if (!name) return 'Someone'
  return (
    <span className="font-semibold">
      {name}
      {isBedrockName(name) ? <BedrockMark said /> : null}
    </span>
  )
}

const where = (place: Owned) => [place.what, place.town].filter(Boolean).join(' · ')

export function Holdings({ holdings, both }: { holdings: HoldingsOf; both: boolean }) {
  const { owned, asked, answers, mayor, known } = holdings
  /** With two players on the account, whose it is of the two, or which of them asked. */
  const whose = (place: Owned) => (both && place.player ? ` · ${place.player}` : '')
  return (
    <div className="mt-6 space-y-8">
      {known ? null : (
        <p className="border border-sand-300 bg-sand-100/50 px-6 py-5 text-sm leading-relaxed text-ink-500">
          We couldn’t check everything here just now, so something may be missing. Try again in a while.
        </p>
      )}
      {answers.length > 0 ? (
        <section aria-labelledby="your-answers" className="border-2 border-saffron-400 bg-saffron-100/50 px-5 pt-5 sm:px-6">
          <h3 className="font-display text-xl text-sea-950" id="your-answers">
            {answers.length === 1 ? 'Someone’s waiting for your answer' : `${answers.length} questions are waiting for you`}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-ink-700">
            As mayor, you say whose place is whose. An owner writes the place’s name, description and hours; for a company, whoever looks after it does. It changes nothing in the game.
          </p>
          <ul className="mt-3 [&>li:last-child]:border-b-0">
            {answers.map((place) => (
              <Row
                key={place.id}
                action={<Answer company={place.companyGone ? 'that company' : place.company} id={place.id} mayGrant={place.standing !== 'former' && !place.companyGone} name={place.name} player={place.player ?? 'Someone'} />}
                place={place}
                waiting
              >
                {where(place)}
                <span className="mt-0.5 block text-sm text-ink-900">
                  <Asker name={place.player} />{' '}
                  {place.companyGone ? (
                    // Not by its name: it may have been struck for it.
                    'said it belongs to a company, which has left the register since'
                  ) : place.company ? (
                    <>
                      says it belongs to <span className="font-semibold">{place.company}</span>
                    </>
                  ) : (
                    `says it’s theirs${place.standing === 'former' ? ', but doesn’t live in the town any more' : ''}`
                  )}
                </span>
              </Row>
            ))}
          </ul>
        </section>
      ) : null}

      {owned.length > 0 ? (
        <section aria-labelledby="yours">
          <h3 className={heading} id="yours">
            {owned.some((place) => place.company) ? (owned.every((place) => place.company) ? 'Your companies’' : 'Yours, and your companies’') : 'Yours'}
          </h3>
          <ul className="mt-2 border-t border-sand-300">
            {owned.map((place) => (
              <Row key={place.id} action={<LetGo company={place.company} id={place.id} name={place.name} />} place={place}>
                {where(place)}
                {whose(place)}
                {place.company ? (
                  <span className="mt-0.5 block text-ink-700">
                    Owned by <span className="font-semibold text-ink-900">{place.company}</span>, which you look after
                  </span>
                ) : null}
                {place.standing === 'former' ? (
                  <span className="mt-0.5 block text-coral-700">
                    {/* A company, like someone named from outside the town, only loses it with the town itself. */}
                    {place.company
                      ? 'Its town is no longer on the map, so nothing about it can be changed.'
                      : `${place.town ? 'You don’t live in this town any more' : 'Its town is no longer on the map'}, so the map calls you its former owner and you can’t change it.`}
                  </span>
                ) : null}
              </Row>
            ))}
          </ul>
        </section>
      ) : null}

      {asked.length > 0 ? (
        <section aria-labelledby="asked-for">
          <h3 className={heading} id="asked-for">
            Waiting for the mayor
          </h3>
          <ul className="mt-2 border-t border-sand-300">
            {asked.map((place) => (
              <Row key={place.id} action={<StopAsking id={place.id} name={place.name} />} place={place} waiting>
                {where(place)}
                {whose(place)}
                {place.company ? (
                  <span className="mt-0.5 block text-ink-700">
                    You said it belongs to <span className="font-semibold text-ink-900">{place.company}</span>
                  </span>
                ) : null}
                {place.companyGone && place.standing !== 'former' ? (
                  <span className="mt-0.5 block text-coral-700">The company has left the register since, so the mayor can’t give it the place.</span>
                ) : null}
                {place.standing === 'former' ? (
                  <span className="mt-0.5 block text-coral-700">
                    {place.company ? 'Its town is no longer on the map, so no mayor can answer.' : 'You don’t live in this town any more, so the mayor can’t give it to you.'}
                  </span>
                ) : null}
              </Row>
            ))}
          </ul>
        </section>
      ) : null}

      {known && owned.length + asked.length + answers.length === 0 ? (
        <p className="border border-sand-300 bg-sand-100/50 px-6 py-7 text-[15px] leading-relaxed text-ink-700">
          {mayor
            ? 'Nobody’s waiting for an answer. When someone in your town says a place is theirs, or their company’s, you’ll decide here.'
            : 'Run a shop, a farm or a café? Open it on the map and say it’s yours, or your company’s. Once your town’s mayor agrees, you can write its description and hours. A mayor can also give you a place in a town you don’t live in, such as an embassy.'}
        </p>
      ) : null}
    </div>
  )
}
