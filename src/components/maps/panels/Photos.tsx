'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/blocks/components/shared'
import type { MapPhoto } from '@/maps/data'
import { containRect, photoLayout } from '@/maps/photos'

import { Icon } from '../ui/icons'

/**
 * A place's photos on its page: a plate set edge to edge under the
 * place's name, as a paper sets its picture under the headline, the seams
 * between the photos as fine as the map's own tiles'. The lead runs the
 * panel's width and the rest share a strip beneath it (src/maps/photos.ts →
 * photoLayout); a place with none has nothing here at all.
 *
 * They are plain images, the copies Media made on upload: the strip's from
 * the 480-pixel one, the lead's from that or the 960-pixel one as the
 * screen asks, and the original only once a photo is opened. No image is
 * fetched before it's near the screen, and none through Next's optimiser,
 * whose monthly allowance on the free plan is small.
 */
export function PlacePhotos({ photos, name, className }: { photos: MapPhoto[]; name: string; className?: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const close = useCallback(() => setOpen(null), [])
  if (photos.length === 0) return null
  const layout = photoLayout(photos.length)
  const rest = layout.lead ? photos.slice(1) : photos

  const cell = (photo: MapPhoto, index: number, lead: boolean, style?: CSSProperties) => (
    <button
      className="az-photo group relative block w-full cursor-zoom-in overflow-hidden bg-sand-200"
      key={photo.id}
      onClick={(event) => {
        opener.current = event.currentTarget
        setOpen(index)
      }}
      style={style}
      type="button"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- the copies made on upload, as they are: Next's optimiser has a small monthly allowance */}
      <img
        alt={photo.alt}
        className="absolute inset-0 h-full w-full object-cover transition-[filter] duration-150 group-hover:brightness-110 motion-reduce:transition-none"
        decoding="async"
        height={photo.height ?? undefined}
        loading="lazy"
        sizes={lead ? '(min-width: 1024px) 26rem, 100vw' : undefined}
        src={lead ? photo.card : photo.thumb}
        srcSet={lead && photo.thumb !== photo.card ? `${photo.thumb} 480w, ${photo.card} 960w` : undefined}
        width={photo.width ?? undefined}
      />
      <span className="sr-only">
        Open larger{photos.length > 1 ? `, photo ${index + 1} of ${photos.length}` : ''}
      </span>
    </button>
  )

  return (
    <div
      aria-label={`Photos of ${name}`}
      className={cn('border-y border-sand-300 bg-sand-50', className)}
      role="group"
    >
      {layout.lead ? cell(photos[0], 0, true, { aspectRatio: '16 / 9' }) : null}
      {layout.strip ? (
        <div
          className={cn('grid gap-px', layout.lead && 'mt-px')}
          style={{ gridTemplateColumns: `repeat(${layout.strip}, minmax(0, 1fr))` }}
        >
          {rest.map((photo, index) => cell(photo, layout.lead ? index + 1 : index, false, { aspectRatio: layout.shape }))}
        </div>
      ) : null}
      {open != null ? (
        <Lightbox name={name} onClose={close} opener={opener} photos={photos} start={open} />
      ) : null}
    </div>
  )
}

/** The copy of a photo the page has shown already, laid under the original while that arrives. */
const shownCopy = (photo: MapPhoto, index: number, count: number): string =>
  index === 0 && photoLayout(count).lead ? photo.card : photo.thumb

/**
 * A photo opened large, over the whole map: the original, whole, on the
 * dark of the sea in either appearance, since a photo is judged best on a
 * ground that doesn't compete. The arrow keys and a swipe go through the
 * place's photos, Home and End to the first and last; Escape, the cross or
 * a press beside the photo closes it. While it's open the keyboard stays
 * inside it and the map behind is out of reach; closed, the keyboard is
 * back on the photo that opened it. Its description is set beneath as a
 * caption, which is what a screen reader hears as the image's name.
 */
function Lightbox({
  photos,
  start,
  name,
  onClose,
  opener,
}: {
  photos: MapPhoto[]
  start: number
  name: string
  onClose: () => void
  opener: React.RefObject<HTMLElement | null>
}) {
  const [index, setIndex] = useState(start)
  const [loaded, setLoaded] = useState<number | null>(null)
  const [drag, setDrag] = useState(0)
  const dialog = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const press = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const [root, setRoot] = useState<Element | null>(null)
  const count = photos.length
  const photo = photos[Math.min(index, count - 1)]

  const go = useCallback(
    (to: number) => setIndex((current) => (to < 0 || to >= count ? current : to)),
    [count],
  )

  // Inside the map's own element, so it's set in the map's type; found once the page is the browser's.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the element exists only in the browser
    setRoot(document.querySelector('.az-maps') ?? document.body)
  }, [])

  // The map and its panel are out of reach while a photo is open, and the keyboard goes back where it was after.
  useEffect(() => {
    if (!root) return
    const box = dialog.current
    const back = opener.current
    const others = [...root.children].filter(
      (element): element is HTMLElement => element instanceof HTMLElement && element !== box && !element.inert,
    )
    for (const element of others) element.inert = true
    box?.focus()
    return () => {
      for (const element of others) element.inert = false
      // The panel may have been redrawn meanwhile (the page arriving over its preview): then there's nothing to go back to.
      if (back?.isConnected) back.focus()
    }
  }, [root, opener])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Taken here, so the map's own Escape (which closes the place) waits for the next.
        event.preventDefault()
        event.stopPropagation()
        onClose()
      } else if (event.key === 'ArrowLeft') go(index - 1)
      else if (event.key === 'ArrowRight') go(index + 1)
      else if (event.key === 'Home') go(0)
      else if (event.key === 'End') go(count - 1)
      else if (event.key === 'Tab') {
        // The keyboard goes round inside: from the last button to the first, and back.
        const stops = [...(dialog.current?.querySelectorAll<HTMLElement>('button') ?? [])]
        if (stops.length === 0) return event.preventDefault()
        const at = stops.indexOf(document.activeElement as HTMLElement)
        const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : at === stops.length - 1 ? 0 : at + 1
        event.preventDefault()
        stops[next].focus()
      } else return
      if (event.key !== 'Tab' && event.key !== 'Escape') event.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [index, count, go, onClose])

  /** Whether a point of the stage lies beside the photo rather than on it. */
  const beside = (event: { clientX: number; clientY: number }): boolean => {
    const frame = stage.current?.getBoundingClientRect()
    if (!frame || !photo.width || !photo.height) return false
    const rect = containRect(frame, { width: photo.width, height: photo.height })
    const x = event.clientX - frame.left
    const y = event.clientY - frame.top
    return x < rect.left || x > rect.left + rect.width || y < rect.top || y > rect.top + rect.height
  }

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || (event.target as HTMLElement).closest('button')) return
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
  }
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const from = press.current
    if (!from || from.id !== event.pointerId) return
    const dx = event.clientX - from.x
    if (!from.moved && Math.abs(dx) < 8) return
    if (!from.moved) {
      from.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    // At either end there's nowhere to go: the photo gives a little, and comes back.
    const end = (dx > 0 && index === 0) || (dx < 0 && index === count - 1)
    setDrag(end ? dx / 4 : dx)
  }
  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    const from = press.current
    if (!from || from.id !== event.pointerId) return
    press.current = null
    const dx = event.clientX - from.x
    setDrag(0)
    if (from.moved) {
      if (Math.abs(dx) > 48) go(index + (dx < 0 ? 1 : -1))
    } else if (event.type === 'pointerup' && beside(event)) onClose()
  }

  if (!root) return null
  const full = loaded === photo.id
  const picture = 'pointer-events-none absolute inset-0 h-full w-full select-none object-contain'

  return createPortal(
    <div
      aria-label={count > 1 ? `Photos of ${name}` : `Photo of ${name}`}
      aria-modal="true"
      className="az-lightbox fixed inset-0 z-[2000] flex flex-col outline-none"
      ref={dialog}
      role="dialog"
      tabIndex={-1}
    >
      <div className="flex h-12 shrink-0 items-center gap-3 pl-4 pr-1">
        <p className="min-w-0 flex-1 truncate font-label text-[11px] font-semibold uppercase tracking-[0.2em]">
          {name}
        </p>
        {count > 1 ? (
          <p className="shrink-0 font-mono text-[12px] tracking-[0.06em] tabular-nums">
            <span className="sr-only">Photo </span>
            {index + 1}
            <span aria-hidden="true"> / </span>
            <span className="sr-only"> of </span>
            {count}
          </p>
        ) : null}
        <button aria-label="Close the photos" className="az-lightbox-button h-10 w-10" onClick={onClose} type="button">
          <Icon className="h-5 w-5" name="close" />
        </button>
      </div>
      <div
        className="relative min-h-0 flex-1 touch-pan-y overflow-hidden"
        onPointerCancel={onUp}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        ref={stage}
      >
        <div
          className={cn('absolute inset-0', drag === 0 && 'transition-transform duration-200 motion-reduce:transition-none')}
          style={{ transform: `translateX(${drag}px)` }}
        >
          {/* The copy the page has shown already, at once; the original over it as it arrives. */}
          {full ? null : (
            // eslint-disable-next-line @next/next/no-img-element -- already fetched for the panel
            <img alt="" aria-hidden="true" className={picture} draggable={false} src={shownCopy(photo, index, count)} />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element -- the original, as uploaded: Next's optimiser has a small monthly allowance */}
          <img
            alt={photo.alt}
            className={cn(picture, !full && 'opacity-0')}
            decoding="async"
            draggable={false}
            height={photo.height ?? undefined}
            key={photo.id}
            onLoad={() => setLoaded(photo.id)}
            src={photo.url}
            width={photo.width ?? undefined}
          />
        </div>
        {count > 1 ? (
          <>
            <button
              aria-label="The photo before"
              className="az-lightbox-button absolute left-2 top-1/2 h-11 w-11 -translate-y-1/2"
              aria-disabled={index === 0}
              onClick={() => go(index - 1)}
              type="button"
            >
              <Icon className="h-5 w-5" name="back" />
            </button>
            <button
              aria-label="The next photo"
              className="az-lightbox-button absolute right-2 top-1/2 h-11 w-11 -translate-y-1/2"
              aria-disabled={index === count - 1}
              onClick={() => go(index + 1)}
              type="button"
            >
              <Icon className="h-5 w-5 rotate-180" name="back" />
            </button>
          </>
        ) : null}
      </div>
      {/* The words are the image's own name already: shown here for the eye, not said twice. */}
      <p
        aria-hidden="true"
        className="mx-auto max-w-[44rem] shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-center text-[14px] leading-snug"
      >
        {photo.alt}
      </p>
      <p aria-live="polite" className="sr-only">
        {count > 1 ? `Photo ${index + 1} of ${count}: ${photo.alt}` : null}
      </p>
    </div>,
    root,
  )
}
