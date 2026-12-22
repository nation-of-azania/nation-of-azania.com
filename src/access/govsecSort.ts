import { Forbidden, type CollectionBeforeOperationHook, type Config } from 'payload'

import { hasRole } from './index'

/** Any path with one of the clearance fields in it: on Users, or through a relationship to them (`owner.clearance`). */
const CLEARANCE_PATH = /(?:^|\.)-?(?:clearance|clearedNations)(?:\.|$)/

const noSortByClearance: CollectionBeforeOperationHook = ({ args, overrideAccess, req }) => {
  if (overrideAccess || hasRole(req.user, 'admin')) return args
  const sort = [(args as { sort?: string | string[] }).sort ?? []].flat().flatMap((path) => path.split(','))
  if (sort.some((path) => CLEARANCE_PATH.test(path.trim().replaceAll('__', '.')))) throw new Forbidden(req.t)
  return args
}

/**
 * Payload refuses a query that filters by a field its asker may not read,
 * but sorts by one: accounts in the order of their clearance say who has
 * it. So nobody but an admin sorts by it, in any collection.
 */
export const guardClearance = (config: Config): Config => ({
  ...config,
  collections: config.collections?.map((collection) => ({
    ...collection,
    hooks: { ...collection.hooks, beforeOperation: [...(collection.hooks?.beforeOperation ?? []), noSortByClearance] },
  })),
})
