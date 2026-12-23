'use client'

import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { VOW } from '@/press/licence'

/**
 * What a firm confirms each time it publishes (VOW, src/press/licence.ts),
 * with what publishing means said plainly above it: nobody reads it first.
 * A real checkbox, named `vow`; the server refuses without it, and its
 * words, or ours when the box is left empty, stand beside it.
 */
export function Vow({ id, error, onChange, children }: { id: string; error?: string; onChange?: () => void; /** What happens on pressing the button. */ children: ReactNode }) {
  return (
    <div className={cn('border-l-4 bg-saffron-500/10 px-4 py-3.5', error ? 'border-coral-700' : 'border-saffron-500')}>
      <p className="text-[15px] font-semibold leading-snug text-ink-900">Nobody reads this first.</p>
      <p className="mt-1 text-sm leading-relaxed text-ink-700" id={`${id}-note`}>
        {children}
      </p>
      <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-[15px] font-semibold leading-snug text-ink-900" htmlFor={id}>
        <input
          aria-describedby={cn(error && `${id}-error`, `${id}-note`)}
          aria-invalid={error ? true : undefined}
          className="mt-0.5 h-5 w-5 shrink-0 accent-sea-800"
          id={id}
          name="vow"
          onChange={onChange}
          required
          type="checkbox"
        />
        <span>{VOW}</span>
      </label>
      {error ? (
        <p className="mt-1 ps-8 text-[13px] font-medium leading-relaxed text-coral-700" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Said beside the box when it was left empty, before anything is sent. */
export const VOW_MISSING = 'Tick the box to confirm it. Nothing is published without it.'

/** Whether the form's box is ticked. */
export const vowed = (form: HTMLFormElement): boolean => form.querySelector<HTMLInputElement>('input[name="vow"]')?.checked === true
