import type { AccessResult, PayloadRequest, Where } from 'payload'

import { hasRole, isMemberFor } from './index'

/**
 * Who may read a list (src/collections/Lists.ts), and so its changelog:
 * staff every list; Azania's other accounts the public lists and the
 * members', a player's own among them while they live in one of its towns;
 * anyone from abroad and a visitor only the public ones. `path` points at the visibility from the changelog
 * (`list.visibility`).
 */
export async function listVisibility(req: PayloadRequest, path = 'visibility'): Promise<AccessResult> {
  if (hasRole(req.user, 'admin', 'editor')) return true
  return { [path]: { in: (await isMemberFor(req)) ? ['public', 'members'] : ['public'] } } as Where
}
