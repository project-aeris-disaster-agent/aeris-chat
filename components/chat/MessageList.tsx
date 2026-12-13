'use client'

import { memo } from 'react'
import { Message } from '@/types/user'
import { MessageItem } from './MessageItem'
import { IncidentDraftCard, type IncidentDraftCardStatus } from './IncidentDraftCard'
import { ThinkingIndicator } from './ThinkingIndicator'
import type { DraftIncidentReport } from '@/lib/incidents/intent'

export type DraftEntry = {
  draft: DraftIncidentReport
  status: IncidentDraftCardStatus
  draftId?: string
  missingSlots?: string[]
  nextQuestion?: string | null
}

interface MessageListProps {
  messages: Message[]
  isLoading?: boolean
  sessionId?: string | null
  /** Draft proposals keyed by the user-message id that triggered them. */
  draftsByUserMessageId?: Record<string, DraftEntry>
  onDraftStatusChange?: (userMessageId: string, status: IncidentDraftCardStatus) => void
  onDraftRefine?: (draftId: string, answer: string) => Promise<void> | void
  onOpenHotlines?: () => void
  onOpenReportInbox?: () => void
  onStatusUpdate?: (reportId: string | undefined) => void
  onOpenForecast?: () => void
}

function MessageListComponent({
  messages,
  isLoading,
  sessionId,
  draftsByUserMessageId,
  onDraftStatusChange,
  onDraftRefine,
  onOpenHotlines,
  onOpenReportInbox,
  onStatusUpdate,
  onOpenForecast,
}: MessageListProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      {messages.map((message) => {
        const entry =
          message.role === 'user' && draftsByUserMessageId
            ? draftsByUserMessageId[message.id]
            : undefined
        return (
          <div key={message.id}>
            <MessageItem
              message={message}
              onOpenHotlines={onOpenHotlines}
              onOpenReportInbox={onOpenReportInbox}
              onStatusUpdate={onStatusUpdate}
              onOpenForecast={onOpenForecast}
            />
            {entry && (
              <div className="mt-2 flex justify-start pl-10">
                <IncidentDraftCard
                  draft={entry.draft}
                  sessionId={sessionId ?? null}
                  initialStatus={entry.status}
                  onStatusChange={(status) => onDraftStatusChange?.(message.id, status)}
                  draftId={entry.draftId}
                  missingSlots={entry.missingSlots}
                  nextQuestion={entry.nextQuestion}
                  onRefine={onDraftRefine}
                />
              </div>
            )}
          </div>
        )
      })}
      {isLoading && <ThinkingIndicator />}
    </div>
  )
}

export const MessageList = memo(MessageListComponent)

