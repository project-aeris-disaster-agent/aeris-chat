'use client'

import { memo, useMemo } from 'react'
import { Message } from '@/types/user'
import { formatTime } from '@/lib/utils/format'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { FollowUpActions, type FollowUpAction } from './FollowUpActions'
import { Headset, ShieldAlert, CheckCircle2 } from 'lucide-react'
import { AerisAvatar } from './ChatChrome'
import { enrichChildren, type MessageEnrichHandlers } from '@/lib/chat/message-enrichment'

// Plugin arrays are hoisted so they keep a stable identity across renders and
// never cause ReactMarkdown to re-run unnecessarily.
const REMARK_PLUGINS = [remarkGfm]
const REHYPE_PLUGINS = [rehypeHighlight]

// Building the components map is cheap, but recreating it inline on every render
// defeats ReactMarkdown's internal memoization, so we build it once per handler.
function createMarkdownComponents(handlers: MessageEnrichHandlers): Components {
  return {
    p: ({ children }) => <p>{enrichChildren(children, handlers, 'p')}</p>,
    li: ({ children }) => <li>{enrichChildren(children, handlers, 'li')}</li>,
    td: ({ children }) => <td>{enrichChildren(children, handlers, 'td')}</td>,
    strong: ({ children }) => <strong>{enrichChildren(children, handlers, 'strong')}</strong>,
    em: ({ children }) => <em>{enrichChildren(children, handlers, 'em')}</em>,
    // react-markdown v9 no longer passes an `inline` flag; a language-* class
    // marks a fenced block, otherwise it renders as inline code.
    code: ({ node: _node, className, children, ...props }) => {
      const isBlock = /language-(\w+)/.test(className || '')
      return isBlock ? (
        <pre>
          <code className={className} {...props}>
            {children}
          </code>
        </pre>
      ) : (
        <code {...props}>
          {children}
        </code>
      )
    },
  }
}

interface MessageItemProps {
  message: Message
  onOpenHotlines?: () => void
  onOpenReportInbox?: () => void
  onStatusUpdate?: (reportId: string | undefined) => void
  onOpenForecast?: () => void
}

type MessageKind = 'ack' | 'urgent-followup' | 'operator' | 'status-update' | undefined

function readKind(metadata: unknown): MessageKind {
  if (!metadata || typeof metadata !== 'object') return undefined
  const value = (metadata as Record<string, unknown>).kind
  if (
    value === 'ack' ||
    value === 'urgent-followup' ||
    value === 'operator' ||
    value === 'status-update'
  ) {
    return value
  }
  return undefined
}

function readActions(metadata: unknown): FollowUpAction[] {
  if (!metadata || typeof metadata !== 'object') return []
  const raw = (metadata as Record<string, unknown>).actions
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (item): item is FollowUpAction =>
      item === 'hotlines' || item === 'verify_phone' || item === 'status_update',
  )
}

function readString(metadata: unknown, key: string): string | undefined {
  if (!metadata || typeof metadata !== 'object') return undefined
  const value = (metadata as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : undefined
}

function MessageItemComponent({
  message,
  onOpenHotlines,
  onOpenReportInbox,
  onStatusUpdate,
  onOpenForecast,
}: MessageItemProps) {
  const isUser = message.role === 'user'
  const isAssistant = message.role === 'assistant'
  const kind = readKind(message.metadata)
  const markdownComponents = useMemo(
    () => createMarkdownComponents({ onOpenForecast }),
    [onOpenForecast],
  )

  // The markdown parse + syntax highlight is the single most expensive per-message
  // operation; memoizing on the raw content means it only re-runs when the text
  // actually changes, not when an unrelated sibling message updates.
  const renderedContent = useMemo(() => {
    if (!isAssistant) {
      return <p className="whitespace-pre-wrap">{message.content}</p>
    }
    return (
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={markdownComponents}
      >
        {message.content}
      </ReactMarkdown>
    )
  }, [isAssistant, message.content, markdownComponents])

  const time = formatTime(message.created_at)

  if (isUser) {
    return (
      <div className="flex justify-end pl-10">
        <div className="max-w-[85%] md:max-w-[75%]">
          <div className="aeris-bubble-user px-4 py-2.5 text-body-sm font-bold leading-relaxed sm:text-body">
            {renderedContent}
          </div>
          <div className="mt-1 pr-1 text-right text-chrome font-semibold text-aeris-muted">{time}</div>
        </div>
      </div>
    )
  }

  // AERIS (and operator) replies: avatar on the left, white row or tone notice.
  const notice =
    kind === 'urgent-followup'
      ? { tone: 'danger', icon: ShieldAlert, label: 'Urgent follow-up', ink: 'text-aeris-danger' }
      : kind === 'operator'
        ? { tone: 'accent', icon: Headset, label: 'AERIS operator', ink: 'text-aeris-accent' }
        : kind === 'ack'
          ? { tone: 'ok', icon: CheckCircle2, label: 'Report received', ink: 'text-aeris-ok' }
          : null
  const operatorName = kind === 'operator' ? readString(message.metadata, 'operatorName') : undefined

  return (
    <div className="flex items-start gap-2 pr-6 md:pr-16">
      {kind === 'operator' ? (
        <span
          aria-hidden
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white bg-aeris-kicker text-aeris-accent shadow-[0_2px_8px_rgb(15_42_71/0.18)]"
        >
          <Headset className="h-4 w-4" />
        </span>
      ) : (
        <AerisAvatar size="sm" />
      )}
      <div className="min-w-0 max-w-full">
        <div
          className={notice ? 'aeris-notice px-4 py-3 text-aeris-text' : 'aeris-bubble-bot px-4 py-3'}
          data-tone={notice?.tone}
        >
          {notice && (
            <div className={`mb-1.5 flex items-center gap-1.5 aeris-label ${notice.ink}`}>
              <notice.icon className="h-3.5 w-3.5" aria-hidden />
              {notice.label}
              {operatorName && <span className="normal-case tracking-normal text-aeris-muted">· {operatorName}</span>}
            </div>
          )}

          <div className="prose max-w-none">{renderedContent}</div>

          {kind === 'urgent-followup' && (
            <FollowUpActions
              actions={readActions(message.metadata)}
              reportId={readString(message.metadata, 'reportId')}
              reportMessageId={readString(message.metadata, 'reportMessageId')}
              onOpenHotlines={onOpenHotlines}
              onOpenReportInbox={onOpenReportInbox}
              onStatusUpdate={onStatusUpdate}
            />
          )}
        </div>
        <div className="mt-1 pl-1 text-chrome font-semibold text-aeris-muted">
          {kind === 'operator' ? 'Operator' : 'AERIS'} · {time}
        </div>
      </div>
    </div>
  )
}

export const MessageItem = memo(MessageItemComponent)
