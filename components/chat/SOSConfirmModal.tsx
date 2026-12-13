"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, CheckCircle2, Loader2, LocateFixed, Phone, Siren } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { getAnonymousSessionId } from "@/lib/utils/anonymous-session";
import {
  clearIpLocationCache,
  detectUserLocation,
  formatCoordinatesLabel,
  type DetectedLocation,
} from "@/lib/location/detect-location";
import { mapInteractionGuard } from "./location-map-guard";

const LocationMapPicker = dynamic(
  async () => (await import("./LocationMapPicker")).LocationMapPicker,
  { ssr: false },
);

const DEFAULT_MAP_CENTER: [number, number] = [121.027802, 14.566146];

type SOSConfirmModalProps = {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string | null;
  /** Called once the SOS report has been dispatched to the dashboard. */
  onDispatched?: (reportId: string) => void;
};

type SosLocation = {
  position: [number, number];
  accuracyM?: number;
  source: "browser" | "ip" | "manual";
  label: string;
  metadata: Record<string, unknown>;
};

type DispatchState = {
  status: "idle" | "dispatching" | "sent" | "error";
  message?: string;
  reportId?: string;
  messageId?: string;
};

async function reverseGeocode(position: [number, number]): Promise<string | null> {
  const [longitude, latitude] = position;
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: latitude.toString(),
    lon: longitude.toString(),
  });

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      {
        cache: "no-store",
        headers: { "accept-language": "en" },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!response.ok) return null;
    const data = await response.json();
    if (typeof data.display_name === "string" && data.display_name.trim().length > 0) {
      return data.display_name;
    }
    return null;
  } catch {
    return null;
  }
}

export function SOSConfirmModal({
  isOpen,
  onClose,
  sessionId,
  onDispatched,
}: SOSConfirmModalProps) {
  const [location, setLocation] = useState<SosLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [reverseGeocoding, setReverseGeocoding] = useState(false);
  const [dispatch, setDispatch] = useState<DispatchState>({ status: "idle" });
  const detectedOnceRef = useRef(false);

  const applyDetected = useCallback((detected: DetectedLocation) => {
    setLocation((current) => {
      // Don't clobber a manually pinned location.
      if (current?.source === "manual" || mapInteractionGuard.active) return current;
      return {
        position: detected.position,
        accuracyM: detected.accuracyM,
        source: detected.source,
        label: detected.label,
        metadata: detected.metadata,
      };
    });
  }, []);

  const detect = useCallback(
    async ({ allowBrowserPrompt = false }: { allowBrowserPrompt?: boolean } = {}) => {
      setLocating(true);
      try {
        const detected = await detectUserLocation({ allowBrowserPrompt });
        if (detected) {
          applyDetected(detected);

          // Resolve a human-readable address for precise (browser) locations.
          if (detected.source === "browser") {
            setReverseGeocoding(true);
            try {
              const label = await reverseGeocode(detected.position);
              if (label) {
                setLocation((current) => {
                  if (!current || current.source === "manual") return current;
                  const [lng, lat] = current.position;
                  if (lng !== detected.position[0] || lat !== detected.position[1]) {
                    return current;
                  }
                  return { ...current, label };
                });
              }
            } finally {
              setReverseGeocoding(false);
            }
          }
        }
      } finally {
        setLocating(false);
      }
    },
    [applyDetected],
  );

  // Auto-detect as soon as the SOS confirmation opens, prompting for precise
  // device location since this is a life-safety dispatch.
  useEffect(() => {
    if (!isOpen) {
      detectedOnceRef.current = false;
      setLocation(null);
      setDispatch({ status: "idle" });
      return;
    }
    if (detectedOnceRef.current) return;
    detectedOnceRef.current = true;
    void detect({ allowBrowserPrompt: true });
  }, [isOpen, detect]);

  const redetect = useCallback(async () => {
    clearIpLocationCache();
    setLocation(null);
    await detect({ allowBrowserPrompt: true });
  }, [detect]);

  const pinFromMap = useCallback(async (position: [number, number]) => {
    const coordinateLabel = formatCoordinatesLabel(position);
    setLocation((current) => ({
      position,
      accuracyM: undefined,
      source: "manual",
      label: `Pinned at ${coordinateLabel}`,
      metadata: {
        ...(current?.metadata ?? {}),
        locationSource: "manual",
        mapPin: {
          latitude: position[1],
          longitude: position[0],
          pinnedAt: new Date().toISOString(),
        },
      },
    }));

    setReverseGeocoding(true);
    try {
      const label = await reverseGeocode(position);
      if (!label) return;
      setLocation((current) => {
        if (!current) return current;
        const [lng, lat] = current.position;
        if (lng !== position[0] || lat !== position[1]) return current;
        return {
          ...current,
          label,
          metadata: { ...current.metadata, reverseGeocodedAddress: label },
        };
      });
    } finally {
      setReverseGeocoding(false);
    }
  }, []);

  const dispatchSOS = useCallback(async () => {
    if (!location) {
      setDispatch({
        status: "error",
        message: "We couldn't determine your location yet. Adjust the pin and try again.",
      });
      return;
    }

    setDispatch({ status: "dispatching" });
    try {
      const description = `AUTONOMOUS SOS — life-threatening emergency. Distress signal activated from AERIS chat. Immediate assistance requested at ${location.label}.`;

      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          category: "SOS",
          description,
          position: location.position,
          locationAccuracyM: location.accuracyM,
          anonymousId: getAnonymousSessionId(),
          sessionId: sessionId ?? undefined,
          metadata: {
            ...location.metadata,
            sos: true,
            autonomous: true,
            source: "sos_button",
            sosTriggeredAt: new Date().toISOString(),
            detectedLocationLabel: location.label,
            locationSource: location.source,
          },
        }),
      });

      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error ?? `SOS dispatch failed (${response.status})`);
      }

      const reportId: string | undefined = body.report?.id;
      const messageId: string | undefined = body.report?.messageId;
      setDispatch({
        status: "sent",
        reportId,
        messageId,
      });
      if (reportId) onDispatched?.(reportId);
    } catch (error) {
      setDispatch({ status: "error", message: (error as Error).message });
    }
  }, [location, sessionId, onDispatched]);

  if (!isOpen) return null;

  const sent = dispatch.status === "sent";

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      layer="sos"
      size="sm"
      title={sent ? "SOS sent to responders" : "Confirm your SOS"}
      subtitle={
        sent
          ? "Your distress signal is live on the AERIS dashboard."
          : "AERIS will send your location as an emergency report."
      }
      icon={sent ? CheckCircle2 : AlertTriangle}
      tone={sent ? "ok" : "danger"}
      closeLabel="Close SOS dialog"
      footer={
        sent ? (
          <>
            <button type="button" className="aeris-btn-soft flex-1 sm:flex-none" onClick={onClose}>
              Done
            </button>
            <button
              type="button"
              className="aeris-btn-danger flex-1 sm:flex-none"
              onClick={() => {
                window.location.href = "tel:911";
              }}
            >
              <Phone className="h-4 w-4" aria-hidden />
              Call 911
            </button>
          </>
        ) : (
          <div className="flex w-full flex-col gap-1.5">
            <button
              type="button"
              className="aeris-btn-danger min-h-[3.25rem] w-full text-body"
              onClick={() => void dispatchSOS()}
              disabled={dispatch.status === "dispatching" || (!location && locating)}
            >
              {dispatch.status === "dispatching" ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                  Sending SOS…
                </>
              ) : (
                <>
                  <Siren className="h-5 w-5" aria-hidden />
                  Send SOS to responders
                </>
              )}
            </button>
            <p className="text-center text-chrome font-semibold text-aeris-muted">
              The flashing light and alarm stay on while SOS is active.
            </p>
          </div>
        )
      }
    >
      {sent ? (
        <div className="flex flex-col gap-4">
          <div className="aeris-notice px-4 py-3" data-tone="ok">
            <p className="aeris-label text-aeris-ok">Report ID</p>
            <p className="mt-1 break-all font-mono text-chrome font-bold text-aeris-ink2">
              {dispatch.messageId ?? dispatch.reportId}
            </p>
            {location && <p className="mt-2 text-chrome font-semibold text-aeris-muted">{location.label}</p>}
          </div>
          <p className="text-body-sm font-semibold text-aeris-ink2">
            Keep the alarm running so responders can find you. To speak to someone now, call 911.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="aeris-label">Your location</span>
            <button
              type="button"
              onClick={() => void redetect()}
              disabled={locating}
              className="aeris-btn-soft min-h-[2.25rem] px-3 text-chrome"
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <LocateFixed className="h-3.5 w-3.5" aria-hidden />
              )}
              {locating ? "Detecting…" : "Detect again"}
            </button>
          </div>

          <div className="aeris-row space-y-2 overflow-hidden p-2">
            <LocationMapPicker
              center={location?.position ?? DEFAULT_MAP_CENTER}
              selected={location?.position}
              onSelect={(position) => void pinFromMap(position)}
            />
            <p className="px-1 text-chrome font-semibold text-aeris-muted">
              Drag the map so the pin sits exactly where help is needed.
            </p>
          </div>

          <div className="aeris-notice px-3 py-2 text-chrome font-bold text-aeris-ink2" data-tone="danger">
            {locating
              ? "Detecting your location…"
              : reverseGeocoding
                ? "Finding the address…"
                : location
                  ? `${location.label}${location.accuracyM ? `, accurate to about ${location.accuracyM} m` : ""}`
                  : "Drag the map to set your exact location."}
          </div>

          {dispatch.status === "error" && (
            <p role="alert" className="aeris-notice px-3 py-2 text-body-sm font-bold text-aeris-danger" data-tone="danger">
              {dispatch.message}
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}
