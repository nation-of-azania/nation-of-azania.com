/**
 * Azeegle itself, the first company in the register. A migration writes it
 * down (src/migrations), and the development seed. No account keeps it and
 * nobody is named as its owner until the staff say so: Companies → Azeegle
 * in the admin, or its row at the foot of /business/desk.
 */
export const AZEEGLE = {
  name: 'Azeegle',
  motto: 'We keep Azania.',
  about:
    'The lamps, the maps, the presses, the post. If it works, it’s probably ours.\n\nSomebody had to keep a light on that first night, so we did. Nobody has ever asked us to stop.',
  trade: 'services',
  awning: 'sea',
  sign: 'lantern',
} as const
