'use client'

import { Button, toast, useAuth, useConfig, useDocumentInfo, useFormModified } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import type { UIFieldClientProps } from 'payload'
import { useEffect, useId, useState } from 'react'

import { takeArticleDown } from '@/app/(frontend)/account/press/actions'
import type { PressSubmission, User } from '@/payload-types'
import { VOW } from '@/press/licence'

/**
 * The press desk, in the sidebar of an article of a licensed foreign firm
 * (src/collections/PressSubmissions.ts). Nobody reads an article first: its
 * writer publishes it from here, with the box that confirms what publishing
 * in Azeegle News asks (VOW), publishes a change the same way, and takes it
 * down again. Staff see who published it and when, take it down with a note
 * the writer reads, and put back what they took down. Through the REST API
 * and the firm's own actions, with the person's own session, so the
 * collection's rules decide, and its own words are shown when it refuses.
 * Wired up as a UI field in src/collections/Articles.ts.
 */

const NOTE_MAX = 1000

const whenFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const when = (value: string | null | undefined) => (value ? whenFormatter.format(new Date(value)) : '')

/** The message in a Payload error response: a field's own, else the error's, else ours. */
function messageOf(json: unknown, fallback: string): string {
  const errors = (json as { errors?: { message?: string; data?: { errors?: { message?: string }[] } }[] } | null)?.errors
  return errors?.[0]?.data?.errors?.[0]?.message ?? errors?.[0]?.message ?? fallback
}

const readJson = (response: Response): Promise<unknown> => response.json().catch(() => null)

type Latest =
  | { status: 'reading' }
  /** `entry`: its newest record, if it was ever published. `saved`: whether its last saved text is the published one, or a draft. */
  | { status: 'read'; entry: PressSubmission | null; saved: 'draft' | 'published' }
  | { status: 'failed'; message: string }

/** How the article stands: the last time it was published or taken down, and whether it was changed since. */
async function readLatest(api: string, articleId: number | string): Promise<Latest> {
  const query = new URLSearchParams({ 'where[article][equals]': String(articleId), sort: '-createdAt', depth: '1', limit: '1' })
  try {
    const [records, article] = await Promise.all([
      fetch(`${api}/press-submissions?${query}`, { credentials: 'include' }),
      fetch(`${api}/articles/${articleId}?draft=true&depth=0&select[_status]=true`, { credentials: 'include' }),
    ])
    const json = await readJson(records)
    if (!records.ok) throw new Error(messageOf(json, `How it stands couldn’t be read (${records.status}).`))
    const saved = article.ok ? ((await readJson(article)) as { _status?: string } | null)?._status : null
    return { status: 'read', entry: (json as { docs?: PressSubmission[] })?.docs?.[0] ?? null, saved: saved === 'published' ? 'published' : 'draft' }
  } catch (error) {
    return { status: 'failed', message: error instanceof Error ? error.message : 'How it stands couldn’t be read.' }
  }
}

export function PressDesk(_props: UIFieldClientProps) {
  const { id, lastUpdateTime } = useDocumentInfo()
  const { user } = useAuth<User>()
  const modified = useFormModified()
  const router = useRouter()
  const {
    config: {
      routes: { api },
    },
  } = useConfig()
  const prefix = useId()
  const staff = user?.role === 'editor' || user?.role === 'admin'

  const [latest, setLatest] = useState<Latest>({ status: 'reading' })
  const [text, setText] = useState('')
  const [vow, setVow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ at: 'vow' | 'note' | null; message: string } | null>(null)

  // Read again whenever the article is saved: a saved change is a draft again.
  useEffect(() => {
    if (id == null) return
    let cancelled = false
    readLatest(api, id).then((read) => {
      if (!cancelled) setLatest(read)
    })
    return () => {
      cancelled = true
    }
  }, [api, id, lastUpdateTime])

  /** One thing done, then the document is read again: what may be changed has changed with it. */
  const ask = async (work: () => Promise<string | null>, failed: string, done: string) => {
    if (busy || id == null) return
    setBusy(true)
    setError(null)
    try {
      const refused = await work()
      if (refused) throw new Error(refused)
      setText('')
      setVow(false)
      toast.success(done)
      setLatest(await readLatest(api, id))
      // The editor's own buttons and fields follow the article's standing.
      router.refresh()
    } catch (problem) {
      setError({ at: null, message: problem instanceof Error ? problem.message : `${failed}.` })
    } finally {
      setBusy(false)
    }
  }
  const rest = (url: string, init: RequestInit, failed: string) => async () => {
    const response = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...init })
    return response.ok ? null : messageOf(await readJson(response), `${failed} (${response.status}).`)
  }

  const entry = latest.status === 'read' ? latest.entry : null
  const state = entry?.state ?? null
  const up = state === 'passed'
  const changed = up && latest.status === 'read' && latest.saved === 'draft'
  const writer = entry && typeof entry.submittedBy === 'object' ? entry.submittedBy : null
  const firm = entry && typeof entry.firm === 'object' ? entry.firm?.name : null

  const publish = () => {
    if (!vow) {
      setError({ at: 'vow', message: 'Tick the box to confirm it. Nothing is published without it.' })
      document.getElementById(`${prefix}-vow`)?.focus()
      return
    }
    void ask(rest(`${api}/press-submissions`, { method: 'POST', body: JSON.stringify({ article: id, vow: true }) }, 'It couldn’t be published'), 'It couldn’t be published', changed ? 'The change is published.' : 'Published. It’s up now.')
  }
  const takeDownOwn = () =>
    ask(
      async () => {
        const sent = new FormData()
        sent.set('publication', String(entry?.id ?? ''))
        const said = await takeArticleDown(null, sent)
        return said?.ok ? null : (said?.message ?? 'It couldn’t be taken down.')
      },
      'It couldn’t be taken down',
      'It’s down, and a draft again.',
    )
  const takeDown = () => {
    if (!text.trim()) {
      setError({ at: 'note', message: 'Tell the writer why it’s taken down.' })
      document.getElementById(`${prefix}-text`)?.focus()
      return
    }
    void ask(rest(`${api}/press-submissions/${entry?.id}`, { method: 'PATCH', body: JSON.stringify({ state: 'returned', note: text.trim() }) }, 'It couldn’t be taken down'), 'It couldn’t be taken down', 'Taken down. The writer reads your note.')
  }
  const putBack = () => ask(rest(`${api}/articles/${id}`, { method: 'PATCH', body: JSON.stringify({ _status: 'published' }) }, 'It couldn’t be put back'), 'It couldn’t be put back', 'It’s up again.')

  const noteField = (
    <div className="press-desk__field">
      <label className="press-desk__label" htmlFor={`${prefix}-text`}>
        Why it’s taken down
      </label>
      <textarea
        aria-describedby={`${prefix}-hint`}
        aria-invalid={error?.at === 'note' ? true : undefined}
        aria-required
        className="press-desk__text"
        disabled={busy}
        id={`${prefix}-text`}
        maxLength={NOTE_MAX}
        onChange={(event) => {
          setText(event.target.value)
          if (error) setError(null)
        }}
        rows={3}
        value={text}
      />
      <p className="press-desk__hint" id={`${prefix}-hint`}>
        The writer reads this on their press page. Needed to take it down.
      </p>
    </div>
  )

  /** What publishing means, and the box that confirms it. */
  const confirm = (
    <div className={`press-desk__vow${error?.at === 'vow' ? ' press-desk__vow--missing' : ''}`}>
      <p className="press-desk__vow-lead">Nobody reads this first.</p>
      <p id={`${prefix}-vow-note`}>
        {changed ? 'The moment you publish, readers see the article as you last saved it' : 'The moment you publish, the article is up in Azeegle News as you last saved it'}
        {firm ? `, under ${firm}’s name` : ', under your firm’s name'}.
      </p>
      <label className="press-desk__vow-box" htmlFor={`${prefix}-vow`}>
        <input
          aria-describedby={`${error?.at === 'vow' ? `${prefix}-vow-error ` : ''}${prefix}-vow-note`}
          aria-invalid={error?.at === 'vow' ? true : undefined}
          checked={vow}
          disabled={busy}
          id={`${prefix}-vow`}
          name="vow"
          onChange={(event) => {
            setVow(event.target.checked)
            if (error) setError(null)
          }}
          required
          type="checkbox"
        />
        <span>{VOW}</span>
      </label>
      {error?.at === 'vow' ? (
        <p className="press-desk__vow-error" id={`${prefix}-vow-error`}>
          {error.message}
        </p>
      ) : null}
    </div>
  )

  const note = entry?.note ? (
    <div className="press-desk__note">
      <p className="press-desk__label">{staff ? 'The note that went with it' : 'Note from the Government'}</p>
      <p className="press-desk__words">{entry.note}</p>
    </div>
  ) : null
  const by = writer ? ` by ${writer.name ?? writer.username}` : ''

  let body: React.ReactNode
  if (id == null) {
    body = <p className="press-desk__hint">Save the article first; then it can be published.</p>
  } else if (latest.status === 'reading') {
    body = <p className="press-desk__hint">Reading how it stands…</p>
  } else if (latest.status === 'failed') {
    body = (
      <p className="press-desk__error" role="alert">
        {latest.message}
      </p>
    )
  } else if (staff) {
    body = up ? (
      <>
        <p className="press-desk__state press-desk__state--passed">Published {when(entry?.createdAt)}</p>
        <p className="press-desk__hint">
          Published{by}, who confirmed it says nothing negative about Azeegle directly. Nobody read it first.
          {changed ? ' The writer has saved changes since, which readers don’t see yet.' : ''}
        </p>
        <p className="press-desk__how">
          <strong>To take it down,</strong> say why. Its writer can’t put it back; you can.
        </p>
        {noteField}
        <Button buttonStyle="secondary" disabled={busy} margin={false} onClick={takeDown} size="small" type="button">
          {busy ? 'Taking it down…' : 'Take it down'}
        </Button>
      </>
    ) : state === 'returned' ? (
      <>
        <p className="press-desk__state press-desk__state--returned">Taken down by the Government {when(entry?.decidedAt ?? entry?.updatedAt)}</p>
        {note}
        <p className="press-desk__hint">Readers don’t see it, and its writer can’t put it back. Putting it back publishes it as it was last saved.</p>
        <Button buttonStyle="secondary" disabled={busy || modified} margin={false} onClick={() => void putBack()} size="small" type="button">
          {busy ? 'Putting it back…' : 'Put it back'}
        </Button>
      </>
    ) : state === 'withdrawn' ? (
      <>
        <p className="press-desk__state">Taken down by its writer {when(entry?.decidedAt ?? entry?.updatedAt)}</p>
        <p className="press-desk__hint">It’s a draft again. Only its writer publishes it again.</p>
      </>
    ) : (
      <>
        <p className="press-desk__state">Not published</p>
        <p className="press-desk__hint">A draft. The firm’s writer publishes it, and confirms what that asks. Staff publish nothing the firm hasn’t.</p>
      </>
    )
  } else if (state === 'returned') {
    body = (
      <>
        <p className="press-desk__state press-desk__state--returned">Taken down by the Government {when(entry?.decidedAt ?? entry?.updatedAt)}</p>
        {note ?? <p className="press-desk__hint">It was taken down without a note.</p>}
        <p className="press-desk__hint">Readers don’t see it, and only the Government can put it back. Ask one of Azania’s editors.</p>
      </>
    )
  } else {
    body = (
      <>
        {up ? (
          <>
            <p className={`press-desk__state ${changed ? 'press-desk__state--waiting' : 'press-desk__state--passed'}`}>
              {changed ? 'Published, with changes readers don’t see yet' : `Published ${when(entry?.createdAt)}`}
            </p>
            <p className="press-desk__hint">{changed ? 'Readers see it as you last published it. Publish the change to show it.' : 'Readers see it as it stands. To change it, edit and save, then publish the change here.'}</p>
          </>
        ) : (
          <>
            <p className="press-desk__state">{state === 'withdrawn' ? 'Taken down by you' : 'A draft'}</p>
            <p className="press-desk__hint">Only you can see it. Publish it here when it’s ready.</p>
          </>
        )}
        {up && !changed && !modified ? null : modified ? (
          <p className="press-desk__save" role="status">
            Save your changes first. What’s published is what was saved.
          </p>
        ) : (
          <>
            {confirm}
            <Button buttonStyle="primary" disabled={busy} margin={false} onClick={publish} size="small" type="button">
              {busy ? 'Publishing…' : changed ? 'Publish the change now' : 'Publish now'}
            </Button>
          </>
        )}
        {up ? (
          <Button buttonStyle="secondary" disabled={busy} margin={false} onClick={() => void takeDownOwn()} size="small" type="button">
            {busy ? 'Working…' : 'Take it down'}
          </Button>
        ) : null}
      </>
    )
  }

  return (
    <section aria-labelledby={`${prefix}-title`} className="press-desk">
      <h3 className="press-desk__title" id={`${prefix}-title`}>
        Press desk
      </h3>
      <p className="press-desk__lead">A licensed foreign firm publishes its articles itself. Nobody reads them first.</p>
      <div aria-live="polite" className="press-desk__body">
        {body}
      </div>
      {error && error.at !== 'vow' ? (
        <p className="press-desk__error" role="alert">
          {error.message}
        </p>
      ) : null}
    </section>
  )
}
