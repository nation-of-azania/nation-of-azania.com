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
import { playerAvatar, resolveByline } from '@/components/site/format'
import { LinkButton } from '@/components/site/LinkButton'
import { DoubleRule, SectionHeading } from '@/components/site/SectionHeading'
import { findAbroad, getDrawn, getHoldings, getPlayer, getTrashed, townNames, unplaced, type Holdings as HoldingsOf } from '@/lib/playerPage'
import { getSiteTree } from '@/lib/site'
import { signedIn } from '@/lib/signedIn'
import { mayDraw } from '@/maps/cartography'
import type { Article, Profile, User } from '@/payload-types'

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
 * Their articles, drafts among them. As themselves (overrideAccess: false),
 * so Payload's own access rules decide: only what's theirs comes back.
 */
async function getArticles(payload: Payload, user: User): Promise<{ docs: Article[]; totalDocs: number }> {
  try {
    return await payload.find({
      collection: 'articles',
      where: { author: { equals: user.id } },
      sort: '-updatedAt',
      depth: 1,
      limit: 24,
      overrideAccess: false,
      user,
    })
  } catch {
    return { docs: [], totalDocs: 0 }
  }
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
  // Admins type names in; everyone else proves theirs by walking (PlayerNames).
  const maySetNames = user.role === 'admin'
  const displayName = user.name ?? user.username ?? 'player'

  const asked = getPlayer(payload, user)
  const [player, drawn, articles, trashed] = await Promise.all([
    asked,
    getDrawn(payload, user.id),
    getArticles(payload, user),
    asked.then(({ rights }) => getTrashed(payload, user, rights)),
  ])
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

        <section aria-labelledby="in-the-game">
          <SectionHeading eyebrow="On Rulercraft" id="in-the-game" rule={false} title="You in the game" />
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[repeat(3,minmax(0,1fr))]">
            {player.names.length > 0 ? (
              <PlayerCards abroad={abroad} className="lg:col-span-2" homes={player.homes} names={player.names} />
            ) : (
              <NoPlayer className="lg:col-span-2" />
            )}
            <MapRights abroad={abroad} player={player} />
          </div>
          <PlayerNames names={{ java: user.minecraftName ?? null, bedrock: user.bedrockName ?? null }} />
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
              profiles={profiles}
              self={self}
              user={user}
            />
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
                  added by walking in the game
                </a>
                . If you can’t, an admin can set them for you.
              </>
            )}
          </p>
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 md:grid-cols-[repeat(2,minmax(0,1fr))]">
            {/* A name proved by walking is set beside this form: then it starts again from what's saved. */}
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
        </section>
      </main>
    </div>
  )
}
