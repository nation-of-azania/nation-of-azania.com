import { cn } from '@/blocks/components/shared'
import { AzeegleWordmark } from '@/components/azeegle/Wordmark'

import css from './press.module.css'

/**
 * The other side of the sheet. Paper is hard to come by, so the underground
 * prints on the back of Azeegle's paperwork, of which there is no end: a
 * daily return on how content one is, filled in beforehand. It is printed
 * matter, not a form: nothing in it can be typed in, ticked or sent.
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
