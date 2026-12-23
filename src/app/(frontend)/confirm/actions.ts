'use server'

import config from '@payload-config'
import { headers as nextHeaders } from 'next/headers'
import { getPayload } from 'payload'

import { confirmClaim, refuseClaim, type ClaimAnswer } from '@/lib/claims'

/** An admin's word on who posted a code (src/lib/claims.ts). Asked of the database each time, so it's nobody's who was an admin once. */
async function asAdmin(code: unknown, decide: typeof confirmClaim): Promise<ClaimAnswer> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await nextHeaders() }).catch(() => ({ user: null }))
  if (user?.role !== 'admin') return { ok: false, message: 'Only Azania’s admins confirm players. Sign in as one and try again.' }
  return decide(payload, typeof code === 'string' ? code.slice(0, 10) : '')
}

export const confirmPlayer = async (code: string): Promise<ClaimAnswer> => asAdmin(code, confirmClaim)
export const refusePlayer = async (code: string): Promise<ClaimAnswer> => asAdmin(code, refuseClaim)
