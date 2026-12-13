"use client";

import React from "react";
import Image from "next/image";
import { AlertCircle, RefreshCw, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import aerisLogoLockup from "@/assets/AERIS Logo@5x.png";

import { SOSButton } from "@/components/chat/SOSButton";
import { QuickActionsNav } from "@/components/chat/BottomNavBar";
import {
  ChatComposer,
  ChatEmptyState,
  ChatStatusStrip,
  ChatTopBar,
  type Suggestion,
} from "@/components/chat/ChatChrome";
import { ChatMenuSheet } from "@/components/chat/ChatMenuSheet";
import { EmergencyHotlinesModal } from "@/components/chat/EmergencyHotlinesModal";
import { SOSConfirmModal } from "@/components/chat/SOSConfirmModal";
import { DonationWalletModal } from "@/components/chat/DonationWalletModal";
import { ForecastPanelModal } from "@/components/chat/ForecastPanelModal";
import { MapPanelModal } from "@/components/chat/MapPanelModal";
import { NewsPanelModal } from "@/components/chat/NewsPanelModal";
import { ReportIncidentModal } from "@/components/chat/ReportIncidentModal";
import { IncidentDetectionPopup } from "@/components/chat/IncidentDetectionPopup";
import { ReportInboxModal } from "@/components/chat/ReportInboxModal";
import { MessageList } from "@/components/chat/MessageList";
import { useBannerLocation } from "@/hooks/useBannerLocation";
import { useChat } from "@/hooks/useChat";
import { useSessions } from "@/hooks/useSessions";
import { toChatLocationPayload } from "@/lib/chat/location-payload";
import { detectIncidentIntent, type DraftIncidentReport } from "@/lib/incidents/intent";

type DraftApiResponse = {
  matched: boolean;
  draft: DraftIncidentReport | null;
  draftId?: string;
  missingSlots?: string[];
  nextQuestion?: string | null;
};

async function fetchIncidentDraft(input: {
  message: string;
  sessionId: string | null;
  userMessageId: string;
  anonymousId: string;
}): Promise<DraftApiResponse | null> {
  try {
    const res = await fetch("/api/incidents/draft", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as DraftApiResponse;
    return body;
  } catch {
    return null;
  }
}

export function Chatbot() {
  const [isSOSActive, setIsSOSActive] = React.useState(false);
  const [isSOSReportOpen, setIsSOSReportOpen] = React.useState(false);
  const sosWasActiveRef = React.useRef(false);

  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const [isHotlinesModalOpen, setIsHotlinesModalOpen] = React.useState(false);
  const [isDonationModalOpen, setIsDonationModalOpen] = React.useState(false);
  const [isForecastPanelOpen, setIsForecastPanelOpen] = React.useState(false);
  const [isMapPanelOpen, setIsMapPanelOpen] = React.useState(false);
  const [isNewsPanelOpen, setIsNewsPanelOpen] = React.useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = React.useState(false);
  const [isReportInboxOpen, setIsReportInboxOpen] = React.useState(false);
  const [reportInboxRefreshKey, setReportInboxRefreshKey] = React.useState(0);

  const [errorPopup, setErrorPopup] = React.useState<{
    message: string;
    detail?: string;
    /** The text the user tried to send, so they can retry without retyping. */
    retry?: string;
  } | null>(null);

  const threadRef = React.useRef<HTMLDivElement>(null);
  const messagesEndRef = React.useRef<HTMLDivElement>(null);
  const [messageInput, setMessageInput] = React.useState("");
  const [currentSessionId, setCurrentSessionId] = React.useState<string | null>(null);
  const [pendingPhotoFile, setPendingPhotoFile] = React.useState<File | null>(null);
  const photoInputRef = React.useRef<HTMLInputElement>(null);
  // Guided incident-detection flow (popup) state.
  const [detectedDraft, setDetectedDraft] = React.useState<DraftIncidentReport | null>(null);
  const [isDetectionPopupOpen, setIsDetectionPopupOpen] = React.useState(false);
  const [pendingReportDraft, setPendingReportDraft] = React.useState<DraftIncidentReport | null>(null);
  const [startReportTutorial, setStartReportTutorial] = React.useState(false);
  // Phase 5.1: queue of user-message contents that the intent heuristic flagged
  // as incident-worthy. As soon as each matching user message surfaces from
  // the messages query, we kick off /api/incidents/draft with its id so the
  // draft is persisted server-side.
  const [pendingIntents, setPendingIntents] = React.useState<string[]>([]);
  const draftFetchedForMessageId = React.useRef<Set<string>>(new Set());
  // Chat hooks
  const { sessions, createSession, isLoading: sessionsLoading } = useSessions();
  const { messages, sendMessage, isLoading: messagesLoading, isSending } = useChat(currentSessionId);
  const { metadataLine, locationLine, isDetecting, hasAccurateLocation, detectedLocation, redetect } = useBannerLocation();

  const didInitialScrollRef = React.useRef(false);
  React.useEffect(() => {
    didInitialScrollRef.current = false;
  }, [currentSessionId]);

  // Auto-scroll to the newest message: jump on first load, then smooth-scroll
  // only when the user is already near the bottom, so reading history is
  // never interrupted.
  React.useEffect(() => {
    const viewport = threadRef.current;
    if (!viewport) return;

    if (!didInitialScrollRef.current) {
      if (messages.length === 0) return;
      viewport.scrollTop = viewport.scrollHeight;
      didInitialScrollRef.current = true;
      return;
    }

    const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    if (distanceFromBottom < 160) {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior: "smooth" });
    }
  }, [messages]);

  // Phase 5.1: mark already-drafted messages on session load so we don't
  // re-trigger the detection pop-up for incidents handled earlier.
  React.useEffect(() => {
    if (!currentSessionId) return;
    let cancelled = false;
    void fetch(`/api/incidents/drafts?sessionId=${encodeURIComponent(currentSessionId)}`, {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (cancelled || !body || !Array.isArray(body.drafts)) return;
        for (const row of body.drafts) {
          if (row.user_message_id) {
            draftFetchedForMessageId.current.add(row.user_message_id);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [currentSessionId]);

  // Phase 5.1: when a queued intent finally surfaces as a user message in
  // messages, fire the draft request with that message's id so the persisted
  // draft links back to the chat thread.
  React.useEffect(() => {
    if (pendingIntents.length === 0) return;
    const remaining: string[] = [];
    for (const content of pendingIntents) {
      const trimmed = content.trim();
      const match = [...messages].reverse().find(
        (m) =>
          m.role === 'user' &&
          m.content.trim() === trimmed &&
          !m.id.startsWith('optimistic-'),
      );
      if (!match) {
        remaining.push(content);
        continue;
      }
      if (draftFetchedForMessageId.current.has(match.id)) continue;
      draftFetchedForMessageId.current.add(match.id);

      const anonymousId =
        typeof window !== 'undefined' ? localStorage.getItem('aeris_anonymous_session_id') ?? '' : '';

      void fetchIncidentDraft({
        message: trimmed,
        sessionId: currentSessionId,
        userMessageId: match.id,
        anonymousId,
      })
        .then((result) => {
          if (!result?.matched || !result.draft) return;
          const draft = result.draft as DraftIncidentReport;
          // Launch the guided pop-up flow (detect -> photo -> report form).
          setDetectedDraft(draft);
          setIsDetectionPopupOpen(true);
        })
        .catch(() => undefined);
    }
    if (remaining.length !== pendingIntents.length) {
      setPendingIntents(remaining);
    }
  }, [messages, pendingIntents, currentSessionId]);

  // Initialize session on mount
  React.useEffect(() => {
    if (!sessionsLoading && sessions.length === 0 && !currentSessionId) {
      handleNewSession();
    } else if (sessions.length > 0 && !currentSessionId) {
      setCurrentSessionId(sessions[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions.length, sessionsLoading]);

  const handleNewSession = async () => {
    try {
      const newSession = await createSession(undefined);
      if (newSession) {
        setCurrentSessionId(newSession.id);
      }
    } catch (error) {
      console.error('Error creating session:', error);
    }
  };

  // When SOS mode is activated (via the bottom-nav SOS button or the top-left
  // toggle), open the autonomous SOS dispatch flow so AERIS files a live
  // emergency report after the user confirms their location. Deactivating SOS
  // closes the dispatch dialog.
  React.useEffect(() => {
    if (isSOSActive && !sosWasActiveRef.current) {
      setIsSOSReportOpen(true);
    } else if (!isSOSActive && sosWasActiveRef.current) {
      setIsSOSReportOpen(false);
    }
    sosWasActiveRef.current = isSOSActive;
  }, [isSOSActive]);

  const handlePhotoCaptured = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    setPendingPhotoFile(file);
    setIsReportModalOpen(true);
  }, []);

  // Step 1-2 of the guided flow finished: open the report form (step 3) with
  // the captured photo + detected draft pre-populated, then run the tutorial.
  const handleDetectionProceed = React.useCallback(
    (photoFile: File | null) => {
      setIsDetectionPopupOpen(false);
      setPendingPhotoFile(photoFile);
      setPendingReportDraft(detectedDraft);
      setStartReportTutorial(true);
      setIsReportModalOpen(true);
    },
    [detectedDraft],
  );

  const handleDetectionDismiss = React.useCallback(() => {
    setIsDetectionPopupOpen(false);
    setDetectedDraft(null);
  }, []);

  // Stable handlers passed into the memoized MessageList so it only re-renders
  // when the messages themselves change.
  const handleOpenHotlines = React.useCallback(() => setIsHotlinesModalOpen(true), []);
  const handleOpenReportInbox = React.useCallback(() => setIsReportInboxOpen(true), []);
  const handleOpenForecast = React.useCallback(() => setIsForecastPanelOpen(true), []);
  const handleStatusUpdate = React.useCallback((reportId: string | undefined) => {
    if (!reportId) return;
    setMessageInput((prev) =>
      prev ? prev : `Status update for report ${reportId.slice(0, 8)}: `,
    );
  }, []);

  // Handle form submission
  const handleSubmit = async () => {
    if (!messageInput.trim() || isSending || messagesLoading) {
      return;
    }

    const messageToSend = messageInput.trim();
    setMessageInput("");
    await submitMessage(messageToSend);
  };

  /**
   * Shared send path for the composer and the error popup's Retry button, so a
   * failed message can be re-sent without the user retyping it.
   */
  const submitMessage = async (messageToSend: string) => {
    if (!messageToSend || isSending || messagesLoading) return;
    setErrorPopup(null);

    try {
      let sessionId = currentSessionId;
      if (!sessionId) {
        // Create session if none exists
        const newSession = await createSession(undefined);
        if (newSession) {
          sessionId = newSession.id;
          setCurrentSessionId(sessionId);
        } else {
          throw new Error('Failed to create session');
        }
      }
      
      if (sessionId) {
        const intent = detectIncidentIntent(messageToSend);
        if (intent.match) {
          setPendingIntents((prev) => [...prev, messageToSend]);
        }

        await sendMessage(messageToSend, sessionId, toChatLocationPayload(detectedLocation));
      }
    } catch (error) {
      console.error('Error sending message:', error);
      // Restore message on error
      setMessageInput(messageToSend);
      const rawMessage =
        error instanceof Error
          ? error.message
          : typeof error === "string"
          ? error
          : 'Failed to send message';
      const normalized = rawMessage.toLowerCase();
      const backendUnavailable = [
        'llm backend',
        'backend service is currently unavailable',
        'unable to connect to backend service',
        'backend api is not configured',
        'request timeout',
        // The server reports timeouts as "...timed out after 45000ms"; without
        // this the most common failure fell through to the "maintenance" copy.
        'timed out',
        'took too long',
        'failed to fetch',
        'networkerror',
        'load failed',
        '503',
        '504',
      ].some((fragment) => normalized.includes(fragment));

      // Plain words for the person; the support codes stay in the console.
      const message = backendUnavailable
        ? "Couldn't reach AERIS. Check your connection and try again."
        : "AERIS couldn't answer just now. Please try again in a moment.";
      console.error(
        `[chat] send failed (${backendUnavailable ? '#6656 unreachable' : '#6657 server error'}):`,
        rawMessage,
      );

      setErrorPopup({
        message,
        detail: rawMessage,
        // Let the user re-send without retyping (task 4).
        retry: messageToSend,
      });
    }
  };

  React.useEffect(() => {
    if (!errorPopup) return;
    // A retryable failure stays until the user acts on it. Auto-dismissing the
    // only affordance for recovering a lost message meant a user who glanced
    // away lost it silently — bad on a weak connection during a storm.
    if (errorPopup.retry) return;
    const timer = window.setTimeout(() => setErrorPopup(null), 6000);
    return () => window.clearTimeout(timer);
  }, [errorPopup]);

  const handleSuggestion = (suggestion: Suggestion) => {
    if (suggestion.kind === "ask") {
      void submitMessage(suggestion.prompt);
    } else if (suggestion.kind === "report") {
      setIsReportModalOpen(true);
    } else {
      setIsHotlinesModalOpen(true);
    }
  };

  const showEmptyState = messages.length === 0 && !isSending && !messagesLoading;

  return (
    <>
      <div className="relative flex h-full w-full flex-col overflow-hidden">
        {/* Send-failure notice: stays until acted on when the message can be retried. */}
        <AnimatePresence>
          {errorPopup && (
            <motion.div
              key="chatbot-error-popup"
              initial={{ y: -32, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -32, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
              className="pointer-events-none fixed inset-x-0 z-alert flex justify-center px-3"
              style={{ top: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
            >
              <div
                role="alert"
                className="aeris-notice pointer-events-auto flex w-full max-w-md items-start gap-3 px-4 py-3 shadow-pop"
                data-tone="danger"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-aeris-danger" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-body-sm font-extrabold text-aeris-text">{errorPopup.message}</p>
                  {errorPopup.retry && (
                    <>
                      <p className="mt-1 line-clamp-2 text-chrome font-semibold text-aeris-ink2">
                        Your message wasn&apos;t sent: &ldquo;{errorPopup.retry}&rdquo;
                      </p>
                      <p className="mt-1 text-chrome font-extrabold text-aeris-danger">In an emergency, call 911.</p>
                      <button
                        type="button"
                        onClick={() => {
                          const text = errorPopup.retry;
                          if (text) void submitMessage(text);
                        }}
                        disabled={isSending}
                        className="aeris-btn-soft mt-2 min-h-[2.25rem] text-chrome"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                        Try again
                      </button>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setErrorPopup(null)}
                  className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-aeris-muted transition-colors hover:bg-aeris-elev hover:text-aeris-text"
                  aria-label="Close error message"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* SOS: flashing screen, alarm, torch and the Stop control. */}
        <SOSButton isActive={isSOSActive} onToggleSOS={() => setIsSOSActive((prev) => !prev)} />

        {isSOSActive && (
          <div className="pointer-events-none fixed inset-0 z-sos-logo flex flex-col items-center justify-center px-6 text-center">
            <Image
              src={aerisLogoLockup}
              alt="A.E.R.I.S."
              width={4587}
              height={1214}
              className="mb-3 h-24 w-auto max-h-[min(40vh,280px)] max-w-[min(92vw,720px)] object-contain md:h-32 lg:h-44"
            />
            <p className="aeris-kicker" data-tone="danger">
              SOS active · alarm and light on
            </p>
          </div>
        )}

        <div className="mx-auto flex h-full w-full max-w-3xl flex-col gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-4">
          <ChatTopBar onOpenInbox={() => setIsReportInboxOpen(true)} onOpenMenu={() => setIsMenuOpen(true)} />

          <ChatStatusStrip
            locationLine={locationLine}
            isDetecting={isDetecting}
            hasAccurateLocation={hasAccurateLocation}
            onRedetect={() => void redetect()}
            onOpenForecast={() => setIsForecastPanelOpen(true)}
          />

          <div
            ref={threadRef}
            id="chat"
            className="-mx-3 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 md:-mx-4 md:px-4"
            aria-live="polite"
            aria-busy={messagesLoading || isSending}
          >
            {messagesLoading ? (
              <div className="flex flex-col gap-3 py-4" aria-label="Loading conversation">
                <div className="aeris-skeleton ml-auto h-12 w-2/3" />
                <div className="aeris-skeleton h-24 w-5/6" />
                <div className="aeris-skeleton ml-auto h-10 w-1/2" />
              </div>
            ) : showEmptyState ? (
              <div className="flex min-h-full flex-col justify-end">
                <ChatEmptyState onSuggestion={handleSuggestion} disabled={isSending} />
              </div>
            ) : (
              <div className="py-3">
                <MessageList
                  messages={messages}
                  isLoading={isSending}
                  sessionId={currentSessionId}
                  onOpenHotlines={handleOpenHotlines}
                  onOpenReportInbox={handleOpenReportInbox}
                  onOpenForecast={handleOpenForecast}
                  onStatusUpdate={handleStatusUpdate}
                />
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handlePhotoCaptured}
          />
          <ChatComposer
            value={messageInput}
            onChange={setMessageInput}
            onSubmit={() => void handleSubmit()}
            onCamera={() => photoInputRef.current?.click()}
            isSending={isSending}
            disabled={messagesLoading}
          />

          <QuickActionsNav
            className="mt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
            onOpenMap={() => setIsMapPanelOpen(true)}
            onOpenHotlines={() => setIsHotlinesModalOpen(true)}
            onActivateSOS={() => setIsSOSActive(true)}
            onOpenReport={() => setIsReportModalOpen(true)}
            onOpenNews={() => setIsNewsPanelOpen(true)}
          />
        </div>
      </div>

      <ChatMenuSheet
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onNewChat={() => void handleNewSession()}
        onOpenInbox={() => setIsReportInboxOpen(true)}
        onOpenDonate={() => setIsDonationModalOpen(true)}
        onRedetect={() => void redetect()}
      />

      {/* Emergency Hotlines Modal */}
      <EmergencyHotlinesModal
        isOpen={isHotlinesModalOpen}
        onClose={() => setIsHotlinesModalOpen(false)}
        position={detectedLocation?.position ?? null}
      />

      {/* Autonomous SOS dispatch — confirm location & send emergency report */}
      <SOSConfirmModal
        isOpen={isSOSReportOpen}
        onClose={() => setIsSOSReportOpen(false)}
        sessionId={currentSessionId}
        onDispatched={() => setReportInboxRefreshKey((key) => key + 1)}
      />

      {/* Donation Wallet Modal */}
      <DonationWalletModal
        isOpen={isDonationModalOpen}
        onClose={() => setIsDonationModalOpen(false)}
      />

      {/* PANAHON / PAGASA forecast popup panel */}
      <ForecastPanelModal
        isOpen={isForecastPanelOpen}
        onClose={() => setIsForecastPanelOpen(false)}
      />

      <MapPanelModal
        isOpen={isMapPanelOpen}
        onClose={() => setIsMapPanelOpen(false)}
      />

      <NewsPanelModal
        isOpen={isNewsPanelOpen}
        onClose={() => setIsNewsPanelOpen(false)}
      />

      <IncidentDetectionPopup
        isOpen={isDetectionPopupOpen}
        draft={detectedDraft}
        onDismiss={handleDetectionDismiss}
        onProceed={handleDetectionProceed}
      />

      <ReportIncidentModal
        isOpen={isReportModalOpen}
        onClose={() => {
          setIsReportModalOpen(false);
          setStartReportTutorial(false);
          setPendingReportDraft(null);
          setDetectedDraft(null);
        }}
        sessionId={currentSessionId}
        onSubmitted={() => setReportInboxRefreshKey((key) => key + 1)}
        initialPhotoFile={pendingPhotoFile}
        onInitialPhotoConsumed={() => setPendingPhotoFile(null)}
        initialDraft={
          pendingReportDraft
            ? {
                category: pendingReportDraft.category,
                description: pendingReportDraft.description,
                locationHint: pendingReportDraft.locationHint,
              }
            : null
        }
        onInitialDraftConsumed={() => setPendingReportDraft(null)}
        startTutorial={startReportTutorial}
      />

      <ReportInboxModal
        isOpen={isReportInboxOpen}
        onClose={() => setIsReportInboxOpen(false)}
        refreshKey={reportInboxRefreshKey}
      />
    </>
  );
}
