import type { Abroad } from './abroad'
import { worldSlug } from './abroad'
import { spoken, type MapCompany, type MapData } from './data'
import { isPlayerName, type TownPeople } from './standing'
import { abroadHref, nationHref, townHref } from './url'

/**
 * Everyone a mayor may name as a place's owner (src/lib/ownership.ts), found
 * by name in what the browser already holds: the town's own residents, then
 * players anywhere, by their name or by the town or nation they live in (an
 * embassy is thought of as China's before it's anybody's); and the companies
 * of the register, by their name. Nothing is asked of the server. Pure;
 * tested by `pnpm test:homes`.
 */

export type Placed = { name: string; href: string }

export type Player = {
  name: string
  town: Placed | null
  nation: Placed | null
  /** The mayor of their town. */
  mayor: boolean
  /** Whose town is their nation's capital: who leads it. */
  leads: boolean
}

export type Finding = {
  /** Those who live in the town itself. */
  residents: Player[]
  /** Players elsewhere by that name, the closest first. */
  elsewhere: Player[]
  /** Nations and towns by that name, each with its people, whoever leads it first. */
  groups: { name: string; people: Player[]; more: number }[]
  /** How many residents and players elsewhere there are beyond those given. */
  more: { residents: number; elsewhere: number }
  /** Whoever goes by exactly this name, found above. */
  exact: Player | null
  /** A player's name that nobody known has, as typed: it may still be used. */
  unheard: string | null
}

const key = (name: string) => name.toLowerCase()
/** As names are looked up: any case, a space as good as an underscore. */
const plain = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/_/g, ' ')

/** Every player the map knows, by name in lower case; Azania's towns alone while the world hasn't come. */
type Known = { players: Map<string, Player>; nations: Map<string, Player[]>; towns: Map<string, Player[]> }

const readings = new WeakMap<object, Known>()

/** Read once for each reading of the world, which every panel then shares. */
export function knownPlayers(data: Pick<MapData, 'towns'>, world: Abroad | null): Known {
  const from = world ?? data.towns
  const before = readings.get(from)
  if (before) return before
  const known: Known = { players: new Map(), nations: new Map(), towns: new Map() }
  const add = (people: TownPeople, town: Placed, nation: string | null, capital: boolean) => {
    for (const name of [...(people.ruler ? [people.ruler] : []), ...people.people]) {
      if (known.players.has(key(name))) continue
      const mayor = name === people.ruler
      const player: Player = {
        name,
        town,
        nation: nation ? { name: spoken(nation), href: nationHref(worldSlug(nation)) } : null,
        mayor,
        leads: mayor && capital && nation !== null,
      }
      known.players.set(key(name), player)
      known.towns.set(town.name, [...(known.towns.get(town.name) ?? []), player])
      if (player.nation) known.nations.set(player.nation.name, [...(known.nations.get(player.nation.name) ?? []), player])
    }
  }
  const taken = new Set<string>()
  // Sites and the server's own places are ruled by bots, who own nothing.
  for (const town of data.towns) {
    if (town.townyId) taken.add(town.townyId)
    if (town.kind !== 'town') continue
    const read = town.townyId ? world?.byId.get(town.townyId) : null
    add(read ?? { ruler: town.ruler, people: town.names }, { name: spoken(town.name), href: townHref(town.slug) }, read?.nation ?? null, read?.capital ?? false)
  }
  for (const town of world?.towns ?? []) {
    if (town.kind !== 'town' || (town.id && taken.has(town.id))) continue
    add(town, { name: spoken(town.name), href: abroadHref(town.slug) }, town.nation, town.capital)
  }
  for (const people of known.nations.values()) people.sort((a, b) => Number(b.leads) - Number(a.leads) || Number(b.mayor) - Number(a.mayor))
  readings.set(from, known)
  return known
}

/** Where a player lives, by the map; null for one it doesn't know. */
export const playerNamed = (name: string, data: Pick<MapData, 'towns'>, world: Abroad | null): Player | null => knownPlayers(data, world).players.get(key(name)) ?? null

/** How many are given of each: a screenful. The rest are found by typing more. */
const MOST = { residents: 30, elsewhere: 8, groups: 3, group: 6, companies: 6 }
/** A nation or a town is looked for from this many letters on: two would find a dozen. */
const GROUP_FROM = 3

/** Whom a mayor may mean by what they've typed so far. `online`: names seen on the server just now. */
export function findOwners(typed: string, town: TownPeople, { players, nations, towns }: Known, online: readonly string[] = []): Finding {
  const query = typed.trim()
  const needle = plain(query)
  const closeness = (name: string) => (key(name) === key(query) ? 0 : plain(name).startsWith(needle) || plain(name).startsWith(`.${needle}`) ? 1 : 2)

  const local = new Map([...(town.ruler ? [town.ruler] : []), ...town.people].map((name) => [key(name), name]))
  const residents = [...local.values()]
    .filter((name) => plain(name).includes(needle))
    .map((name): Player => players.get(key(name)) ?? { name, town: null, nation: null, mayor: name === town.ruler, leads: false })
    // Unasked, the town's own order; asked, the closest first.
    .sort((a, b) => (needle ? closeness(a.name) - closeness(b.name) : 0))

  const wanderers = online.filter((name) => !players.has(key(name)) && !local.has(key(name)))
  const outside = needle
    ? [...players.values(), ...new Map(wanderers.map((name) => [key(name), { name, town: null, nation: null, mayor: false, leads: false }])).values()]
        .filter((player) => !local.has(key(player.name)) && plain(player.name).includes(needle))
        .sort((a, b) => closeness(a.name) - closeness(b.name) || a.name.localeCompare(b.name))
    : []
  const elsewhere = outside.slice(0, MOST.elsewhere)

  const shown = new Set([...local.keys(), ...elsewhere.map(({ name }) => key(name))])
  const groups: Finding['groups'] = []
  if (needle.length >= GROUP_FROM) {
    // "china" finds Greater China as well as China, but not Indochina: a name is known by its words.
    const called = (name: string) => plain(name).startsWith(needle) || plain(name).includes(` ${needle}`)
    const named = [...[...nations].filter(([name]) => called(name)), ...[...towns].filter(([name]) => called(name))].sort(
      ([a], [b]) => Number(plain(b) === needle) - Number(plain(a) === needle),
    )
    for (const [name, everyone] of named) {
      if (groups.length === MOST.groups) break
      const people = everyone.filter((player) => !shown.has(key(player.name)))
      if (people.length === 0) continue
      const given = people.slice(0, MOST.group)
      for (const player of given) shown.add(key(player.name))
      groups.push({ name, people: given, more: people.length - given.length })
    }
  }

  const exact = [...residents, ...elsewhere].find((player) => key(player.name) === key(query)) ?? null
  return {
    residents: residents.slice(0, MOST.residents),
    elsewhere,
    groups,
    more: { residents: Math.max(0, residents.length - MOST.residents), elsewhere: outside.length - elsewhere.length },
    exact,
    unheard: !exact && isPlayerName(query) ? query : null,
  }
}

export type CompaniesFound = {
  /** The company the place is a shop of already, when it's among those asked for: the likeliest. */
  linked: MapCompany | null
  /** The others by that name, the closest first; unasked, those at home in the town. */
  others: MapCompany[]
  /** How many more go by that name. */
  more: number
  /** The one of exactly this name, found above. */
  exact: MapCompany | null
}

/** The companies a mayor may mean by what they've typed so far, among those they may name. `linked`: the place's own, by id. */
export function findCompanies(typed: string, companies: readonly MapCompany[], { linked, townKey }: { linked: number | null; townKey: string | null }): CompaniesFound {
  const query = typed.trim()
  const needle = plain(query)
  const closeness = (name: string) => (plain(name) === needle ? 0 : plain(name).startsWith(needle) || plain(name).includes(` ${needle}`) ? 1 : 2)
  const called = companies.filter((company) => plain(company.name).includes(needle))
  const own = called.find((company) => company.id === linked) ?? null
  const rest = called
    .filter((company) => company !== own && (needle || (townKey !== null && company.townKey === townKey)))
    .sort((a, b) => closeness(a.name) - closeness(b.name) || a.name.localeCompare(b.name))
  const others = rest.slice(0, MOST.companies)
  return { linked: own, others, more: rest.length - others.length, exact: needle ? ([...(own ? [own] : []), ...others].find((company) => plain(company.name) === needle) ?? null) : null }
}
