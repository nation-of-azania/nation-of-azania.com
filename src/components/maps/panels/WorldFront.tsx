'use client'

import Link from 'next/link'
import { useMemo } from 'react'

import { AzeegleSymbol } from '@/components/azeegle/Wordmark'

import { useMaps } from '../context'
import { ComingWords } from './coming'
import { EYEBROW } from './shared'
import { WorldSieges } from './sieges'
import { AzaniaCard, Colophon, LargestNations, LINK, OnlineNow, plural, totalsOf } from './world'

/**
 * The map's front for a visitor: the whole server, nobody's in particular.
 * What a player looks a map up for comes first — who's on, where the
 * fighting is, whose land is whose — each a press from its spot on the
 * map; the finding by name is the search's, over the panel's head.
 */
export function WorldFront() {
  const { world, worldStatus, rights, rightsStatus } = useMaps()
  const totals = useMemo(() => (world ? totalsOf(world) : null), [world])
  return (
    <div className="pb-6">
      <header className="px-4 pt-4">
        <p className={`${EYEBROW} flex items-center gap-1.5`}>
          <AzeegleSymbol className="h-4 w-4 text-azeegle-sea" />
          Azeegle Maps
        </p>
        <h1 className="mt-1 font-display text-2xl leading-tight text-sea-950">The world at a glance</h1>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink-500">
          {totals ? (
            `Rulercraft: ${plural(totals.towns, 'town')}, ${plural(totals.nations, 'nation')} and ${plural(totals.residents, 'person', 'people')}.`
          ) : worldStatus === 'down' ? (
            'The Rulercraft map isn’t answering just now, so only Azania is drawn. Try again in a few minutes.'
          ) : (
            <ComingWords width="16rem" />
          )}
        </p>
        {/* Said only once it's known nobody is signed in, or that the account says nothing of where they live. */}
        {rightsStatus === 'known' ? (
          <p className="mt-1 text-[13px] leading-relaxed text-ink-500">
            {rights.user ? (
              rights.playsAs.length ? (
                'Your player is in no nation yet. Once they join one, the map opens there.'
              ) : (
                'Your account names no player, so the map opens on the world.'
              )
            ) : (
              <>
                Have an account?{' '}
                <Link className={LINK} href="/login?next=/maps">
                  Sign in
                </Link>{' '}
                and the map opens on your own nation.
              </>
            )}
          </p>
        ) : null}
      </header>
      <OnlineNow />
      <WorldSieges />
      <LargestNations />
      <AzaniaCard />
      <Colophon />
    </div>
  )
}
