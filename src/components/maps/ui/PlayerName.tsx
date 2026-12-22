'use client'

import { cn } from '@/blocks/components/shared'
import { BEDROCK_WORDS, BedrockMark } from '@/components/site/BedrockMark'
import { isBedrockName } from '@/maps/players'

import { Hint } from './Hint'

/**
 * A player's name where the map shows one on its own: in a list, on a card,
 * at the head of a panel. On one line, cut short where there's no room, and
 * a Bedrock player's with the small phone after it
 * (src/components/site/BedrockMark.tsx), which stays when the name is cut.
 * Names that run in a sentence, or in a line of facts, go without.
 */
export function PlayerName({ name, className }: { name: string; className?: string }) {
  if (!isBedrockName(name)) return <span className={cn('block truncate', className)}>{name}</span>
  return (
    <span className={cn('flex items-baseline', className)}>
      <span className="min-w-0 truncate">{name}</span>
      <Hint described={false} text={BEDROCK_WORDS}>
        <BedrockMark title="" />
      </Hint>
    </span>
  )
}
