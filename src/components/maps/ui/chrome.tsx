'use client'

import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'

import { Hint, HintMark } from './Hint'
import { Icon, type IconName } from './icons'

/**
 * The map's furniture: square buttons on whitewash with a hairline, as the
 * site's forms are drawn, and the popovers that hang off them.
 */

export const BUTTON =
  'inline-flex items-center justify-center border border-sand-300 bg-sand-50 text-sea-900 shadow-[0_1px_2px_rgba(22,25,31,0.08)] transition-colors hover:border-sea-700 hover:bg-sand-100 focus-visible:outline-saffron-500 aria-pressed:border-sea-800 aria-pressed:bg-sea-800 aria-pressed:text-sand-50 disabled:cursor-not-allowed disabled:opacity-50'

/** A square button with an icon alone: its name is its hint (ui/Hint.tsx), shown on a rest of the mouse, on focus, or a finger held. */
export function IconButton({
  icon,
  label,
  className,
  pressed,
  ...props
}: {
  icon: IconName
  label: string
  className?: string
  pressed?: boolean
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'aria-label'>) {
  return (
    <Hint described={false} text={label}>
      <button
        aria-label={label}
        aria-pressed={pressed}
        className={cn(BUTTON, 'h-10 w-10', className)}
        type="button"
        {...props}
      >
        <Icon className="h-5 w-5" name={icon} />
      </button>
    </Hint>
  )
}

/** A small text button in the same hand. */
export function TextButton({
  className,
  tone = 'quiet',
  ...props
}: { tone?: 'quiet' | 'primary' | 'danger' } & React.ComponentProps<'button'>) {
  const tones = {
    quiet: 'border border-sand-300 bg-sand-50 text-sea-900 hover:border-sea-700 hover:bg-sand-100',
    primary: 'bg-sea-800 text-sand-50 hover:bg-sea-700 disabled:hover:bg-sea-800',
    danger:
      'border border-coral-600/40 bg-sand-50 text-coral-700 hover:border-coral-600 hover:bg-coral-600/5',
  }
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[14px] font-semibold tracking-wide transition-colors focus-visible:outline-saffron-500 disabled:cursor-not-allowed disabled:opacity-50',
        tones[tone],
        className,
      )}
      type="button"
      {...props}
    />
  )
}

/**
 * Where a popover opens from its button: below it (the default, for a row of
 * buttons at the top of the map), or to its left, growing up from the
 * button's foot (for the column of buttons at the map's foot, on a wide
 * screen), as tall as there is room above.
 */
export const PopoverSide = createContext<'below' | 'left'>('below')

/** A panel keeps this far from the window's edges, and this far from its button. */
const EDGE = 12
const GAP = 6
/** With less room than this under its button (a phone on its side with the keyboard up), a panel goes up beside it instead. */
const LEAST_ROOM = 180

/**
 * Seats a panel that opens below its button within what can be seen of the
 * window: hung from the button, moved along where that would run it off an
 * edge, and no taller than the room beneath. Where that's too little to
 * read in, it takes the whole height, beside the button if it fits there,
 * so the button can still close it, else over it, where a tap outside does.
 * By the room alone, never by how much the panel holds, so a list doesn't
 * jump about as it's searched.
 */
function seat(button: HTMLElement, panel: HTMLElement, align: 'left' | 'right') {
  const at = button.getBoundingClientRect()
  const wide = document.documentElement.clientWidth
  // The keyboard leaves the window as it is and only shrinks what's seen of it, perhaps scrolled down (iOS). A page
  // pinched larger is measured as if it weren't, or the panel would shrink and run after the fingers.
  const seen = window.visualViewport
  const pinched = (seen?.scale ?? 1) > 1.01
  const head = (seen && !pinched ? seen.offsetTop : 0) + EDGE
  const foot = head + (seen ? seen.height * seen.scale : window.innerHeight) - 2 * EDGE

  panel.style.maxWidth = `${wide - 2 * EDGE}px`
  const width = panel.offsetWidth
  const hung = align === 'right' ? at.right - width : at.left
  let x = Math.max(EDGE, Math.min(hung, wide - EDGE - width))
  let y = Math.max(head, at.bottom + GAP)
  if (foot - y < LEAST_ROOM) {
    y = head
    if (at.left - GAP - width >= EDGE) x = at.left - GAP - width
    else if (at.right + GAP + width <= wide - EDGE) x = at.right + GAP
  }
  panel.style.left = `${x - at.left}px`
  panel.style.top = `${y - at.top}px`
  panel.style.maxHeight = `min(${foot - y}px, 40rem)`
}

/**
 * A button that opens a small panel by it, closed by a click outside,
 * Escape, or choosing. The panel is a listbox, menu or plain group as the
 * caller says. The box the button stands in must rise over the sheet while
 * a panel is open (../MapsShell.tsx, the phone's row of controls).
 */
export function Popover({
  icon,
  label,
  children,
  align = 'right',
  pressed,
  width = 'w-64',
}: {
  icon: IconName
  label: string
  children: ReactNode | ((close: () => void) => ReactNode)
  align?: 'left' | 'right'
  pressed?: boolean
  width?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  const side = useContext(PopoverSide)
  // Opened to the left, it grows up from the button's foot: no taller than the room above it.
  const [room, setRoom] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (!open || side !== 'left' || !ref.current) return
    setRoom(Math.max(160, ref.current.getBoundingClientRect().bottom - 12))
  }, [open, side])
  // Opened below (a phone), it is seated in the part of the window that can be seen, and again whenever that changes:
  // the phone turned, the browser's bars, the keyboard come up.
  const panelRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!open || side === 'left') return
    const fit = () => {
      if (ref.current && panelRef.current) seat(ref.current, panelRef.current, align)
    }
    fit()
    const seen = window.visualViewport
    window.addEventListener('resize', fit)
    seen?.addEventListener('resize', fit)
    seen?.addEventListener('scroll', fit)
    return () => {
      window.removeEventListener('resize', fit)
      seen?.removeEventListener('resize', fit)
      seen?.removeEventListener('scroll', fit)
    }
  }, [open, side, align])

  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    // Escape closes the popover and nothing else: the map's own Escape (the globe, the selection) waits for the next.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const close = () => setOpen(false)
  return (
    <div className="relative" ref={ref}>
      <IconButton
        aria-controls={id}
        aria-expanded={open}
        icon={icon}
        label={label}
        onClick={() => setOpen((value) => !value)}
        pressed={pressed || open}
      />
      {open ? (
        <div
          className={cn(
            'absolute z-20 border border-sand-300 bg-sand-50 p-2 text-[15px] text-ink-900 shadow-[0_8px_24px_rgba(22,25,31,0.14)]',
            width,
            side === 'left'
              ? 'bottom-0 right-full mr-1.5 overflow-y-auto'
              : // The one thing that scrolls: what's in it drops any limit of its own (`--az-own`).
                'overflow-y-auto overscroll-contain [--az-own:none]',
          )}
          id={id}
          ref={panelRef}
          style={side === 'left' && room ? { maxHeight: room } : undefined}
        >
          {typeof children === 'function' ? children(close) : children}
        </div>
      ) : null}
    </div>
  )
}

export const EYEBROW =
  'font-label text-[11px] font-semibold uppercase tracking-[0.2em] text-saffron-600'

export const FIELD =
  'w-full border border-sand-300 bg-sand-50 px-3 py-2 text-[15px] text-ink-900 transition-colors placeholder:text-ink-400 focus:border-sea-700 focus:outline-none aria-invalid:border-coral-600'

export const LABEL = 'text-[12px] font-semibold uppercase tracking-[0.16em] text-ink-500'

/** A labelled field, in the resident area's hand: a word beside the label ("optional"), and a hint for anything longer. */
export function Field({
  label,
  note,
  hint,
  children,
  error,
}: {
  label: string
  note?: string
  /** What the field is for, or how it's used, as a hint on a mark beside the label (ui/Hint.tsx). */
  hint?: ReactNode
  children: ReactNode
  error?: string | null
}) {
  return (
    <label className="block">
      <span className={LABEL}>
        {label}
        {note ? (
          <span className="ms-1.5 font-normal normal-case tracking-normal text-ink-400">
            {note}
          </span>
        ) : null}
        {hint ? <HintMark label={`About ${label.toLowerCase()}`} text={hint} /> : null}
      </span>
      <div className="mt-1.5">{children}</div>
      {error ? <p className="mt-1.5 text-[13px] font-medium text-coral-700">{error}</p> : null}
    </label>
  )
}

/**
 * A line of status: a note, a warning in the seal's coral, or a success in
 * the sea. Put into a region already on the page that's read out as it
 * changes, it's no region of its own (`live={false}`): one that arrives
 * with its words already in it may never be read out at all.
 */
export function Notice({
  tone = 'note',
  live = true,
  children,
  className,
}: {
  tone?: 'note' | 'warning' | 'success'
  live?: boolean
  children: ReactNode
  className?: string
}) {
  const tones = {
    note: 'border-sand-300 bg-sand-100/70 text-ink-700',
    warning: 'border-coral-600/40 bg-coral-600/5 text-coral-700',
    success: 'border-sea-700/30 bg-sea-100/50 text-sea-800',
  }
  // A div, not a p: a hint inside it (Hint.tsx) may carry a list for screen readers.
  return (
    <div
      className={cn('border px-3 py-2 text-[14px] leading-relaxed', tones[tone], className)}
      role={!live ? undefined : tone === 'warning' ? 'alert' : 'status'}
    >
      {children}
    </div>
  )
}
