'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

import { AWNINGS, DESK_PATH, SIGNS, type Awning, type Sign } from '@/business/rules'
import { BookCover } from '@/components/pass/BookCover'
import { Stamp } from '@/components/pass/Stamp'
import { PlaceIcon } from '@/maps/icons'
import { PLACE_CATEGORIES } from '@/maps/registry'
import { BLURB_MAX, BOOK_LEAST, BOOK_MOST, OWN_MOST, readBook, TITLE_MAX, type BookState, type BookWords } from '@/pass/books'
import { PAPER } from '@/pass/look'
import type { PassPlace } from '@/pass/pass'

import { AWNING_COLOUR } from '../look'
import { SignMark } from '../Shopfront'
import { INPUT, PILL, PILL_SOFT, QUIET } from '../ui'
import { act } from './act'

/**
 * Making a stamp book, or changing one: one of Azeegle Pass's own (no
 * company; admins) or a company's tour. Four things to do, in the order a
 * book is made: name it, bind it (its cloth and the sign on it), fill its
 * pages with places, and say where it's handed over. Beside them the book
 * as it will be, drawn as one works: its cover, and its pages with a space
 * for each place. On a phone the cover stays at the top of the window.
 *
 * At the end a new book, or a draft, is kept as a draft or given out, and
 * the form says what each does before anything is pressed; a draft is the
 * choice already made, so nothing goes out by accident. A book that's out
 * or withdrawn is simply saved.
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
/** The spaces drawn on the pages beside the form; the rest are counted. */
const LEAF = 12

type Props = {
  /** Whose tour it is; null for one of Azeegle Pass's own. */
  company: { id: number; name: string; slug: string; awning: Awning; sign: Sign } | null
  /** The book being changed; none when making one. */
  book?: { id: number; name: string; blurb: string | null; awning: Awning; sign: Sign; start: number | null; places: number[]; state: BookState; /** How many have it in their pass. */ held: number }
  /** Every place on the map that has a stamp. */
  places: PassPlace[]
  /** The company's own among them, by id: a tour may be picked up there without it being a stop. */
  own: number[]
}

const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
const whereOf = (place: PassPlace) => `${PLACE_CATEGORIES[place.category]?.label ?? 'Place'} · ${place.townName ?? 'between towns'}`
const LEGEND = 'font-azeegle text-[1.4rem] font-medium leading-tight text-azeegle-ink'
const FIELD_LABEL = 'block font-semibold text-azeegle-ink'

/** The places that go by what was typed: every word of it in the name, the town or the kind. */
function useFound(places: PassPlace[], query: string): PassPlace[] | null {
  return useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean)
    if (!words.length) return null
    return places.filter((place) => {
      const text = fold(`${place.name} ${place.townName ?? 'between towns'} ${PLACE_CATEGORIES[place.category]?.label ?? ''}`)
      return words.every((word) => text.includes(word))
    })
  }, [places, query])
}

/** One place found, as a press: what it does stands at its right, or why it does nothing. */
function Found({ place, does, done, onPick }: { place: PassPlace; does: string; /** Why it can't be pressed, if it can't. */ done?: string; onPick: () => void }) {
  return (
    <li>
      <button
        aria-disabled={done ? true : undefined}
        className={`flex min-h-12 w-full items-center gap-3 rounded-xl border-2 px-3 py-1.5 text-left ${done ? 'cursor-default border-transparent bg-white/50' : 'border-white bg-white hover:border-azeegle-shoal'}`}
        onClick={done ? undefined : onPick}
        type="button"
      >
        <PlaceIcon category={place.category} className={`h-6 w-6 shrink-0 ${done ? 'text-[#6b7f8e]' : 'text-azeegle-sea'}`} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{place.name}</span>
          <span className={`block text-[14px] leading-snug [overflow-wrap:anywhere] ${QUIET}`}>
            {whereOf(place)}
            {place.underConstruction ? ' · still being built' : ''}
          </span>
        </span>
        <span className={`shrink-0 text-[15px] font-semibold ${done ? QUIET : 'text-azeegle-sea'}`}>{done ?? does}</span>
      </button>
    </li>
  )
}

/** One of the things to do, with its number as a book's chapter has one. */
function Step({ n, title, id, children }: { n: number; title: string; id: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid grid-cols-1 gap-y-4 sm:grid-cols-[2.75rem_minmax(0,1fr)] sm:gap-x-4">
      <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-azeegle-glow font-azeegle text-xl font-semibold max-sm:hidden">
        {n}
      </span>
      <div className="min-w-0">
        <h2 className={`${LEGEND} sm:pt-1.5`} id={id}>
          <span className="sm:hidden">{n}. </span>
          {title}
        </h2>
        <div className="mt-4 grid gap-6">{children}</div>
      </div>
    </section>
  )
}

export function BookForm({ company, book, places, own }: Props) {
  const router = useRouter()
  const byId = useMemo(() => new Map(places.map((place) => [place.id, place])), [places])
  const most = company ? BOOK_MOST : OWN_MOST
  const [name, setName] = useState(book?.name ?? '')
  const [blurb, setBlurb] = useState(book?.blurb ?? '')
  const [awning, setAwning] = useState<Awning>(book?.awning ?? company?.awning ?? 'deep')
  const [sign, setSign] = useState<Sign>(book?.sign ?? company?.sign ?? 'sun')
  // A place that has left the map since is left out: the server would refuse it.
  const [stops, setStops] = useState<number[]>(() => (book?.places ?? []).filter((id) => byId.has(id)))
  const [picked, setPicked] = useState<number | null>(book?.start ?? null)
  const [query, setQuery] = useState('')
  const [elsewhere, setElsewhere] = useState('')
  // New, or still a draft: it's kept as a draft unless its maker says otherwise.
  const choosing = !book || book.state === 'draft'
  const [give, setGive] = useState(false)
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

  // Where it can be handed over: a finished place; for a company's tour one of its stops or of the company's own, for Azeegle Pass's own any on the map.
  const finished = (id: number) => byId.get(id)?.underConstruction === false
  const ownToo = own.filter((id) => byId.has(id) && !stops.includes(id))
  const may = (id: number) => finished(id) && (!company || stops.includes(id) || own.includes(id))
  const start = picked !== null && may(picked) ? picked : (stops.find(finished) ?? null)
  const apart = start !== null && !stops.includes(start) && !own.includes(start) ? start : null
  const ready = stops.filter(finished).length

  const matches = useFound(places, query)
  const others = useFound(places, elsewhere)
  // Before anything is typed: the company's own places, the likeliest stops.
  const offered = matches ?? own.flatMap((id) => byId.get(id) ?? [])
  const full = stops.length >= most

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
    setSaid(`${place.name} added, place ${stops.length + 1}.`)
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
    setSaid(`${byId.get(id)?.name ?? 'The place'}: now place ${target + 1} of ${next.length}.`)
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

  const back = `${DESK_PATH}#${company ? `books-${company.id}` : 'pass-books'}`
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const sent = { name, blurb, awning, sign, places: stops, start }
    const read = readBook(sent, most)
    if ('field' in read) return fail(read.field, read.field === 'start' ? 'It’s handed over at a finished place. Add one to the book first.' : read.message)
    setFault(null)
    setBusy(true)
    const outcome = book
      ? await act('change-book', { book: book.id, ...sent, ...(book.state === 'draft' && give ? { give: true } : {}) })
      : await act('make-book', { ...(company ? { id: company.id } : {}), ...sent, draft: !give })
    if ('refused' in outcome) {
      setBusy(false)
      return fail(outcome.refused.field, outcome.refused.message)
    }
    router.push(`${DESK_PATH}?said=${choosing ? (give ? 'book-made' : 'book-draft') : 'book-changed'}#${company ? `books-${company.id}` : 'pass-books'}`)
    router.refresh()
  }

  const shown = name.trim() || 'Your book’s title'
  const cover = { key: `book-${book?.id ?? 0}`, kind: company ? ('company' as const) : ('pass' as const), name: shown, company, cover: { awning, sign } }
  const startPlace = start === null ? null : (byId.get(start) ?? null)
  const summary = `${stops.length === 1 ? 'One place' : `${stops.length} places`}${startPlace ? `, handed over at ${startPlace.name}` : ''}`
  const whose = company ? company.name : 'Azeegle Pass'

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-x-12 px-4 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:pt-10">
      {/* The book, as it will be. On a phone: a strip that stays in view. Wide: the cover and its pages, beside the form. */}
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
      <aside aria-label="The book, as it will be" className="order-last hidden lg:block">
        <div className="sticky top-6">
          <div className="rounded-[1.1rem] bg-azeegle-haze px-10 pb-6 pt-8">
            <BookCover book={cover} className="-rotate-2 w-full" hidden />
          </div>
          {/* Its pages: a space for each place, as whoever picks it up will find them. */}
          <div aria-hidden="true" className="mt-4 rounded-xl p-3" style={{ background: PAPER.page, color: PAPER.ink }}>
            {stops.length ? (
              <>
                <ul className="grid grid-cols-4 gap-x-1.5 gap-y-2.5">
                  {stops.slice(0, LEAF).map((id) => {
                    const place = byId.get(id)
                    return place ? (
                      <li className="flex h-12 items-center justify-center" key={id} title={place.name}>
                        <Stamp category={place.category} className="h-full w-full" date={null} ghost hidden level name={place.name} seed={place.id} town={place.townName} />
                      </li>
                    ) : null
                  })}
                </ul>
                <p className="mt-2.5 text-center text-[14px] font-semibold" style={{ color: PAPER.mute }}>
                  {stops.length > LEAF ? `and ${stops.length - LEAF} more · ` : ''}
                  {stops.length === 1 ? 'one space' : `${stops.length} spaces`} waiting for stamps
                </p>
              </>
            ) : (
              <p className="px-2 py-4 text-center text-[15px] leading-snug" style={{ color: PAPER.mute }}>
                Its pages are blank. Each place you add gets a space here, in the shape of its stamp.
              </p>
            )}
          </div>
          <p className={`mt-3 text-[15px] leading-relaxed [overflow-wrap:anywhere] ${QUIET}`}>{startPlace ? `Handed over at ${startPlace.name}.` : 'Not handed over anywhere yet.'}</p>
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

        <div className="grid gap-10">
          <Step id="b-s1" n={1} title="Name it">
            <div>
              <label className={FIELD_LABEL} htmlFor="b-name">
                Its title
              </label>
              <input
                autoComplete="off"
                className={`${INPUT} mt-1.5 text-lg`}
                data-field="name"
                id="b-name"
                maxLength={TITLE_MAX}
                onChange={(event) => {
                  setName(event.target.value)
                  clear('name')
                }}
                placeholder="A title for the cover"
                value={name}
                {...describe('name', 'b-name-h')}
              />
              {wrong('name')}
              <p className={`mt-1.5 text-[15px] ${QUIET}`} id="b-name-h">
                It goes on the label of the cover. Short ones look best there.
              </p>
            </div>
            <div>
              <label className={FIELD_LABEL} htmlFor="b-blurb">
                A word about it <span className={`font-normal ${QUIET}`}>(if you like)</span>
              </label>
              <textarea
                className={`${INPUT} mt-1.5 min-h-24 leading-relaxed`}
                data-field="blurb"
                id="b-blurb"
                maxLength={BLURB_MAX}
                onChange={(event) => {
                  setBlurb(event.target.value)
                  clear('blurb')
                }}
                placeholder="Why these places belong together."
                value={blurb}
                {...describe('blurb', 'b-blurb-n')}
              />
              {wrong('blurb')}
              <p className={`mt-1 text-right text-[15px] tabular-nums ${QUIET}`} id="b-blurb-n">
                {blurb.length} of {BLURB_MAX}
              </p>
            </div>
          </Step>

          <Step id="b-s2" n={2} title="Bind it">
            <fieldset>
              <legend className={FIELD_LABEL}>{company ? 'Its awning' : 'Its cloth'}</legend>
              <div className="mt-2 flex flex-wrap gap-2.5" data-field="awning" tabIndex={-1}>
                {(Object.keys(AWNINGS) as Awning[]).map((key) => (
                  <label
                    className="relative flex h-14 w-14 cursor-pointer overflow-hidden rounded-2xl border-2 border-azeegle-ink/25 has-checked:border-azeegle-ink has-checked:ring-4 has-checked:ring-azeegle-lamp has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-azeegle-ink"
                    key={key}
                    title={AWNINGS[key]}
                  >
                    <input checked={awning === key} className="sr-only" name="awning" onChange={() => setAwning(key)} type="radio" value={key} />
                    <span className="sr-only">{AWNINGS[key]}</span>
                    <span
                      aria-hidden="true"
                      className="block h-full w-full"
                      style={{ background: company ? `repeating-linear-gradient(90deg, ${AWNING_COLOUR[key].stripe} 0 12.5px, #fff 12.5px 25px)` : AWNING_COLOUR[key].stripe }}
                    />
                  </label>
                ))}
              </div>
              <p aria-hidden="true" className={`mt-2 text-[15px] ${QUIET}`}>
                {AWNINGS[awning]}
                {company && awning === company.awning ? `, as on ${company.name}’s shop` : ''}
              </p>
              {wrong('awning')}
            </fieldset>
            <fieldset>
              <legend className={FIELD_LABEL}>The sign on it</legend>
              <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-2" data-field="sign" tabIndex={-1}>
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
          </Step>

          <Step id="b-s3" n={3} title="Fill its pages">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <p className="leading-relaxed">Each place gets a space for its stamp. Any place on the map that has one will do, whoever’s it is.</p>
                <p className={`text-[15px] tabular-nums ${stops.length < BOOK_LEAST ? QUIET : 'font-semibold'}`} id="b-places-n">
                  {stops.length} of {most} at most{stops.length < BOOK_LEAST ? `, ${BOOK_LEAST} at least` : ''}
                </p>
              </div>

              {stops.length ? (
                <ol aria-label="The book’s places, in order" className="mt-3 grid gap-2" ref={list}>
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
                          aria-label={`Move ${place.name}, place ${index + 1} of ${stops.length}. Drag, or use the arrow keys.`}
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
                            {start === id ? <strong className="font-semibold text-azeegle-ink">handed over here</strong> : null}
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
                  No places yet. Find the first one below. They go in the order you add them, and you can change it afterwards.
                </p>
              )}
              {stops.length > 1 ? <p className={`mt-2 text-[15px] leading-relaxed ${QUIET}`}>Drag a row by its handle, or use the arrows. Nobody has to visit them in this order; it’s how the book reads.</p> : null}
              {stops.length >= BOOK_LEAST && ready < BOOK_LEAST ? (
                <p className="mt-2 rounded-xl bg-azeegle-glow px-3.5 py-2.5 text-[15px] leading-relaxed">It can be given out once {BOOK_LEAST} of its places are finished. Those still being built count when they’re done.</p>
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
                  placeholder="Its name, its town, or its kind"
                  type="search"
                  value={query}
                  {...describe('places', 'b-places-n')}
                />
                {wrong('places')}
                {full ? (
                  <p className="mt-2.5 text-[15px] font-semibold">That’s {most}, and a book holds no more. Take one out to add another.</p>
                ) : offered.length ? (
                  <>
                    {matches || !company ? null : <p className={`mt-2.5 text-[15px] ${QUIET}`}>{company.name}’s own places, to begin with:</p>}
                    <ul aria-label={matches ? 'Places found' : 'Places to begin with'} className="mt-2 grid gap-1.5">
                      {offered.slice(0, SHOWN).map((place) => (
                        <Found does="Add" done={stops.includes(place.id) ? 'In the book' : undefined} key={place.id} onPick={() => add(place)} place={place} />
                      ))}
                    </ul>
                    {offered.length > SHOWN ? <p className={`mt-2 text-[15px] ${QUIET}`}>And {offered.length - SHOWN} more. Keep typing to narrow it down.</p> : null}
                  </>
                ) : (
                  <p className={`mt-2.5 text-[15px] leading-relaxed ${QUIET}`}>
                    {matches ? 'Nothing on the map goes by that. Try part of its name, or its town.' : 'Type a town’s name to see everything in it. People’s homes have no stamp, so they aren’t here.'}
                  </p>
                )}
                <p aria-live="polite" className="sr-only" role="status">
                  {matches ? (matches.length ? `${matches.length} found.` : 'Nothing found.') : ''}
                </p>
              </div>
            </div>
          </Step>

          <Step id="b-s4" n={4} title="Say where it’s handed over">
            <div>
              <label className={FIELD_LABEL} htmlFor="b-start">
                Handed over at
              </label>
              <select
                className={`${INPUT} mt-1.5`}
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
                {stops.some(finished) ? (
                  <optgroup label="One of its places">
                    {stops.filter(finished).map((id) => (
                      <option key={id} value={id}>
                        {byId.get(id)?.name}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {ownToo.some(finished) ? (
                  <optgroup label={`A place of ${company?.name ?? 'the company'}’s own`}>
                    {ownToo.filter(finished).map((id) => (
                      <option key={id} value={id}>
                        {byId.get(id)?.name}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {apart !== null ? (
                  <optgroup label="Somewhere else on the map">
                    <option value={apart}>{byId.get(apart)?.name}</option>
                  </optgroup>
                ) : null}
              </select>
              {wrong('start')}
              <p className={`mt-1.5 text-[15px] leading-relaxed ${QUIET}`} id="b-start-h">
                Whoever stands there in the game and presses “I’m here” gets the book with their stamp. {company ? 'One of its places, or a place of the company’s own, such as the shop.' : 'One of its places, or anywhere else on the map.'} It has
                to be finished.
              </p>
            </div>
            {company ? null : (
              <div className="rounded-[1.1rem] bg-azeegle-haze p-3.5 sm:p-4">
                <label className="block font-semibold" htmlFor="b-else">
                  Or hand it over somewhere else
                </label>
                <input
                  autoComplete="off"
                  className={`${INPUT} mt-1.5`}
                  enterKeyHint="search"
                  id="b-else"
                  onChange={(event) => setElsewhere(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.preventDefault()
                  }}
                  placeholder="Its name, its town, or its kind"
                  type="search"
                  value={elsewhere}
                />
                {others?.length ? (
                  <>
                    <ul aria-label="Places found" className="mt-2 grid gap-1.5">
                      {others.slice(0, SHOWN).map((place) => (
                        <Found
                          does="Hand it over here"
                          done={start === place.id ? 'Chosen' : place.underConstruction ? 'Not finished' : undefined}
                          key={place.id}
                          onPick={() => {
                            setPicked(place.id)
                            setSaid(`Handed over at ${place.name}.`)
                            clear('start')
                          }}
                          place={place}
                        />
                      ))}
                    </ul>
                    {others.length > SHOWN ? <p className={`mt-2 text-[15px] ${QUIET}`}>And {others.length - SHOWN} more. Keep typing to narrow it down.</p> : null}
                  </>
                ) : (
                  <p className={`mt-2.5 text-[15px] leading-relaxed ${QUIET}`}>
                    {others ? 'Nothing on the map goes by that.' : 'A town hall, say, for a book about its town. It needn’t be one of the book’s places.'}
                  </p>
                )}
              </div>
            )}
          </Step>
        </div>

        {choosing ? (
          <fieldset className="mt-10" id="b-terms">
            <legend className={LEGEND}>{book ? 'Still a draft, or ready?' : 'Keep it as a draft, or give it out?'}</legend>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(
                [
                  [false, 'Keep it as a draft', `Nobody sees it but ${company ? 'you' : 'the admins'}. It waits at the desk until you give it out, and you can go on changing it. A draft needs its title, ${BOOK_LEAST} places and where it’s handed over, too.`],
                  [true, 'Give it out now', `It’s on ${whose === 'Azeegle Pass' ? 'Azeegle Pass' : `${whose}’s page and Azeegle Pass`} at once, and people can pick it up in the game. Nobody reads it first. Once it’s in someone’s pass it can be withdrawn, but not thrown away.`],
                ] as const
              ).map(([value, title, text]) => (
                <label
                  className="relative flex cursor-pointer gap-3 rounded-[1.1rem] border-2 border-azeegle-sky bg-white p-4 has-checked:border-azeegle-ink has-checked:bg-azeegle-glow has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-azeegle-ink"
                  key={title}
                >
                  <input checked={give === value} className="mt-1 h-5 w-5 shrink-0 accent-azeegle-ink" name="give" onChange={() => setGive(value)} type="radio" />
                  <span className="min-w-0">
                    <span className="block font-azeegle text-lg font-medium leading-snug">{title}</span>
                    <span className="mt-1 block text-[15px] leading-relaxed">{text}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <div className="mt-10 max-w-xl rounded-xl border-2 border-azeegle-lamp bg-azeegle-glow px-4 py-3.5 leading-relaxed" id="b-terms">
            <p className="font-semibold">
              {book.held ? `${book.held === 1 ? 'One pass has' : `${book.held} passes have`} this book.` : book.state === 'out' ? 'It’s given out, so what you save shows at once.' : 'It isn’t given out just now.'}
            </p>
            <p className="mt-1 text-[15px]">
              {book.held
                ? `${book.state === 'out' ? 'What you save shows at once. ' : ''}They keep it, with every stamp in it. A place you add is one more to visit for those who haven’t filled it yet. A book that’s sealed stays sealed, whatever you change.`
                : book.state === 'out'
                  ? 'Nobody has picked it up yet, so nobody is halfway through it.'
                  : 'Saving changes the book and nothing else. Giving it out again is done at the desk.'}
            </p>
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button aria-describedby="b-terms" className={PILL} disabled={busy} type="submit">
            {choosing ? (give ? 'Give the book out' : book ? 'Save the draft' : 'Keep the draft') : 'Save the book'}
          </button>
          <Link className={PILL_SOFT} href={back} prefetch={false}>
            Cancel
          </Link>
          {choosing ? (
            <span aria-live="polite" className={`text-[15px] ${QUIET}`}>
              {give ? 'It goes out when you press.' : 'Nothing goes out.'}
            </span>
          ) : null}
        </div>
      </form>
    </div>
  )
}
