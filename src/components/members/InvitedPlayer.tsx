import { BedrockMark } from '@/components/site/BedrockMark'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { playerAvatar } from '@/components/site/format'
import { isBedrockName } from '@/maps/players'

/** Whom an invitation is for, when an admin named the player on it: their head (a Java player's) and name, and what to do if it's someone else's. */
export function InvitedPlayer({ player }: { player: string }) {
  const bedrock = isBedrockName(player)
  return (
    <section aria-labelledby="invited-player" className="flex items-center gap-4 border border-sand-300 bg-sand-50 px-4 py-4 sm:px-5">
      <BylineAvatar byline={{ name: player, avatar: playerAvatar(player) }} size={64} tone="gazette" />
      <div className="min-w-0">
        <h2 className="leading-tight" id="invited-player">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500">This invitation is for</span>
          <span className="mt-1 block font-display text-2xl text-sea-950 [overflow-wrap:anywhere]">
            {player}
            {bedrock ? <BedrockMark /> : null}
          </span>
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-500">Not you? Then don’t use it, and tell whoever sent it.</p>
      </div>
    </section>
  )
}
