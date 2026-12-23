'use client'

import { useState } from 'react'

import { CheckMark, Field } from './FormControls'

/** Mirrors MIN_PASSWORD_LENGTH in src/lib/invites.ts, which decides. */
const LEAST = 10

type Props = {
  password: string
  confirm: string
  onChange: (field: 'password' | 'confirm', value: string) => void
  errors?: Record<string, string>
}

/** A password chosen and typed again, with one switch to show both; for a new account and a forgotten password. */
export function NewPassword({ password, confirm, onChange, errors = {} }: Props) {
  const [shown, setShown] = useState(false)
  const type = shown ? 'text' : 'password'
  return (
    <>
      <Field
        autoComplete="new-password"
        error={errors.password}
        hint={
          <span className="inline-flex items-center gap-1.5">
            <CheckMark className={password.length >= LEAST ? 'size-3 shrink-0 text-sea-700' : 'size-3 shrink-0 text-sand-300'} />
            At least {LEAST} characters. Not one you use in the game or anywhere else.
          </span>
        }
        label="Password"
        name="password"
        onChange={(event) => onChange('password', event.target.value)}
        required
        type={type}
        value={password}
      />
      <Field
        autoComplete="new-password"
        error={errors.confirm}
        label="Password again"
        name="confirm"
        onChange={(event) => onChange('confirm', event.target.value)}
        required
        type={type}
        value={confirm}
      />
      <label className="flex min-h-8 w-fit cursor-pointer items-center gap-2.5 text-sm text-ink-700">
        <input checked={shown} className="size-4 accent-sea-800" onChange={(event) => setShown(event.target.checked)} type="checkbox" />
        Show passwords
      </label>
    </>
  )
}
