'use client'

import { Button, toast, useAuth, useConfig, useDocumentInfo, useFormModified } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import type { UIFieldClientProps } from 'payload'
import { useEffect, useId, useState } from 'react'

import type { PressSubmission, User } from '@/payload-types'

/**
 * The press desk, in the sidebar of an article of a licensed foreign firm
 * (src/collections/PressSubmissions.ts). The writer hands the article in
 * from here, takes it back, and reads the note it came back with; staff see
 * that it is waiting and what the writer said, and send it back with a
 * note. Passing it is publishing it, with the button the article already
 * has. Everything goes through the REST API with the person's own session,
 * so the collection's rules decide, and its own words are shown when it
 * refuses. Wired up as a UI field in src/collections/Articles.ts.
 */

const NOTE_MAX = 1000
const MESSAGE_MAX = 500

const whenFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const when = (value: string | null | undefined) => (value ? whenFormatter.format(new Date(value)) : '')

/** The message in a Payload error response: a field's own, else the error's, else ours. */
function messageOf(json: unknown, fallback: string): string {
  const errors = (json as { errors?: { message?: string; data?: { errors?: { message?: string }[] } }[] } | null)?.errors
  return errors?.[0]?.data?.errors?.[0]?.message ?? errors?.[0]?.message ?? fallback
}

const readJson = (response: Response): Promise<unknown> => response.json().catch(() => null)

type Latest = { status: 'reading' } | { status: 'read'; entry: PressSubmission | null } | { status: 'failed'; message: string }

/** Where the article last stood with the Government: its newest record, if it was ever handed in. */
async function readLatest(base: string, articleId: number | string): Promise<Latest> {
  const query = new URLSearchParams({ 'where[article][equals]': String(articleId), sort: '-createdAt', depth: '1', limit: '1' })
  try {
    const response = await fetch(`${base}?${query}`, { credentials: 'include' })
    const json = await readJson(response)
    if (!response.ok) throw new Error(messageOf(json, `Where it stands couldn’t be read (${response.status}).`))
    return { status: 'read', entry: (json as { docs?: PressSubmission[] })?.docs?.[0] ?? null }
  } catch (error) {
    return { status: 'failed', message: error instanceof Error ? error.message : 'Where it stands couldn’t be read.' }
  }
}

export function PressDesk(_props: UIFieldClientProps) {
  const { id } = useDocumentInfo()
  const { user } = useAuth<User>()
  const modified = useFormModified()
  const router = useRouter()
  const {
    config: {
      routes: { api },
    },
  } = useConfig()
  const base = `${api}/press-submissions`
  const prefix = useId()
  const staff = user?.role === 'editor' || user?.role === 'admin'

  const [latest, setLatest] = useState<Latest>({ status: 'reading' })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (id == null) return
    let cancelled = false
    readLatest(base, id).then((read) => {
      if (!cancelled) setLatest(read)
    })
    return () => {
      cancelled = true
    }
  }, [base, id])

  /** One request, then the document is read again: what may be changed has changed with it. */
  const ask = async (url: string, init: RequestInit, failed: string, done: string) => {
    if (busy || id == null) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...init })
      // Taken back already is taken back.
      if (!response.ok && !(init.method === 'DELETE' && response.status === 404)) {
        throw new Error(messageOf(await readJson(response), `${failed} (${response.status}).`))
      }
      setText('')
      toast.success(done)
      setLatest(await readLatest(base, id))
      // The editor's fields open or close with the article's standing.
      router.refresh()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : `${failed}.`)
    } finally {
      setBusy(false)
    }
  }

  const entry = latest.status === 'read' ? latest.entry : null
  const state = entry?.state ?? null
  const writer = entry && typeof entry.submittedBy === 'object' ? entry.submittedBy : null

  const handIn = () =>
    ask(base, { method: 'POST', body: JSON.stringify({ article: id, message: text.trim() || undefined }) }, 'It couldn’t be handed in', 'Handed in.')
  const takeBack = () => ask(`${base}/${entry?.id}`, { method: 'DELETE' }, 'It couldn’t be taken back', 'It’s back with you.')
  const sendBack = () => {
    if (!text.trim()) {
      setError('Tell the writer what to change, or why it can’t appear.')
      document.getElementById(`${prefix}-text`)?.focus()
      return
    }
    void ask(`${base}/${entry?.id}`, { method: 'PATCH', body: JSON.stringify({ state: 'returned', note: text.trim() }) }, 'It couldn’t be sent back', 'Sent back to the writer.')
  }

  const area = (label: string, hint: string, max: number, required = false) => (
    <div className="press-desk__field">
      <label className="press-desk__label" htmlFor={`${prefix}-text`}>
        {label}
      </label>
      <textarea
        aria-describedby={`${prefix}-hint`}
        aria-invalid={required && error && !text.trim() ? true : undefined}
        aria-required={required || undefined}
        className="press-desk__text"
        disabled={busy}
        id={`${prefix}-text`}
        maxLength={max}
        onChange={(event) => {
          setText(event.target.value)
          if (error) setError(null)
        }}
        rows={4}
        value={text}
      />
      <p className="press-desk__hint" id={`${prefix}-hint`}>
        {hint}
      </p>
    </div>
  )

  const note = entry?.note ? (
    <div className="press-desk__note">
      <p className="press-desk__label">{staff ? 'The note that went with it' : 'Note from the Government'}</p>
      <p className="press-desk__words">{entry.note}</p>
    </div>
  ) : null

  let body: React.ReactNode
  if (id == null) {
    body = <p className="press-desk__hint">Save the article first; then it can be handed in.</p>
  } else if (latest.status === 'reading') {
    body = <p className="press-desk__hint">Reading where it stands…</p>
  } else if (latest.status === 'failed') {
    body = (
      <p className="press-desk__error" role="alert">
        {latest.message}
      </p>
    )
  } else if (staff) {
    body =
      state === 'submitted' ? (
        <>
          <p className="press-desk__state press-desk__state--waiting">Waiting to be read</p>
          <p className="press-desk__hint">
            Handed in {when(entry?.createdAt)}
            {writer ? ` by ${writer.name ?? writer.username}` : ''}. The writer can’t change it while it waits.
          </p>
          {entry?.message ? (
            <div className="press-desk__note press-desk__note--plain">
              <p className="press-desk__label">From the writer</p>
              <p className="press-desk__words">{entry.message}</p>
            </div>
          ) : null}
          <p className="press-desk__how">
            <strong>To pass it,</strong> publish the article with the Publish button above. That is the whole of it.
          </p>
          <p className="press-desk__how">
            <strong>To send it back,</strong> say what to change. The writer reads the note on their account page.
          </p>
          {area('Note to the writer', 'Needed to send it back.', NOTE_MAX, true)}
          <Button buttonStyle="secondary" disabled={busy} margin={false} onClick={sendBack} size="small" type="button">
            {busy ? 'Sending back…' : 'Send back'}
          </Button>
        </>
      ) : state === 'returned' ? (
        <>
          <p className="press-desk__state">Sent back {when(entry?.decidedAt ?? entry?.updatedAt)}</p>
          {note}
          <p className="press-desk__hint">It’s with the writer again. Nothing to do until it’s handed in.</p>
        </>
      ) : state === 'passed' ? (
        <>
          <p className="press-desk__state press-desk__state--passed">Passed {when(entry?.decidedAt ?? entry?.updatedAt)}</p>
          <p className="press-desk__hint">Published as it was read. A change by the writer is handed in again before it shows.</p>
        </>
      ) : (
        <>
          <p className="press-desk__state">Not handed in</p>
          <p className="press-desk__hint">The firm’s writer hands it in when it’s ready. Publishing it yourself passes it as it stands.</p>
        </>
      )
  } else if (state === 'submitted') {
    body = (
      <>
        <p className="press-desk__state press-desk__state--waiting">Waiting to be read</p>
        <p className="press-desk__hint">
          Handed in {when(entry?.createdAt)}. You can’t change it while it waits. The answer appears here and on your account page.
        </p>
        <Button buttonStyle="secondary" disabled={busy} margin={false} onClick={() => void takeBack()} size="small" type="button">
          {busy ? 'Taking it back…' : 'Take it back'}
        </Button>
      </>
    )
  } else {
    body = (
      <>
        {state === 'returned' ? (
          <>
            <p className="press-desk__state press-desk__state--returned">Sent back {when(entry?.decidedAt ?? entry?.updatedAt)}</p>
            {note ?? <p className="press-desk__hint">It came back without a note. Ask one of Azania’s editors what to change.</p>}
            <p className="press-desk__hint">Change it, save, and hand it in again.</p>
          </>
        ) : state === 'passed' ? (
          <>
            <p className="press-desk__state press-desk__state--passed">Passed {when(entry?.decidedAt ?? entry?.updatedAt)}</p>
            <p className="press-desk__hint">Published as it was read. If you change it, save and hand it in again: the change is read before it shows.</p>
          </>
        ) : (
          <>
            <p className="press-desk__state">With you</p>
            <p className="press-desk__hint">Nothing appears until the Government has read it. Hand it in when it’s ready.</p>
          </>
        )}
        {modified ? (
          <p className="press-desk__save" role="status">
            Save your changes first. What is read is what was saved.
          </p>
        ) : (
          area('A line for whoever reads it', 'Optional. Once handed in, you can’t change the article until it has been read or you take it back.', MESSAGE_MAX)
        )}
        <Button buttonStyle="secondary" disabled={busy || modified} margin={false} onClick={() => void handIn()} size="small" type="button">
          {busy ? 'Handing in…' : state === 'returned' || state === 'passed' ? 'Hand in again' : 'Hand in'}
        </Button>
      </>
    )
  }

  return (
    <section aria-labelledby={`${prefix}-title`} className="press-desk">
      <h3 className="press-desk__title" id={`${prefix}-title`}>
        Press desk
      </h3>
      <p className="press-desk__lead">Articles of a licensed foreign firm are read by the Government before they appear.</p>
      <div aria-live="polite" className="press-desk__body">
        {body}
      </div>
      {error ? (
        <p className="press-desk__error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
