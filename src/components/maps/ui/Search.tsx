'use client'

import { useId, useMemo, useRef, useState } from 'react'

import { cn } from '@/blocks/components/shared'
import { companyHref, TRADES } from '@/business/rules'
import { SignMark } from '@/components/business/Shopfront'
import { ChestFlag } from '@/components/business/Wares'
import { homeNationOf, sameNation, worldSlug, type Abroad } from '@/maps/abroad'
import { townOfName } from '@/maps/battle'
import type { ClaimPart } from '@/maps/claims'
import { spoken, type MapData, type MapPlace, type MapRoad } from '@/maps/data'
import type { Bounds } from '@/maps/geo'
import { townOf } from '@/maps/homes'
import { PlaceIcon } from '@/maps/icons'
import { nationInk, NO_NATION } from '@/maps/palette'
import { PLACE_CATEGORIES, ROAD_KINDS } from '@/maps/registry'
import { incomeWords, siteFacts, siteTitle } from '@/maps/sites'
import { isServerKind, SERVER_SEARCH, serverLine } from '@/maps/trading'
import type { LivePlayer } from '@/maps/players'
import { settlements } from '@/maps/sites'
import type { MapSelection } from '@/maps/url'
import { formatWhen } from '@/maps/time'

import { abroadSite } from '../layers/AbroadLayer'
import { placeColour } from '../layers/PlacesLayer'
import { SiteBadge } from '../layers/SiteMark'
import { TradingBadge } from '../layers/TradingMark'
import { useStore, type Store } from '../hooks'
import type { LiveState } from '../live'
import { Head } from './Head'
import { Icon } from './icons'
import { Swatch } from './Swatch'

type Result = {
  /** What it opens; null for a player, whom the map flies to instead, for one found elsewhere (`more`), and for a company, which has a page of its own. */
  selection: MapSelection | null
  /** A page off the map: a company's, on Azeegle Business. */
  href?: string
  player?: LivePlayer
  more?: Found
  title: string
  subtitle: string
  icon: React.ReactNode
  /** Something a chest shop really sells, in the game. */
  chest?: boolean
  /** For an outpost, found by the name its town gave it: where to look, rather than at the town. */
  focus?: Bounds
}

/** Something found elsewhere than on the map: what picking it does, and, for one that only fetches more to look in, that it stands `last` and leaves the list open. */
export type Found = Pick<Result, 'title' | 'subtitle' | 'icon'> & { act: () => void; last?: boolean }
export type MoreFound = (query: string) => Found[]

/** Nobody online, or nobody known to be: the one empty list, so nothing is searched afresh for it. */
const NOBODY: LivePlayer[] = []

/** A town's outposts that have names of their own ("Calais"), each with what to look at. */
const namedOutposts = (parts: ClaimPart[]) =>
  parts.flatMap((part) =>
    part.role === 'outpost' ? part.spawns.flatMap((spawn) => (spawn.name ? [{ name: spawn.name, bounds: part.bounds }] : [])) : [],
  )

const normalise = (text: string) =>
  text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/_/g, ' ')

/**
 * Finds anything on the map by name: towns and the sites the nation holds
 * (by name or by kind, so "diamond" finds the quarry), places, roads and
 * events, what a shop sells ("bread" finds the bakeries, and says when a
 * chest shop really sells it) and the registered companies, whose pages are on
 * Azeegle Business, and, once the world has arrived, the other nations and their
 * towns and sites, and the server's trading outposts and landmarks (by
 * name, or by kind: "trading" finds the outposts, and so does "spawn",
 * after the server's old spawn town); whoever is online, whom the map flies
 * to; and any town's
 * outposts by the names their towns gave them, which open the town and
 * look at the outpost; a dozen at a
 * time, soonest and nearest-sounding first. Arrow keys walk the list;
 * Enter opens; Escape clears. The list is a listbox the input owns, so a
 * screen reader hears what's offered. `more` finds players the map itself
 * doesn't have, listed under those online.
 */
export function Search({
  data,
  world = null,
  liveStore,
  azanian = false,
  more,
  onPlayer,
  onPick,
  className,
  autoFocus,
  floating = false,
}: {
  data: MapData
  world?: Abroad | null
  /** The players online, as the map has them. */
  liveStore: Store<LiveState>
  /** Whether it's an Azanian's map, on which Azania's own come first; on any other, everybody's weigh alike. */
  azanian?: boolean
  more?: MoreFound
  onPlayer: (player: LivePlayer) => void
  /** Something found; `focus`, for an outpost found by its name, where to look rather than at its town. */
  onPick: (selection: MapSelection, focus?: Bounds) => void
  className?: string
  autoFocus?: boolean
  /** Floating over the panel's head on a wide screen: a rounded box with a shadow of its own. */
  floating?: boolean
}) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  // A new query starts the list at the top.
  const [lastQuery, setLastQuery] = useState(query)
  if (query !== lastQuery) {
    setLastQuery(query)
    setActive(0)
  }

  const live = useStore(liveStore)
  const players = live.status === 'live' ? live.players : NOBODY
  const results = useMemo<Result[]>(() => {
    const townName = (entry: MapPlace | MapRoad, none: string) => townOf(entry, data, world)?.name ?? (entry.townKey === null ? none : 'Abroad')
    const needle = normalise(query.trim())
    if (needle.length < 1) return []
    const hit = (text: string | null | undefined) =>
      text ? normalise(text).includes(needle) : false
    const rank = (text: string) => (normalise(text).startsWith(needle) ? 0 : 1)
    const found: (Result & { rank: number })[] = []
    // On an Azanian's map Azania's own come before the world's; on any other its towns weigh as anybody's towns do.
    const own = azanian ? 0 : 3
    const home = homeNationOf(data.towns)
    const seat = world?.reading.nations.find((nation) => sameNation(nation.name, home))?.capital?.town
    for (const town of data.towns) {
      const site = siteFacts(town)
      if (hit(town.name) || (site && hit(siteTitle(site)))) {
        found.push({
          rank: rank(town.name) + own,
          selection: { kind: 'town', slug: town.slug },
          title: spoken(town.name),
          subtitle: site
            ? [siteTitle(site), town.nation ? spoken(town.nation) : null, incomeWords(site.income)].filter(Boolean).join(' · ')
            : `${seat && sameNation(town.name, seat) ? 'Capital' : 'Town'} · ${town.nation ? spoken(town.nation) : 'no nation'} · ${town.residents} resident${town.residents === 1 ? '' : 's'}`,
          icon: site ? (
            <SiteBadge className="h-5 w-5" facts={site} />
          ) : (
            <Icon className="h-4 w-4 text-sea-800" name="town" />
          ),
        })
      }
      for (const outpost of namedOutposts(town.parts)) {
        if (!hit(outpost.name)) continue
        found.push({
          rank: rank(outpost.name) + 1 + own,
          selection: { kind: 'town', slug: town.slug },
          title: outpost.name,
          subtitle: `Outpost of ${spoken(town.name)}${town.nation ? ` · ${spoken(town.nation)}` : ''}`,
          icon: <Icon className="h-4 w-4 text-sea-800" name="town" />,
          focus: outpost.bounds,
        })
      }
    }
    for (const place of data.places) {
      if (hit(place.name) || hit(PLACE_CATEGORIES[place.category].label)) {
        found.push({
          rank: rank(place.name) + 1 + own,
          selection: { kind: 'place', id: place.id },
          title: place.name,
          subtitle: `${PLACE_CATEGORIES[place.category].label} · ${townName(place, 'Between towns')}`,
          icon: (
            <span
              className="flex h-5 w-5 items-center justify-center rounded-full text-sand-50"
              style={{ background: placeColour(place) }}
            >
              <PlaceIcon category={place.category} className="h-3 w-3" />
            </span>
          ),
        })
      }
    }
    // What the shops sell: the item, where, and whether a chest shop there really has it.
    for (const place of data.places) {
      const sold = place.wares.filter((ware) => hit(ware.item))
      if (!sold.length) continue
      const [first] = sold
      found.push({
        rank: rank(first.item) + 1 + own,
        selection: { kind: 'place', id: place.id },
        title: first.item,
        chest: first.chest,
        subtitle: `Sold at ${place.name} · ${townName(place, 'Between towns')}${sold.length > 1 ? ` · and ${sold.length - 1} more like it` : ''}`,
        icon: (
          <span className="flex h-5 w-5 items-center justify-center rounded-full text-sand-50" style={{ background: placeColour(place) }}>
            <PlaceIcon category={place.category} className="h-3 w-3" />
          </span>
        ),
      })
    }
    for (const company of data.companies) {
      if (!hit(company.name)) continue
      const shops = data.places.filter((place) => place.company === company.id).length
      found.push({
        rank: rank(company.name) + 1 + own,
        selection: null,
        href: companyHref(company.slug),
        title: company.name,
        subtitle: `Company · ${TRADES[company.trade]}${shops ? ` · ${shops} shop${shops === 1 ? '' : 's'} on the map` : ''}`,
        icon: <SignMark className="h-5 w-5 text-sea-800" sign={company.sign} />,
      })
    }
    for (const road of data.roads) {
      if (hit(road.name)) {
        found.push({
          rank: rank(road.name ?? '') + 2 + own,
          selection: { kind: 'road', id: road.id },
          title: road.name ?? 'Unnamed road',
          subtitle: `${ROAD_KINDS[road.kind].label} · ${townName(road, 'National')}`,
          icon: <Icon className="h-4 w-4 text-saffron-600" name="road" />,
        })
      }
    }
    for (const event of data.events) {
      if (hit(event.title) || hit(event.host)) {
        found.push({
          rank: rank(event.title) + 1 + own,
          selection: { kind: 'event', id: event.id },
          title: event.title,
          subtitle: `Event · ${formatWhen(event.startsAt)}`,
          icon: <Icon className="h-4 w-4 text-coral-700" name="flag" />,
        })
      }
    }
    // Azania itself, which the world's own list leaves to its records.
    if (home && hit(home)) {
      const towns = settlements(data.towns)
      const people = towns.reduce((sum, town) => sum + town.residents, 0)
      found.push({
        rank: rank(home) + (azanian ? -1 : 2),
        selection: { kind: 'nation', slug: worldSlug(home) },
        title: spoken(home),
        subtitle: `Nation · ${towns.length} town${towns.length === 1 ? '' : 's'} · ${people} resident${people === 1 ? '' : 's'}`,
        icon: <Swatch colour={world?.reading.nations.find((nation) => nation.name === home)?.colour ?? null} />,
      })
    }
    // Whoever is online by that name, to fly to: ahead of the towns, for a name is what a player's looked up by.
    for (const player of players) {
      if (!hit(player.name)) continue
      const town = townOfName(player.name, world?.reading.towns ?? [])
      found.push({
        rank: rank(player.name) + 2,
        selection: null,
        player,
        title: player.name,
        subtitle: ['Online now', town ? spoken(town.name) : null, town?.nation ? spoken(town.nation) : null].filter(Boolean).join(' · '),
        icon: <Head name={player.name} px={20} />,
      })
    }
    // The world's nations before their towns.
    for (const nation of world?.nations ?? []) {
      if (!hit(nation.name)) continue
      found.push({
        rank: rank(nation.name) + 2,
        selection: { kind: 'nation', slug: nation.slug },
        title: spoken(nation.name),
        subtitle: `Nation · ${nation.towns} town${nation.towns === 1 ? '' : 's'} · ${nation.residents} resident${nation.residents === 1 ? '' : 's'}`,
        icon: <Swatch colour={nation.colour} />,
      })
    }
    for (const town of world?.towns ?? []) {
      if (isServerKind(town.kind)) {
        if (!hit(town.name) && !hit(SERVER_SEARCH[town.kind])) continue
        found.push({
          rank: rank(town.name) + 3,
          selection: { kind: 'abroad', slug: town.slug },
          title: spoken(town.name),
          subtitle: serverLine({ kind: town.kind, name: town.name, home: town.home }),
          icon: <TradingBadge className="h-5 w-5" kind={town.kind} />,
        })
        continue
      }
      const site = abroadSite(town)
      const nation = town.nation ? world?.nationByName.get(town.nation) : null
      for (const outpost of namedOutposts(town.parts)) {
        if (!hit(outpost.name)) continue
        found.push({
          rank: rank(outpost.name) + 3,
          selection: { kind: 'abroad', slug: town.slug },
          title: outpost.name,
          subtitle: `Outpost of ${spoken(town.name)}${town.nation ? ` · ${spoken(town.nation)}` : ''}`,
          icon: <Swatch colour={nation?.colour ?? null} free={!town.nation} round />,
          focus: outpost.bounds,
        })
      }
      if (!hit(town.name) && !(site && hit(siteTitle(site)))) continue
      const holder = town.nation ? spoken(town.nation) : site ? 'unheld' : 'no nation'
      found.push({
        rank: rank(town.name) + 3,
        selection: { kind: 'abroad', slug: town.slug },
        title: spoken(town.name),
        subtitle: site
          ? [siteTitle(site), holder, incomeWords(site.income)].filter(Boolean).join(' · ')
          : `${town.capital ? 'Capital' : 'Town'} · ${holder} · ${town.residents} resident${town.residents === 1 ? '' : 's'}`,
        icon: site ? (
          <SiteBadge className="h-5 w-5" facts={site} ring={nation ? nationInk(nation.colour).line : NO_NATION.line} />
        ) : (
          <Swatch colour={nation?.colour ?? null} free={!town.nation} round />
        ),
      })
    }
    const byRank = (a: { rank: number; title: string }, b: { rank: number; title: string }) => a.rank - b.rank || a.title.localeCompare(b.title)
    const shown = found.sort(byRank).slice(0, 12)
    if (!more) return shown
    const online = Math.max(0, ...shown.map((one) => (one.player ? one.rank : 0)))
    for (const one of more(query))
      if (!players.some((player) => player.name === one.title))
        shown.push({ rank: one.last ? Infinity : Math.max(rank(one.title) + 2, online) + 0.5, selection: null, more: one, title: one.title, subtitle: one.subtitle, icon: one.icon })
    return shown.sort(byRank)
  }, [query, data, world, players, azanian, more])

  const pick = (result: Result) => {
    if (result.href) {
      // Off the map: the company's own page.
      window.location.assign(result.href)
      return
    }
    if (result.more) {
      result.more.act()
      if (result.more.last) return
    } else if (result.player) onPlayer(result.player)
    else if (result.selection) onPick(result.selection, result.focus)
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  const showList = open && results.length > 0

  return (
    <div className={cn('relative', className)}>
      <div className="relative">
        <Icon
          className={cn('pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400', floating ? 'left-4' : 'left-3')}
          name="search"
        />
        <input
          aria-activedescendant={showList ? `${listId}-${active}` : undefined}
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={showList}
          aria-label="Search Azeegle Maps"
          autoComplete="off"
          autoFocus={autoFocus}
          className={cn(
            'w-full border bg-sand-50 text-[15px] text-ink-900 placeholder:text-ink-400 focus:border-sea-700 focus:outline-none',
            floating
              ? 'h-12 rounded-full border-sand-300/70 pl-10 pr-4 shadow-[0_2px_10px_rgba(22,25,31,0.2)]'
              : 'h-10 border-sand-300 pl-9 pr-3',
          )}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setActive((index) => Math.min(results.length - 1, index + 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActive((index) => Math.max(0, index - 1))
            } else if (event.key === 'Enter' && results[active]) {
              event.preventDefault()
              pick(results[active])
            } else if (event.key === 'Escape') {
              setQuery('')
              setOpen(false)
            }
          }}
          placeholder={floating ? 'Search towns, nations, players, places…' : 'Towns, nations, players'}
          ref={inputRef}
          role="combobox"
          type="search"
          value={query}
        />
      </div>
      <ul
        aria-label="Results"
        className={cn(
          'absolute left-0 right-0 top-full z-30 max-h-80 overflow-y-auto border border-sand-300 bg-sand-50 shadow-[0_8px_24px_rgba(22,25,31,0.14)]',
          floating ? 'mt-2 rounded-2xl py-1' : 'mt-1',
          !showList && 'hidden',
        )}
        id={listId}
        role="listbox"
      >
        {results.map((result, index) => (
          <li
            aria-selected={index === active}
            className={cn(
              'flex cursor-pointer items-center gap-3 px-3 py-2 text-[15px]',
              index === active ? 'bg-sea-100/70' : 'hover:bg-sand-100',
            )}
            id={`${listId}-${index}`}
            key={result.href ? result.href : result.selection ? `${result.selection.kind}-${'id' in result.selection ? result.selection.id : 'slug' in result.selection ? result.selection.slug : ''}-${result.title}` : `player-${result.title}`}
            onMouseDown={(event) => {
              event.preventDefault()
              pick(result)
            }}
            onMouseEnter={() => setActive(index)}
            role="option"
          >
            <span className="flex w-5 shrink-0 justify-center">{result.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="min-w-0 truncate font-semibold text-ink-900">{result.title}</span>
                {result.chest ? <ChestFlag className="px-1.5 py-px text-[12px]" /> : null}
              </span>
              <span className="block truncate text-[13px] text-ink-500">{result.subtitle}</span>
            </span>
          </li>
        ))}
      </ul>
      {open && query.trim().length > 0 && results.length === 0 ? (
        <p className="absolute left-0 right-0 top-full z-30 mt-1 border border-sand-300 bg-sand-50 px-3 py-2 text-[13px] text-ink-500 shadow-[0_8px_24px_rgba(22,25,31,0.14)]">
          Nothing on the map by that name.
        </p>
      ) : null}
    </div>
  )
}
