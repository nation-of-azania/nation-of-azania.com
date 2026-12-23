import type { ReactNode } from 'react'

/** What a walk is, before it starts: three short steps. */
export function WalkSteps({ last }: { last: string }) {
  const steps = ['Pick your player from who’s online.', 'Walk to two spots near you in the game. It takes a minute or two.', last]
  return (
    <ol className="mt-4 space-y-2.5">
      {steps.map((step, n) => (
        <li className="flex gap-3 text-[15px] leading-relaxed text-ink-700" key={step}>
          <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center bg-sea-800 text-[13px] font-semibold text-sand-50">
            {n + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  )
}

/** The warning that goes with every walk: it's the one way someone could be talked out of their account. */
export function WalkWarning() {
  return (
    <p className="border-l-4 border-coral-600 bg-coral-600/5 px-4 py-3 text-sm leading-relaxed text-ink-700">
      <strong className="font-semibold text-ink-900">Only ever walk for yourself.</strong> If someone in chat asks you to walk to a spot for
      “their” account, they’re up to no good: whoever sent you there would get in as you.
    </p>
  )
}

/** In its place on an invitation that names its player: nothing is proved there, so the link is all there is. */
export function LinkWarning({ player }: { player: string }) {
  return (
    <p className="border-l-4 border-coral-600 bg-coral-600/5 px-4 py-3 text-sm leading-relaxed text-ink-700">
      <strong className="font-semibold text-ink-900">Keep this link to yourself.</strong> Until it’s used, whoever opens it can make{' '}
      <span className="[overflow-wrap:anywhere]">{player}</span>’s account, so don’t pass it on.
    </p>
  )
}

export function Kept({ children }: { children: ReactNode }) {
  return (
    <div className="text-sm leading-relaxed text-ink-500">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500">What we keep</h2>
      <p className="mt-1.5">{children}</p>
    </div>
  )
}
