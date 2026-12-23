import type { Metadata, Viewport } from 'next'
import Link from 'next/link'

import { HOLDING, OWN, SUBSIDIARIES } from '@/business/azeegle'
import { companyHref, DESK_PATH } from '@/business/rules'
import { AZEEGLE_THEME } from '@/components/azeegle/brand'
import { CompanyCard, type CardCompany } from '@/components/business/CompanyCard'
import { businessMeta } from '@/components/business/meta'
import { BusinessShell, Ground } from '@/components/business/Shell'
import { Shopfront } from '@/components/business/Shopfront'
import { Street } from '@/components/business/Street'
import { H2, many, PILL, PILL_SOFT, QUIET, STREET, TAG } from '@/components/business/ui'
import { getCompanies, type CompanyEntry } from '@/lib/businessPages'

export const metadata: Metadata = businessMeta({
  title: 'Azeegle Business · The register of companies',
  description:
    'Every company founded on Rulercraft: what it trades, where it’s at home, whose it is, and its shops on the map. Part of the game: nothing is sold here.',
  path: '/business',
})
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }

/** The same for everyone, and made again when the register changes (src/lib/remakeBusiness.ts). */
export const revalidate = 21600

/** Past this many, the street gets a search and its trades. */
const SEARCH_FROM = 9
/** Under this many, the street's first row isn't full, and the next lot stands in it to let. */
const LOT_UNTIL = 4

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
  { title: 'It’s registered at once', text: 'There’s no queue and nobody to ask: it’s on the street the moment you send it. For a day you can still change the name. Players of any nation may found one.' },
  { title: 'Name names, pin shops', text: 'Say who owns it and who works there: each of them agrees first. Then put your shops on Azeegle Maps, and say roughly what they sell.' },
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

/** A lot to let, between two still to be built. */
function Lots() {
  return (
    <svg aria-hidden="true" className="block h-auto w-full" viewBox="0 22 300 94" xmlns="http://www.w3.org/2000/svg">
      {/* Two lots still to be built, and the one in the middle to let. */}
      {[6, 206].map((x) => (
        <g fill="none" key={x} stroke="#9fbdd0" strokeDasharray="5 6" strokeLinecap="round" strokeWidth="2">
          <path d={`M${x + 8} 110V34H${x + 80}V110`} />
          <path d={`M${x} 34H${x + 88}`} />
        </g>
      ))}
      <g transform="translate(74 26.4) scale(0.76)">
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
  )
}

/** The end of a short street: the next lot is free. Beside a company alone it takes the rest of the row, so the street looks begun and not bare. */
function ToLet({ wide, first = false }: { wide: boolean; /** Nobody but Azeegle is on the street yet. */ first?: boolean }) {
  return (
    <div
      className={`az-shopcard relative flex h-full flex-col justify-between gap-5 rounded-[1.1rem] border-2 border-dashed border-[#9fbdd0] px-5 py-5 transition-colors hover:border-azeegle-sea ${
        wide ? 'lg:grid lg:grid-cols-2 lg:items-center lg:gap-8 lg:px-8' : ''
      }`}
    >
      <div>
        <h3 className={`font-azeegle font-medium leading-snug ${wide ? 'text-2xl' : 'text-xl'}`}>
          <Link className="az-cover text-azeegle-ink" href={`${DESK_PATH}/new`} prefetch={false}>
            {first ? 'The first lot is free.' : wide ? 'The lot next door is free.' : 'This lot is free.'}
          </Link>
        </h3>
        <p className="mt-1.5 leading-relaxed">
          {first
            ? 'So far every company in the register is ours. We went in first, to check that the drawers open. They do. A bakery, a quarry, a paper: if you do it in the game, it can have a name here.'
            : wide
              ? 'A bakery, a quarry, a paper, a company that only owns other companies: if you do it in the game, it can have a name here.'
              : 'It could have your awning over it.'}
        </p>
        <p className="mt-3 font-semibold text-azeegle-sea">
          Found a company <span aria-hidden="true">→</span>
        </p>
      </div>
      <Lots />
    </div>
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
          <Lots />
        </div>
      </div>
    </section>
  )
}

/** Azeegle's own, in the order the Holding lists them. */
const GROUP = [HOLDING, ...SUBSIDIARIES].map(({ slug }) => slug)

/**
 * Azeegle's own companies, apart from the street: the Holding, and under it
 * what it owns. Small, so that five of ours never stand in front of anyone
 * else's one.
 */
function Group({ companies }: { companies: CompanyEntry[] }) {
  const [holding, ...owned] = companies
  const tile = (company: CompanyEntry, lead: boolean) => (
    <div className={`az-shopcard relative flex h-full items-center gap-3.5 rounded-2xl bg-white ${lead ? 'p-4 sm:p-5' : 'px-3.5 py-3'}`}>
      <Shopfront awning={company.awning} className={`h-auto shrink-0 ${lead ? 'w-24 sm:w-28' : 'w-16'}`} closed={company.state === 'closed'} sign={company.sign} trade={company.trade} />
      <div className="min-w-0">
        <h3 className={`font-azeegle font-medium leading-snug [overflow-wrap:anywhere] ${lead ? 'text-2xl' : 'text-lg'}`}>
          <Link className="az-cover text-azeegle-ink" href={companyHref(company.slug)} prefetch={false}>
            {company.name}
          </Link>
        </h3>
        {company.motto ? <p className="text-[15px] leading-snug [overflow-wrap:anywhere]">{company.motto}</p> : null}
        {lead && owned.length && company.slug === HOLDING.slug ? <p className={`mt-1.5 text-[15px] ${QUIET}`}>Owns the other {owned.length === 1 ? 'one' : owned.length === 4 ? 'four' : owned.length}. Makes nothing itself.</p> : null}
      </div>
    </div>
  )
  return (
    <section aria-labelledby="group" className="mt-12 rounded-[1.4rem] bg-azeegle-glow p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="font-azeegle text-2xl font-medium" id="group">
          The Azeegle group
        </h2>
        <p className={`${TAG} !bg-white`}>{many(companies.length, 'company', 'companies')}, all ours</p>
      </div>
      <p className="mt-1.5 max-w-2xl leading-relaxed">We keep the register, and we’re in it{companies.length > 1 ? `, ${['two', 'three', 'four', 'five'][companies.length - 2] ?? companies.length} times` : ''}. We find that reassuring.</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        <li className={owned.length ? 'sm:col-span-2' : undefined}>{tile(holding, true)}</li>
        {owned.map((company) => (
          <li key={company.slug}>{tile(company, false)}</li>
        ))}
      </ul>
    </section>
  )
}

export default async function RegisterPage() {
  const companies = await getCompanies()
  // Ours stand apart, so the street is everyone else's.
  const ours = GROUP.flatMap((slug) => companies.find((company) => company.slug === slug) ?? [])
  const theirs = companies.filter((company) => !OWN.has(company.slug))
  const open = theirs.filter((company) => company.state === 'registered').map(cardOf)
  const closed = theirs.filter((company) => company.state === 'closed').map(cardOf)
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
              its shops stand. Players found them, and they’re registered the same minute. We do the filing, which we love.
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
          <Shopfront awning="lamp" className="hidden h-auto w-72 translate-y-[5.4rem] lg:mr-44 lg:block" sign="sun" trade="food" />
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
            {theirs.length ? (
              <p className={QUIET}>
                {many(open.length, 'company', 'companies')} open{closed.length ? `, ${many(closed.length, 'company', 'companies')} closed` : ''}
              </p>
            ) : null}
          </div>
          <div className="mt-6">
            {open.length >= SEARCH_FROM ? (
              <Street companies={open} />
            ) : (
              <ul className={STREET}>
                {open.map((company) => (
                  <li key={company.slug}>
                    <CompanyCard company={company} />
                  </li>
                ))}
                {open.length < LOT_UNTIL ? (
                  <li className={open.length === 0 ? 'col-span-full' : open.length === 1 ? 'sm:col-start-2 sm:-col-end-1' : undefined}>
                    <ToLet first={theirs.length === 0} wide={open.length < 2} />
                  </li>
                ) : null}
              </ul>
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
          {ours.length ? <Group companies={ours} /> : null}
        </section>
      )}

      <HowItWorks first={empty} />
    </BusinessShell>
  )
}
