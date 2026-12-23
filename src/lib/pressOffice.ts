import type { Payload, Where } from 'payload'

import { hasRole } from '@/access'
import { playerNames } from '@/maps/cartography'
import type { Article, NewsLink, PressLicence, PressSubmission, User } from '@/payload-types'
import { holdsPlace, licenceNumber, LIMITS, type LicenceState, type LinkState, type Outlet } from '@/press/licence'

import { articleHref } from '@/components/site/format'
import { getBranches } from './press'
import { contextHref } from './site'

/**
 * A firm's own page about its licence (/account/press): what it applied
 * for, what was decided and why, and where each of its articles stands.
 * Accounts have no email, so this is where every decision and note is
 * read. Asked as the person signed in, so it holds only what is theirs.
 */

export type OwnLicence = {
  id: number
  name: string
  motto: string | null
  covers: string
  /** With Azeegle: articles in the branch. On its own website: links to it. */
  outlet: Outlet
  website: string | null
  home: string
  people: string
  state: LicenceState
  /** What the Government told them with the decision. */
  reason: string | null
  number: string | null
  appliedAt: string
  decidedAt: string | null
  /** Its nation's branch, once something in it is published. */
  href: string | null
  /** They hold it; otherwise they only write for it. */
  holder: boolean
}

export type OwnPiece = {
  id: number
  title: string
  /**
   * `draft`: with the writer, and with a `href` a change to what's up.
   * `returned`: taken down by the Government, with `note`; only staff put it
   * back. `published`: up, as it stands.
   */
  state: 'draft' | 'returned' | 'published'
  note: string | null
  /** When it got to where it is. */
  at: string
  /** Where readers find it, if they can; for a published one with newer changes too. */
  href: string | null
  editHref: string
  /** To take it down again, while it's up. */
  publication: number | null
}

/** A link of theirs, for a firm that publishes on its own website. */
export type OwnLink = {
  id: number
  title: string
  line: string | null
  url: string
  /** Shown, or taken down by the Government, with `note`; one they took down themselves isn't listed. */
  state: Exclude<LinkState, 'withdrawn'>
  /** Why it was taken down. */
  note: string | null
  at: string
}

export type PressOffice = {
  /** The player a licence would be given to; null when the account has none. */
  player: string | null
  /** Editors and admins decide on licences, in the publishing desk; they don't apply here. */
  staff: boolean
  /** The application or licence that counts now: the one still open, or else the latest. */
  licence: OwnLicence | null
  /** Whether they may apply now, and what stands in the way if not. */
  mayApply: boolean
  why: 'staff' | 'no-player' | 'open' | 'writes' | 'too-many' | null
  pieces: OwnPiece[]
  links: OwnLink[]
  /** Where a new article is begun, for a firm that publishes with Azeegle; null while nothing may be written. */
  writeHref: string | null
  /** Whether they may put up links now. */
  mayLink: boolean
}

const idOf = (value: number | { id: number } | null | undefined) => (typeof value === 'number' ? value : value?.id)
const MONTH_MS = 30 * 86_400_000

export async function getPressOffice(payload: Payload, user: User): Promise<PressOffice> {
  const as = { overrideAccess: false, user, depth: 0, pagination: false, limit: 0 } as const
  const staff = hasRole(user, 'editor', 'admin')
  const player = playerNames(user)[0] ?? null
  const mine: Where = { or: [{ holder: { equals: user.id } }, { writers: { in: [user.id] } }] }
  const { docs: licences } = await payload.find({ collection: 'press-licences', where: mine, sort: '-createdAt', ...as })
  const open = licences.find((licence) => holdsPlace(licence.state))
  const latest = open ?? licences[0]
  const contexts = licences.map((licence) => idOf(licence.context)).filter((id): id is number => id != null)
  const [pieces, links, branches] = await Promise.all([
    contexts.length ? getPieces(payload, as, user, contexts) : [],
    licences.some((licence) => licence.outlet === 'website')
      ? // Nobody but staff may search links by who put them up, so this asks as the site, for their own alone.
        payload.find({ collection: 'news-links', where: { and: [{ submittedBy: { equals: user.id } }, { state: { not_equals: 'withdrawn' } }] }, sort: '-createdAt', depth: 0, pagination: false, limit: 0 }).then(({ docs }) => docs.map(ownLink))
      : [],
    contexts.length ? getBranches() : [],
  ])

  const recent = licences.filter((licence) => idOf(licence.holder) === user.id && Date.now() - Date.parse(licence.createdAt) < MONTH_MS).length
  const why: PressOffice['why'] = staff
    ? 'staff'
    : open
      ? idOf(open.holder) === user.id
        ? 'open'
        : 'writes'
      : !player
        ? 'no-player'
        : recent >= LIMITS.applications
          ? 'too-many'
          : null
  const own = (licence: PressLicence): OwnLicence => {
    const branch = branches.find(({ id }) => id === idOf(licence.context))
    return {
      id: licence.id,
      name: licence.name,
      motto: licence.motto ?? null,
      covers: licence.covers,
      outlet: licence.outlet,
      website: licence.website ?? null,
      home: licence.home,
      people: licence.people,
      state: licence.state,
      reason: licence.reason ?? null,
      number: licenceNumber(licence),
      appliedAt: licence.createdAt,
      decidedAt: licence.decidedAt ?? null,
      href: branch ? contextHref(branch) : null,
      holder: idOf(licence.holder) === user.id,
    }
  }
  return {
    player,
    staff,
    licence: latest ? own(latest) : null,
    mayApply: why === null,
    why,
    pieces,
    links,
    mayLink: latest?.state === 'granted' && latest.outlet === 'website',
    writeHref: latest?.state === 'granted' && latest.outlet === 'azeegle' ? '/admin/collections/articles/create' : null,
  }
}

/**
 * Whoever published an article (by its record), or put up a link, takes it
 * down again; whether there was one of theirs to take down. As the site,
 * since they may change nothing else of a record; it stays, as withdrawn.
 */
export async function withdraw(payload: Payload, user: User, collection: 'press-submissions' | 'news-links', id: number): Promise<boolean> {
  const where: Where = { and: [{ id: { equals: id } }, { submittedBy: { equals: user.id } }, { state: { equals: 'passed' } }] }
  const { totalDocs } = await payload.count({ collection, where })
  if (totalDocs) await payload.update({ collection, id, data: { state: 'withdrawn' }, user, depth: 0 })
  return totalDocs > 0
}

const ownLink = (link: NewsLink): OwnLink => ({
  id: link.id,
  title: link.title,
  line: link.line ?? null,
  url: link.url,
  state: link.state === 'passed' ? 'passed' : 'removed',
  note: link.note ?? null,
  at: link.state === 'passed' ? (link.publishedAt ?? link.createdAt) : (link.decidedAt ?? link.updatedAt),
})

async function getPieces(payload: Payload, as: { overrideAccess: false; user: User; depth: 0; pagination: false; limit: 0 }, user: User, contexts: number[]): Promise<OwnPiece[]> {
  const author: Where = { and: [{ author: { equals: user.id } }, { context: { in: contexts } }] }
  const select = { title: true, slug: true, context: true, updatedAt: true, publishedAt: true, _status: true } as const
  const [{ docs: drafts }, { docs: live }, { docs: entries }] = await Promise.all([
    payload.find({ collection: 'articles', draft: true, where: author, sort: '-updatedAt', select, ...as }),
    payload.find({ collection: 'articles', where: { and: [author, { _status: { equals: 'published' } }] }, select, ...as, depth: 1 }),
    payload.find({ collection: 'press-submissions', where: { submittedBy: { equals: user.id } }, sort: '-createdAt', ...as }),
  ])
  const up = new Map(live.map((article) => [article.id, article as Article]))
  const last = new Map<number, PressSubmission>()
  for (const entry of entries) {
    const id = idOf(entry.article)
    if (id != null && !last.has(id)) last.set(id, entry)
  }
  return drafts.map((article): OwnPiece => {
    const entry = last.get(article.id)
    const published = up.get(article.id)
    const state: OwnPiece['state'] = entry?.state === 'returned' ? 'returned' : article._status === 'published' ? 'published' : 'draft'
    return {
      id: article.id,
      title: article.title || 'Untitled',
      state,
      note: state === 'returned' ? (entry?.note ?? null) : null,
      at: state === 'returned' ? (entry!.decidedAt ?? entry!.updatedAt) : state === 'published' ? (entry?.createdAt ?? article.publishedAt ?? article.updatedAt) : article.updatedAt,
      href: published ? articleHref(published) : null,
      editHref: `/admin/collections/articles/${article.id}`,
      publication: published && entry?.state === 'passed' ? entry.id : null,
    }
  })
}
