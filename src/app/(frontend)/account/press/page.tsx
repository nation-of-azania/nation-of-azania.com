import type { Metadata } from 'next'
import { headers as nextHeaders } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import type { ReactNode } from 'react'
import config from '@payload-config'

import { cn } from '@/blocks/components/shared'
import { MemberHeader } from '@/components/members/MemberHeader'
import { ApplyForm, LICENCE_ID } from '@/components/members/press/ApplyForm'
import { LinkForm } from '@/components/members/press/LinkForm'
import { HandIn, TakeBack, TakeLinkBack } from '@/components/members/press/PieceActions'
import { formatDate, playerAvatar } from '@/components/site/format'
import { LinkButton } from '@/components/site/LinkButton'
import { DoubleRule, SectionHeading } from '@/components/site/SectionHeading'
import { newsOf } from '@/lib/press'
import { getPressOffice, type OwnLicence, type OwnLink, type OwnPiece, type PressOffice } from '@/lib/pressOffice'
import { contextHref, getSiteTree } from '@/lib/site'
import { signedIn } from '@/lib/signedIn'
import { hostOf, LIMITS } from '@/press/licence'
import { WALKS_ON } from '@/maps/walk'
import { WHO_MAY_WRITE } from '@/press/words'

export const metadata: Metadata = { title: 'Your press licence' }
// Reads the session cookie, so it must never be statically cached.
export const dynamic = 'force-dynamic'

/**
 * A foreign firm's own page: where it applies for a licence, reads what was
 * decided and why, and sees where each of its articles stands, or each of
 * its links if it publishes on its own website. There is no
 * email, so every decision and every note sent back is read here. It is
 * in the account's dress, not the press's: this is the firm's side of the
 * counter, and only the person signed in ever sees it.
 */

const textLink = 'font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900'
const label = 'text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500'

/** What each state of a licence is called, and what it means for the firm, said plainly. */
const STANDING: Record<OwnLicence['state'], { word: string; tone: 'wait' | 'good' | 'stop'; means: (licence: OwnLicence) => ReactNode }> = {
  applied: {
    word: 'Waiting for a decision',
    tone: 'wait',
    means: () => (
      <>
        Your application is with the Government. There’s nothing more to do. The answer appears on this page, and
        nowhere else, so look in again.
      </>
    ),
  },
  granted: {
    word: 'Granted',
    tone: 'good',
    means: (licence) =>
      licence.outlet === 'website' ? (
        <>
          Your firm may be linked to from Azeegle News. Hand in a link to an article on your website. The Government
          reads it, then passes it or sends it back with a note. Nothing appears until it has been read.
        </>
      ) : licence.holder ? (
        <>
          Your firm may publish in Azania. Write an article, save it, and hand it in. The Government reads it, then
          publishes it or sends it back with a note. Nothing appears until it has been read.
        </>
      ) : (
        <>
          You write for this firm. Write an article, save it, and hand it in. The Government reads it, then publishes
          it or sends it back with a note.
        </>
      ),
  },
  refused: {
    word: 'Refused',
    tone: 'stop',
    means: () => <>The application was refused, and nothing is published. You may apply again.</>,
  },
  suspended: {
    word: 'Suspended',
    tone: 'stop',
    means: () => (
      <>
        Nothing new is published and nothing can be handed in. What was passed before stays up, under a notice. You
        can still read and edit your drafts.
      </>
    ),
  },
  withdrawn: {
    word: 'Withdrawn',
    tone: 'stop',
    means: () => (
      <>
        The licence has ended. The firm’s articles have been taken down and are kept as drafts, and its links have
        been taken down. You may apply again.
      </>
    ),
  },
}

const TONES = {
  wait: 'border-saffron-500/60 text-saffron-600',
  good: 'border-sea-800 bg-sea-800 text-sand-50',
  stop: 'border-coral-700 text-coral-700',
} as const

function Badge({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em]', TONES[tone])}>
      {children}
    </span>
  )
}

/** The application or licence that counts now: its standing first, then what was said, then what was asked for. */
function Licence({ licence, writeHref }: { licence: OwnLicence; writeHref: string | null }) {
  const standing = STANDING[licence.state]
  const said = licence.state === 'refused' || licence.state === 'suspended' || licence.state === 'withdrawn'
  return (
    <section
      aria-labelledby={`${LICENCE_ID}-name`}
      className="mt-6 scroll-mt-6 border border-sand-300 bg-sand-100/50 p-6 focus:outline-none"
      id={LICENCE_ID}
      tabIndex={-1}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <p className={label}>{licence.holder ? 'Your firm' : 'You write for'}</p>
          <h3 className="mt-1 font-display text-2xl leading-tight text-sea-950 [overflow-wrap:anywhere] md:text-3xl" id={`${LICENCE_ID}-name`}>
            {licence.name}
          </h3>
        </div>
        <Badge tone={standing.tone}>{standing.word}</Badge>
      </div>

      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-700">{standing.means(licence)}</p>

      {licence.reason ? (
        <div className={cn('mt-5 max-w-2xl border-l-4 px-4 py-3', said ? 'border-coral-700 bg-coral-600/5' : 'border-sea-700 bg-sea-100/50')}>
          <p className={cn(label, said && 'text-coral-700')}>What the Government said</p>
          <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-ink-900 [overflow-wrap:anywhere]">{licence.reason}</p>
        </div>
      ) : null}

      <dl className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 border-t border-sand-300 pt-5 text-[15px] leading-relaxed sm:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(4,minmax(0,1fr))]">
        {licence.number ? (
          <div>
            <dt className={label}>Licence No.</dt>
            <dd className="mt-1 font-semibold text-ink-900">{licence.number}</dd>
          </div>
        ) : null}
        <div>
          <dt className={label}>Nation</dt>
          <dd className="mt-1 text-ink-900 [overflow-wrap:anywhere]">{licence.home}</dd>
        </div>
        <div className="min-w-0">
          <dt className={label}>Publishes</dt>
          <dd className="mt-1 text-ink-900 [overflow-wrap:anywhere]">
            {licence.outlet === 'website' ? (
              <>
                On its own website
                {licence.website ? (
                  <>
                    ,{' '}
                    <a className={textLink} href={licence.website} rel="noopener nofollow ugc">
                      {hostOf(licence.website) ?? licence.website}
                    </a>
                  </>
                ) : null}
              </>
            ) : (
              'With Azeegle, in its nation’s branch of Azeegle News'
            )}
          </dd>
        </div>
        <div>
          <dt className={label}>Applied</dt>
          <dd className="mt-1 text-ink-900">{formatDate(licence.appliedAt)}</dd>
        </div>
        {licence.decidedAt ? (
          <div>
            <dt className={label}>Decided</dt>
            <dd className="mt-1 text-ink-900">{formatDate(licence.decidedAt)}</dd>
          </div>
        ) : null}
        {licence.motto ? (
          <div className="sm:col-span-2">
            <dt className={label}>Motto</dt>
            <dd className="mt-1 text-ink-900 [overflow-wrap:anywhere]">{licence.motto}</dd>
          </div>
        ) : null}
        <div className="sm:col-span-2">
          <dt className={label}>What it covers</dt>
          <dd className="mt-1 text-ink-900 [overflow-wrap:anywhere]">{licence.covers}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className={label}>Who runs it</dt>
          <dd className="mt-1 text-ink-900 [overflow-wrap:anywhere]">{licence.people}</dd>
        </div>
      </dl>
      <p className="mt-4 text-xs leading-relaxed text-ink-500">
        These can’t be changed from here. If something is wrong, tell one of Azania’s editors.
      </p>

      {licence.href || writeHref ? (
        <div className="mt-5 flex flex-wrap gap-3">
          {writeHref ? (
            <LinkButton href={writeHref} prefetch={false} variant="primary">
              Write an article
            </LinkButton>
          ) : null}
          {licence.href ? (
            <LinkButton href={licence.href} variant="outline">
              See the branch as readers do
            </LinkButton>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

/** Why there's no form, for those who can't apply and have nothing running. */
function Why({ office }: { office: PressOffice }) {
  const box = 'mt-6 max-w-2xl border border-sand-300 bg-sand-100/50 px-6 py-5 text-[15px] leading-relaxed text-ink-700'
  if (office.why === 'staff') {
    return (
      <p className={box}>
        You’re on Azania’s staff, so you decide on licences and don’t apply for one. Applications and articles that
        are waiting are in the{' '}
        <Link className={textLink} href="/admin/collections/press-licences" prefetch={false}>
          Publishing Desk
        </Link>
        .
      </p>
    )
  }
  if (office.why === 'no-player') {
    return (
      <p className={box}>
        A licence is given to a player, and your account has none yet.{' '}
        <Link className={textLink} href="/account#your-players">
          {WALKS_ON ? 'Add the player you play as' : 'Say which player you are and have an admin confirm it'}
        </Link>
        , then come back here to apply.
      </p>
    )
  }
  if (office.why === 'too-many') {
    return (
      <p className={box}>
        That’s {LIMITS.applications} applications in a month, which is as many as are read. You can apply again a
        month after the first of them.
      </p>
    )
  }
  return null
}

const PIECE: Record<OwnPiece['state'], { word: string; tone: keyof typeof TONES; when: string }> = {
  draft: { word: 'With you', tone: 'wait', when: 'Last saved' },
  submitted: { word: 'Waiting to be read', tone: 'wait', when: 'Handed in' },
  returned: { word: 'Sent back', tone: 'stop', when: 'Sent back' },
  published: { word: 'Published', tone: 'good', when: 'Passed' },
}

function Piece({ piece, mayHandIn }: { piece: OwnPiece; mayHandIn: boolean }) {
  const standing = PIECE[piece.state]
  return (
    <li className="border-b border-sand-300 py-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="font-display text-xl leading-snug text-sea-950 [overflow-wrap:anywhere]">{piece.title}</p>
          <p className="mt-0.5 text-[13px] text-ink-500">
            {standing.when} {formatDate(piece.at)}
            {piece.state === 'draft' && piece.href ? ' · changed since it was published' : null}
          </p>
        </div>
        <Badge tone={standing.tone}>{standing.word}</Badge>
      </div>

      {piece.state === 'returned' ? (
        <div className="mt-3.5 max-w-2xl border-l-4 border-coral-700 bg-coral-600/5 px-4 py-3">
          <p className={cn(label, 'text-coral-700')}>Note from the Government</p>
          <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-ink-900 [overflow-wrap:anywhere]">
            {piece.note ?? 'It was sent back without a note. Ask one of Azania’s editors what to change.'}
          </p>
        </div>
      ) : null}

      <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-500">
        {piece.state === 'draft'
          ? mayHandIn
            ? 'Only you can see it. Hand it in when it’s ready to be read.'
            : 'Only you can see it.'
          : piece.state === 'submitted'
            ? 'It can’t be changed while it waits. Take it back if you want to work on it.'
            : piece.state === 'returned'
              ? mayHandIn
                ? 'Change it as the note asks, save it, and hand it in again.'
                : 'It’s yours to change again.'
              : 'Readers see it as it was passed. If you change it, the change is read before it shows.'}
      </p>

      <div className="mt-3.5 flex flex-wrap items-start gap-2.5">
        {piece.state !== 'submitted' ? (
          <Link
            aria-label={`Edit “${piece.title}”`}
            className="inline-flex min-h-10 items-center justify-center border border-sea-700/40 px-3.5 text-[13px] font-semibold text-sea-800 transition-colors hover:border-sea-700 hover:bg-sea-100/60"
            href={piece.editHref}
            prefetch={false}
          >
            Edit
          </Link>
        ) : null}
        {piece.href ? (
          <Link
            aria-label={`Read “${piece.title}” as published`}
            className="inline-flex min-h-10 items-center justify-center border border-sea-700/40 px-3.5 text-[13px] font-semibold text-sea-800 transition-colors hover:border-sea-700 hover:bg-sea-100/60"
            href={piece.href}
            prefetch={false}
          >
            Read it as published
          </Link>
        ) : null}
        {piece.state === 'submitted' && piece.submission != null ? <TakeBack submission={piece.submission} title={piece.title} /> : null}
        {mayHandIn && (piece.state === 'draft' || piece.state === 'returned') ? (
          <HandIn again={piece.state === 'returned'} article={piece.id} title={piece.title} />
        ) : null}
      </div>
    </li>
  )
}

const LINK: Record<OwnLink['state'], { word: string; tone: keyof typeof TONES; when: string; means: string }> = {
  submitted: { word: 'Waiting to be read', tone: 'wait', when: 'Handed in', means: 'Take it back if you want to change it.' },
  returned: { word: 'Sent back', tone: 'stop', when: 'Sent back', means: 'It isn’t shown. Hand in a new link if the note can be met.' },
  passed: { word: 'Shown in Azeegle News', tone: 'good', when: 'Passed', means: 'Readers see the headline and the line as you gave them, and where the link leads.' },
  removed: { word: 'Taken down', tone: 'stop', when: 'Taken down', means: 'It was shown, and no longer is.' },
}

function OwnedLink({ link }: { link: OwnLink }) {
  const standing = LINK[link.state]
  const noted = link.state === 'returned' || link.state === 'removed'
  return (
    <li className="border-b border-sand-300 py-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="font-display text-xl leading-snug text-sea-950 [overflow-wrap:anywhere]">{link.title}</p>
          {link.line ? <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-ink-700 [overflow-wrap:anywhere]">{link.line}</p> : null}
          <p className="mt-1 text-[13px] [overflow-wrap:anywhere]">
            <a className={textLink} href={link.url} rel="noopener nofollow ugc">
              {link.url}
            </a>
          </p>
          <p className="mt-0.5 text-[13px] text-ink-500">
            {standing.when} {formatDate(link.at)}
          </p>
        </div>
        <Badge tone={standing.tone}>{standing.word}</Badge>
      </div>
      {noted ? (
        <div className="mt-3.5 max-w-2xl border-l-4 border-coral-700 bg-coral-600/5 px-4 py-3">
          <p className={cn(label, 'text-coral-700')}>Note from the Government</p>
          <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-ink-900 [overflow-wrap:anywhere]">
            {link.note ?? 'No note came with it. Ask one of Azania’s editors why.'}
          </p>
        </div>
      ) : null}
      <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-500">{standing.means}</p>
      {link.state === 'submitted' ? (
        <div className="mt-3.5 flex">
          <TakeLinkBack link={link.id} title={link.title} />
        </div>
      ) : null}
    </li>
  )
}

export default async function PressAccountPage() {
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect('/login?next=/account/press')

  const [office, tree] = await Promise.all([getPressOffice(payload, user), getSiteTree()])
  const { licence } = office
  const displayName = user.name ?? user.username ?? 'player'
  const face = office.player ? { name: displayName, avatar: playerAvatar(office.player) } : undefined
  const press = newsOf(tree)
  const rules = press ? `${contextHref(press)}/${WHO_MAY_WRITE.slug}` : null
  const mayHandIn = licence?.state === 'granted'
  const waiting = office.pieces.filter((piece) => piece.state === 'submitted').length

  return (
    <div className="flex min-h-screen flex-col bg-sand-50 text-ink-900">
      <MemberHeader byline={face} name={displayName} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-20 pt-10 md:pt-14">
        <p className="text-sm">
          <Link className={textLink} href="/account">
            ← Your account
          </Link>
        </p>
        <h1 className="mt-4 font-display text-4xl text-sea-950 md:text-5xl">Your press licence</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-500">
          A press firm from another nation can appear in Azeegle News under a licence from Azania’s Government,
          which reads each article or link before it appears. This page is where you apply, and where you read every
          answer: there’s no email.
          {rules ? (
            <>
              {' '}
              <Link className={textLink} href={rules}>
                Who may write in Azania
              </Link>{' '}
              has the rules.
            </>
          ) : null}
        </p>
        <DoubleRule className="mt-6" />

        <section aria-labelledby="licence-heading">
          <SectionHeading eyebrow="Foreign press" id="licence-heading" rule={false} title={licence ? 'Where it stands' : 'Apply for a licence'} />
          {/* Always here, so that what an application turns into is read out when it arrives. */}
          <div aria-live="polite">{licence ? <Licence licence={licence} writeHref={office.writeHref} /> : null}</div>
          {licence || office.mayApply ? null : <Why office={office} />}
        </section>

        {office.mayApply && office.player ? (
          <section aria-labelledby="apply-heading" className={licence ? 'mt-16' : undefined}>
            {licence ? <SectionHeading eyebrow="Start again" id="apply-heading" title="Apply again" /> : <h2 className="sr-only" id="apply-heading">The application</h2>}
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-700">
              Tell the Government who you are and what you’d publish. Staff read it and decide; the answer appears
              here. One firm to an account, and up to {LIMITS.applications} applications in a month.
            </p>
            <ApplyForm player={office.player} />
          </section>
        ) : licence && !office.mayApply && office.why === 'too-many' ? (
          <Why office={office} />
        ) : null}

        {licence && licence.outlet === 'website' && (office.links.length > 0 || office.mayLink) ? (
          <section aria-labelledby="links-heading" className="mt-16">
            <SectionHeading eyebrow="Under your licence" id="links-heading" title="Your links" />
            {office.mayLink ? (
              <>
                <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-700">
                  Hand in a link to an article on {hostOf(licence.website) ?? 'your website'}. Staff read the page it
                  leads to. Azeegle News then shows your headline and line, marked as a link away to your website. Up
                  to {LIMITS.links} in a day.
                </p>
                <LinkForm host={hostOf(licence.website)} />
              </>
            ) : null}
            {office.links.length > 0 ? (
              <ul aria-live="polite" className="mt-8 border-t border-sand-300">
                {office.links.map((link) => (
                  <OwnedLink key={link.id} link={link} />
                ))}
              </ul>
            ) : (
              <p className="mt-8 border border-sand-300 bg-sand-100/50 px-6 py-10 text-center text-[15px] leading-relaxed text-ink-500">
                No links yet. Each one you hand in will be listed here, with where it stands.
              </p>
            )}
          </section>
        ) : null}

        {licence && licence.outlet !== 'website' && (office.pieces.length > 0 || licence.state === 'granted') ? (
          <section aria-labelledby="pieces-heading" className="mt-16">
            <SectionHeading
              action={
                waiting > 0 ? (
                  <p className="text-sm text-ink-500">
                    {waiting} of {LIMITS.waiting} waiting to be read
                  </p>
                ) : undefined
              }
              eyebrow="Under your licence"
              id="pieces-heading"
              title="Your articles"
            />
            {office.pieces.length > 0 ? (
              <ul className="mt-6 border-t border-sand-300">
                {office.pieces.map((piece) => (
                  <Piece key={piece.id} mayHandIn={mayHandIn} piece={piece} />
                ))}
              </ul>
            ) : (
              <p className="mt-6 border border-sand-300 bg-sand-100/50 px-6 py-10 text-center text-[15px] leading-relaxed text-ink-500">
                Nothing written yet. Your drafts and articles will be listed here, with where each one stands.
              </p>
            )}
          </section>
        ) : null}
      </main>
    </div>
  )
}
