import Link from 'next/link'
import { Fragment, Suspense, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { LinkButton } from '@/components/site/LinkButton'
import type { Homes, HomeTown, Player } from '@/lib/playerPage'
import { MAPS_PATH } from '@/maps/url'
import { WALKS_ON } from '@/maps/walk'

import { CheckMark } from './FormControls'

/**
 * What someone may do on Azeegle Maps, in plain words: one line for each
 * thing, from the map's own rules (src/maps/data.ts → mapRightsOf), and a
 * way to it. What a town abroad gives them by living there comes with the
 * world, after the page.
 */

const link = 'font-semibold text-saffron-200 underline decoration-saffron-200/40 underline-offset-[3px] transition-colors hover:text-saffron-100 hover:decoration-saffron-100'

function Line({ children, not = false }: { children: ReactNode; not?: boolean }) {
  return (
    <li className={cn('flex gap-3 text-[15px] leading-relaxed', not ? 'text-sand-200' : 'text-sand-50')}>
      {not ? (
        <span aria-hidden="true" className="mt-[11px] h-0.5 w-3.5 shrink-0 bg-sand-200/60" />
      ) : (
        <CheckMark className="mt-[5px] size-3.5 shrink-0 text-saffron-300" />
      )}
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </li>
  )
}

type Named = { name: string; href: string | null }

/** "Ondini", "Ondini and Paris", "Ondini, Paris and Oasis", each a link. */
function Names({ of }: { of: Named[] }) {
  return of.map(({ name, href }, i) => (
    <Fragment key={href ?? name}>
      {i === 0 ? '' : i === of.length - 1 ? ' and ' : ', '}
      {href ? (
        <Link className={link} href={href}>
          {name}
        </Link>
      ) : (
        name
      )}
    </Fragment>
  ))
}

const once = (all: Named[]): Named[] => [...new Map(all.map((each) => [each.href ?? each.name, each])).values()]

/**
 * What living somewhere lets a player do there, whichever nation it's in
 * (src/maps/standing.ts): for the names Azania's towns have, with the page;
 * for the rest, with the world.
 */
async function AtHome({ player, homes }: { player: Player; homes: Homes | Promise<Homes> }) {
  const abroad = [...(await homes).homes.values()]
  const all = [...player.homes.values(), ...abroad]
  const towns = all.flatMap((home): HomeTown[] => (home.kind === 'town' ? [home.town] : []))
  const { rights, drawsIn } = player
  const ruled = towns.filter((town) => town.rules)
  const away = towns.filter((town) => !town.azanian)
  const lives = once([...towns, ...drawsIn])
  return (
    <>
      {rights.nation ? null : lives.length > 0 ? (
        <Line>
          Add places, roads and events in <Names of={lives} />, and change what you added
        </Line>
      ) : all.some(({ kind }) => kind === 'unknown') ? (
        <Line not>We can’t tell where you live just now, so we can’t say where you can draw. Try again in a while</Line>
      ) : (
        <Line not>Once you live in a town, in any nation, you can draw there</Line>
      )}
      {ruled.length > 0 ? (
        <Line>
          Look after <Names of={once(ruled)} /> as mayor: {rights.staff ? '' : ruled.length > 1 ? 'write their descriptions, ' : 'write its description, '}change what’s been added while you’ve ruled, take things off the map, and say which place is whose
        </Line>
      ) : null}
      {rights.photos && !rights.anywhere && away.length > 0 ? (
        <Line>
          Set the photos of <Names of={once([...away, ...away.flatMap((town) => (town.nation ? [town.nation] : []))])} />
        </Line>
      ) : null}
    </>
  )
}

export function MapRights({ player, abroad, className }: { player: Player; abroad: Promise<Homes>; className?: string }) {
  const { rights, drawsIn, mayorOf, names, homes, known } = player
  const acts = rights.actsAs.length > 0
  const kept = names.length > 0 && !acts
  // The towns they rule in the game say so in a line of their own (AtHome): only the others an admin gave them are left.
  const ruled = new Set(acts && known ? [...homes.values()].flatMap((home) => (home.kind === 'town' && home.town.rules ? [home.town.href] : [])) : [])
  const given = mayorOf.filter((town) => !ruled.has(town.href))
  return (
    <section aria-labelledby="on-the-map" className={cn('flex min-w-0 flex-col bg-sea-900 p-6', className)}>
      <h3 className="font-display text-xl text-sand-50" id="on-the-map">
        What you can do on the map
      </h3>
      <ul className="mt-4 flex flex-col gap-3">
        <Line>Look around the whole world: every town, place and road, and who’s playing now</Line>
        {rights.anywhere ? (
          <>
            <Line>Draw places, roads and events anywhere</Line>
            <Line>Set the photos of any town or nation</Line>
          </>
        ) : rights.nation ? (
          <Line>Draw places, roads and events in any of Azania’s towns, and set the photos there</Line>
        ) : null}
        {acts && known ? (
          names.some((name) => !homes.has(name)) ? (
            <Suspense>
              <AtHome homes={abroad} player={player} />
            </Suspense>
          ) : (
            <AtHome homes={{ homes: new Map(), asOf: null }} player={player} />
          )
        ) : !rights.nation && drawsIn.length > 0 ? (
          <Line>
            Draw places, roads and events in <Names of={drawsIn} />
          </Line>
        ) : null}
        {!rights.nation && drawsIn.length > 0 ? (
          <Line>
            Set the photos of <Names of={drawsIn} />
          </Line>
        ) : null}
        {rights.staff ? (
          <Line>Write the description of any town</Line>
        ) : (
          <>
            {rights.anywhere ? <Line>Write the description of any town outside Azania</Line> : null}
            {given.length > 0 ? (
              <Line>
                Write the description of <Names of={given} />
              </Line>
            ) : null}
          </>
        )}
        {rights.diplomacy ? <Line>Set where Azania stands with other nations</Line> : null}
        {!known ? (
          <Line not>We couldn’t check everything just now. Try again in a moment</Line>
        ) : kept && !rights.nation && drawsIn.length === 0 ? (
          <Line not>An admin has switched off drawing for your account. If you think that’s a mistake, ask one</Line>
        ) : names.length === 0 && !rights.nation && drawsIn.length === 0 ? (
          <Line not>
            {WALKS_ON ? (
              <>
                <a className={link} href="#your-players">
                  Add your player
                </a>{' '}
                and you can draw in the town you live in, in any nation
              </>
            ) : (
              <>
                Once an admin has confirmed{' '}
                <a className={link} href="#your-players">
                  which player you are
                </a>
                , you can draw in the town you live in, in any nation
              </>
            )}
          </Line>
        ) : null}
        {acts && !rights.photos ? <Line not>Adding photos needs an admin’s word first. Ask one if you have some to share</Line> : null}
      </ul>
      <div className="mt-auto pt-6">
        <LinkButton className="w-full sm:max-lg:w-auto" href={MAPS_PATH} prefetch={false} variant="gold">
          Open Azeegle Maps
        </LinkButton>
      </div>
    </section>
  )
}
