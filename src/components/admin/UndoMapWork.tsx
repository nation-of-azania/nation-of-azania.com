'use client'

import { Button, SelectInput, toast, useDocumentInfo } from '@payloadcms/ui'
import { useState } from 'react'

/** On an account, for admins: undoes what it did to the map over the last while (src/lib/undoWork.ts). Asks twice. */

const SPANS = [
  { value: '1', label: 'The last day' },
  { value: '7', label: 'The last week' },
  { value: '30', label: 'The last 30 days' },
  { value: '3650', label: 'Everything' },
]
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export function UndoMapWork() {
  const { id } = useDocumentInfo()
  const [days, setDays] = useState('7')
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!id) return null

  async function undo() {
    setBusy(true)
    try {
      const response = await fetch('/maps/undo', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: Number(id), days: Number(days) }),
      })
      const body = (await response.json().catch(() => null)) as { message?: string; removed: number; restored: number; reverted: number; left: number } | null
      if (!response.ok || !body) throw new Error(body?.message ?? 'That didn’t work. Try again.')
      toast.success(
        `${plural(body.removed, 'addition')} taken off the map, ${plural(body.reverted, 'change')} put back, ${plural(body.restored, 'removed entry').replace('entrys', 'entries')} restored.${body.left ? ` ${body.left} left alone, as someone else changed them since.` : ''}`,
      )
      setSure(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'That didn’t work. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="field-type" style={{ marginBottom: 'var(--base)' }}>
      <SelectInput
        label="Undo their work on the map"
        name="undoMapWorkDays"
        path="undoMapWorkDays"
        options={SPANS}
        value={days}
        isClearable={false}
        onChange={(option) => {
          setDays(String((Array.isArray(option) ? option[0] : option)?.value ?? '7'))
          setSure(false)
        }}
        description="Takes away what they added, puts back what they changed or removed. What’s taken away stays in the trash for 30 days."
      />
      <div style={{ display: 'flex', gap: 'calc(var(--base) / 2)' }}>
        <Button buttonStyle={sure ? 'error' : 'secondary'} size="small" disabled={busy} onClick={() => (sure ? void undo() : setSure(true))}>
          {busy ? 'Undoing…' : sure ? 'Yes, undo it' : 'Undo…'}
        </Button>
        {sure && !busy ? (
          <Button buttonStyle="secondary" size="small" onClick={() => setSure(false)}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  )
}
