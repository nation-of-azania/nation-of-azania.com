import { formatDate } from '@/components/site/format'

import type { DraftNoteProps } from '../types'

/** What the reader of a draft link is told, before the draft: that it may still change, and until when the link works. */
export function DraftNote({ expiresAt, published }: DraftNoteProps) {
  return (
    <aside aria-label="About this draft" className="gz-paper gz-dark gz-row gz-note gz-draft-note">
      <p className="gz-note-label">Shared draft</p>
      <div className="gz-main">
        <div className="gz-text">
          <p>
            <strong>{published ? 'The latest draft of a published entry.' : 'An unpublished draft.'}</strong> It was shared
            with you privately and may still change: this link always shows the newest draft, and works until{' '}
            <time className="gz-date" dateTime={expiresAt}>
              {formatDate(expiresAt)}
            </time>
            . Please don’t pass it on.
          </p>
        </div>
      </div>
    </aside>
  )
}
