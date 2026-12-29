import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { HOLDING, OWN } from '@/business/azeegle'
import { BUSINESS_PATH, companyHref, TRADES } from '@/business/rules'
import { AZEEGLE_THEME } from '@/components/azeegle/brand'
import { businessMeta } from '@/components/business/meta'
import { Head } from '@/components/business/Player'
import { Papers } from '@/components/business/Papers'
import { BusinessShell, Ground } from '@/components/business/Shell'
import { Shopfront } from '@/components/business/Shopfront'
import { OwnershipTree, ownership } from '@/components/business/Tree'
import { CARD, day, H2, many, PILL, QUIET, TAG } from '@/components/business/ui'
import { Wares } from '@/components/business/Wares'
import { BookCover } from '@/components/pass/BookCover'
import { getCompanies, getCompany, type CompanyPage, type ShopLine } from '@/lib/businessPages'
import { PlaceIcon } from '@/maps/icons'
import { PLACE_CATEGORIES } from '@/maps/registry'
import { bookHref } from '@/pass/books'

/** The same for everyone; made on its first visit, and again when the register changes (src/lib/remakeBusiness.ts). */
export const revalidate = 21600
export const generateStaticParams = () => []

export const viewport: Viewport = { themeColor: AZEEGLE_THEME }

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const company = await getCompany(slug)
  if (!company) return { title: { absolute: 'Not in the register · Azeegle Business' }, robots: { index: false } }
  const what = `${TRADES[company.trade]}${company.town ? `, at home in ${company.town.name}` : ''}`
  return businessMeta({
    title: `${company.name} · Azeegle Business`,
    description: `${company.motto ? `${company.motto} ` : ''}${what}. A company in the register of Azeegle Business, part of the game on Rulercraft.`,
    path: companyHref(company.slug),
  })
}

const LINK = 'font-semibold text-azeegle-sea underline decoration-azeegle-sky decoration-2 underline-offset-4 hover:decoration-azeegle-sea'

function Shop({ shop }: { shop: ShopLine }) {
  return (
    <li className={`az-shopcard relative flex flex-col overflow-hidden ${CARD} transition-colors hover:border-azeegle-shoal`}>
      {shop.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- the size the map made already, straight from storage
        <img alt={shop.photo.alt} className="aspect-[16/9] w-full bg-azeegle-haze object-cover" decoding="async" loading="lazy" src={shop.photo.card} />
      ) : null}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          {/* One under construction is its pin in outline, as the map draws it. */}
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${shop.underConstruction ? 'border-2 border-dashed border-azeegle-sea bg-white text-azeegle-sea' : 'bg-azeegle-sea text-white'}`}
          >
            <PlaceIcon category={shop.category} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="font-azeegle text-xl font-medium leading-snug [overflow-wrap:anywhere]">
              <Link className="az-cover text-azeegle-ink" href={shop.href} prefetch={false}>
                {shop.name}
              </Link>
            </h3>
            <p className={`text-[15px] ${QUIET}`}>
              {PLACE_CATEGORIES[shop.category].label}
              {shop.town ? ` in ${shop.town.name}` : ''}
              {shop.underConstruction ? ', under construction' : ''} · x {Math.round(shop.point.x)}, z {Math.round(shop.point.z)}
            </p>
          </div>
        </div>
        {shop.hours ? (
          <p className="text-[15px] [overflow-wrap:anywhere]">
            <span className={QUIET}>{shop.underConstruction ? 'Once open ' : 'Open '}</span>
            {shop.hours}
          </p>
        ) : null}
        <Wares most={8} wares={shop.wares} />
        <p className="mt-auto pt-1 text-[15px] font-semibold text-azeegle-sea">
          See it on the map <span aria-hidden="true">→</span>
        </p>
      </div>
    </li>
  )
}

/** One of Azeegle's own: where its business is on this site, in place of shops on the map. */
function Whereabouts({ slug }: { slug: string }) {
  const at = OWN.get(slug)?.at
  return (
    <section aria-labelledby="whereabouts">
      <h2 className={H2} id="whereabouts">
        Where it does business
      </h2>
      {at ? (
        <>
          <p className="mt-2 max-w-2xl leading-relaxed">{slug === HOLDING.slug ? 'Everywhere on this site, through the companies it owns.' : 'On this very site. We like to keep things close.'}</p>
          <p className="mt-4">
            <Link className={PILL} href={at.href} prefetch={false}>
              {at.label} <span aria-hidden="true">→</span>
            </Link>
          </p>
        </>
      ) : (
        <p className="mt-4 max-w-2xl rounded-[1.1rem] border-2 border-dashed border-[#c5d6e0] px-5 py-5 leading-relaxed">The rest of this entry is filed elsewhere.</p>
      )}
    </section>
  )
}

function Owners({ company }: { company: CompanyPage }) {
  if (!company.owners.length) return <p className={QUIET}>Nobody is named as its owner.{OWN.has(company.slug) ? ' We checked every drawer.' : ''}</p>
  const said = company.owners.reduce((sum, owner) => sum + (owner.share ?? 0), 0)
  return (
    <>
      <ul className="divide-y divide-dashed divide-[#c5d6e0]">
        {company.owners.map((owner) => (
          <li className="flex items-center gap-3 py-2.5" key={owner.id}>
            {owner.player !== null ? (
              <Head name={owner.player} size={32} />
            ) : (
              <Shopfront awning={owner.company.awning} className="h-8 w-auto shrink-0" low sign={owner.company.sign} trade={owner.company.trade} />
            )}
            <span className="min-w-0 flex-1">
              {owner.player !== null ? (
                <span className="block font-semibold [overflow-wrap:anywhere]">{owner.player}</span>
              ) : (
                <Link className={`${LINK} inline-block py-1 [overflow-wrap:anywhere]`} href={companyHref(owner.company.slug)} prefetch={false}>
                  {owner.company.name}
                </Link>
              )}
              {owner.role ? <span className={`block text-[15px] [overflow-wrap:anywhere] ${QUIET}`}>{owner.role}</span> : null}
            </span>
            {owner.share !== null ? <span className="shrink-0 font-azeegle text-xl font-medium tabular-nums">{owner.share}%</span> : null}
          </li>
        ))}
      </ul>
      {said > 0 && said < 100 ? <p className={`mt-2 text-[15px] ${QUIET}`}>Nobody has said whose the other {100 - said}% is.</p> : null}
    </>
  )
}

export default async function CompanyPageRoute({ params }: Props) {
  const { slug } = await params
  const company = await getCompany(slug)
  if (!company) notFound()
  // The register again, from the same read: for the picture of who owns whom.
  const picture = ownership(company, await getCompanies())
  const closed = company.state === 'closed'
  /** One of Azeegle's own: where it is on this site stands in for shops on the map. */
  const own = OWN.has(company.slug)
  const shares = [...company.owners, ...company.owns].some((tie) => tie.share !== null)
  const registered = day(company.registeredAt)
  const closedOn = day(company.closedAt)

  return (
    <BusinessShell>
      <section className="relative overflow-clip bg-azeegle-sky">
        <Ground className="h-10 md:h-14" />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-3 sm:px-6 md:pb-24 md:pt-6">
          <p>
            <Link className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold hover:text-azeegle-sea" href={BUSINESS_PATH} prefetch={false}>
              <span aria-hidden="true">←</span> The register
            </Link>
          </p>
          <div className="mt-2 grid items-center gap-x-10 gap-y-5 sm:grid-cols-[13rem_minmax(0,1fr)] md:grid-cols-[17rem_minmax(0,1fr)]">
            <div className="az-shopcard mx-auto w-full max-w-[15rem] rounded-[1.25rem] bg-white/70 px-5 pt-3 sm:max-w-none">
              <Shopfront awning={company.awning} className="block h-auto w-full" closed={closed} sign={company.sign} trade={company.trade} />
            </div>
            <div className="min-w-0">
              <h1 className="text-balance font-azeegle text-[2.5rem] font-semibold leading-[1.02] tracking-[-0.02em] [overflow-wrap:anywhere] md:text-[3.5rem]">
                {company.name}
              </h1>
              {company.motto ? <p className="mt-3 max-w-xl text-xl leading-snug [overflow-wrap:anywhere] md:text-2xl">{company.motto}</p> : null}
              <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px]">
                <span className={`${TAG} !bg-white`}>{TRADES[company.trade]}</span>
                {company.town ? (
                  <Link className="inline-flex min-h-11 items-center font-semibold underline decoration-azeegle-shoal decoration-2 underline-offset-4 hover:text-azeegle-sea" href={company.town.href} prefetch={false}>
                    {company.town.name}
                  </Link>
                ) : null}
                {registered ? <span>Registered {registered}</span> : null}
              </p>
              {closed ? (
                <p className="mt-3 inline-block rounded-xl border-2 border-dashed border-azeegle-ink/40 bg-white/70 px-4 py-2.5 font-semibold">
                  Closed{closedOn ? ` since ${closedOn}` : ''}. The shutters are down, and the register remembers.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-x-10 gap-y-10 px-4 py-10 sm:px-6 md:py-14 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-12">
          {company.about ? (
            <section aria-labelledby="about">
              <h2 className={H2} id="about">
                In its own words
              </h2>
              <div className="mt-4 max-w-2xl space-y-4 text-lg leading-relaxed [overflow-wrap:anywhere]">
                {company.about.split(/\n{2,}/).map((paragraph, i) => (
                  <p className="whitespace-pre-line" key={i}>
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ) : null}

          {own ? <Whereabouts slug={company.slug} /> : null}

          {/* A company whose business is a paper isn't told it has no shop. */}
          {company.places.length || (!closed && !own && !company.papers.length) ? (
            <section aria-labelledby="shops">
              <h2 className={H2} id="shops">
                {company.places.length ? `On the map: ${many(company.places.length, 'shop')}` : 'On the map'}
              </h2>
              {company.places.length ? (
                <>
                  <p className={`mt-2 max-w-2xl ${QUIET}`}>
                    Where to find it in the game, and roughly what it sells.
                    {company.places.some((shop) => shop.wares.some((ware) => ware.chest)) ? ' What’s marked “Chest shop” you can buy there, in the game.' : ''}
                  </p>
                  <ul className={`mt-5 grid gap-4 ${company.places.length > 1 ? 'md:grid-cols-2' : ''}`}>
                    {company.places.map((shop) => (
                      <Shop key={shop.id} shop={shop} />
                    ))}
                  </ul>
                </>
              ) : (
                <p className="mt-4 max-w-2xl rounded-[1.1rem] border-2 border-dashed border-[#c5d6e0] px-5 py-5 leading-relaxed">
                  It has no shop on Azeegle Maps yet. Whoever keeps it can put one there, with roughly what it sells.
                </p>
              )}
            </section>
          ) : null}

          {/* Only a company that gives a tour out says anything about tours. */}
          {company.books.length ? (
            <section aria-labelledby="books">
              <h2 className={H2} id="books">
                {company.books.length === 1 ? 'Its stamp book' : `Its stamp books: ${company.books.length} tours`}
              </h2>
              <p className={`mt-2 max-w-2xl ${QUIET}`}>
                {company.books.length === 1 ? 'A tour' : 'Tours'} for Azeegle Pass: pick the book up in the game, collect a stamp at each of its places, and it’s sealed with a number. Walking is not included.
              </p>
              <ul className={`mt-5 grid gap-4 ${company.books.length > 1 ? 'md:grid-cols-2' : ''}`}>
                {company.books.map((book) => (
                  <li className={`az-shopcard relative flex items-center gap-4 p-4 ${CARD} transition-colors hover:border-azeegle-shoal`} key={book.key}>
                    <BookCover book={book} className="w-24 shrink-0 sm:w-28" hidden />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-azeegle text-xl font-medium leading-snug [overflow-wrap:anywhere]">
                        <Link className="az-cover text-azeegle-ink" href={bookHref(book.key)} prefetch={false}>
                          {book.name}
                        </Link>
                      </h3>
                      <p className={`text-[15px] ${QUIET}`}>A tour of {many(book.places.length, 'place')}</p>
                      {book.blurb ? <p className="mt-1.5 line-clamp-3 text-[15px] leading-snug [overflow-wrap:anywhere]">{book.blurb}</p> : null}
                      <p className="mt-2 text-[15px] font-semibold text-azeegle-sea">
                        Open the book <span aria-hidden="true">→</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <Papers name={company.name} papers={company.papers} />

          {picture.deep ? (
            <section aria-labelledby="picture">
              <h2 className={H2} id="picture">
                Who owns whom
              </h2>
              <p className={`mt-2 max-w-2xl ${QUIET}`}>Companies may own companies. This follows the register all the way up, and all the way down.</p>
              <div className={`mt-5 grid gap-x-8 gap-y-6 p-4 sm:p-5 ${CARD} ${picture.up.length && picture.down.length ? 'md:grid-cols-2' : ''}`}>
                {picture.up.length ? <OwnershipTree label="belongs to" name={company.name} nodes={picture.up} /> : null}
                {picture.down.length ? <OwnershipTree label="owns" name={company.name} nodes={picture.down} /> : null}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="owners" className={`${CARD} p-4 sm:p-5`}>
            <h2 className="font-azeegle text-[1.4rem] font-medium" id="owners">
              Whose it is
            </h2>
            <div className="mt-1.5">
              <Owners company={company} />
            </div>
          </section>

          {company.staff.length ? (
            <section aria-labelledby="people" className={`${CARD} p-4 sm:p-5`}>
              <h2 className="font-azeegle text-[1.4rem] font-medium" id="people">
                Who works there
              </h2>
              <ul className="mt-1.5 divide-y divide-dashed divide-[#c5d6e0]">
                {company.staff.map((person) => (
                  <li className="flex items-center gap-3 py-2.5" key={person.id}>
                    <Head name={person.player} size={32} />
                    <span className="min-w-0">
                      <span className="block font-semibold [overflow-wrap:anywhere]">{person.player}</span>
                      {person.role ? <span className={`block text-[15px] [overflow-wrap:anywhere] ${QUIET}`}>{person.role}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {company.owns.length ? (
            <section aria-labelledby="owns" className={`${CARD} p-4 sm:p-5`}>
              <h2 className="font-azeegle text-[1.4rem] font-medium" id="owns">
                What it owns
              </h2>
              <ul className="mt-1.5 divide-y divide-dashed divide-[#c5d6e0]">
                {company.owns.map((owned) => (
                  <li className="flex items-center gap-3 py-2" key={owned.company.id}>
                    <Shopfront awning={owned.company.awning} className="h-8 w-auto shrink-0" closed={owned.state === 'closed'} low sign={owned.company.sign} trade={owned.company.trade} />
                    <span className="min-w-0 flex-1">
                      <Link className={`${LINK} inline-block py-1.5 [overflow-wrap:anywhere]`} href={companyHref(owned.company.slug)} prefetch={false}>
                        {owned.company.name}
                      </Link>
                      {owned.state === 'closed' ? <span className={`block text-[15px] ${QUIET}`}>Closed</span> : null}
                    </span>
                    {owned.share !== null ? <span className="shrink-0 font-azeegle text-xl font-medium tabular-nums">{owned.share}%</span> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="facts" className="rounded-[1.1rem] bg-azeegle-haze p-4 sm:p-5">
            <h2 className="font-azeegle text-[1.4rem] font-medium" id="facts">
              In the register
            </h2>
            <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[15px]">
              <dt className={QUIET}>Trade</dt>
              <dd className="font-semibold">{TRADES[company.trade]}</dd>
              <dt className={QUIET}>At home in</dt>
              <dd className="font-semibold">{company.town ? company.town.name : 'No fixed home'}</dd>
              <dt className={QUIET}>Registered</dt>
              <dd className="font-semibold">{registered ?? 'Before records began'}</dd>
              {closed ? (
                <>
                  <dt className={QUIET}>Closed</dt>
                  <dd className="font-semibold">{closedOn ?? 'Yes'}</dd>
                </>
              ) : null}
              <dt className={QUIET}>Filed by</dt>
              <dd className="font-semibold">{own ? 'Itself, twice, to be safe' : 'Azeegle, twice, to be safe'}</dd>
            </dl>
            {shares ? <p className={`mt-3 text-sm leading-relaxed ${QUIET}`}>A share is a word between players, written down. It has no price.</p> : null}
          </section>
        </aside>
      </div>
    </BusinessShell>
  )
}
