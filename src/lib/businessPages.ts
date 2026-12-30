import { cache } from 'react'
import type { Payload } from 'payload'

import { hasRole } from '@/access'
import { isFresh, isPublic, readWares, type Awning, type CompanyMark, type Sign, type State, type Trade, type Ware } from '@/business/rules'
import { worldSlug } from '@/maps/abroad'
import { playerNames } from '@/maps/cartography'
import { mapPhoto, spoken, type MapPhoto } from '@/maps/data'
import { isPlaceCategory } from '@/maps/icons'
import type { PlaceCategory } from '@/maps/registry'
import { abroadHref, placeHref, townHref } from '@/maps/url'
import type { StampBook } from '@/pass/books'
import type { Company, CompanyTie, User } from '@/payload-types'

import { deskBook, type DeskBook } from './companyBooks'
import { fromDatabase } from './database'
import { getPassPlaces } from './passPages'
import { branchHref, getBranches, getFirms, type Firm } from './press'

/**
 * What the pages of Azeegle Business read. The register's own pages are the
 * same for everyone and kept until something in it changes
 * (./remakeBusiness.ts): all of it, light, in a few small reads, and put
 * together in memory, since there are dozens of companies and not thousands.
 * The desk is one account's, made on each visit.
 */

const ALL = { limit: 0, pagination: false as const, depth: 0, overrideAccess: true }
const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : typeof (value as { id?: unknown } | null)?.id === 'number' ? (value as { id: number }).id : null

export type TownLink = { name: string; href: string }
/** Who owns a company: a player, or another company. */
export type OwnerLine = { id: number; share: number | null; role: string | null; since: string } & ({ player: string; company: null } | { player: null; company: CompanyMark })
export type StaffLine = { id: number; player: string; role: string | null; since: string }
export type ShopLine = {
  id: number
  name: string
  href: string
  category: PlaceCategory
  hours: string | null
  underConstruction: boolean
  town: TownLink | null
  point: { x: number; z: number }
  wares: Ware[]
  photo: MapPhoto | null
}
export type CompanyEntry = CompanyMark & {
  motto: string | null
  state: 'registered' | 'closed'
  town: TownLink | null
  owners: OwnerLine[]
  /** How many of its shops are on the map. */
  shops: number
  registeredAt: string | null
}
/** A paper from another nation, licensed for Azeegle News, that a company owns. */
export type PaperLine = Pick<Firm, 'id' | 'name' | 'motto' | 'covers' | 'home' | 'number' | 'suspendedAt' | 'host'> & {
  /** Where it's read: its nation's branch of Azeegle News, once something is up there, or its own website (`host` says which). */
  href: string | null
}
export type CompanyPage = CompanyEntry & {
  about: string | null
  closedAt: string | null
  staff: StaffLine[]
  places: ShopLine[]
  papers: PaperLine[]
  /** The companies it owns, or has a share in, closed ones among them. */
  owns: { company: CompanyMark; state: 'registered' | 'closed'; share: number | null }[]
  /** The stamp books it gives out for Azeegle Pass. */
  books: StampBook[]
}

export const markOf = ({ id, name, slug, awning, sign, trade }: Company): CompanyMark => ({
  id,
  name,
  slug,
  awning: awning as Awning,
  sign: sign as Sign,
  trade: trade as Trade,
})

/** Azania's towns by Towny's id: a company's home there links to the town's own page, one elsewhere to its page abroad. */
async function townsHere(payload: Payload): Promise<Map<string, TownLink>> {
  const { docs } = await payload.find({
    collection: 'towns',
    where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }] },
    ...ALL,
    select: { name: true, slug: true, townyId: true },
  })
  return new Map(docs.flatMap((town) => (town.townyId ? [[town.townyId, { name: spoken(town.name), href: townHref(town.slug) }] as const] : [])))
}
const homeOf = (company: Pick<Company, 'town' | 'townKey'>, here: Map<string, TownLink>): TownLink | null =>
  here.get(company.townKey ?? '') ?? (company.town ? { name: spoken(company.town), href: abroadHref(worldSlug(company.town)) } : null)

type Read = { companies: Company[]; ties: CompanyTie[]; places: { id: number; company: number }[]; here: [string, TownLink][] }

/** The whole register, once per render. */
const readRegister = cache((): Promise<Read> =>
  fromDatabase(
    async (payload) => {
      const [companies, ties, places, here] = await Promise.all([
        payload.find({ collection: 'companies', where: { state: { in: ['registered', 'closed'] } }, sort: 'name', ...ALL }),
        payload.find({ collection: 'company-ties', where: { agreed: { equals: true } }, sort: 'createdAt', ...ALL }),
        payload.find({ collection: 'places', where: { company: { exists: true } }, ...ALL, select: { company: true } }),
        townsHere(payload),
      ])
      return {
        companies: companies.docs,
        ties: ties.docs,
        places: places.docs.flatMap(({ id, company }) => {
          const of = idOf(company)
          return of === null ? [] : [{ id, company: of }]
        }),
        here: [...here],
      }
    },
    { companies: [], ties: [], places: [], here: [] },
  ),
)

/** Whoever holds most first, those with no share said last, as they came. */
const byShare = (a: { share: number | null }, b: { share: number | null }) => (b.share ?? 0) - (a.share ?? 0)

function entryOf(company: Company, { companies, ties, places, here }: Read): CompanyEntry {
  const byId = new Map(companies.map((other) => [other.id, other]))
  const owners = ties
    .filter((tie) => idOf(tie.company) === company.id && tie.kind === 'owner')
    .flatMap((tie): OwnerLine[] => {
      const line = { id: tie.id, share: tie.share ?? null, role: tie.role ?? null, since: tie.createdAt }
      if (tie.player) return [{ ...line, player: tie.player, company: null }]
      const holder = byId.get(idOf(tie.holder) ?? -1)
      return holder ? [{ ...line, player: null, company: markOf(holder) }] : []
    })
    .sort(byShare)
  return {
    ...markOf(company),
    motto: company.motto ?? null,
    state: company.state === 'closed' ? 'closed' : 'registered',
    town: homeOf(company, new Map(here)),
    owners,
    shops: places.filter((place) => place.company === company.id).length,
    registeredAt: company.registeredAt ?? null,
  }
}

/** The register, by name. */
export async function getCompanies(): Promise<CompanyEntry[]> {
  const read = await readRegister()
  return read.companies.map((company) => entryOf(company, read))
}

export async function getCompany(slug: string): Promise<CompanyPage | null> {
  const read = await readRegister()
  const company = read.companies.find((candidate) => candidate.slug === slug)
  if (!company) return null
  const entry = entryOf(company, read)
  const byId = new Map(read.companies.map((other) => [other.id, other]))
  const here = new Map(read.here)
  const places = entry.shops
    ? await fromDatabase(async (payload) => (await payload.find({ collection: 'places', where: { company: { equals: company.id } }, sort: 'name', ...ALL, depth: 1 })).docs, [])
    : []
  const papers = (await getFirms()).filter((firm) => firm.owner?.id === company.id)
  const branches = papers.some(({ branch }) => branch !== null) ? await getBranches() : []
  return {
    ...entry,
    about: company.about ?? null,
    closedAt: company.closedAt ?? null,
    staff: read.ties.flatMap((tie) =>
      idOf(tie.company) === company.id && tie.kind === 'staff' && tie.player ? [{ id: tie.id, player: tie.player, role: tie.role ?? null, since: tie.createdAt }] : [],
    ),
    places: places.map((place): ShopLine => {
      const first = place.photos?.[0]
      return {
        id: place.id,
        name: place.name,
        href: placeHref(place.id),
        category: isPlaceCategory(place.category) ? place.category : 'other',
        hours: place.hours ?? null,
        underConstruction: place.underConstruction === true,
        town: here.get(place.townKey ?? '') ?? null,
        point: { x: place.point.x, z: place.point.z },
        wares: readWares(place.wares) ?? [],
        photo: first && typeof first === 'object' ? mapPhoto(first) : null,
      }
    }),
    books: (await getPassPlaces()).books.filter((book) => book.out && book.company?.id === company.id),
    papers: papers.map(({ id, name, motto, covers, home, number, suspendedAt, host, website, branch }): PaperLine => {
      const open = branches.find((candidate) => candidate.id === branch)
      return { id, name, motto, covers, home, number, suspendedAt, host, href: open ? branchHref(open) : website }
    }),
    owns: read.ties
      .flatMap((tie) => {
        const owned = idOf(tie.holder) === company.id ? byId.get(idOf(tie.company) ?? -1) : undefined
        return owned ? [{ company: markOf(owned), state: owned.state === 'closed' ? ('closed' as const) : ('registered' as const), share: tie.share ?? null }] : []
      })
      .sort(byShare),
  }
}

// ── The desk ───────────────────────────────────────────────────────────────

export type DeskTie = { id: number; kind: 'owner' | 'staff'; player: string | null; company: CompanyMark | null; share: number | null; role: string | null; agreed: boolean; /** The account's own player, or a company it keeps. */ mine: boolean }
export type DeskCompany = CompanyMark & {
  state: State
  /** In its first day: its keeper may still change its name, or take it out of the register. */
  fresh: boolean
  /** Why it was struck. */
  reason: string | null
  motto: string | null
  about: string | null
  town: string | null
  offeredTo: string | null
  ties: DeskTie[]
  shops: { id: number; name: string; href: string }[]
  /** The papers licensed for Azeegle News that say it owns them. Whoever holds the licence said so; its keeper may take its name off. */
  papers: { id: number; name: string; home: string }[]
  /** Its stamp books, the withdrawn and the ones taken down among them. */
  books: DeskBook[]
}
/** A company as the admins' list has it: whose it is, who founded or keeps it, and since when. */
export type LedgerLine = CompanyMark & { state: State; reason: string | null; owners: string[]; keeper: string | null; since: string }
export type Desk = {
  names: string[]
  /** Whether the whole register is theirs to see and strike from. */
  admin: boolean
  /** Those they keep. */
  companies: DeskCompany[]
  /** What waits for their word: to be named an owner or at work, themselves or a company of theirs. */
  asked: { tie: number; company: CompanyMark; kind: 'owner' | 'staff'; as: string; share: number | null; role: string | null }[]
  /** Companies being handed to them. */
  offered: CompanyMark[]
  /** Where they're named already, in companies someone else keeps: they may leave. */
  named: { tie: number; company: CompanyMark; kind: 'owner' | 'staff'; as: string; share: number | null; role: string | null }[]
  /** For admins: Azeegle Pass's own stamp books, drafts among them. Null for everyone else. */
  passBooks: DeskBook[] | null
  /** For admins: every company someone else keeps, struck ones too, the newest first. */
  ledger: LedgerLine[]
}

export async function getDesk(payload: Payload, user: User): Promise<Desk> {
  const names = playerNames(user as Parameters<typeof playerNames>[0])
  const admin = hasRole(user, 'admin')
  const [all, ties, places, papers, books] = await Promise.all([
    payload.find({ collection: 'companies', sort: 'createdAt', ...ALL }),
    payload.find({ collection: 'company-ties', sort: 'createdAt', ...ALL }),
    payload.find({ collection: 'places', where: { company: { exists: true } }, sort: 'name', ...ALL, select: { company: true, name: true } }),
    payload.find({ collection: 'press-licences', where: { and: [{ company: { exists: true } }, { state: { in: ['granted', 'suspended'] } }] }, sort: 'name', ...ALL, select: { company: true, name: true, home: true } }),
    payload.find({ collection: 'company-books', where: admin ? { or: [{ 'company.keeper': { equals: user.id } }, { company: { exists: false } }] } : { 'company.keeper': { equals: user.id } }, sort: 'createdAt', ...ALL }),
  ])
  const held = books.docs.length ? (await payload.find({ collection: 'held-books', where: { key: { in: books.docs.map(({ id }) => `book-${id}`) }, holder: { exists: true } }, ...ALL, select: { key: true, sealedOn: true } })).docs : []
  const byId = new Map(all.docs.map((company) => [company.id, company]))
  const own = all.docs.filter((company) => idOf(company.keeper) === user.id)
  const ownIds = new Set(own.map(({ id }) => id))
  const isMe = (player: string | null | undefined) => Boolean(player && names.some((name) => name.toLowerCase() === player.toLowerCase()))

  const deskCompany = (company: Company): DeskCompany => ({
    ...markOf(company),
    state: company.state,
    fresh: isFresh(company.registeredAt),
    reason: company.reason ?? null,
    motto: company.motto ?? null,
    about: company.about ?? null,
    town: company.town ? spoken(company.town) : null,
    offeredTo: company.offeredTo ?? null,
    ties: ties.docs
      .filter((tie) => idOf(tie.company) === company.id)
      .map((tie) => {
        const holder = byId.get(idOf(tie.holder) ?? -1)
        return {
          id: tie.id,
          kind: tie.kind,
          player: tie.player ?? null,
          company: holder ? markOf(holder) : null,
          share: tie.share ?? null,
          role: tie.role ?? null,
          agreed: tie.agreed === true,
          mine: isMe(tie.player) || Boolean(holder && ownIds.has(holder.id)),
        }
      }),
    shops: places.docs.filter((place) => idOf(place.company) === company.id).map(({ id, name }) => ({ id, name, href: placeHref(id) })),
    papers: papers.docs.filter((paper) => idOf(paper.company) === company.id).map(({ id, name, home }) => ({ id, name, home })),
    books: books.docs.filter((book) => idOf(book.company) === company.id).map((book) => deskBook(book, held)),
  })

  const others = ties.docs.flatMap((tie) => {
    const company = byId.get(idOf(tie.company) ?? -1)
    const holder = byId.get(idOf(tie.holder) ?? -1)
    const as = isMe(tie.player) ? tie.player! : holder && ownIds.has(holder.id) ? holder.name : null
    return company && isPublic(company.state) && !ownIds.has(company.id) && as !== null
      ? [{ agreed: tie.agreed === true, line: { tie: tie.id, company: markOf(company), kind: tie.kind, as, share: tie.share ?? null, role: tie.role ?? null } }]
      : []
  })
  // Asked of the asker in a company of their own: they named a player of theirs under another spelling. Nothing to answer.
  const theirs = admin ? all.docs.filter(({ id }) => !ownIds.has(id)).reverse() : []
  const keepers = new Map(
    theirs.length
      ? (await payload.find({ collection: 'users', where: { id: { in: theirs.flatMap(({ keeper }) => idOf(keeper) ?? []) } }, ...ALL })).docs.map((account) => [
          account.id,
          playerNames(account as Parameters<typeof playerNames>[0])[0] ?? account.name ?? account.username ?? null,
        ])
      : [],
  )
  return {
    names,
    admin,
    companies: own.map(deskCompany),
    asked: others.filter(({ agreed }) => !agreed).map(({ line }) => line),
    offered: all.docs.filter((company) => company.state === 'registered' && isMe(company.offeredTo)).map(markOf),
    named: others.filter(({ agreed }) => agreed).map(({ line }) => line),
    passBooks: admin ? books.docs.filter((book) => idOf(book.company) === null).map((book) => deskBook(book, held)) : null,
    ledger: theirs.map((company) => ({
      ...markOf(company),
      state: company.state,
      reason: company.reason ?? null,
      owners: ties.docs
        .filter((tie) => tie.kind === 'owner' && tie.agreed && idOf(tie.company) === company.id)
        .flatMap((tie) => tie.player ?? byId.get(idOf(tie.holder) ?? -1)?.name ?? []),
      keeper: keepers.get(idOf(company.keeper) ?? -1) ?? null,
      since: company.registeredAt ?? company.createdAt,
    })),
  }
}
