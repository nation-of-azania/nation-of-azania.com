'use client'

import type { Described } from '@/lib/describe'
import { mayWriteAbout } from '@/maps/standing'

import { useMaps } from '../context'
import { createStore, useStore } from '../hooks'
import { TextButton } from '../ui/chrome'
import { Icon } from '../ui/icons'
import { ComingText, type Coming } from './coming'
import { PanelSection, type AboutOf } from './shared'

/**
 * A town's description, on its page in any nation: its mayor's few lines
 * (src/lib/describe.ts), and the way for them to write it. The page is
 * cached and the same for everyone, so who may write, and what this
 * browser has just saved, are worked out here.
 */

/** How long a description just saved is shown ahead of the cached page, at most, as photos are (./Photos.tsx → keepPhotos). */
const KEPT_MS = 60_000

const kept = createStore<Record<string, { about: string | null }>>({})
const keyOf = (town: Described) => `${town.kind}/${town.id}`

/** A description just saved, or cleared, shown in place of the page's own until the regenerated page has it too. */
export function keepAbout(town: Described, about: string | null): void {
  const key = keyOf(town)
  const mine = { about }
  kept.set({ ...kept.get(), [key]: mine })
  window.setTimeout(() => {
    const now = kept.get()
    if (now[key] !== mine) return
    const rest = { ...now }
    delete rest[key]
    kept.set(rest)
  }, KEPT_MS)
}

/** The description as this browser should show it; undefined while it's on its way with the page. */
export function useAbout(of: AboutOf, given: Coming<string | null>): Coming<string | null> {
  const saved = useStore(kept)[keyOf(of.town)]
  return saved ? saved.about : given
}

/** Whether the reader may write it, by the server's rule. */
export function useMayWrite(of: AboutOf): boolean {
  const { rights } = useMaps()
  return mayWriteAbout(rights, { id: of.town.kind === 'town' ? of.town.id : null, ruler: of.ruler })
}

/** The way to write it, or to change it, for those who may. */
export function AboutActions({ of, about }: { of: AboutOf; about: string | null }) {
  const { edit } = useMaps()
  if (!useMayWrite(of)) return null
  return (
    <TextButton className="px-2.5 py-1.5" onClick={() => edit({ kind: 'about', of: of.town, name: of.name, site: of.site, text: about ?? '' })}>
      <Icon className="h-3.5 w-3.5" name="pencil" /> {about ? 'Edit the description' : 'Write a description'}
    </TextButton>
  )
}

/**
 * The description's section. Without one there is nothing, but where its
 * page has no other place to say so (`invites`), a quiet word to those who
 * may write the first.
 */
export function About({ of, about: given, lines = 1, invites = false }: { of: AboutOf; about: Coming<string | null>; /** How many lines to keep while it's coming. */ lines?: number; invites?: boolean }) {
  const about = useAbout(of, given)
  const may = useMayWrite(of)
  if (about === undefined)
    return (
      <PanelSection title="About">
        <ComingText className="text-[15px]" last={lines === 1 ? '88%' : undefined} lines={lines} />
      </PanelSection>
    )
  if (!about) {
    if (!invites || !may) return null
    return (
      <PanelSection title="About">
        <p className="text-[14px] italic leading-relaxed text-ink-500">No description yet: a few lines from its mayor would go here.</p>
        <div className="mt-2">
          <AboutActions about={null} of={of} />
        </div>
      </PanelSection>
    )
  }
  return (
    <PanelSection action={<AboutActions about={about} of={of} />} title="About">
      <p className="az-arrive whitespace-pre-line break-words text-[15px] leading-relaxed text-ink-700">{about}</p>
    </PanelSection>
  )
}
