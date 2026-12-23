'use client'

import { Button, toast, useAuth, useConfig, useDocumentInfo, useFormModified } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import type { UIFieldClientProps } from 'payload'
import { useEffect, useId, useState } from 'react'

import type { NewsLink, User } from '@/payload-types'

/**
 * The desk for a link handed in by a firm that publishes on its own
 * website (src/collections/NewsLinks.ts), in the sidebar of the link's
 * document, for editors and admins. It says where the link stands and
 * does the one thing that can be done next: pass or send back one that
 * waits, take down one that is shown, show again one that was taken down.
 * The page it leads to is opened from here first, in a new tab, since
 * nobody but the person looking can say what is on it. Through the REST
 * API with the person's own session, so the collection's rules decide.
 */

const NOTE_MAX = 1000
const whenFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const when = (value: string | null | undefined) => (value ? whenFormatter.format(new Date(value)) : '')

function messageOf(json: unknown, fallback: string): string {
  const errors = (json as { errors?: { message?: string; data?: { errors?: { message?: string }[] } }[] } | null)?.errors
  return errors?.[0]?.data?.errors?.[0]?.message ?? errors?.[0]?.message ?? fallback
}

type Read = { status: 'reading' } | { status: 'read'; link: NewsLink } | { status: 'failed'; message: string }

async function read(url: string): Promise<Read> {
  try {
    const response = await fetch(`${url}?depth=0`, { credentials: 'include' })
    const json = await response.json().catch(() => null)
    if (!response.ok) throw new Error(messageOf(json, `The link couldn’t be read (${response.status}).`))
    return { status: 'read', link: json as NewsLink }
  } catch (error) {
    return { status: 'failed', message: error instanceof Error ? error.message : 'The link couldn’t be read.' }
  }
}

export function LinkDesk(_props: UIFieldClientProps) {
  const { id } = useDocumentInfo()
  const { user } = useAuth<User>()
  const modified = useFormModified()
  const router = useRouter()
  const {
    config: {
      routes: { api },
    },
  } = useConfig()
  const prefix = useId()
  const url = `${api}/news-links/${id}`
  const staff = user?.role === 'editor' || user?.role === 'admin'

  const [state, setState] = useState<Read>({ status: 'reading' })
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (id == null || !staff) return
    let cancelled = false
    read(url).then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [id, staff, url])

  if (id == null || !staff) return null

  const decide = async (to: NewsLink['state'], done: string, needsNote: boolean) => {
    if (busy) return
    if (needsNote && !note.trim()) {
      setError(to === 'returned' ? 'Tell the firm what to change, or why it can’t appear.' : 'Tell the firm why it’s taken down.')
      document.getElementById(`${prefix}-note`)?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(url, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(needsNote ? { state: to, note: note.trim() } : { state: to }),
      })
      if (!response.ok) throw new Error(messageOf(await response.json().catch(() => null), `That didn’t work (${response.status}).`))
      setNote('')
      toast.success(done)
      setState(await read(url))
      // The document's own fields show the decision too.
      router.refresh()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That didn’t work.')
    } finally {
      setBusy(false)
    }
  }

  const link = state.status === 'read' ? state.link : null
  const noteField = (label: string, hint: string) => (
    <div className="press-desk__field">
      <label className="press-desk__label" htmlFor={`${prefix}-note`}>
        {label}
      </label>
      <textarea
        aria-describedby={`${prefix}-hint`}
        aria-invalid={error && !note.trim() ? true : undefined}
        aria-required
        className="press-desk__text"
        disabled={busy}
        id={`${prefix}-note`}
        maxLength={NOTE_MAX}
        onChange={(event) => {
          setNote(event.target.value)
          if (error) setError(null)
        }}
        rows={3}
        value={note}
      />
      <p className="press-desk__hint" id={`${prefix}-hint`}>
        {hint}
      </p>
    </div>
  )
  const act = (label: string, busyLabel: string, onClick: () => void, style: 'primary' | 'secondary' = 'secondary') => (
    <Button buttonStyle={style} disabled={busy || modified} margin={false} onClick={onClick} size="small" type="button">
      {busy ? busyLabel : label}
    </Button>
  )

  let body: React.ReactNode
  if (state.status === 'reading') body = <p className="press-desk__hint">Reading where it stands…</p>
  else if (state.status === 'failed' || !link) {
    body = (
      <p className="press-desk__error" role="alert">
        {state.status === 'failed' ? state.message : 'The link couldn’t be read.'}
      </p>
    )
  } else {
    const open = (
      <p className="press-desk__how">
        <a className="press-desk__open" href={link.url} rel="noopener noreferrer nofollow" target="_blank">
          Open the page (new tab)
        </a>
        <span className="press-desk__address">{link.url}</span>
      </p>
    )
    body =
      link.state === 'submitted' ? (
        <>
          <p className="press-desk__state press-desk__state--waiting">Waiting to be looked at</p>
          <p className="press-desk__hint">Handed in {when(link.createdAt)}. Open the page before you decide: only you can see what is on it.</p>
          {open}
          {act('Pass: show it in Azeegle News', 'Passing…', () => void decide('passed', 'Passed. It’s shown in Azeegle News.', false), 'primary')}
          <p className="press-desk__how">
            <strong>Or send it back,</strong> with a note the firm reads on its account page.
          </p>
          {noteField('Note to the firm', 'Needed to send it back.')}
          {act('Send back', 'Sending back…', () => void decide('returned', 'Sent back to the firm.', true))}
        </>
      ) : link.state === 'passed' ? (
        <>
          <p className="press-desk__state press-desk__state--passed">Shown in Azeegle News</p>
          <p className="press-desk__hint">Passed {when(link.decidedAt ?? link.publishedAt)}. The page is the firm’s and can change. If it has, take the link down.</p>
          {open}
          {noteField('Why it’s taken down', 'The firm reads this on its account page. Needed to take it down.')}
          {act('Take the link down', 'Taking it down…', () => void decide('removed', 'Taken down.', true))}
        </>
      ) : link.state === 'removed' ? (
        <>
          <p className="press-desk__state press-desk__state--returned">Taken down {when(link.decidedAt)}</p>
          {link.note ? (
            <div className="press-desk__note">
              <p className="press-desk__label">What the firm was told</p>
              <p className="press-desk__words">{link.note}</p>
            </div>
          ) : null}
          {open}
          {act('Show it again', 'Showing it…', () => void decide('passed', 'Shown again in Azeegle News.', false))}
        </>
      ) : (
        <>
          <p className="press-desk__state press-desk__state--returned">Sent back {when(link.decidedAt)}</p>
          {link.note ? (
            <div className="press-desk__note">
              <p className="press-desk__label">What the firm was told</p>
              <p className="press-desk__words">{link.note}</p>
            </div>
          ) : null}
          <p className="press-desk__hint">That is the end of this one. The firm hands in a new link if it wants to.</p>
        </>
      )
  }

  return (
    <section aria-labelledby={`${prefix}-title`} className="press-desk">
      <h3 className="press-desk__title" id={`${prefix}-title`}>
        Link desk
      </h3>
      <p className="press-desk__lead">A link leads away from Azeegle News to the firm’s own website.</p>
      <div aria-live="polite" className="press-desk__body">
        {body}
        {modified ? (
          <p className="press-desk__save" role="status">
            Save or discard your changes to the fields first.
          </p>
        ) : null}
      </div>
      {error ? (
        <p className="press-desk__error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
