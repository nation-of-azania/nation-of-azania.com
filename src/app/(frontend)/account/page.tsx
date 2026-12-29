import type { Metadata } from 'next'
import { headers as nextHeaders } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPayload, type Payload } from 'payload'
import { Suspense } from 'react'
import config from '@payload-config'

import { canUseAdmin } from '@/access/scope'
import { DetailsForm } from '@/components/members/DetailsForm'
import { DrawnPlaces } from '@/components/members/DrawnPlaces'
import { Holdings } from '@/components/members/Holdings'
import { MapRights } from '@/components/members/MapRights'
import { MemberHeader } from '@/components/members/MemberHeader'
import { PasswordForm } from '@/components/members/PasswordForm'
import { NoPlayer, PlayerCards } from '@/components/members/PlayerCards'
import { PlayerNames } from '@/components/members/PlayerNames'
import { TakenAway } from '@/components/members/TakenAway'
import { Writing, type WritingGrant } from '@/components/members/Writing'
import { Confirmed, YourPlayer } from '@/components/members/YourPlayer'
import { articleHref, playerAvatar, resolveByline } from '@/components/site/format'
import { LinkButton } from '@/components/site/LinkButton'
import { DoubleRule, SectionHeading } from '@/components/site/SectionHeading'
import { findAbroad, getDrawn, getHoldings, getPlayer, getTrashed, townNames, unplaced, type Holdings as HoldingsOf } from '@/lib/playerPage'
import { claimOf } from '@/lib/claims'
import { getSiteTree } from '@/lib/site'
import { signedIn } from '@/lib/signedIn'
import { mayDraw } from '@/maps/cartography'
import { WALKS_ON } from '@/maps/walk'
import type { Article, Profile, User } from '@/payload-types'
import { holdsPlace, type LicenceState } from '@/press/licence'

export const metadata: Metadata = { title: 'Your account' }
// Reads the session cookie, so it must never be statically cached.
export const dynamic = 'force-dynamic'

/**
 * The page of whoever is signed in, and nobody else's: a player of
 * Rulercraft, from Azania or any other nation, who may never write a word.
 * So it's about the player first (who they are in the game, what they may
 * do on the map, what they drew there), about writing only for those who
 * write, and the settings come last.
 */

const idOf = (value: number | { id: number } | null | undefined) =>
  value == null ? undefined : typeof value === 'number' ? value : value.id

/**
 * Their articles as they last saved them, drafts among them, with where
 * readers find the ones that are published. As themselves (overrideAccess:
 * false), so Payload's own access rules decide: only what's theirs comes
 * back. The latest version is read, so a title changed since publication
 * shows as it now is; a second, small read says which of them are up.
 */
async function getArticles(payload: Payload, user: User): Promise<{ docs: Article[]; totalDocs: number; live: Map<number, string> }> {
  try {
    const found = await payload.find({
      collection: 'articles',
      draft: true,
      where: { author: { equals: user.id } },
      sort: '-updatedAt',
      depth: 1,
      limit: 24,
      overrideAccess: false,
      user,
    })
    const ids = found.docs.map((article) => article.id)
    const { docs: up } = ids.length
      ? await payload.find({
          collection: 'articles',
          where: { and: [{ id: { in: ids } }, { _status: { equals: 'published' } }] },
          select: { slug: true, context: true },
          depth: 1,
          limit: ids.length,
          pagination: false,
          overrideAccess: false,
          user,
        })
      : { docs: [] }
    return { docs: found.docs, totalDocs: found.totalDocs, live: new Map(up.map((article) => [article.id, articleHref(article)])) }
  } catch {
    return { docs: [], totalDocs: 0, live: new Map() }
  }
}

/** Their application or licence for a foreign press firm, if they have one: its name and how it stands, for the way in to its page. */
async function getPressLine(payload: Payload, user: User): Promise<{ name: string; state: LicenceState } | null> {
  try {
    const { docs } = await payload.find({
      collection: 'press-licences',
      where: { or: [{ holder: { equals: user.id } }, { writers: { in: [user.id] } }] },
      sort: '-createdAt',
      select: { name: true, state: true },
      depth: 0,
      limit: 5,
      pagination: false,
      overrideAccess: false,
      user,
    })
    const licence = docs.find((doc) => holdsPlace(doc.state)) ?? docs[0]
    return licence ? { name: licence.name, state: licence.state } : null
  } catch {
    return null
  }
}

const PRESS_WORDS: Record<LicenceState, string> = {
  applied: 'waiting for a decision',
  granted: 'granted',
  refused: 'refused',
  suspended: 'suspended',
  withdrawn: 'withdrawn',
}

/** Their byline profiles. depth 1 populates an uploaded avatar, so the credit shows as it does on an article. */
async function getProfiles(payload: Payload, user: User): Promise<Profile[]> {
  try {
    const { docs } = await payload.find({
      collection: 'profiles',
      where: { owner: { equals: user.id } },
      sort: 'createdAt',
      depth: 1,
      limit: 12,
      overrideAccess: false,
      user,
    })
    return docs
  } catch {
    return []
  }
}

async function TheirPlaces({ holdings, both }: { holdings: Promise<HoldingsOf>; both: boolean }) {
  return <Holdings both={both} holdings={await holdings} />
}

export default async function AccountPage() {
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect('/login?next=/account')

  const hasDesk = canUseAdmin(user)
  // Admins type names in; everyone else proves theirs by walking, or while walks are off asks an admin (PlayerNames).
  const maySetNames = user.role === 'admin'
  const displayName = user.name ?? user.username ?? 'player'

  const asked = getPlayer(payload, user)
  const [player, drawn, articles, press, trashed, waiting] = await Promise.all([
    asked,
    getDrawn(payload, user.id),
    getArticles(payload, user),
    getPressLine(payload, user),
    asked.then(({ rights }) => getTrashed(payload, user, rights)),
    // For admins: how many accounts from an open invitation wait to be confirmed (src/lib/claims.ts).
    maySetNames
      ? payload
          .count({ collection: 'users', where: { claimCode: { exists: true } } })
          .then(({ totalDocs }) => totalDocs)
          .catch(() => 0)
      : 0,
  ])
  // Nobody has proved or confirmed a player for this account, and walks are off: they say who they are, and post a code (YourPlayer).
  const asksWho = !WALKS_ON && !maySetNames && player.names.length === 0
  // Not waited for: the names that live abroad arrive after the page (PlayerCards, MapRights).
  const abroad = findAbroad(payload, unplaced(player), player.ours)
  const holdings = getHoldings(payload, player)
  const towns = townNames(drawn?.items ?? [])
  const { rank, towns: own, actsAs } = player.rights

  // Someone who lost their grants keeps the list of what they wrote.
  const writes = hasDesk || articles.totalDocs > 0
  const [profiles, tree] = writes ? await Promise.all([getProfiles(payload, user), getSiteTree()]) : [[], null]
  const contextName = (value: number | { id: number } | null | undefined) => {
    const context = tree?.byId.get(idOf(value) ?? -1)
    return context?.label ?? context?.name
  }
  const grants = (user.contextAccess ?? []).flatMap((grant): WritingGrant[] => {
    const name = contextName(grant.context)
    return name && grant.level ? [{ name, level: grant.level }] : []
  })
  // As the site would credit them without a byline profile: display name, and their head if they have a Java name.
  const self = resolveByline({ author: user, byline: null }) ?? { name: displayName }
  const face = player.names[0] ? { name: displayName, avatar: playerAvatar(player.names[0]) } : self

  return (
    <div className="flex min-h-screen flex-col bg-sand-50 text-ink-900">
      <MemberHeader byline={face} name={displayName} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-20 pt-10 md:pt-14">
        <h1 className="font-display text-4xl text-sea-950 [overflow-wrap:anywhere] md:text-5xl">Hello, {displayName}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-500">This is your page. Only you can see it.</p>
        <DoubleRule className="mt-6" />
        {waiting > 0 ? (
          <p className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-l-4 border-saffron-500 bg-saffron-100 px-4 py-3 text-[15px] leading-relaxed text-ink-700">
            <span>
              <strong className="font-semibold text-ink-900">{waiting === 1 ? 'One new account waits' : `${waiting} new accounts wait`}</strong> for
              you to confirm who they are.
            </span>
            <LinkButton href="/confirm" prefetch={false} variant="primary">
              Confirm players
            </LinkButton>
          </p>
        ) : null}

        <section aria-labelledby="in-the-game">
          <SectionHeading eyebrow="On Rulercraft" id="in-the-game" rule={false} title="You in the game" />
          {player.names.length > 0 && !maySetNames ? (
            <div className="mt-6">
              <Confirmed names={player.names} />
            </div>
          ) : null}
          <div className={`${player.names.length > 0 && !maySetNames ? '' : 'mt-6 '}grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[repeat(3,minmax(0,1fr))]`}>
            {player.names.length > 0 ? (
              <PlayerCards abroad={abroad} className="lg:col-span-2" homes={player.homes} names={player.names} />
            ) : asksWho ? (
              <YourPlayer claim={claimOf(user)} className="lg:col-span-2" />
            ) : (
              <NoPlayer className="lg:col-span-2" />
            )}
            <MapRights abroad={abroad} player={player} />
          </div>
          {asksWho ? null : <PlayerNames names={{ java: user.minecraftName ?? null, bedrock: user.bedrockName ?? null }} own={maySetNames} />}
        </section>

        <section aria-labelledby="your-places" className="mt-16">
          <SectionHeading
            action={
              drawn && drawn.count > 0 ? (
                <p className="text-sm text-ink-500">{drawn.count.toLocaleString('en-GB')} so far</p>
              ) : undefined
            }
            eyebrow="On Azeegle Maps"
            id="your-places"
            title="What you’ve drawn"
          />
          <DrawnPlaces drawn={drawn} mayDraw={mayDraw(rank, own) || actsAs.length > 0} towns={towns} />
          <TakenAway trashed={trashed ?? []} />
        </section>

        {player.names.length > 0 ? (
          <section aria-labelledby="places-you-own" className="mt-16">
            <SectionHeading eyebrow="By a mayor’s word" id="places-you-own" title="Places you own" />
            <Suspense fallback={<p className="mt-6 text-sm text-ink-500">Looking up whose place is whose…</p>}>
              <TheirPlaces both={player.names.length > 1} holdings={holdings} />
            </Suspense>
          </section>
        ) : null}

        {/* Azeegle Business: only the way there. The desk reads what it needs itself. */}
        <p className="mt-10 border-t border-sand-300 pt-5 text-[15px] leading-relaxed text-ink-500">
          Run a company in the game, or want to found one?{' '}
          <Link className="font-semibold text-sea-800 underline underline-offset-4 hover:text-sea-950" href="/business/desk" prefetch={false}>
            Your desk at Azeegle Business
          </Link>{' '}
          keeps your companies, and whatever is waiting for your word.
        </p>

        {/* Azeegle Pass: only the way there. The pass asks for its own stamps. */}
        <p className="mt-5 border-t border-sand-300 pt-5 text-[15px] leading-relaxed text-ink-500">
          Been somewhere?{' '}
          <Link className="font-semibold text-sea-800 underline underline-offset-4 hover:text-sea-950" href="/pass" prefetch={false}>
            Your Azeegle Pass
          </Link>{' '}
          keeps a stamp from every place you’ve stood at and pressed.
        </p>

        {writes ? (
          <section aria-labelledby="your-writing" className="mt-16">
            <SectionHeading
              action={
                hasDesk ? (
                  <LinkButton className="max-sm:mt-2" href="/admin" prefetch={false} variant="primary">
                    Open the Publishing Desk
                  </LinkButton>
                ) : undefined
              }
              eyebrow="In the papers"
              id="your-writing"
              title="Your writing"
            />
            <Writing
              articles={articles.docs}
              contextName={contextName}
              count={articles.totalDocs}
              grants={grants}
              hasDesk={hasDesk}
              live={articles.live}
              profiles={profiles}
              self={self}
              user={user}
            />
          </section>
        ) : null}

        {press ? (
          <section aria-labelledby="your-press" className="mt-16">
            <SectionHeading eyebrow="Foreign press" id="your-press" title="Your press licence" />
            <div className="mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border border-sand-300 bg-sand-100/50 px-6 py-5">
              <p className="min-w-0 text-[15px] leading-relaxed text-ink-700">
                <span className="font-semibold text-ink-900 [overflow-wrap:anywhere]">{press.name}</span>: {PRESS_WORDS[press.state]}.
                Decisions and notes about your articles are read on its page; there’s no email.
              </p>
              <LinkButton href="/account/press" prefetch={false} variant="outline">
                Open your press page
              </LinkButton>
            </div>
          </section>
        ) : null}

        <section aria-labelledby="your-account" className="mt-16">
          <SectionHeading eyebrow="Your account" id="your-account" title="Settings" />
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-500">
            You sign in as <span className="font-semibold text-ink-900 [overflow-wrap:anywhere]">{user.username}</span>.
            {maySetNames ? null : (
              <>
                {' '}
                Your player names are{' '}
                <a className="font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900" href="#your-players">
                  {WALKS_ON ? 'added by walking in the game' : asksWho ? 'added once an admin has confirmed who you are' : 'added and changed by an admin'}
                </a>
                .{WALKS_ON ? ' If you can’t, an admin can set them for you.' : null}
              </>
            )}
          </p>
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 md:grid-cols-[repeat(2,minmax(0,1fr))]">
            {/* A name proved by walking, or added by an admin, is set beside this form: then it starts again from what's saved. */}
            <DetailsForm
              key={`${user.minecraftName ?? ''}|${user.bedrockName ?? ''}`}
              bedrockName={user.bedrockName ?? ''}
              minecraftName={user.minecraftName ?? ''}
              name={user.name}
              playerNamesLocked={!maySetNames}
              writes={writes}
            />
            <PasswordForm username={user.username} />
          </div>
          {press || user.role === 'admin' || user.role === 'editor' ? null : (
            <p className="mt-8 text-sm leading-relaxed text-ink-500">
              Do you run a press firm in another nation?{' '}
              <Link className="font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900" href="/account/press" prefetch={false}>
                Apply for a licence to publish in Azania
              </Link>
              .
            </p>
          )}
        </section>
      </main>
    </div>
  )
}
