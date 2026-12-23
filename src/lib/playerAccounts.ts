import type { Payload } from 'payload'

import { isBedrockName } from '../maps/players'
import type { User } from '../payload-types'

/** The accounts a player's name is on, in any case. */
export async function accountsOf(payload: Payload, player: string): Promise<User[]> {
  const field = isBedrockName(player) ? 'bedrockName' : 'minecraftName'
  const { docs } = await payload.find({
    collection: 'users',
    // `like` finds it in any case, and in longer names too: those are left out below.
    where: { [field]: { like: player } },
    limit: 0,
    pagination: false,
    depth: 0,
  })
  return docs.filter((user) => user[field]?.trim().toLowerCase() === player.toLowerCase())
}

/** The field of an account a player's name belongs in: Bedrock's have a dot in front. */
export const nameField = (player: string) => (isBedrockName(player) ? { bedrockName: player } : { minecraftName: player })
