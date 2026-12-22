import { clearanceOf, type Clearance } from '../access/govsec'
import { reportFor, type Report } from '../govsec/report'
import { signedIn } from './signedIn'

/**
 * What Azeegle GovSec shows whoever is asking: the one way its pages and
 * routes get at the report. Null for anyone not cleared, who is then told
 * what an unknown address is told, and without a session cookie before
 * Payload starts, so that strangers knocking never wake the database. When
 * the database fails, a session gets the error an unknown address would.
 */
export async function govsecFor(headers: Headers): Promise<{ clearance: Clearance; report: Report | null } | null> {
  if (!/(?:^|;\s*)payload-token=/.test(headers.get('cookie') ?? '')) return null
  const [{ getPayload }, { default: config }, { savedReport }] = await Promise.all([import('payload'), import('@payload-config'), import('./govsec')])
  const payload = await getPayload({ config })
  const clearance = clearanceOf(await signedIn(payload, headers))
  if (!clearance) return null
  const report = await savedReport(payload)
  return { clearance, report: report && reportFor(report, clearance.nations) }
}
