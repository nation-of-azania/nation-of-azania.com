'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'

import { AWNINGS, DESK_PATH, SIGNS, type Awning, type Sign } from '@/business/rules'
import { BookCover } from '@/components/pass/BookCover'
import { PlaceIcon } from '@/maps/icons'
import { PLACE_CATEGORIES } from '@/maps/registry'
import { BLURB_MAX, BOOK_LEAST, BOOK_MOST, readBook, TITLE_MAX, type BookWords } from '@/pass/books'
import type { PassPlace } from '@/pass/pass'

import { AWNING_COLOUR } from '../look'
import { SignMark } from '../Shopfront'
import { INPUT, LABEL, PILL, PILL_SOFT, QUIET } from '../ui'
import { act } from './act'

/**
 * Putting a stamp book together for a company, or changing one: its title
 * and blurb, its cover (the company's awning and sign to begin with), its
 * places in order, and where it's picked up. Beside the form, the cover as
 * it will be, drawn as one types; on a phone it stays at the top of the
 * window.
 *
 * The places are found by typing a name or a town: the map's places come
 * with the page, so searching asks the server nothing. Their order is
 * changed by dragging a row's handle, with the arrow keys on it, or with
 * the buttons beside it, and every move is said aloud.
 *
 * What's wrong is said at its own field, as the company's form does it
 * (./CompanyForm.tsx): the same rules run here first (readBook), and what
 * only the server knows comes back with its `field`.
 */

type Field = keyof BookWords
const FIELDS: readonly Field[] = ['name', 'blurb', 'awning', 'sign', 'places', 'start']
const SHOWN = 8

type Props = {
  company: { id: number; name: string; slug: string; awning: Awning; sign: Sign }
  /** The book being changed; none when making one. */
  book?: { id: number; name: string; blurb: string | null; awning: Awning; sign: Sign; start: number | null; places: number[]; /** How many have it in their pass. */ held: number }
  /** Every place on the map that has a stamp. */
  places: PassPlace[]
  /** The company's own among them, by id: a book may be picked up there without it being a stop. */
  own: number[]
}

const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
const whereOf = (place: PassPlace) => `${PLACE_CATEGORIES[place.category]?.label ?? 'Place'} · ${place.townName ?? 'between towns'}`

export function BookForm({ company, book, places, own }: Props) {
  const router = useRouter()
  const byId = useMemo(() => new Map(places.map((place) => [place.id, place])), [places])
  const [name, setName] = useState(book?.name ?? '')
  const [blurb, setBlurb] = useState(book?.blurb ?? '')
  const [awning, setAwning] = useState<Awning>(book?.awning ?? company.awning)
  const [sign, setSign] = useState<Sign>(book?.sign ?? company.sign)
  // A place that has left the map since is left out: the server would refuse it.
  const [stops, setStops] = useState<number[]>(() => (book?.places ?? []).filter((id) => byId.has(id)))
  const [picked, setPicked] = useState<number | null>(book?.start ?? null)
  const [query, setQuery] = useState('')
  const [fault, setFault] = useState<{ field: Field | null; message: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const [dragging, setDragging] = useState<number | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const list = useRef<HTMLOListElement>(null)
  /** What to put the focus back on once a row has moved: the row's node is moved in the page, and may drop it. */
  const refocus = useRef<string | null>(null)
  const order = useRef(stops)
  useEffect(() => {
    order.current = stops
    const wanted = refocus.current
    refocus.current = null
    if (!wanted) return
    const [id, part] = wanted.split(':')
    const row = list.current?.querySelector(`[data-stop="${id}"]`)
    const target = row?.querySelector<HTMLButtonElement>(`[data-part="${part}"]:not(:disabled)`) ?? row?.querySelector<HTMLButtonElement>('[data-part="grip"]')
    target?.focus()
  }, [stops])

  // Where it can be picked up: a finished stop, or a finished place of the company's own.
  const finished = (id: number) => byId.get(id)?.underConstruction === false
  const ownToo = own.filter((id) => byId.has(id) && !stops.includes(id))
  const start = picked !== null && finished(picked) && (stops.includes(picked) || own.includes(picked)) ? picked : (stops.find(finished) ?? null)
  const ready = stops.filter(finished).length

  const matches = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean)
    if (!words.length) return null
    return places.filter((place) => {
      const text = fold(`${place.name} ${place.townName ?? 'between towns'} ${PLACE_CATEGORIES[place.category]?.label ?? ''}`)
      return words.every((word) => text.includes(word))
    })
  }, [places, query])
  // Before anything is typed: the company's own places, the likeliest stops.
  const offered = matches ?? own.flatMap((id) => byId.get(id) ?? [])
  const full = stops.length >= BOOK_MOST

  const describe = (field: Field, hint?: string) => {
    const ids = [fault?.field === field ? `b-${field}-e` : null, hint].filter(Boolean).join(' ')
    return { 'aria-invalid': fault?.field === field || undefined, 'aria-describedby': ids || undefined }
  }
  const wrong = (field: Field) =>
    fault?.field === field ? (
      <p className="mt-1.5 text-[15px] font-semibold text-[#a3321c]" id={`b-${field}-e`} role="alert">
        {fault.message}
      </p>
    ) : null
  const fail = (field: string | undefined, message: string) => {
    const known = FIELDS.find((key) => key === field) ?? null
    setFault({ field: known, message })
    requestAnimationFrame(() => (known ? form.current?.querySelector<HTMLElement>(`[data-field="${known}"]`) : document.getElementById('b-e'))?.focus())
  }
  const clear = (field: Field) => setFault((now) => (now?.field === field ? null : now))

  const add = (place: PassPlace) => {
    if (stops.includes(place.id) || full) return
    setStops([...stops, place.id])
    setSaid(`${place.name} added, stop ${stops.length + 1}.`)
    clear('places')
  }
  const remove = (id: number) => {
    const at = stops.indexOf(id)
    const next = stops.filter((stop) => stop !== id)
    setStops(next)
    setSaid(`${byId.get(id)?.name ?? 'The place'} taken out. ${next.length ? `${next.length} left.` : 'The book is empty.'}`)
    // The focus goes to the row that took its spot, or back to the search.
    const neighbour = next[Math.min(at, next.length - 1)]
    if (neighbour === undefined) form.current?.querySelector<HTMLElement>('[data-field="places"]')?.focus()
    else refocus.current = `${neighbour}:out`
  }
  const move = (id: number, to: number, part?: string) => {
    const now = order.current
    const from = now.indexOf(id)
    const target = Math.max(0, Math.min(now.length - 1, to))
    if (from < 0 || from === target) return
    const next = now.filter((stop) => stop !== id)
    next.splice(target, 0, id)
    order.current = next
    if (part) refocus.current = `${id}:${part}`
    setStops(next)
    setSaid(`${byId.get(id)?.name ?? 'The place'}: now stop ${target + 1} of ${next.length}.`)
  }

  /** Dragging by the handle, with a mouse, a pen or a finger: the row goes where the pointer is, as it moves. */
  const grab = (event: ReactPointerEvent<HTMLButtonElement>, id: number) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.focus()
    setDragging(id)
    const follow = (moved: PointerEvent) => {
      const rows = [...(list.current?.children ?? [])] as HTMLElement[]
      const from = order.current.indexOf(id)
      let to = from
      rows.forEach((row, index) => {
        const box = row.getBoundingClientRect()
        const middle = box.top + box.height / 2
        if (index < from && moved.clientY < middle) to = Math.min(to, index)
        if (index > from && moved.clientY > middle) to = Math.max(to, index)
      })
      move(id, to, 'grip')
    }
    const drop = () => {
      setDragging(null)
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', drop)
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', drop)
  }
  const nudge = (event: ReactKeyboardEvent, id: number) => {
    const at = stops.indexOf(id)
    const to = event.key === 'ArrowUp' ? at - 1 : event.key === 'ArrowDown' ? at + 1 : event.key === 'Home' ? 0 : event.key === 'End' ? stops.length - 1 : null
    if (to === null) return
    event.preventDefault()
    move(id, to, 'grip')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const sent = { name, blurb, awning, sign, places: stops, start }
    const read = readBook(sent)
    if ('field' in read) return fail(read.field, read.field === 'start' ? 'It’s picked up at a finished place. Add one to the book first.' : read.message)
    setFault(null)
    setBusy(true)
    const outcome = await act(book ? 'change-book' : 'make-book', book ? { book: book.id, ...sent } : { id: company.id, ...sent })
    if ('refused' in outcome) {
      setBusy(false)
      return fail(outcome.refused.field, outcome.refused.message)
    }
    router.push(`${DESK_PATH}?said=${book ? 'book-changed' : 'book-made'}#books-${company.id}`)
    router.refresh()
  }

  const shown = name.trim() || 'Your book’s title'
  const cover = { key: `book-${book?.id ?? 0}`, kind: 'company' as const, name: shown, company, cover: { awning, sign } }
  const startName = start === null ? null : (byId.get(start)?.name ?? null)
  const summary = `${stops.length === 1 ? 'One place' : `${stops.length} places`}${startName ? `, picked up at ${startName}` : ''}`

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-x-12 px-4 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:pt-10">
      {/* The book, as it will be. On a phone: a strip that stays in view. Wide: the whole cover, beside the form. */}
      <div className="sticky top-0 z-10 -mx-4 border-b-2 border-azeegle-sky bg-white/95 px-4 py-2.5 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:hidden" data-preview="strip">
        <div className="flex items-center gap-3.5">
          <BookCover book={cover} className="w-[4.25rem] shrink-0" hidden />
          <div aria-hidden="true" className="min-w-0">
            <p className={`text-[13px] font-semibold ${QUIET}`}>The book, as it’ll be</p>
            <p className={`truncate font-azeegle text-xl font-medium leading-tight ${name.trim() ? '' : 'text-[#6b7f8e]'}`}>{shown}</p>
            <p className="truncate text-[15px]">{summary}</p>
          </div>
        </div>
      </div>
      <aside aria-label="How the book will look" className="order-last hidden lg:block">
        <div className="sticky top-6">
          <p className={`mb-3 font-azeegle text-lg font-medium ${QUIET}`}>How the book will look</p>
          <div className="rounded-[1.1rem] bg-azeegle-haze px-9 pb-5 pt-7">
            <BookCover book={cover} className="w-full" hidden />
          </div>
          <p className="mt-3 font-azeegle text-xl font-medium leading-snug [overflow-wrap:anywhere]">{shown}</p>
          <p className={`mt-0.5 text-[15px] leading-relaxed [overflow-wrap:anywhere] ${QUIET}`}>{summary}.</p>
          <p className={`mt-3 text-[15px] leading-relaxed ${QUIET}`}>The awning and the sign start out as {company.name}’s own. Change them if the tour deserves its own.</p>
        </div>
      </aside>

      <form className="min-w-0 pt-7 lg:pt-0" noValidate onSubmit={submit} ref={form}>
        {fault && !fault.field ? (
          <p className="mb-6 rounded-xl border-2 border-dashed border-[#e3a99c] bg-[#fff8f6] px-4 py-3 font-semibold text-[#a3321c] focus:outline-none" id="b-e" role="alert" tabIndex={-1}>
            {fault.message}
          </p>
        ) : null}
        <p aria-live="polite" className="sr-only" role="status">
          {said}
        </p>

        <div className="grid gap-8">
          <div>
            <label className={LABEL} htmlFor="b-name">
              What is the book called?
            </label>
            <input
              autoComplete="off"
              className={`${INPUT} mt-2 text-lg`}
              data-field="name"
              id="b-name"
              maxLength={TITLE_MAX}
              onChange={(event) => {
                setName(event.target.value)
                clear('name')
              }}
              placeholder="The Long Way Round"
              value={name}
              {...describe('name')}
            />
            {wrong('name')}
          </div>

          <div>
            <label className={LABEL} htmlFor="b-blurb">
              A word about it <span className={`font-body text-[15px] font-normal ${QUIET}`}>(if you like)</span>
            </label>
            <textarea
              className={`${INPUT} mt-2 min-h-24 leading-relaxed`}
              data-field="blurb"
              id="b-blurb"
              maxLength={BLURB_MAX}
              onChange={(event) => {
                setBlurb(event.target.value)
                clear('blurb')
              }}
              placeholder="Why these places, and what to bring."
              value={blurb}
              {...describe('blurb', 'b-blurb-n')}
            />
            {wrong('blurb')}
            <p className={`mt-1 text-right text-[15px] tabular-nums ${QUIET}`} id="b-blurb-n">
              {blurb.length} of {BLURB_MAX}
            </p>
          </div>

          <fieldset>
            <legend className={LABEL}>Its cover</legend>
            <div className="mt-2.5 flex flex-wrap gap-2.5" data-field="awning" tabIndex={-1}>
              {(Object.keys(AWNINGS) as Awning[]).map((key) => (
                <label
                  className="relative flex h-14 w-14 cursor-pointer overflow-hidden rounded-2xl border-2 border-azeegle-ink/25 has-checked:border-azeegle-ink has-checked:ring-4 has-checked:ring-azeegle-lamp has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-azeegle-ink"
                  key={key}
                  title={AWNINGS[key]}
                >
                  <input checked={awning === key} className="sr-only" name="awning" onChange={() => setAwning(key)} type="radio" value={key} />
                  <span className="sr-only">{AWNINGS[key]}</span>
                  <span aria-hidden="true" className="block h-full w-full" style={{ background: `repeating-linear-gradient(90deg, ${AWNING_COLOUR[key].stripe} 0 12.5px, #fff 12.5px 25px)` }} />
                </label>
              ))}
            </div>
            <p aria-hidden="true" className={`mt-2 text-[15px] ${QUIET}`}>
              {AWNINGS[awning]}
              {awning === company.awning ? `, as on ${company.name}’s shop` : ''}
            </p>
            {wrong('awning')}
            <div aria-label="On the cover" className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-2" data-field="sign" role="group" tabIndex={-1}>
              {(Object.keys(SIGNS) as Sign[]).map((key) => (
                <label
                  className="flex aspect-square cursor-pointer items-center justify-center rounded-2xl border-2 border-azeegle-sky bg-white text-azeegle-ink transition-colors hover:border-azeegle-shoal has-checked:border-azeegle-ink has-checked:bg-azeegle-glow has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-azeegle-ink"
                  key={key}
                  title={SIGNS[key]}
                >
                  <input checked={sign === key} className="sr-only" name="sign" onChange={() => setSign(key)} type="radio" value={key} />
                  <span className="sr-only">{SIGNS[key]}</span>
                  <SignMark className="h-8 w-8" sign={key} />
                </label>
              ))}
            </div>
            <p aria-hidden="true" className={`mt-2 text-[15px] ${QUIET}`}>
              {SIGNS[sign]}
            </p>
            {wrong('sign')}
          </fieldset>

          <section aria-labelledby="b-places-h">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className={LABEL} id="b-places-h">
                Its places, in order
              </h2>
              <p className={`text-[15px] tabular-nums ${stops.length < BOOK_LEAST ? QUIET : 'font-semibold'}`} id="b-places-n">
                {stops.length} of {BOOK_MOST} at most{stops.length < BOOK_LEAST ? `, ${BOOK_LEAST} at least` : ''}
              </p>
            </div>

            {stops.length ? (
              <ol className="mt-3 grid gap-2" ref={list}>
                {stops.map((id, index) => {
                  const place = byId.get(id)
                  if (!place) return null
                  return (
                    <li
                      className={`flex items-center gap-1 rounded-xl border-2 bg-white py-1 pl-1 pr-1.5 ${dragging === id ? 'relative z-[1] border-azeegle-ink shadow-[0_10px_24px_-10px_rgb(11_42_64/0.6)]' : 'border-azeegle-sky'}`}
                      data-stop={id}
                      key={id}
                    >
                      <button
                        aria-label={`Move ${place.name}, stop ${index + 1} of ${stops.length}. Drag, or use the arrow keys.`}
                        className={`flex h-11 w-11 shrink-0 touch-none items-center justify-center rounded-lg text-[#6b7f8e] hover:bg-azeegle-haze hover:text-azeegle-ink ${dragging === id ? 'cursor-grabbing' : 'cursor-grab'}`}
                        data-part="grip"
                        onKeyDown={(event) => nudge(event, id)}
                        onPointerDown={(event) => grab(event, id)}
                        type="button"
                      >
                        <svg aria-hidden="true" className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M7 4.5a1.5 1.5 0 1 1 0-.01ZM7 10a1.5 1.5 0 1 1 0-.01ZM7 15.5a1.5 1.5 0 1 1 0-.01ZM16 4.5a1.5 1.5 0 1 1 0-.01ZM16 10a1.5 1.5 0 1 1 0-.01ZM16 15.5a1.5 1.5 0 1 1 0-.01Z" transform="translate(-1.5 0)" />
                        </svg>
                      </button>
                      <span aria-hidden="true" className="w-6 shrink-0 text-center font-azeegle text-lg font-medium tabular-nums">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1 py-1">
                        <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{place.name}</span>
                        <span className={`block text-[14px] leading-snug [overflow-wrap:anywhere] ${QUIET}`}>
                          {whereOf(place)}
                          {place.underConstruction ? ' · still being built' : ''}
                          {start === id ? ' · ' : ''}
                          {start === id ? <strong className="font-semibold text-azeegle-ink">picked up here</strong> : null}
                        </span>
                      </span>
                      {(
                        [
                          ['up', index - 1, 'M5 12l5-5 5 5', `Move ${place.name} up`],
                          ['down', index + 1, 'M5 8l5 5 5-5', `Move ${place.name} down`],
                        ] as const
                      ).map(([part, to, d, label]) => (
                        <button
                          aria-label={label}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-azeegle-sea hover:bg-azeegle-haze disabled:cursor-not-allowed disabled:text-[#b7c7d2]"
                          data-part={part}
                          disabled={to < 0 || to >= stops.length}
                          key={part}
                          onClick={() => move(id, to, part)}
                          type="button"
                        >
                          <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} viewBox="0 0 20 20">
                            <path d={d} />
                          </svg>
                        </button>
                      ))}
                      <button
                        aria-label={`Take ${place.name} out of the book`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#a3321c] hover:bg-[#fff0ec]"
                        data-part="out"
                        onClick={() => remove(id)}
                        type="button"
                      >
                        <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth={2.4} viewBox="0 0 20 20">
                          <path d="M5 5l10 10M15 5L5 15" />
                        </svg>
                      </button>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <p className={`mt-3 rounded-xl border-2 border-dashed border-[#c5d6e0] px-4 py-5 leading-relaxed ${QUIET}`}>
                No places yet. Find the first one below. The order you add them in is the order of the book, and you can change it afterwards.
              </p>
            )}
            {stops.length > 1 ? <p className={`mt-2 text-[15px] leading-relaxed ${QUIET}`}>Drag a row by its handle, or use the arrows. Nobody has to visit them in this order; it’s how the book reads.</p> : null}
            {stops.length >= BOOK_LEAST && ready < BOOK_LEAST ? (
              <p className="mt-2 rounded-xl bg-azeegle-glow px-3.5 py-2.5 text-[15px] leading-relaxed">It’s given out once {BOOK_LEAST} of its places are finished. Those still being built count when they’re done.</p>
            ) : null}

            <div className="mt-5 rounded-[1.1rem] bg-azeegle-haze p-3.5 sm:p-4">
              <label className="block font-semibold" htmlFor="b-find">
                Find a place to add
              </label>
              <input
                autoComplete="off"
                className={`${INPUT} mt-1.5`}
                data-field="places"
                enterKeyHint="search"
                id="b-find"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  // Enter adds the first that isn't in yet, and never sends the whole form.
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  const first = matches?.find((place) => !stops.includes(place.id))
                  if (first) add(first)
                }}
                placeholder="A name, a town, or a kind: “bakery oasis”"
                type="search"
                value={query}
                {...describe('places', 'b-places-n')}
              />
              {wrong('places')}
              {full ? (
                <p className="mt-2.5 text-[15px] font-semibold">That’s {BOOK_MOST}, and a book holds no more. Take one out to add another.</p>
              ) : offered.length ? (
                <>
                  {matches ? null : <p className={`mt-2.5 text-[15px] ${QUIET}`}>{company.name}’s own places, to begin with:</p>}
                  <ul aria-label={matches ? 'Places found' : `${company.name}’s own places`} className="mt-2 grid gap-1.5">
                    {offered.slice(0, SHOWN).map((place) => {
                      const within = stops.includes(place.id)
                      return (
                        <li key={place.id}>
                          <button
                            aria-disabled={within || undefined}
                            className={`flex min-h-12 w-full items-center gap-3 rounded-xl border-2 px-3 py-1.5 text-left ${within ? 'cursor-default border-transparent bg-white/50' : 'border-white bg-white hover:border-azeegle-shoal'}`}
                            onClick={() => add(place)}
                            type="button"
                          >
                            <PlaceIcon category={place.category} className={`h-6 w-6 shrink-0 ${within ? 'text-[#6b7f8e]' : 'text-azeegle-sea'}`} />
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{place.name}</span>
                              <span className={`block text-[14px] leading-snug [overflow-wrap:anywhere] ${QUIET}`}>
                                {whereOf(place)}
                                {place.underConstruction ? ' · still being built' : ''}
                              </span>
                            </span>
                            <span className={`shrink-0 text-[15px] font-semibold ${within ? QUIET : 'text-azeegle-sea'}`}>{within ? 'In the book' : 'Add'}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  {offered.length > SHOWN ? <p className={`mt-2 text-[15px] ${QUIET}`}>And {offered.length - SHOWN} more. Keep typing to narrow it down.</p> : null}
                </>
              ) : (
                <p className={`mt-2.5 text-[15px] leading-relaxed ${QUIET}`}>
                  {matches ? 'Nothing on the map goes by that. Try part of its name, or its town.' : 'Any place on Azeegle Maps that has a stamp will do, whoever’s it is. People’s homes have none.'}
                </p>
              )}
              <p aria-live="polite" className="sr-only" role="status">
                {matches ? (matches.length ? `${matches.length} found.` : 'Nothing found.') : ''}
              </p>
            </div>
          </section>

          <div>
            <label className={LABEL} htmlFor="b-start">
              Where is it picked up?
            </label>
            <select
              className={`${INPUT} mt-2`}
              data-field="start"
              disabled={start === null}
              id="b-start"
              onChange={(event) => {
                setPicked(Number(event.target.value))
                clear('start')
              }}
              value={start ?? ''}
              {...describe('start', 'b-start-h')}
            >
              {start === null ? <option value="">Add a finished place first</option> : null}
              <optgroup label="At one of its stops">
                {stops.filter(finished).map((id) => (
                  <option key={id} value={id}>
                    {byId.get(id)?.name}
                  </option>
                ))}
              </optgroup>
              {ownToo.some(finished) ? (
                <optgroup label={`At a place of ${company.name}’s own`}>
                  {ownToo.filter(finished).map((id) => (
                    <option key={id} value={id}>
                      {byId.get(id)?.name}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
            {wrong('start')}
            <p className={`mt-1.5 text-[15px] leading-relaxed ${QUIET}`} id="b-start-h">
              Whoever stands there and presses “I’m here” is handed the book with their stamp. One of its stops, or a place of the company’s own, such as the shop. It has to be finished.
            </p>
          </div>
        </div>

        <div className="mt-9 max-w-xl rounded-xl border-2 border-azeegle-lamp bg-azeegle-glow px-4 py-3.5 leading-relaxed" id="b-terms">
          {book ? (
            <>
              <p className="font-semibold">{book.held ? `${book.held === 1 ? 'One pass has' : `${book.held} passes have`} this book.` : 'What you save shows at once.'}</p>
              <p className="mt-1 text-[15px]">
                {book.held ? 'They keep it, with every stamp in it. A place you add is one more to visit for those who haven’t filled it yet. A book that’s sealed stays sealed, whatever you change.' : 'Nobody has picked it up yet, so nobody is halfway through it.'}
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold">It’s given out the moment you press the button.</p>
              <p className="mt-1 text-[15px]">
                Nobody reads it first. You can change it later, and you can withdraw it: then nobody new picks it up, and whoever has it keeps it and can still finish it. Once it’s in someone’s pass it can’t be thrown away,
                only withdrawn.
              </p>
            </>
          )}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button aria-describedby="b-terms" className={PILL} disabled={busy} type="submit">
            {book ? 'Save the book' : 'Give it out'}
          </button>
          <Link className={PILL_SOFT} href={`${DESK_PATH}#books-${company.id}`} prefetch={false}>
            Cancel
          </Link>
          {book ? null : <span className={`text-[15px] ${QUIET}`}>Costs nothing. Azeegle prints them at a loss.</span>}
        </div>
      </form>
    </div>
  )
}
