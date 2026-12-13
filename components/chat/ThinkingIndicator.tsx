'use client'

import { useEffect, useState } from 'react'
import { AerisAvatar } from './ChatChrome'

/**
 * AERIS's "working on it" bubble: the game's live dot plus a JS-driven
 * ellipsis. CSS animations alone can look frozen when OS reduced-motion is on
 * (this app globally disables CSS animations in that mode).
 */
export function ThinkingIndicator() {
  const [dots, setDots] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => {
      setDots((n) => (n + 1) % 4)
    }, 400)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div role="status" aria-live="polite" className="flex items-start gap-2">
      <AerisAvatar size="sm" />
      <div className="aeris-bubble-bot flex items-center gap-2.5 px-4 py-3">
        <span className="aeris-live-dot" aria-hidden />
        <span className="text-body-sm font-bold text-aeris-ink2">
          AERIS is checking{'.'.repeat(dots)}
          <span className="inline-block w-[1.25em]" aria-hidden="true" />
        </span>
      </div>
    </div>
  )
}
