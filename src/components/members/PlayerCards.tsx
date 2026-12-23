import Link from 'next/link'
import { Suspense } from 'react'

import { cn } from '@/blocks/components/shared'
import { Icon } from '@/components/maps/ui/icons'
import { BedrockMark } from '@/components/site/BedrockMark'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { formatDate, playerAvatar } from '@/components/site/format'
import type { Home, Homes, HomeTown, TownView } from '@/lib/playerPage'
import { isBedrockName } from '@/maps/players'
import { WALKS_ON } from '@/maps/walk'
import { WORLD_PATH } from '@/maps/url'

/**
 * Who someone is on Rulercraft: a card for each name they play under, since
 * a Java and a Bedrock name are two players there, each with a home of its
 * own. The top of a card is a window on that home, the very ground its
 * claims lie on, whoever's nation it's in; under it, the player's head and
 * name and the town's. A name without a town looks out on empty chunks,
 * one of them marked out and waiting.
 */

const textLink =
  'font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] transition-colors hover:text-sea-900 hover:decoration-sea-900'

/** The window, alike in every state, so nothing jumps when a home arrives; it takes whatever height the card has to spare. */
const windowClass = 'relative block min-h-44 flex-1 overflow-hidden border-b border-sand-300'

/** Empty ground: the chunk grid a claim is made on. */
const CHUNKS = {
  backgroundImage:
    'linear-gradient(to right, var(--color-sand-300) 1px, transparent 1px), linear-gradient(to bottom, var(--color-sand-300) 1px, transparent 1px)',
  backgroundSize: '32px 32px',
  // Half a chunk off centre, so the lines fall on the edges of the plot in the middle.
  backgroundPosition: 'calc(50% + 16px) calc(50% + 16px)',
}

function TownWindow({ view }: { view: TownView }) {
  const { box } = view
  const colour = view.colour ?? 'var(--color-saffron-400)'
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 size-full bg-sea-200"
      preserveAspectRatio="xMidYMid slice"
      viewBox={`${box.x} ${box.z} ${box.width} ${box.height}`}
    >
      {view.tiles.map((tile) => (
        // A hair larger than its ground, so no seam shows between two of them.
        <image
          key={tile.href}
          height={tile.size * 1.004}
          href={tile.href}
          preserveAspectRatio="none"
          width={tile.size * 1.004}
          x={tile.x}
          y={tile.z}
        />
      ))}
      <path d={view.claims} fill={colour} fillOpacity={0.28} stroke="var(--color-sea-950)" strokeOpacity={0.55} strokeWidth={5} vectorEffect="non-scaling-stroke" />
      <path d={view.claims} fill="none" stroke="var(--color-sand-50)" strokeLinejoin="round" strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** The window of a name with no town to show: a plot marked out, or the map out of reach. */
function EmptyWindow({ kind }: { kind: 'none' | 'unknown' | 'looking' }) {
  return (
    <div aria-hidden="true" className={cn(windowClass, 'bg-sand-100')}>
      <div className={cn('absolute inset-0 opacity-70', kind === 'looking' && 'motion-safe:animate-pulse')} style={CHUNKS} />
      {kind === 'none' ? (
        <span className="absolute left-1/2 top-1/2 size-[65px] -translate-x-1/2 -translate-y-1/2 border-2 border-dashed border-saffron-500 bg-saffron-100" />
      ) : kind === 'unknown' ? (
        <span className="absolute left-1/2 top-1/2 flex size-[65px] -translate-x-1/2 -translate-y-1/2 items-center justify-center bg-sand-100 text-ink-400">
          <Icon className="size-7" name="offline" />
        </span>
      ) : null}
    </div>
  )
}

function TownLines({ town }: { town: HomeTown }) {
  return (
    <>
      <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-ink-500">
        {town.rules ? (
          <>
            <svg aria-hidden="true" className="size-3.5 text-saffron-600" fill="currentColor" viewBox="0 0 24 24">
              <path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5z" />
            </svg>
            Rules
          </>
        ) : (
          'Lives in'
        )}
      </p>
      <p className="mt-1 font-display text-2xl leading-tight [overflow-wrap:anywhere]">
        <Link className="text-sea-800 underline decoration-sea-700/30 decoration-1 underline-offset-4 transition-colors hover:text-sea-950 hover:decoration-sea-950" href={town.href}>
          {town.name}
        </Link>
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-500 [overflow-wrap:anywhere]">
        {town.nation ? (
          <>
            {town.capital ? 'Capital of ' : 'In '}
            {town.nation.href ? (
              <Link className={textLink} href={town.nation.href}>
                {town.nation.name}
              </Link>
            ) : (
              town.nation.name
            )}
          </>
        ) : (
          'In no nation'
        )}
        <span aria-hidden="true"> · </span>
        <span className="whitespace-nowrap">
          {town.residents.toLocaleString('en-GB')} {town.residents === 1 ? 'resident' : 'residents'}
        </span>
      </p>
    </>
  )
}

function Card({ name, both, home, asOf }: { name: string; both: boolean; home: Home | null; asOf?: number | null }) {
  const bedrock = isBedrockName(name)
  const town = home?.kind === 'town' ? home.town : null
  return (
    <li
      className={cn(
        'flex min-w-0 flex-col border border-sand-300 bg-sand-50',
        // Side by side, the two windows are of one height, whatever is said under each.
        both && 'sm:row-span-2 sm:grid sm:grid-cols-[minmax(0,1fr)] sm:grid-rows-subgrid sm:gap-y-0',
      )}
    >
      {town?.view ? (
        // The town's name below is the link; the picture is a bigger mark for a finger or a mouse.
        <Link aria-hidden="true" className={windowClass} href={town.href} tabIndex={-1}>
          <TownWindow view={town.view} />
        </Link>
      ) : (
        <EmptyWindow kind={!home ? 'looking' : home.kind === 'none' ? 'none' : 'unknown'} />
      )}
      <div className="relative px-5 pb-6 sm:px-6">
        <div className="flex items-start gap-3.5">
          <BylineAvatar byline={{ name, avatar: playerAvatar(name) }} className="-mt-9 bg-sand-50" size={64} tone="gazette" />
          <p className="min-w-0 pt-3 leading-tight">
            <span className="block text-[17px] font-semibold text-ink-900 [overflow-wrap:anywhere]">
              {name}
              {bedrock ? <BedrockMark said /> : null}
            </span>
            <span className="mt-0.5 block text-xs text-ink-500">
              {bedrock ? 'Your Bedrock player' : both ? 'Your Java player' : 'Your player'}
            </span>
          </p>
        </div>
        {/* Room for a town from the start, so its arrival moves nothing. */}
        <div className="mt-5 min-h-[6.25rem] border-t border-sand-300 pt-4">
          {!home ? (
            <p className="text-sm leading-relaxed text-ink-500">Finding your town on the map…</p>
          ) : town ? (
            <TownLines town={town} />
          ) : home.kind === 'none' ? (
            <>
              <p className="font-display text-2xl leading-tight text-sea-950">No town yet</p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
                Join a town or start your own, and it’ll show up here within the hour.{' '}
                <Link className={textLink} href={WORLD_PATH}>
                  See every town
                </Link>
              </p>
            </>
          ) : (
            <>
              <p className="font-display text-2xl leading-tight text-sea-950">Can’t see your town</p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
                Rulercraft’s map isn’t answering, so we can’t say where this player lives. Nothing’s wrong with your
                account; try again in a while.
              </p>
            </>
          )}
          {asOf && home && home.kind !== 'unknown' ? (
            <p className="mt-2 text-xs leading-relaxed text-ink-500">
              Rulercraft’s map isn’t answering. This is how it was on {formatDate(new Date(asOf).toISOString())}.
            </p>
          ) : null}
        </div>
      </div>
    </li>
  )
}

/** A card whose home comes with the world, after the page. */
async function Arriving({ name, both, homes }: { name: string; both: boolean; homes: Promise<Homes> }) {
  const { homes: found, asOf } = await homes
  return <Card asOf={asOf} both={both} home={found.get(name) ?? { kind: 'unknown' }} name={name} />
}

type Props = {
  names: string[]
  /** Homes already known. */
  homes: Map<string, Home>
  /** The rest, from the world. */
  abroad: Promise<Homes>
  className?: string
}

export function PlayerCards({ names, homes, abroad, className }: Props) {
  const both = names.length > 1
  return (
    <ul className={cn('grid grid-cols-[minmax(0,1fr)] gap-6', both && 'sm:grid-cols-[repeat(2,minmax(0,1fr))] sm:grid-rows-[1fr_auto]', className)}>
      {names.map((name) => {
        const home = homes.get(name)
        return home ? (
          <Card key={name} both={both} home={home} name={name} />
        ) : (
          <Suspense key={name} fallback={<Card both={both} home={null} name={name} />}>
            <Arriving both={both} homes={abroad} name={name} />
          </Suspense>
        )
      })}
    </ul>
  )
}

/** No player name on record: what one brings, and the way to one (a walk, or while walks are off an admin). */
export function NoPlayer({ className }: { className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col border border-sand-300 bg-sand-50', className)}>
      <EmptyWindow kind="none" />
      <div className="px-5 py-6 sm:px-6">
        <p className="font-display text-2xl leading-tight text-sea-950">{WALKS_ON ? 'Which player are you?' : 'No player on your account yet'}</p>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink-500">
          {WALKS_ON ? (
            <>
              There’s no player on your account yet. With one, your town and nation appear here, whichever nation that is, and you can draw in
              your town.{' '}
              <a className={textLink} href="#your-players">
                Show us who you are
              </a>
            </>
          ) : (
            <>
              You can look around as you are. Once an admin has added your player’s name, your town and nation appear here, whichever nation that
              is, and you can draw in your town. If it’s been a while,{' '}
              <a className={textLink} href="#your-players">
                ask an admin
              </a>
              .
            </>
          )}
        </p>
      </div>
    </div>
  )
}
