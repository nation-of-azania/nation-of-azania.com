import { sql } from '@payloadcms/db-postgres'
import { APIError, commitTransaction, initTransaction, killTransaction, type PayloadRequest, type Where } from 'payload'

import { hasRole } from '../access'
import { worldTowns } from '../access/standing'
import {
  FOUNDED_MAX,
  FRESH_MS,
  isFresh,
  isPublic,
  isReserved,
  KEPT_MAX,
  line,
  nameKey,
  readShare,
  readWords,
  REASON_MAX,
  prose,
  ROLE_MAX,
  slugOf,
  TIES_MAX,
  wouldCircle,
  type CompanyWords,
} from '../business/rules'
import { SERVERS_OWN } from '../collections/maps/shared'
import { playerNames } from '../maps/cartography'
import { actingNames, isOneOf, isPlayerName } from '../maps/standing'
import { BOOK_ACTS, type BookAct } from '../pass/books'
import type { Company, CompanyTie } from '../payload-types'

import { doBook } from './companyBooks'

/**
 * What players do with their companies (src/business/rules.ts), each a
 * request to /business/act. The rules:
 *
 * - anyone with a player's name on their account founds one, and it's
 *   registered there and then, with them as its owner. Nobody reads it
 *   first, so a name that would pass for Azeegle's or the Government's is
 *   an admin's to give, and an admin may strike a company afterwards;
 * - its keeper, the account that founded it or was handed it, writes its
 *   page and names its owners and people. Its name is the register's: after
 *   the first day only an admin changes it, and only until then can its keeper
 *   take it out again;
 * - the register says whose a company is: its keeper can't take off the last
 *   owner it shows;
 * - nobody is put on a page without their word: a player named agrees from
 *   their own account, and a company named as owner by its keeper. An admin
 *   may agree for a player who has no account. What's said of someone who agreed
 *   can't be changed behind their back: a new role or share asks them again;
 * - whoever is named may leave at any time, and no company comes to own
 *   itself, through however many others;
 * - its name on a shop of the map or on a foreign paper is there by a keeper's
 *   word, and its keeper takes it off again;
 * - it may give out stamp books for Azeegle Pass (./companyBooks.ts).
 *
 * An editor is a player like any other here: only admins have a say over
 * companies they don't keep.
 *
 * Changes to the register run one at a time, in a transaction of their own
 * (`alone`), so two at once can't share out more than the whole, close a
 * circle or go past a limit.
 */

export const refuse = (message: string, status = 403, field?: string) => new APIError(message, status, field ? { field } : null, true)
export const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : typeof (value as { id?: unknown } | null)?.id === 'number' ? (value as { id: number }).id : null

export type BusinessAct =
  | 'found' | 'edit' | 'discard' | 'close' | 'reopen'
  | 'strike' | 'restore'
  | 'name' | 'change' | 'agree' | 'drop'
  | 'offer' | 'unoffer' | 'take'
  | 'unlink'
  | BookAct
export const ACTS: readonly BusinessAct[] = [
  'found', 'edit', 'discard', 'close', 'reopen', 'strike', 'restore',
  'name', 'change', 'agree', 'drop', 'offer', 'unoffer', 'take', 'unlink',
  ...BOOK_ACTS,
]
export type Sent = Record<string, unknown>
export type Answer = { company: { id: number; slug: string; state: Company['state'] } | null; tie?: { id: number; agreed: boolean }; /** The stamp book it was about, unless it's gone. */ book?: number | null }

/** The one lock every change to the register takes, on Postgres, until its transaction ends. */
const LOCK = 7_201_226

async function alone<T>(req: PayloadRequest, work: () => Promise<T>): Promise<T> {
  const began = await initTransaction(req)
  try {
    const { payload } = req
    if (payload.db.name === 'postgres') {
      const sessions = (payload.db as unknown as { sessions: Record<string, { db: { execute: (query: unknown) => Promise<unknown> } }> }).sessions
      await sessions[String(await req.transactionID)].db.execute(sql`select pg_advisory_xact_lock(${LOCK})`)
    }
    const done = await work()
    if (began) await commitTransaction(req)
    return done
  } catch (error) {
    if (began) await killTransaction(req)
    throw error
  }
}

export type Known = { req: PayloadRequest; me: number; names: string[]; admin: boolean }

const companyOf = async ({ req }: Known, value: unknown): Promise<Company> => {
  const id = Number(value)
  const company = Number.isInteger(id) ? await req.payload.findByID({ collection: 'companies', id, depth: 0, disableErrors: true, overrideAccess: true, req }) : null
  if (!company) throw refuse('That company isn’t in the register any more.', 404)
  return company
}
const keeps = (asker: Known, company: Company): boolean => idOf(company.keeper) === asker.me

/** A company its asker keeps, or any for an admin. Someone else's that isn't public is as good as not there. */
export async function kept(asker: Known, value: unknown): Promise<Company> {
  const company = await companyOf(asker, value)
  if (keeps(asker, company) ? company.state === 'struck' && !asker.admin : !asker.admin) {
    if (keeps(asker, company)) throw refuse('The Government has struck this company from the register.')
    throw isPublic(company.state) ? refuse('Only whoever keeps this company can do that.') : refuse('That company isn’t in the register any more.', 404)
  }
  return company
}

const save = (req: PayloadRequest, id: number, data: Partial<Company>) =>
  req.payload.update({ collection: 'companies', id, data, depth: 0, overrideAccess: true, req })
const answer = ({ id, slug, state }: Company): Answer => ({ company: { id, slug, state } })

/** The town as the map writes it, and its id; the world is read only when the town is a new one. */
async function townFor(req: PayloadRequest, town: string | null, before?: Company): Promise<{ town: string | null; townKey: string | null }> {
  if (!town) return { town: null, townKey: null }
  if (before?.town?.toLowerCase() === town.toLowerCase()) return { town: before.town, townKey: before.townKey ?? null }
  const towns = await worldTowns(req)
  if (!towns) throw refuse('The Rulercraft map isn’t answering, so we can’t look the town up. Try again in a few minutes, or leave it empty for now.', 503, 'town')
  const found = towns.find(({ name }) => name.toLowerCase() === town.toLowerCase())
  if (!found) throw refuse('There’s no town of that name on the Rulercraft map.', 400, 'town')
  return { town: found.name, townKey: found.key }
}

async function freeName(req: PayloadRequest, name: string, but?: number): Promise<void> {
  const { totalDocs } = await req.payload.count({
    collection: 'companies',
    where: { and: [{ nameKey: { equals: nameKey(name) } }, ...(but ? [{ id: { not_equals: but } }] : [])] },
    overrideAccess: true,
    req,
  })
  if (totalDocs) throw refuse('A company of that name exists already.', 409, 'name')
}

async function freeSlug(req: PayloadRequest, name: string, but?: number): Promise<string> {
  const base = slugOf(name)
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`
    const { totalDocs } = await req.payload.count({
      collection: 'companies',
      where: { and: [{ slug: { equals: slug } }, ...(but ? [{ id: { not_equals: but } }] : [])] },
      overrideAccess: true,
      req,
    })
    if (!totalDocs) return slug
  }
}

async function withinLimits({ req, me, admin }: Known, founding: boolean): Promise<void> {
  if (admin) return
  const count = (where: Where) =>
    req.payload.count({ collection: 'companies', where: { and: [{ keeper: { equals: me } }, where] }, overrideAccess: true, req }).then(({ totalDocs }) => totalDocs)
  if (founding && (await count({ createdAt: { greater_than: new Date(Date.now() - FRESH_MS).toISOString() } })) >= FOUNDED_MAX) {
    throw refuse(`${FOUNDED_MAX} companies in a day is the most. Found the next one tomorrow.`, 429)
  }
  if ((await count({ state: { in: ['registered', 'closed'] } })) >= KEPT_MAX) throw refuse(`One person keeps at most ${KEPT_MAX} companies.`, 429)
}

/** Nobody reads a name before it's in the register, so those that would mislead are kept back. */
function ownName({ admin }: Known, name: string): void {
  if (!admin && isReserved(name)) throw refuse('That name would pass for Azeegle’s or the Government’s own. Choose another.', 400, 'name')
}

function wordsFrom(sent: Sent): CompanyWords {
  const read = readWords(sent)
  if ('field' in read) throw refuse(read.message, 400, read.field)
  return read.words
}

const tiesOf = (req: PayloadRequest, company: number) =>
  req.payload.find({ collection: 'company-ties', where: { company: { equals: company } }, limit: 0, pagination: false, depth: 0, overrideAccess: true, req }).then(({ docs }) => docs)

/** No more than the whole is shared out, those still to agree counted. */
function withinWhole(ties: CompanyTie[], share: number | null, but?: number): void {
  const others = ties.filter((tie) => tie.kind === 'owner' && tie.id !== but).reduce((sum, tie) => sum + (tie.share ?? 0), 0)
  if (others + (share ?? 0) > 100) throw refuse(`${others}% of it is spoken for already, so ${100 - others}% is the most there is.`, 400, 'share')
}

/** Who can speak for a tie: the player named, or the keeper of the company named. */
async function speaksFor(asker: Known, tie: CompanyTie): Promise<boolean> {
  if (tie.player) return isOneOf(tie.player, asker.names)
  const holder = idOf(tie.holder)
  return holder !== null && keeps(asker, await companyOf(asker, holder))
}

function shareFrom(sent: Sent): number | null {
  const share = readShare(sent.share)
  if (share === undefined) throw refuse('A share is a whole number from 1 to 100, or left empty.', 400, 'share')
  return share
}
function roleFrom(sent: Sent): string | null {
  const role = line(sent.role)
  if (role.length > ROLE_MAX) throw refuse(`At most ${ROLE_MAX} characters.`, 400, 'role')
  return role || null
}

async function nameSomeone(asker: Known, sent: Sent): Promise<Answer> {
  const { req } = asker
  const company = await kept(asker, sent.id)
  const kind = sent.kind === 'staff' ? 'staff' : 'owner'
  const share = kind === 'owner' ? shareFrom(sent) : null
  const role = roleFrom(sent)
  const ties = await tiesOf(req, company.id)
  if (ties.length >= TIES_MAX) throw refuse(`A company names at most ${TIES_MAX} owners and people.`, 429)
  if (share !== null) withinWhole(ties, share)

  let who: { player: string } | { holder: number }
  let agreed: boolean
  if (kind === 'owner' && sent.holder !== undefined && sent.holder !== null && sent.holder !== '') {
    const holder = await companyOf(asker, sent.holder)
    if (holder.state !== 'registered') throw refuse('There’s no such company in the register.', 404, 'holder')
    if (holder.id === company.id) throw refuse('A company can’t own itself.', 400, 'holder')
    if (ties.some((tie) => idOf(tie.holder) === holder.id)) throw refuse(`${holder.name} is among its owners already.`, 409, 'holder')
    const { docs } = await req.payload.find({ collection: 'company-ties', where: { holder: { exists: true } }, limit: 0, pagination: false, depth: 0, overrideAccess: true, req })
    const holds = new Map<number, number[]>()
    for (const tie of docs) {
      const [owned, by] = [idOf(tie.company), idOf(tie.holder)]
      if (owned !== null && by !== null) holds.set(owned, [...(holds.get(owned) ?? []), by])
    }
    if (wouldCircle(company.id, holder.id, holds)) throw refuse(`${holder.name} belongs to ${company.name} already, directly or through others.`, 400, 'holder')
    who = { holder: holder.id }
    agreed = keeps(asker, holder)
  } else {
    const player = line(sent.player)
    if (!isPlayerName(player)) throw refuse('That isn’t a player’s name. A Bedrock name starts with a dot.', 400, 'player')
    if (ties.some((tie) => tie.kind === kind && isOneOf(tie.player, [player]))) throw refuse(`${player} is named already.`, 409, 'player')
    const mine = asker.names.find((name) => isOneOf(name, [player]))
    who = { player: mine ?? player }
    agreed = Boolean(mine)
  }
  if (!agreed && company.state !== 'registered') throw refuse('Reopen the company before you name others: they’re asked first.', 409)
  const tie = await req.payload.create({ collection: 'company-ties', data: { company: company.id, kind, share, role, agreed, ...who }, depth: 0, overrideAccess: true, req })
  return { ...answer(company), tie: { id: tie.id, agreed } }
}

async function aboutTie(asker: Known, act: 'change' | 'agree' | 'drop', sent: Sent): Promise<Answer> {
  const { req, admin } = asker
  const id = Number(sent.tie)
  const tie = Number.isInteger(id) ? await req.payload.findByID({ collection: 'company-ties', id, depth: 0, disableErrors: true, overrideAccess: true, req }) : null
  const company = tie ? await companyOf(asker, idOf(tie.company)) : null
  if (!tie || !company) throw refuse('That isn’t there any more.', 404)
  const speaks = await speaksFor(asker, tie)
  const keeper = keeps(asker, company) && company.state !== 'struck'
  if (!speaks && !keeper && !admin) throw refuse('That isn’t there any more.', 404)

  if (act === 'drop') {
    // Whoever is named may always leave; but the register says whose a company is, so its keeper doesn't leave it without an owner.
    if (keeper && !admin && company.state === 'registered' && tie.kind === 'owner' && tie.agreed) {
      const owners = (await tiesOf(req, company.id)).filter((other) => other.kind === 'owner' && other.agreed)
      if (owners.length === 1) throw refuse('A company always has an owner. Name another first and let them agree, or close it.', 409)
    }
    await req.payload.delete({ collection: 'company-ties', id, overrideAccess: true, req })
    return answer(company)
  }
  if (act === 'agree') {
    if (!speaks && !admin) throw refuse('Only they can agree to that.')
    // What they agree to is what they were shown.
    if (!admin && ((sent.share ?? null) !== (tie.share ?? null) || (sent.role ?? null) !== (tie.role ?? null))) {
      throw refuse('It has changed since you opened the page. Look again before you agree.', 409)
    }
    await req.payload.update({ collection: 'company-ties', id, data: { agreed: true }, depth: 0, overrideAccess: true, req })
    return { ...answer(company), tie: { id, agreed: true } }
  }
  if (!keeper && !admin) throw refuse('Only whoever keeps this company can do that.')
  const share = tie.kind === 'owner' ? shareFrom(sent) : null
  const role = roleFrom(sent)
  if (share !== null) withinWhole(await tiesOf(req, company.id), share, tie.id)
  const same = share === (tie.share ?? null) && role === (tie.role ?? null)
  const agreed = same ? Boolean(tie.agreed) : speaks || (admin && Boolean(tie.agreed))
  if (!same) await req.payload.update({ collection: 'company-ties', id, data: { share, role, agreed }, depth: 0, overrideAccess: true, req })
  return { ...answer(company), tie: { id, agreed } }
}

/** The Government takes a company out of the register, or puts it back. */
async function decide(asker: Known, act: 'strike' | 'restore', sent: Sent): Promise<Answer> {
  const { req, admin } = asker
  if (!admin) throw refuse('That’s the Government’s to decide.')
  const company = await companyOf(asker, sent.id)
  if (act === 'restore') {
    if (company.state !== 'struck') throw refuse('It’s in the register already.', 409)
    return answer(await save(req, company.id, { state: 'registered', reason: null, closedAt: null }))
  }
  if (!isPublic(company.state)) throw refuse('It’s struck already.', 409)
  const reason = prose(sent.reason)
  if (!reason) throw refuse('Say why: its keeper reads this.', 400, 'reason')
  if (reason.length > REASON_MAX) throw refuse(`At most ${REASON_MAX} characters.`, 400, 'reason')
  return answer(await save(req, company.id, { state: 'struck', reason, offeredTo: null }))
}

export async function doBusiness(req: PayloadRequest, act: BusinessAct, sent: Sent): Promise<Answer> {
  const user = req.user
  if (!user) throw refuse('Sign in first.', 401)
  const admin = hasRole(user, 'admin')
  // An account kept from the map is kept from this too.
  const names = admin ? playerNames(user as Parameters<typeof playerNames>[0]) : actingNames(user as Parameters<typeof actingNames>[0])
  if (!names.length && !admin) throw refuse('There’s no player on your account yet, and a company belongs to someone in the game. Say who you are on your account page, and an admin confirms it.')
  const asker: Known = { req, me: user.id, names, admin }

  // The world's towns are looked up before anything is held up for it.
  if (act === 'found') {
    const words = wordsFrom(sent)
    ownName(asker, words.name)
    const home = await townFor(req, words.town)
    return alone(req, async () => {
      await withinLimits(asker, true)
      await freeName(req, words.name)
      const company = await req.payload.create({
        collection: 'companies',
        data: { ...words, ...home, slug: await freeSlug(req, words.name), state: 'registered', registeredAt: new Date().toISOString(), keeper: asker.me },
        depth: 0,
        overrideAccess: true,
        req,
      })
      // Theirs, until they say otherwise.
      if (names[0]) {
        await req.payload.create({ collection: 'company-ties', data: { company: company.id, kind: 'owner', player: names[0], role: 'Founder', agreed: true }, depth: 0, overrideAccess: true, req })
      }
      return answer(company)
    })
  }
  if (act === 'edit') {
    const words = wordsFrom(sent)
    const home = await townFor(req, words.town, await kept(asker, sent.id))
    return alone(req, async () => {
      const company = await kept(asker, sent.id)
      const renamed = words.name !== company.name
      const fresh = isFresh(company.registeredAt)
      if (renamed && !fresh && !admin) throw refuse('After its first day a company keeps its name. Ask the Government to change it.', 403, 'name')
      if (renamed) {
        ownName(asker, words.name)
        await freeName(req, words.name, company.id)
      }
      // Its address follows its name on the first day, and stays from then on, so links keep.
      const slug = renamed && fresh ? { slug: await freeSlug(req, words.name, company.id) } : {}
      return answer(await save(req, company.id, { ...words, ...home, ...slug }))
    })
  }

  if (BOOK_ACTS.includes(act as BookAct)) return alone(req, () => doBook(asker, act as BookAct, sent))

  return alone(req, async () => {
    switch (act) {
      case 'strike':
      case 'restore':
        return decide(asker, act, sent)
      case 'name':
        return nameSomeone(asker, sent)
      case 'change':
      case 'agree':
      case 'drop':
        return aboutTie(asker, act, sent)
      case 'take': {
        const company = await companyOf(asker, sent.id)
        if (company.state !== 'registered' || !isOneOf(company.offeredTo, names)) throw refuse('It isn’t being handed to you any more.', 409)
        await withinLimits(asker, false)
        return answer(await save(req, company.id, { keeper: asker.me, offeredTo: null }))
      }
      case 'unoffer': {
        // Its keeper thinks better of it, or whoever it's offered to says no.
        const company = await companyOf(asker, sent.id)
        if (!keeps(asker, company) && !admin && !isOneOf(company.offeredTo, names)) throw refuse('That company isn’t in the register any more.', 404)
        return answer(await save(req, company.id, { offeredTo: null }))
      }
      case 'unlink': {
        if (sent.paper !== undefined) {
          const id = Number(sent.paper)
          const paper = Number.isInteger(id) ? await req.payload.findByID({ collection: 'press-licences', id, depth: 0, disableErrors: true, overrideAccess: true, req }) : null
          const owner = idOf(paper?.company)
          if (!paper || owner === null) throw refuse('It isn’t linked any more.', 404)
          const company = await kept(asker, owner)
          await req.payload.update({ collection: 'press-licences', id, data: { company: null }, depth: 0, overrideAccess: true, req })
          return answer(company)
        }
        const id = Number(sent.place)
        const place = Number.isInteger(id) ? await req.payload.findByID({ collection: 'places', id, depth: 0, disableErrors: true, overrideAccess: true, req }) : null
        const of = idOf(place?.company)
        if (!place || of === null) throw refuse('It isn’t linked any more.', 404)
        const company = await kept(asker, of)
        await req.payload.update({ collection: 'places', id, data: { company: null, companyOwns: false }, depth: 0, overrideAccess: true, req, context: { [SERVERS_OWN]: true } })
        return answer(company)
      }
    }
    const company = await kept(asker, sent.id)
    switch (act) {
      case 'discard':
        if (!isPublic(company.state) || !isFresh(company.registeredAt)) throw refuse('After its first day a company is closed, not thrown away.', 409)
        if ((await req.payload.count({ collection: 'company-ties', where: { and: [{ holder: { equals: company.id } }, { agreed: { equals: true } }] }, overrideAccess: true, req })).totalDocs) {
          throw refuse('It owns another company. Give that one another owner first.', 409)
        }
        await req.payload.delete({ collection: 'companies', id: company.id, overrideAccess: true, req })
        return { company: null }
      case 'close':
        if (company.state !== 'registered') throw refuse('It isn’t open.', 409)
        return answer(await save(req, company.id, { state: 'closed', closedAt: new Date().toISOString(), offeredTo: null }))
      case 'reopen':
        if (company.state !== 'closed') throw refuse('It isn’t closed.', 409)
        return answer(await save(req, company.id, { state: 'registered', closedAt: null }))
      default: {
        if (company.state !== 'registered') throw refuse('Reopen it before you hand it over.', 409)
        const player = line(sent.player)
        if (!isPlayerName(player)) throw refuse('That isn’t a player’s name. A Bedrock name starts with a dot.', 400, 'player')
        if (keeps(asker, company) && isOneOf(player, names)) throw refuse('You keep it already.', 400, 'player')
        return answer(await save(req, company.id, { offeredTo: player }))
      }
    }
  })
}
