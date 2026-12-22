'use client'

import { useEffect, useId, useRef, useState, useTransition } from 'react'

type Props = {
  error: Error & { digest?: string }
  /** Next's `unstable_retry`: asks the server for the page again and puts it in the error's place. */
  retry: () => void
  /** The button's dress, in the page's own design. */
  className: string
  /** The dress of the line said when a try came to nothing. */
  noteClassName: string
}

/** Whether a try is under way. One that fails draws the error page afresh, with nothing of the last one's state: this tells the new one. */
let asked = false

/**
 * "Try again", on the site's error pages (each error.tsx). It asks once a
 * press and never by itself, and takes no second press while the answer is
 * on its way: every try is the server's compute, which the free plan
 * meters. When a try fails too, the page would look just as it did, so it
 * says so, with the error's reference in the server's log for whoever wants
 * to report it, and keeps the keyboard's place on the button (a screen
 * reader reads the line with it). An error without a reference happened in
 * the browser, where a script broke or never arrived, which asking the
 * server doesn't mend: then the whole page is loaded again.
 */
export function TryAgain({ error, retry, className, noteClassName }: Props) {
  const [trying, startTrying] = useTransition()
  const [failed] = useState(() => asked)
  const button = useRef<HTMLButtonElement>(null)
  const note = useId()

  useEffect(() => {
    if (failed) button.current?.focus()
    return () => {
      asked = false
    }
  }, [failed])

  const again = () => {
    if (trying) return
    if (!error.digest) return window.location.reload()
    asked = true
    startTrying(retry)
  }

  return (
    <>
      <button
        aria-describedby={failed ? note : undefined}
        aria-disabled={trying}
        className={className}
        onClick={again}
        ref={button}
        type="button"
      >
        {trying ? 'Trying…' : 'Try again'}
      </button>
      {failed ? (
        <p className={noteClassName} id={note}>
          Still no answer. Give it a minute before the next try.
          {error.digest ? ` If it goes on, tell an administrator, with this reference: ${error.digest}.` : null}
        </p>
      ) : null}
    </>
  )
}
