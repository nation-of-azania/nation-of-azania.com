'use client'

import { useMemo, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { BedrockMark } from '@/components/site/BedrockMark'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { playerAvatar } from '@/components/site/format'
import { isBedrockName, PLAYERS_EVERY_MS } from '@/maps/players'

import { fieldClass, labelClass } from '../FormControls'
import { useFeed } from './useFeed'

/**
 * Who are you? The players on the map this moment, to pick oneself from:
 * no typing of names, so none is misspelt, and nobody who isn't there can
 * be asked to walk. `only` keeps to one kind of player, for a name added
 * beside another.
 */

export type Edition = 'java' | 'bedrock'

const NOT_HERE = [
  'You’re online on Rulercraft right now.',
  'You’re in the main world. The map can’t see the Nether or the End.',
  'You’re not invisible: no potion, no vanish.',
  'You haven’t hidden yourself from the server’s map.',
]

type Props = {
  only?: Edition
  /** Players who can't be picked: already on the account. */
  not?: string[]
  pending: boolean
  error: ReactNode
  /** The button's words for a chosen player. */
  onStart: (player: string) => void
}

export function PickPlayer({ only, not = [], pending, error, onStart }: Props) {
  const feed = useFeed(pending ? null : PLAYERS_EVERY_MS, { rests: true })
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)

  const here = useMemo(() => {
    const taken = new Set(not.map((name) => name.toLowerCase()))
    return feed.players.filter(({ name }) => !taken.has(name.toLowerCase()) && (!only || isBedrockName(name) === (only === 'bedrock')))
  }, [feed.players, not, only])
  const wanted = query.trim().toLowerCase().replace(/^\./, '')
  const shown = wanted ? here.filter(({ name }) => name.toLowerCase().includes(wanted)) : here
  // Still theirs if the feed misses them for a moment: the server looks again anyway.
  const kind = only === 'bedrock' ? 'Bedrock players' : only === 'java' ? 'Java players' : 'players'

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (chosen && !pending) onStart(chosen)
      }}
    >
      <label className={labelClass} htmlFor="walk-find">
        Find yourself
      </label>
      <input
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        className={cn(fieldClass, 'mt-1.5')}
        id="walk-find"
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Your player name"
        spellCheck={false}
        type="search"
        value={query}
      />

      <fieldset className="mt-4 border border-sand-300 bg-sand-50">
        <legend className="sr-only">Which player are you?</legend>
        <p aria-live="polite" className="flex items-center gap-2 border-b border-sand-300 px-3.5 py-2.5 text-[13px] text-ink-500">
          <span
            aria-hidden="true"
            className={cn('size-2 rounded-full', feed.status === 'live' ? 'bg-[#3f8f5f]' : feed.status === 'down' ? 'bg-coral-600' : 'bg-sand-300')}
          />
          {feed.status === 'asking'
            ? 'Looking who’s on…'
            : feed.status === 'down'
              ? 'Rulercraft’s map isn’t answering. We’ll keep trying.'
              : feed.status === 'resting'
                ? 'Paused while you were away. Tap anywhere to look again.'
                : wanted
                  ? `${shown.length} of ${here.length} ${kind} online`
                  : `${here.length} ${kind} online now`}
        </p>
        <div className="grid max-h-72 min-h-40 grid-cols-[minmax(0,1fr)] content-start overflow-y-auto sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          {shown.map(({ name }) => (
            <label
              key={name}
              className={cn(
                'flex min-h-14 cursor-pointer items-center gap-3 border-b border-sand-200 px-3.5 py-2 transition-colors has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-saffron-500',
                chosen === name ? 'bg-sea-800 text-sand-50' : 'text-ink-900 hover:bg-sand-100',
              )}
            >
              <input
                checked={chosen === name}
                className="sr-only"
                name="player"
                onChange={() => setChosen(name)}
                type="radio"
                value={name}
              />
              <BylineAvatar byline={{ name, avatar: playerAvatar(name) }} size={32} tone="gazette" />
              <span className="min-w-0 text-[15px] font-semibold [overflow-wrap:anywhere]">
                {name}
                {isBedrockName(name) ? <BedrockMark /> : null}
              </span>
            </label>
          ))}
          {feed.status === 'live' && shown.length === 0 ? (
            <p className="px-3.5 py-6 text-sm leading-relaxed text-ink-500 sm:col-span-2">
              {wanted ? `Nobody called “${query.trim()}” is on the map right now.` : `The map can’t see any ${kind} right now.`}
            </p>
          ) : null}
        </div>
      </fieldset>

      <details className="group mt-3 text-sm text-ink-500" open={feed.status === 'live' && wanted.length > 2 && shown.length === 0 ? true : undefined}>
        <summary className="w-fit cursor-pointer font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900">
          I’m not on the list
        </summary>
        <p className="mt-2">Check that:</p>
        <ul className="mt-1 list-disc space-y-1 ps-5 leading-relaxed">
          {NOT_HERE.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-2">The list looks again every few seconds.</p>
      </details>

      <div role="alert">
        {error ? <p className="mt-4 border border-coral-600/40 bg-coral-600/5 px-3.5 py-2.5 text-sm leading-relaxed text-coral-700">{error}</p> : null}
      </div>

      <button
        aria-disabled={!chosen || pending || undefined}
        className="mt-5 inline-flex min-h-12 w-full items-center justify-center bg-sea-800 px-5 py-2.5 text-[15px] font-semibold tracking-wide text-sand-50 transition-colors [overflow-wrap:anywhere] hover:bg-sea-700 aria-disabled:cursor-default aria-disabled:bg-sand-200 aria-disabled:text-ink-500 aria-disabled:hover:bg-sand-200 sm:w-auto sm:px-7"
        type="submit"
      >
        {pending ? 'Choosing a spot near you…' : chosen ? `I’m ${chosen}. Start the walk` : 'Choose your player first'}
      </button>
    </form>
  )
}
