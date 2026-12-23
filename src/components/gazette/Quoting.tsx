import { formatDate, typeLabel } from '@/components/site/format'
import { shortForm, type EntryNumber } from '@/gazette/record'
import { enteredAt } from '@/gazette/register'
import type { Article } from '@/payload-types'

/**
 * How to quote an entry: its short form with what it is, and for a decree
 * the form for one paragraph, each with a button that copies it.
 */
export function Quoting({ entry, number, paragraphs }: { entry: Article; number: EntryNumber; paragraphs: number }) {
  const cite = `Azania Gazette ${shortForm(number)}`
  const kind = typeLabel(entry)
  const date = formatDate(enteredAt(entry))
  const whole = `${cite}, ${kind} of ${date}`
  // An example with a paragraph this decree has: the third, or its last.
  const one = `${cite}, para. ${Math.min(3, paragraphs)}`
  return (
    <section aria-labelledby="quote" className="gz-row gz-quote">
      <div className="gz-main">
        <div className="gz-text">
          <h2 className="gz-h3" id="quote">
            To quote it
          </h2>
          <dl>
            <div className="gz-cite">
              <dt>The {kind.toLowerCase()}</dt>
              <dd>
                {cite}, {kind} of <span className="gz-date">{date}</span>
              </dd>
              <dd className="gz-cite-copy">
                <button aria-label={`Copy “${whole}”`} className="gz-button" data-copy={whole} type="button">
                  Copy
                </button>
              </dd>
            </div>
            {paragraphs ? (
              <div className="gz-cite">
                <dt>One paragraph</dt>
                <dd>{one}</dd>
                <dd className="gz-cite-copy">
                  <button aria-label={`Copy “${one}”`} className="gz-button" data-copy={one} type="button">
                    Copy
                  </button>
                </dd>
              </div>
            ) : null}
          </dl>
          {paragraphs ? <p className="gz-fine">The number beside a paragraph is a link to it.</p> : null}
        </div>
      </div>
    </section>
  )
}
