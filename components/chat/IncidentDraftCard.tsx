"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Loader2, MapPin, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAnonymousSessionId } from "@/lib/utils/anonymous-session";
import {
  DRAFT_CATEGORIES,
  type DraftCategory,
  type DraftIncidentReport,
} from "@/lib/incidents/intent";

const CATEGORY_LABELS: Record<DraftCategory, string> = {
  flood: "Flood",
  landslide: "Landslide",
  stranded: "Stranded / Rescue Needed",
  SOS: "SOS / Life Threat",
  infra_damage: "Infrastructure Damage",
  power_out: "Power Outage",
  road_closed: "Road Closed",
};

const IP_LOCATION_ACCURACY_M = 25000;

type DetectedLocation = {
  position: [number, number];
  accuracyM?: number;
  source: "browser" | "ip";
  label: string;
  metadata: Record<string, unknown>;
};

async function getBrowserLocation(): Promise<DetectedLocation | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const longitude = Number(position.coords.longitude.toFixed(6));
        const latitude = Number(position.coords.latitude.toFixed(6));
        resolve({
          position: [longitude, latitude],
          accuracyM: Math.round(position.coords.accuracy),
          source: "browser",
          label: "Precise device location detected",
          metadata: {
            geolocation: { source: "browser", accuracyM: Math.round(position.coords.accuracy) },
          },
        });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  });
}

type SystemMessagePayload = {
  sessionId: string;
  role: "assistant" | "system";
  content: string;
  metadata: Record<string, unknown>;
};

async function postSystemMessage(payload: SystemMessagePayload): Promise<void> {
  try {
    await fetch("/api/chat/system-message", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...payload,
        anonymousId: getAnonymousSessionId(),
      }),
    });
  } catch {
    // Best-effort: never block the UI on the ack write.
  }
}

function buildAckContent(input: {
  urgent: boolean;
  reportMessageId: string | undefined;
  category: string;
}): string {
  const idTag = input.reportMessageId ? ` (ref: ${input.reportMessageId})` : "";
  if (input.urgent) {
    return [
      `AERIS received your URGENT report${idTag}.`,
      "Operators have been notified and your incident has been broadcast to the response panel.",
      "Stay where you are if it is safe. Reply here with any update.",
    ].join(" ");
  }
  return [
    `AERIS received your ${input.category} report${idTag}.`,
    "It has been queued for review. You will see status updates here.",
  ].join(" ");
}

async function getIpLocation(): Promise<DetectedLocation | null> {
  try {
    const res = await fetch("/api/location", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    const longitude = Number(data.position?.[0]);
    const latitude = Number(data.position?.[1]);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;
    return {
      position: [longitude, latitude],
      accuracyM: typeof data.accuracyM === "number" ? data.accuracyM : IP_LOCATION_ACCURACY_M,
      source: "ip",
      label: typeof data.label === "string" && data.label ? data.label : "Approximate IP location detected",
      metadata: typeof data.metadata === "object" && data.metadata ? data.metadata : {},
    };
  } catch {
    return null;
  }
}

export type IncidentDraftCardStatus =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "submitted"; reportId: string; messageId?: string }
  | { kind: "cancelled" }
  | { kind: "error"; message: string };

export type ReportLifeCycleStatus = {
  state: "received" | "reviewing" | "dispatched" | "resolved" | "rejected";
  label: string;
  aiPriority?: string | null;
  onchainMintStatus?: string | null;
  onchainTxHash?: string | null;
  explorerUrl?: string | null;
};

type IncidentDraftCardProps = {
  draft: DraftIncidentReport;
  sessionId: string | null;
  /** Persisted final status of this draft. Once non-idle the card is read-only. */
  initialStatus?: IncidentDraftCardStatus;
  /** Called whenever the persisted status changes (parent should persist to storage). */
  onStatusChange?: (status: IncidentDraftCardStatus) => void;
  /** Slots still missing - when present, the card shows the clarification question instead of the confirm panel. */
  missingSlots?: string[];
  nextQuestion?: string | null;
  /** Persisted draft id (for refine API). */
  draftId?: string;
  /** Called when the user provides an answer to the clarification question. */
  onRefine?: (draftId: string, answer: string) => Promise<void> | void;
};

export function IncidentDraftCard({
  draft,
  sessionId,
  initialStatus,
  onStatusChange,
  missingSlots,
  nextQuestion,
  draftId,
  onRefine,
}: IncidentDraftCardProps) {
  const [refineAnswer, setRefineAnswer] = React.useState("");
  const [refining, setRefining] = React.useState(false);
  const needsClarification = (missingSlots?.length ?? 0) > 0;
  const [editing, setEditing] = React.useState(false);
  const [category, setCategory] = React.useState<DraftCategory>(draft.category);
  const [description, setDescription] = React.useState(draft.description);
  const [locationHint, setLocationHint] = React.useState(draft.locationHint ?? "");
  const [status, setStatus] = React.useState<IncidentDraftCardStatus>(initialStatus ?? { kind: "idle" });
  const [lifecycle, setLifecycle] = React.useState<ReportLifeCycleStatus | null>(null);

  const updateStatus = React.useCallback(
    (next: IncidentDraftCardStatus) => {
      setStatus(next);
      onStatusChange?.(next);
    },
    [onStatusChange],
  );

  const isTerminalOrBusy =
    status.kind === "submitted" || status.kind === "cancelled" || status.kind === "submitting";

  // Phase 4.4: poll /api/reports/[id]/status for up to 5 minutes after the
  // user confirms the report. Stops early if we reach a terminal state
  // (resolved/rejected/minted) or if the report transitions on-chain.
  React.useEffect(() => {
    if (status.kind !== "submitted") return;
    const reportId = status.reportId;
    if (!reportId || reportId === "unknown") return;

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const startedAt = Date.now();
    const maxDurationMs = 5 * 60 * 1000;

    const tick = async () => {
      if (cancelled) return;
      try {
        const url = `/api/reports/${reportId}/status?anonymousId=${encodeURIComponent(getAnonymousSessionId())}`;
        const res = await fetch(url, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data && !cancelled) {
            const next: ReportLifeCycleStatus = {
              state: data.status,
              label: data.statusLabel,
              aiPriority: data.aiPriority,
              onchainMintStatus: data?.onchain?.mintStatus ?? null,
              onchainTxHash: data?.onchain?.txHash ?? null,
              explorerUrl: data?.onchain?.explorerUrl ?? null,
            };
            setLifecycle(next);

            const onChainDone =
              next.onchainMintStatus === "minted" ||
              next.onchainMintStatus === "failed";
            const terminal =
              next.state === "resolved" ||
              next.state === "rejected" ||
              (next.state === "dispatched" && onChainDone);
            if (terminal) return;
          }
        }
      } catch {
        // Network errors: continue polling.
      }
      if (cancelled) return;
      if (Date.now() - startedAt > maxDurationMs) return;
      timeoutId = setTimeout(tick, 15_000);
    };

    void tick();

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [status]);

  const handleCancel = () => {
    if (isTerminalOrBusy) return;
    updateStatus({ kind: "cancelled" });
  };

  const handleConfirm = async () => {
    if (isTerminalOrBusy) return;
    updateStatus({ kind: "submitting" });

    const browser = await getBrowserLocation();
    const detected = browser ?? (await getIpLocation());
    if (!detected) {
      updateStatus({
        kind: "error",
        message: "Could not detect a location for this report. Open the report form to set it manually.",
      });
      return;
    }

    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          category,
          description: description.trim(),
          position: detected.position,
          locationAccuracyM: detected.accuracyM,
          anonymousId: getAnonymousSessionId(),
          sessionId: sessionId ?? undefined,
          metadata: {
            ...detected.metadata,
            source: "chat_agent_draft",
            agentDraft: {
              urgent: draft.urgent,
              suggestedSeverity: draft.suggestedSeverity,
              confidence: draft.confidence,
              locationHint: locationHint.trim() || draft.locationHint,
            },
          },
        }),
      });

      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = typeof body?.error === "string" ? body.error : `Report failed (${response.status})`;
        updateStatus({ kind: "error", message });
        return;
      }

      const report = body?.report ?? {};
      const reportId = typeof report.id === "string" ? report.id : "unknown";
      const reportMessageId =
        typeof report.messageId === "string" ? report.messageId : undefined;

      updateStatus({
        kind: "submitted",
        reportId,
        messageId: reportMessageId,
      });

      // Fire-and-forget chat-thread acknowledgements (Phase 4.1 + 4.2).
      if (sessionId) {
        void postSystemMessage({
          sessionId,
          role: "assistant",
          content: buildAckContent({
            urgent: draft.urgent,
            reportMessageId,
            category,
          }),
          metadata: {
            kind: "ack",
            reportId,
            reportMessageId,
            urgent: draft.urgent,
            category,
          },
        });

        if (draft.urgent) {
          void postSystemMessage({
            sessionId,
            role: "assistant",
            content:
              "While responders are mobilising, please tap the actions below.",
            metadata: {
              kind: "urgent-followup",
              reportId,
              reportMessageId,
              actions: ["hotlines", "verify_phone", "status_update"],
            },
          });
        }
      }
    } catch (err) {
      updateStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Failed to submit report.",
      });
    }
  };

  const severityTone =
    draft.suggestedSeverity === "critical" || draft.urgent ? "danger" : "warm";

  return (
    <div
      className="aeris-notice my-2 max-w-3xl p-4 text-aeris-text"
      data-tone={severityTone}
      role="region"
      aria-label="AERIS proposed incident report"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle
          className={`mt-0.5 h-5 w-5 flex-shrink-0 ${
            draft.urgent ? "text-aeris-danger" : "text-aeris-warn"
          }`}
        />
        <div className="flex-1">
          <p className="aeris-label text-aeris-text">
            AERIS detected a possible incident
            {draft.urgent && (
              <span className="aeris-kicker ml-2 px-2 py-0.5" data-tone="danger">
                Urgent
              </span>
            )}
          </p>
          <p className="mt-0.5 text-chrome font-semibold text-aeris-muted">
            Severity: {draft.suggestedSeverity} · Confidence: {(draft.confidence * 100).toFixed(0)}%
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-3 text-body-sm font-semibold">
        {editing ? (
          <>
            <label className="block">
              <span className="aeris-label">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DraftCategory)}
                disabled={isTerminalOrBusy}
                className="aeris-input mt-1 block w-full px-3 py-2 text-base"
              >
                {DRAFT_CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {CATEGORY_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="aeris-label">Description</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={isTerminalOrBusy}
                rows={3}
                className="aeris-input mt-1 block w-full px-3 py-2 text-base"
              />
            </label>
            <label className="block">
              <span className="aeris-label">Location hint (optional)</span>
              <Input
                value={locationHint}
                onChange={(e) => setLocationHint(e.target.value)}
                disabled={isTerminalOrBusy}
                placeholder="e.g. Marikina, near Nangka bridge"
                className="mt-1"
              />
            </label>
          </>
        ) : (
          <>
            <p>
              <span className="font-semibold">{CATEGORY_LABELS[category]}</span> · {description}
            </p>
            {locationHint && (
              <p className="flex items-center gap-1 text-chrome font-bold text-aeris-ink2">
                <MapPin className="h-3 w-3" />
                {locationHint}
              </p>
            )}
          </>
        )}
      </div>

      {status.kind === "error" && (
        <p role="alert" className="mt-3 rounded-[10px] bg-aeris-red-bg px-3 py-2 text-chrome font-bold text-aeris-danger">
          {status.message}
        </p>
      )}
      {status.kind === "submitted" && (
        <div className="mt-3 space-y-2">
          <p className="flex items-center gap-1 rounded-[10px] bg-aeris-green-bg px-3 py-2 text-chrome font-bold text-aeris-ok">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Report submitted to AERIS (id: {status.reportId.slice(0, 8)})
          </p>
          {lifecycle && (
            <div className="flex flex-wrap items-center gap-1.5 text-chrome">
              <span
                className={`rounded-full px-2.5 py-0.5 font-extrabold ${
                  lifecycle.state === "resolved"
                    ? "bg-aeris-green-bg text-aeris-ok"
                    : lifecycle.state === "rejected"
                      ? "bg-aeris-elev text-aeris-muted"
                      : lifecycle.state === "reviewing"
                        ? "bg-aeris-warm-bg text-aeris-warn"
                        : "bg-aeris-kicker text-aeris-kicker-ink"
                }`}
              >
                {lifecycle.label}
              </span>
              {lifecycle.onchainMintStatus && lifecycle.onchainMintStatus !== "not_started" && (
                <span className="rounded-full bg-aeris-elev px-2.5 py-0.5 font-mono font-bold text-aeris-ink2">
                  on-chain: {lifecycle.onchainMintStatus}
                </span>
              )}
              {lifecycle.explorerUrl && (
                <a
                  href={lifecycle.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full bg-aeris-elev px-2.5 py-0.5 font-mono font-bold text-aeris-accent underline"
                >
                  view on-chain
                </a>
              )}
            </div>
          )}
        </div>
      )}
      {status.kind === "cancelled" && (
        <p className="mt-3 rounded-[10px] bg-aeris-elev px-3 py-2 text-chrome font-semibold text-aeris-muted">
          Draft dismissed. You can still file the report manually from the report form.
        </p>
      )}

      {status.kind !== "submitted" &&
        status.kind !== "cancelled" &&
        needsClarification &&
        nextQuestion && (
          <div className="mt-4 rounded-[12px] border-2 border-dashed border-aeris-warm/60 bg-aeris-panel-solid/70 p-3">
            <p className="aeris-label text-aeris-warn">
              One more detail
            </p>
            <p className="mt-1 text-sm">{nextQuestion}</p>
            <form
              className="mt-2 flex items-center gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!draftId || !onRefine) return;
                const answer = refineAnswer.trim();
                if (!answer) return;
                setRefining(true);
                try {
                  await onRefine(draftId, answer);
                  setRefineAnswer("");
                } finally {
                  setRefining(false);
                }
              }}
            >
              <Input
                value={refineAnswer}
                onChange={(e) => setRefineAnswer(e.target.value)}
                placeholder="Your answer"
                disabled={refining || !draftId || !onRefine}
              />
              <Button
                type="submit"
                size="sm"
                disabled={refining || refineAnswer.trim().length === 0 || !draftId || !onRefine}
              >
                {refining ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  "Send"
                )}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleCancel}
                disabled={refining}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </form>
            <p className="mt-2 text-chrome font-semibold text-aeris-muted">
              You can also click <strong>Confirm &amp; send report</strong> below to submit without
              this detail.
            </p>
          </div>
        )}

      {status.kind !== "submitted" && status.kind !== "cancelled" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={handleConfirm}
            disabled={status.kind === "submitting" || description.trim().length < 4}
            className={draft.urgent ? "aeris-btn-danger" : "aeris-btn-warm"}
          >
            {status.kind === "submitting" ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Submitting…
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                Confirm &amp; send report
              </>
            )}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setEditing((v) => !v)}
            disabled={status.kind === "submitting"}
          >
            <Pencil className="mr-1.5 h-3.5 w-3.5" />
            {editing ? "Done editing" : "Edit"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleCancel}
            disabled={status.kind === "submitting"}
          >
            <X className="mr-1.5 h-3.5 w-3.5" />
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
