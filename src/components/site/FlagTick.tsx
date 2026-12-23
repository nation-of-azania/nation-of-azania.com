import { cn } from '@/blocks/components/shared'

import { FLAG_BOX, FlagShapes } from './Flag'

/** The flag of Azania, 12 px high, beside "The Nation of Azania" and lines like it. Purely decorative. */
export function FlagTick({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn('h-3 w-[18px] shrink-0', className)}
      viewBox={`0 0 ${FLAG_BOX.width} ${FLAG_BOX.height}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <FlagShapes />
    </svg>
  )
}
