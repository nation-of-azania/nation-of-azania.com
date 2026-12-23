'use client'

import { useActionState, useId, useState } from 'react'

import { handArticleIn, type PressFormState, takeArticleBack, takeLinkBack } from '@/app/(frontend)/account/press/actions'
import { cn } from '@/blocks/components/shared'

import { fieldClass, labelClass } from '../FormControls'

const button =
  'inline-flex min-h-10 items-center justify-center px-3.5 text-[13px] font-semibold transition-colors aria-disabled:cursor-wait aria-disabled:opacity-60'
const main = cn(button, 'bg-sea-800 text-sand-50 hover:bg-sea-700')
const quiet = cn(button, 'border border-sea-700/40 text-sea-800 hover:border-sea-700 hover:bg-sea-100/60')

function Refusal({ state }: { state: PressFormState }) {
  return (
    <p aria-atomic="true" className="text-[13px] font-medium leading-relaxed text-coral-700 empty:hidden" role="alert">
      {state && !state.ok ? state.message : null}
    </p>
  )
}

/**
 * Handing an article in, from the list on the firm's page: first the
 * button, then, once asked, room for a line to whoever reads it and the
 * button that sends it. The server's answer, when it is no, is said beside
 * it; when it is yes the page is read again and the article shows as waiting.
 */
export function HandIn({ article, title, again }: { article: number; title: string; again: boolean }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState(handArticleIn, null)
  if (!open) {
    return (
      <button aria-label={`Hand in “${title}”`} className={main} onClick={() => setOpen(true)} type="button">
        {again ? 'Hand in again' : 'Hand in'}
      </button>
    )
  }
  return (
    <form
      action={action}
      className="flex w-full flex-col gap-2 border border-sand-300 bg-sand-50 p-4"
      onSubmit={(event) => {
        if (pending) event.preventDefault()
      }}
    >
      <input name="article" type="hidden" value={article} />
      <label className={labelClass} htmlFor={id}>
        A line for whoever reads it <span className="ms-1.5 font-normal normal-case tracking-normal text-ink-400">optional</span>
      </label>
      <textarea autoFocus className={cn(fieldClass, 'min-h-20 resize-y text-sm leading-relaxed')} id={id} maxLength={500} name="message" />
      <p className="text-xs leading-relaxed text-ink-500">Once it’s handed in you can’t change it until it has been read, or you take it back.</p>
      <Refusal state={state} />
      <div className="flex flex-wrap gap-2">
        <button aria-disabled={pending || undefined} className={main} type="submit">
          {pending ? 'Handing in…' : 'Hand it in'}
        </button>
        <button className={quiet} onClick={() => setOpen(false)} type="button">
          Not yet
        </button>
      </div>
    </form>
  )
}

/** Taking back an article that is waiting to be read: it is the writer's to change again. */
export function TakeBack({ submission, title }: { submission: number; title: string }) {
  const [state, action, pending] = useActionState(takeArticleBack, null)
  return (
    <form
      action={action}
      className="flex flex-col items-start gap-1.5 sm:items-end"
      onSubmit={(event) => {
        if (pending) event.preventDefault()
      }}
    >
      <input name="submission" type="hidden" value={submission} />
      <button aria-disabled={pending || undefined} aria-label={`Take back “${title}”`} className={quiet} type="submit">
        {pending ? 'Taking it back…' : 'Take back'}
      </button>
      <Refusal state={state} />
    </form>
  )
}

/** Taking back a link that is waiting to be read. */
export function TakeLinkBack({ link, title }: { link: number; title: string }) {
  const [state, action, pending] = useActionState(takeLinkBack, null)
  return (
    <form
      action={action}
      className="flex flex-col items-start gap-1.5"
      onSubmit={(event) => {
        if (pending) event.preventDefault()
      }}
    >
      <input name="link" type="hidden" value={link} />
      <button aria-disabled={pending || undefined} aria-label={`Take back “${title}”`} className={quiet} type="submit">
        {pending ? 'Taking it back…' : 'Take back'}
      </button>
      <Refusal state={state} />
    </form>
  )
}
