import { cn } from '@/blocks/components/shared'
import { AzeegleWordmark } from '@/components/azeegle/Wordmark'

import large from './azeegle-form.webp'
import small from './azeegle-form-small.webp'
import css from './press.module.css'

/**
 * What the underground prints on the back of. Paper is hard to come by, and
 * of Azeegle's paperwork there is no end: a daily return on how content one
 * is, filled in beforehand. A reader sees it twice, as a photograph at the
 * foot of the page and faintly from behind in the margin of a long article,
 * and never as something to fill in.
 */
const QUESTIONS: { asks: string; answers: { text: string; ticked: boolean }[] }[] = [
  {
    asks: 'How happy are you today?',
    answers: [
      { text: 'Very', ticked: true },
      { text: 'Very, thank you', ticked: false },
    ],
  },
  {
    asks: 'How did you sleep?',
    answers: [{ text: 'We already have this', ticked: true }],
  },
  {
    asks: 'What could Azeegle do better?',
    answers: [{ text: 'Nothing (filled in for your convenience)', ticked: true }],
  },
]

export function AzeegleForm({ className }: { className?: string }) {
  return (
    <div className={cn('font-body', className)}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-6 border-b-2 border-current pb-2">
        <AzeegleWordmark plain className="h-6 w-auto" />
        <span className="text-xs">Form 7 · one per citizen per day</span>
      </p>
      <p className="mt-3 text-lg font-semibold leading-tight">Daily return of contentment</p>
      <ol className="mt-3 space-y-3 text-sm">
        {QUESTIONS.map(({ asks, answers }, index) => (
          <li key={asks}>
            <p>
              {index + 1}. {asks}
            </p>
            <ul className="mt-1 flex flex-wrap gap-x-6 gap-y-1 pl-5">
              {answers.map(({ text, ticked }) => (
                <li key={text} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center border border-current text-[13px] leading-none"
                  >
                    {ticked ? '×' : null}
                  </span>
                  {text}
                  <span className="sr-only">{ticked ? ' (ticked)' : ' (not ticked)'}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs">Thank you for choosing Azeegle. There was nobody else.</p>
    </div>
  )
}

/**
 * A snapshot of the form on a kitchen table, one corner curled over so that
 * the violet on its back shows. It was developed, not printed, so it keeps
 * its colours where every other picture here comes off the drum in one ink
 * (`.photo`), and blue on one side and violet on the other is the point of
 * it. How it was made: README → Underground.
 */
export function FormSnapshot() {
  return (
    <div className={css.snapshot}>
      <span aria-hidden="true" className={css.tape} />
      {/* eslint-disable-next-line @next/next/no-img-element -- as it is: Next's optimiser has a small monthly allowance */}
      <img
        alt="A flash photograph of a creased Azeegle form on a checked tablecloth, beside an open tin of violet ink. One corner has curled over, and its back is printed in violet, like the sheets lying under it."
        decoding="async"
        height={large.height}
        loading="lazy"
        sizes="(min-width: 480px) 428px, calc(100vw - 52px)"
        src={large.src}
        srcSet={`${small.src} ${small.width}w, ${large.src} ${large.width}w`}
        width={large.width}
      />
      {/* What can be read in the picture, for whoever has it read to them. */}
      <div className="sr-only">
        <p>The form says:</p>
        <AzeegleForm />
      </div>
    </div>
  )
}

/** The form showing through from behind, back to front, where the sheet has nothing printed on it. */
export function ShowThrough({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-nosnippet
      className={cn('absolute -z-10 overflow-hidden', css.through, className)}
    >
      <AzeegleForm />
    </div>
  )
}
