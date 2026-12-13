'use client'

import { useEffect } from 'react'

/**
 * Route-level error boundary for the chat experience. Without this, a throw in
 * the Chatbot tree blanks the whole page; here we keep the shell and offer a
 * one-tap recovery — important for an emergency app that must stay usable.
 */
export default function ChatError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Chat route error:', error)
  }, [error])

  return (
    <div className="flex h-app flex-col items-center justify-center bg-sky px-6">
      <div className="panel-glass flex w-full max-w-sm flex-col items-center gap-3 rounded-[24px] p-6 text-center">
        <h2 className="text-body-lg font-black text-aeris-text">Something went wrong</h2>
        <p className="text-body-sm font-semibold text-aeris-ink2">
          The chat hit an unexpected error. You can try again. For a
          life-threatening emergency, call 911 or your local hotline directly.
        </p>
        <button onClick={reset} className="aeris-btn-cta mt-1 w-full">
          Try again
        </button>
        <a href="tel:911" className="aeris-btn-danger w-full">
          Call 911
        </a>
      </div>
    </div>
  )
}
