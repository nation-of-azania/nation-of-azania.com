'use client'

import { useActionState, useId, useRef, useState } from 'react'

import { publishArticle, type PressFormState, takeArticleDown, takeLinkDown } from '@/app/(frontend)/account/press/actions'
import { cn } from '@/blocks/components/shared'

import { Vow, VOW_MISSING, vowed } from './Vow'

const button =
  'inline-flex min-h-11 items-center justify-center px-3.5 text-[13px] font-semibold transition-colors aria-disabled:cursor-wait aria-disabled:opacity-60'
const main = cn(button, 'bg-sea-800 text-sand-50 hover:bg-sea-700')
const quiet = cn(button, 'border border-sea-700/40 text-sea-800 hover:border-sea-700 hover:bg-sea-100/60')

function Refusal({ state }: { state: PressFormState }) {
  return (
    <p aria-atomic="true" className="text-[13px] font-medium leading-relaxed text-coral-700 empty:hidden" role="alert">
      {state && !state.ok && !state.errors?.vow ? state.message : null}
    </p>
  )
}

/**
 * Publishing an article, from the list on the firm's page: first the
 * button, then, once asked, what it means and the box to confirm it, and
 * the button that does it. The server's answer, when it is no, is said
 * beside it; when it is yes the page is read again and the article shows
 * as published.
 */
export function Publish({ article, title, firm, change }: { article: number; title: string; firm: string; /** It's up already: this publishes what was changed since. */ change: boolean }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [missing, setMissing] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const [state, action, pending] = useActionState(publishArticle, null)
  if (!open) {
    return (
      <button aria-label={`${change ? 'Publish the change to' : 'Publish'} “${title}”`} className={main} onClick={() => setOpen(true)} ref={opener} type="button">
        {change ? 'Publish the change…' : 'Publish…'}
      </button>
    )
  }
  const error = missing ? VOW_MISSING : state && !state.ok ? state.errors?.vow : undefined
  return (
    <form
      action={action}
      aria-label={`${change ? 'Publish the change to' : 'Publish'} “${title}”`}
      className="flex w-full flex-col gap-3 border border-sand-300 bg-sand-50 p-4"
      noValidate
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setOpen(false)
          requestAnimationFrame(() => opener.current?.focus())
        }
      }}
      onSubmit={(event) => {
        if (pending) return event.preventDefault()
        if (!vowed(event.currentTarget)) {
          event.preventDefault()
          setMissing(true)
          document.getElementById(id)?.focus()
        }
      }}
    >
      <input name="article" type="hidden" value={article} />
      <Vow error={error} id={id} onChange={() => setMissing(false)}>
        {change
          ? `The moment you publish, readers see the article as you last saved it, under ${firm}’s name.`
          : `The moment you publish, the article is up in Azeegle News as you last saved it, under ${firm}’s name, for everyone.`}{' '}
        You can take it down again yourself.
      </Vow>
      <Refusal state={state} />
      <div className="flex flex-wrap gap-2">
        <button aria-disabled={pending || undefined} className={main} type="submit">
          {pending ? 'Publishing…' : change ? 'Publish the change now' : 'Publish now'}
        </button>
        <button className={quiet} onClick={() => setOpen(false)} type="button">
          Not yet
        </button>
      </div>
    </form>
  )
}

/** Taking something of one's own down again asks once, in place. */
function TakeDown({ field, value, title, question, formAction }: { field: 'publication' | 'link'; value: number; title: string; question: string; formAction: typeof takeArticleDown }) {
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState(formAction, null)
  if (!open) {
    return (
      <button aria-label={`Take down “${title}”`} className={quiet} onClick={() => setOpen(true)} type="button">
        Take down
      </button>
    )
  }
  return (
    <form
      action={action}
      className="flex w-full flex-col gap-2.5 border border-sand-300 bg-sand-50 p-4"
      onSubmit={(event) => {
        if (pending) event.preventDefault()
      }}
    >
      <input name={field} type="hidden" value={value} />
      <p className="text-sm leading-relaxed text-ink-700">{question}</p>
      <Refusal state={state} />
      <div className="flex flex-wrap gap-2">
        <button aria-disabled={pending || undefined} autoFocus className={main} type="submit">
          {pending ? 'Taking it down…' : 'Take it down'}
        </button>
        <button className={quiet} onClick={() => setOpen(false)} type="button">
          Leave it up
        </button>
      </div>
    </form>
  )
}

/** Taking down an article that is up: it is a draft again, and its writer's to publish again. */
export function TakeArticleDown({ publication, title }: { publication: number; title: string }) {
  return (
    <TakeDown
      field="publication"
      formAction={takeArticleDown}
      question={`Take “${title}” down? Readers stop seeing it at once. It stays with you as a draft, and you can publish it again.`}
      title={title}
      value={publication}
    />
  )
}

/** Taking down a link that is shown. */
export function TakeLinkDown({ link, title }: { link: number; title: string }) {
  return (
    <TakeDown
      field="link"
      formAction={takeLinkDown}
      question={`Take “${title}” down? It leaves Azeegle News at once, and this list. You can put the same link up again.`}
      title={title}
      value={link}
    />
  )
}
