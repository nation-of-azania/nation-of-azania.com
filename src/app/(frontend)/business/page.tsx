import type { Metadata, Viewport } from 'next'
import Link from 'next/link'

import { DESK_PATH } from '@/business/rules'
import { AZEEGLE_THEME } from '@/components/azeegle/brand'
import { CompanyCard, type CardCompany } from '@/components/business/CompanyCard'
import { businessMeta } from '@/components/business/meta'
import { BusinessShell, Ground } from '@/components/business/Shell'
import { Shopfront } from '@/components/business/Shopfront'
import { Street } from '@/components/business/Street'
import { H2, many, PILL, PILL_SOFT, QUIET, STREET } from '@/components/business/ui'
import { getCompanies, type CompanyEntry } from '@/lib/businessPages'

export const metadata: Metadata = businessMeta({
  title: 'Azeegle Business · The register of companies',
  description:
    'Every company on Rulercraft that asked to be written down: what it trades, where it’s at home, whose it is, and its chest shops on the map. Part of the game: nothing is sold here.',
  path: '/business',
})
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }

/** The same for everyone, and made again when the register changes (src/lib/remakeBusiness.ts). */
export const revalidate = 21600

/** Past this many, the street gets a search and its trades. */
const SEARCH_FROM = 9

const cardOf = (company: CompanyEntry): CardCompany => ({
  name: company.name,
  slug: company.slug,
  awning: company.awning,
  sign: company.sign,
  trade: company.trade,
  motto: company.motto,
  state: company.state,
  town: company.town?.name ?? null,
  owners: company.owners.map((owner) => (owner.player !== null ? { name: owner.player, player: true } : { name: owner.company.name, player: false })),
  shops: company.shops,
})

const STEPS = [
  { title: 'Think of a name', text: 'Choose an awning, put something in the window, and say what you do. It takes a minute, and the shopfront builds itself as you go.' },
  { title: 'The Government registers it', text: 'Azania’s Government reads every application and says yes, or says why not. Players of any nation may ask.' },
  { title: 'Name names, pin shops', text: 'Say who owns it and who works there: each of them agrees first. Then put your chest shops on Azeegle Maps, wares and all.' },
]

function HowItWorks({ first }: { first: boolean }) {
  return (
    <section aria-labelledby="how" className="bg-azeegle-haze">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
        <h2 className={H2} id="how">
          {first ? 'How a company begins' : 'Open one of your own'}
        </h2>
        <ol className="mt-7 grid gap-x-8 gap-y-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3.5" key={step.title}>
              <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-azeegle-sea font-azeegle text-xl font-semibold text-white">
                {i + 1}
              </span>
              <div>
                <h3 className="font-azeegle text-xl font-medium">{step.title}</h3>
                <p className="mt-1 leading-relaxed">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-9">
          <Link className={PILL} href={`${DESK_PATH}/new`} prefetch={false}>
            Found a company
          </Link>
        </p>
      </div>
    </section>
  )
}

/** Day one: a street with nobody on it yet, and the first lot to let. */
function EmptyStreet() {
  return (
    <section aria-labelledby="street" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
      <div className="grid items-center gap-x-14 gap-y-8 md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="max-w-xl">
          <h2 className={H2} id="street">
            The street is empty. For now.
          </h2>
          <p className="mt-4 text-lg leading-relaxed">
            Nobody has founded a company yet, so the first shopfront on it could be yours. A bakery, a quarry, a paper, a
            company that only owns other companies: if you do it in the game, it can have a name here.
          </p>
          <p className={`mt-3 leading-relaxed ${QUIET}`}>We have the cabinet ready. It’s a very good cabinet.</p>
          <p className="mt-7 flex flex-wrap gap-3">
            <Link className={PILL} href={`${DESK_PATH}/new`} prefetch={false}>
              Found the first company
            </Link>
          </p>
        </div>
        <div className="relative mx-auto w-full max-w-[24rem]">
          <svg aria-hidden="true" className="block h-auto w-full" viewBox="0 22 300 94" xmlns="http://www.w3.org/2000/svg">
            {/* Two lots still to be built, and the one in the middle to let. */}
            {[6, 206].map((x) => (
              <g fill="none" key={x} stroke="#9fbdd0" strokeDasharray="5 6" strokeLinecap="round" strokeWidth="2">
                <path d={`M${x + 8} 110V34H${x + 80}V110`} />
                <path d={`M${x} 34H${x + 88}`} />
              </g>
            ))}
            <g transform="translate(74 12) scale(0.76)">
              <rect fill="#fff" height="80" stroke="#0b2a40" strokeWidth="2" width="152" x="24" y="30" />
              <rect fill="#eef6fa" height="34" rx="3" stroke="#0b2a40" strokeWidth="2" width="76" x="38" y="62" />
              <g transform="rotate(-6 76 79)">
                <rect fill="#fff0c4" height="18" rx="2" stroke="#0b2a40" strokeWidth="2" width="48" x="52" y="70" />
                <text fill="#0b2a40" fontFamily="var(--font-azeegle)" fontSize="11" fontWeight="600" textAnchor="middle" x="76" y="83">
                  TO LET
                </text>
              </g>
              <path d="M94 96A9 9 0 0 1 112 96Z" fill="#f6a81f" />
              <path d="M32 96H120" stroke="#0b2a40" strokeLinecap="round" strokeWidth="3" />
              <path d="M132 110V72A14 14 0 0 1 160 72V110" fill="#eef6fa" stroke="#0b2a40" strokeWidth="2" />
              <circle cx="153" cy="92" fill="#0b2a40" r="2" />
              {Array.from({ length: 8 }, (_, i) => (
                <path
                  d={`M${16 + i * 21} 26H${37 + i * 21}V44A10.5 10.5 0 0 1 ${16 + i * 21} 44Z`}
                  fill={i % 2 ? '#fff' : '#cfe6f3'}
                  key={i}
                  stroke="#0b2a40"
                  strokeLinejoin="round"
                  strokeWidth="1.5"
                />
              ))}
            </g>
            <path d="M4 110H296" stroke="#0b2a40" strokeLinecap="round" strokeWidth="3" />
          </svg>
        </div>
      </div>
    </section>
  )
}

export default async function RegisterPage() {
  const companies = await getCompanies()
  const open = companies.filter((company) => company.state === 'registered').map(cardOf)
  const closed = companies.filter((company) => company.state === 'closed').map(cardOf)
  const empty = companies.length === 0

  return (
    <BusinessShell at="register">
      <section className="relative overflow-clip bg-azeegle-sky">
        <Ground />
        <div className="relative mx-auto grid max-w-6xl items-end gap-x-10 px-4 pb-20 pt-8 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:pb-28 md:pt-14">
          <div>
            <h1 className="max-w-[40rem] text-balance font-azeegle text-[2.75rem] font-semibold leading-[1] tracking-[-0.02em] md:text-[4rem]">
              Every company, on one street.
            </h1>
            <p className="mt-5 max-w-[34rem] text-lg leading-relaxed md:text-xl md:leading-relaxed">
              The register of companies on Rulercraft: what each one trades, where it’s at home, whose it is, and where
              its chest shops stand. Players found them. The Government registers them. We do the filing, which we love.
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5 sm:gap-3">
              <Link className={PILL} href={`${DESK_PATH}/new`} prefetch={false}>
                Found a company
              </Link>
              <Link className={PILL_SOFT} href={DESK_PATH} prefetch={false}>
                Your desk
              </Link>
            </div>
          </div>
          <Shopfront awning="lamp" className="hidden h-auto w-64 translate-y-[5.4rem] md:mr-44 md:block lg:w-72" sign="sun" trade="food" />
        </div>
      </section>

      {empty ? (
        <EmptyStreet />
      ) : (
        <section aria-labelledby="street" className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 className={H2} id="street">
              On the street
            </h2>
            <p className={QUIET}>
              {many(open.length, 'company', 'companies')} open{closed.length ? `, ${many(closed.length, 'company', 'companies')} closed` : ''}
            </p>
          </div>
          <div className="mt-6">
            {open.length >= SEARCH_FROM ? (
              <Street companies={open} />
            ) : open.length ? (
              <ul className={STREET}>
                {open.map((company) => (
                  <li key={company.slug}>
                    <CompanyCard company={company} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-[1.1rem] border-2 border-dashed border-[#c5d6e0] px-5 py-6">Every company in the register has closed. The street would like a new one.</p>
            )}
          </div>
          {closed.length ? (
            <div className="mt-12">
              <h2 className="font-azeegle text-xl font-medium" id="closed">
                Shutters down
              </h2>
              <p className={`mt-1 text-[15px] ${QUIET}`}>Out of business, and still in the register.</p>
              <ul className={`mt-4 ${STREET}`}>
                {closed.map((company) => (
                  <li key={company.slug}>
                    <CompanyCard company={company} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      )}

      <HowItWorks first={empty} />
    </BusinessShell>
  )
}
