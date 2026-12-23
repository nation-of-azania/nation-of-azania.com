'use client'

import { useEffect, useRef, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'

/**
 * Tells the lamps in the windows (./Townscape.tsx) where the pointer is, as a
 * fraction of the scene's own box in two CSS properties; azeegle.css turns
 * each lamp towards it. One listener writing one style a frame, whatever
 * the number of windows, and nothing leaves the page. A reader who asked
 * for less motion gets a town that looks straight ahead.
 */
export function Watched({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const look = (event: PointerEvent) => {
      const { clientX, clientY } = event
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const scene = ref.current
        const box = scene?.getBoundingClientRect()
        // Scrolled past: nobody at the windows would see.
        if (!scene || !box || !box.width || box.bottom < 0) return
        scene.style.setProperty('--look-x', ((clientX - box.left) / box.width).toFixed(3))
        scene.style.setProperty('--look-y', ((clientY - box.top) / box.height).toFixed(3))
        scene.dataset.watching = ''
      })
    }
    window.addEventListener('pointermove', look, { passive: true })
    window.addEventListener('pointerdown', look, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', look)
      window.removeEventListener('pointerdown', look)
    }
  }, [])

  return (
    <div className={cn('az-watched', className)} ref={ref}>
      {children}
    </div>
  )
}
