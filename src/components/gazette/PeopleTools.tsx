'use client'

import { useRef, useState } from 'react'

import { people } from '@/gazette/words'
import { matchesPlayer } from '@/lists/names'
import { outlawCommand } from '@/maps/outlaw'

/** The search shows from this many people. */
const SEARCH_FROM = 10

/**
 * Finding someone on a sanction list, and copying it for the towns that
 * enforce it: the outlaw commands, a line each, or the names alone, of
 * everyone or of those found. The rows are the server's (./People.tsx) and
 * are hidden or shown where they stand; the names are read off them, so the
 * page carries them once. `data-copy` does the copying (./Copies.tsx).
 */
export function PeopleTools({ of, count }: { /** The id of the roll. */ of: string; count: number }) {
  const [found, setFound] = useState(count)
  const [asked, setAsked] = useState('')
  const commands = useRef<HTMLButtonElement>(null)
  const names = useRef<HTMLButtonElement>(null)

  const rows = () => [...(document.getElementById(of)?.querySelectorAll<HTMLElement>('[data-name]') ?? [])]

  const search = (query: string) => {
    let shown = 0
    for (const row of rows()) {
      row.hidden = !matchesPlayer(row.dataset.name ?? '', query)
      if (!row.hidden) shown += 1
    }
    setAsked(query.trim())
    setFound(shown)
  }

  /** Written when the button is pressed, before the click reaches the document's listener. */
  const fill = (button: HTMLButtonElement | null, line: (name: string) => string) => {
    if (button)
      button.dataset.copy = rows()
        .filter((row) => !row.hidden)
        .map((row) => line(row.dataset.name ?? ''))
        .join('\n')
  }

  return (
    <div className="gz-act">
      {count >= SEARCH_FROM ? (
        <div className="gz-find">
          <label htmlFor={`${of}-find`}>Find a name</label>
          <div>
            <input
              aria-controls={of}
              autoComplete="off"
              className="gz-field"
              id={`${of}-find`}
              onChange={(event) => search(event.target.value)}
              spellCheck={false}
              type="search"
            />
          </div>
        </div>
      ) : null}
      <div className="gz-buttons">
        <button
          className="gz-button"
          data-copy=""
          disabled={found === 0}
          onClickCapture={() => fill(commands.current, outlawCommand)}
          ref={commands}
          type="button"
        >
          Copy the outlaw commands
        </button>
        <button
          className="gz-button"
          data-copy=""
          disabled={found === 0}
          onClickCapture={() => fill(names.current, (name) => name)}
          ref={names}
          type="button"
        >
          Copy the names
        </button>
      </div>
      <p aria-live="polite" className="gz-found">
        {!asked ? null : found === 0 ? `Nobody on the list is called “${asked}”.` : `${people(found)} found.`}
      </p>
    </div>
  )
}
