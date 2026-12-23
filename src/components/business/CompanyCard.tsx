import Link from 'next/link'

import { companyHref, TRADES, type Awning, type Sign, type Trade } from '@/business/rules'

import { Head } from './Player'
import { Shopfront } from './Shopfront'
import { many, QUIET, TAG } from './ui'

/**
 * A company on the street: its shopfront, and under it what the register
 * says in a glance. One link, the name's, covers the card. It takes plain
 * values only, so the desk's live preview draws the same card from a form.
 */
export type CardCompany = {
  name: string
  slug: string | null
  awning: Awning
  sign: Sign
  trade: Trade
  motto: string | null
  state: 'registered' | 'closed'
  town: string | null
  /** Who owns it, as names: players, and companies. */
  owners: { name: string; player: boolean }[]
  shops: number
}

const list = (names: string[]): string =>
  names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`

export function CompanyCard({ company, heading: Heading = 'h3', className = '' }: { company: CardCompany; heading?: 'h2' | 'h3' | 'p'; className?: string }) {
  const closed = company.state === 'closed'
  const players = company.owners.filter((owner) => owner.player)
  return (
    <article
      className={`az-shopcard relative flex h-full overflow-hidden sm:flex-col rounded-[1.1rem] border-2 bg-white transition-colors ${
        closed ? 'border-dashed border-[#c5d6e0]' : 'border-azeegle-sky hover:border-azeegle-shoal'
      } ${className}`}
    >
      {/* On a phone the shop stands beside its words, so a long street is a short scroll. */}
      <div className={`flex items-end max-sm:w-[7.25rem] max-sm:shrink-0 max-sm:px-2 sm:px-6 sm:pt-3 ${closed ? 'bg-[#f4f7f9]' : 'bg-azeegle-haze'}`}>
        <Shopfront awning={company.awning} className="mx-auto block h-auto w-full max-w-[15rem]" closed={closed} sign={company.sign} trade={company.trade} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 px-4 pb-4 pt-3">
        <Heading className="font-azeegle text-xl font-medium leading-snug [overflow-wrap:anywhere]">
          {company.slug ? (
            <Link className="az-cover text-azeegle-ink" href={companyHref(company.slug)} prefetch={false}>
              {company.name}
            </Link>
          ) : (
            company.name
          )}
        </Heading>
        {company.motto ? <p className="text-[15px] leading-snug [overflow-wrap:anywhere]">{company.motto}</p> : null}
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[15px]">
          <span className={closed ? `${TAG} !bg-[#e6edf1]` : TAG}>{closed ? 'Closed' : TRADES[company.trade]}</span>
          {company.town ? <span className={`font-semibold ${QUIET}`}>{company.town}</span> : null}
        </p>
        {/* With no owner named and no shop, there's nothing to say: no line for it. */}
        {company.owners.length || company.shops ? (
          <div className={`mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-dashed border-[#c5d6e0] pt-2.5 text-[15px] ${QUIET}`}>
            <p className="flex min-w-0 items-center gap-2">
              {players.length ? (
                <span className="flex shrink-0 -space-x-1.5">
                  {players.slice(0, 3).map((owner) => (
                    <span className="rounded-[6px] ring-2 ring-white" key={owner.name}>
                      <Head name={owner.name} />
                    </span>
                  ))}
                </span>
              ) : null}
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {company.owners.length ? list(company.owners.map((owner) => owner.name)) : 'No owner named'}
              </span>
            </p>
            {company.shops ? <p className="font-semibold text-azeegle-sea">{many(company.shops, 'shop')} on the map</p> : null}
          </div>
        ) : null}
      </div>
    </article>
  )
}
