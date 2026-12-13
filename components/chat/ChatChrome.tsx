"use client";

import React from "react";
import Image from "next/image";
import {
  ArrowUp,
  Backpack,
  Camera,
  CloudSun,
  Inbox,
  Loader2,
  MapPin,
  Menu,
  Phone,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";

import aerisGlyph from "@/assets/AERIS Glyph@5x.png";
import { cn } from "@/lib/utils";

/* ----------------------------------------------------------------------------
 * Brand bar: glyph, name, report inbox and menu. The game's floating white pill.
 * ------------------------------------------------------------------------- */

export function ChatTopBar({
  onOpenInbox,
  onOpenMenu,
}: {
  onOpenInbox: () => void;
  onOpenMenu: () => void;
}) {
  return (
    <header className="aeris-pill-surface flex items-center gap-3 rounded-[22px] py-2 pl-2.5 pr-2">
      <Image src={aerisGlyph} alt="" width={36} height={41} priority className="h-9 w-auto shrink-0" />
      <div className="min-w-0 flex-1 leading-none">
        <h1 className="text-body-lg font-black tracking-wide text-aeris-text">AERIS</h1>
        <p className="mt-1 truncate text-chrome font-extrabold text-aeris-muted">bagyo.app emergency chat</p>
      </div>
      <button type="button" onClick={onOpenInbox} className="aeris-round" aria-label="Open my reports">
        <Inbox className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={onOpenMenu} className="aeris-round" aria-label="Open menu">
        <Menu className="h-5 w-5" aria-hidden />
      </button>
    </header>
  );
}

/* ----------------------------------------------------------------------------
 * Status strip: where AERIS thinks you are (tap to re-detect) and the forecast.
 * ------------------------------------------------------------------------- */

export function ChatStatusStrip({
  locationLine,
  isDetecting,
  hasAccurateLocation,
  onRedetect,
  onOpenForecast,
}: {
  locationLine: string;
  isDetecting: boolean;
  hasAccurateLocation: boolean;
  onRedetect: () => void;
  onOpenForecast: () => void;
}) {
  // "Quezon City, Metro Manila · 14.65, 121.04" → just the place.
  const place = isDetecting ? "Finding you…" : locationLine.split(" · ")[0] || locationLine;
  const unavailable = !isDetecting && /unavailable/i.test(locationLine);

  return (
    <div className="flex min-w-0 items-center gap-2 px-1">
      <button
        type="button"
        onClick={onRedetect}
        disabled={isDetecting}
        title={`${locationLine} · tap to detect again`}
        aria-label={`Location: ${locationLine}. Detect again`}
        className="aeris-kicker min-h-[2rem] min-w-0 max-w-full shrink transition-colors hover:bg-aeris-chip-on disabled:cursor-wait"
        data-tone={unavailable ? "warm" : undefined}
      >
        {isDetecting ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
        ) : unavailable ? (
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
        ) : (
          <span className="aeris-live-dot" data-state={hasAccurateLocation ? undefined : "idle"} aria-hidden />
        )}
        <span className="truncate">{unavailable ? "Location off" : place}</span>
      </button>
      <button
        type="button"
        onClick={onOpenForecast}
        className="aeris-kicker min-h-[2rem] shrink-0 transition-colors hover:bg-aeris-chip-on"
        data-tone="warm"
      >
        <CloudSun className="h-3.5 w-3.5" aria-hidden />
        Forecast
      </button>
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Empty state: AERIS introduces herself and offers a few starting points.
 * ------------------------------------------------------------------------- */

export type Suggestion =
  | { kind: "ask"; label: string; prompt: string; icon: React.ComponentType<{ className?: string }> }
  | { kind: "report" | "hotlines"; label: string; icon: React.ComponentType<{ className?: string }> };

export const SUGGESTIONS: Suggestion[] = [
  {
    kind: "ask",
    label: "Any storm signal where I am?",
    prompt: "Is there a storm signal or weather warning where I am right now?",
    icon: CloudSun,
  },
  {
    kind: "ask",
    label: "Nearest evacuation center",
    prompt: "Where is the nearest evacuation center to me?",
    icon: MapPin,
  },
  { kind: "report", label: "Report an incident", icon: TriangleAlert },
  {
    kind: "ask",
    label: "What goes in a go-bag?",
    prompt: "What should I pack in an emergency go-bag for my family?",
    icon: Backpack,
  },
];

/** AERIS's face, cropped from the game's guide sprite (public/aeris-avatar.webp). */
export function AerisAvatar({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const px = size === "lg" ? 56 : size === "sm" ? 32 : 40;
  return (
    <Image
      src="/aeris-avatar.webp"
      alt=""
      aria-hidden
      width={px}
      height={px}
      className={cn(
        "shrink-0 rounded-full border-2 border-white bg-aeris-kicker shadow-[0_2px_8px_rgb(15_42_71/0.18)]",
        className,
      )}
      style={{ width: px, height: px }}
    />
  );
}

export function ChatEmptyState({
  onSuggestion,
  disabled,
}: {
  onSuggestion: (suggestion: Suggestion) => void;
  disabled?: boolean;
}) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 py-4">
      <div className="panel-glass flex items-start gap-3 rounded-[22px] p-4">
        <AerisAvatar size="lg" />
        <div className="min-w-0">
          <h2 className="text-body-lg font-black text-aeris-text">Hi, I&apos;m AERIS</h2>
          <p className="mt-1 text-body-sm font-semibold text-aeris-ink2">
            Ask me about storms, flooding, evacuation and who to call, or tell me what is happening near you.
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-chrome font-extrabold text-aeris-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-aeris-ok" aria-hidden />
            In a life-threatening emergency, call 911 or press SOS.
          </p>
        </div>
      </div>
      <div>
        <p className="aeris-label mb-2 px-1">Try asking</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SUGGESTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.label}
                type="button"
                disabled={disabled}
                onClick={() => onSuggestion(s)}
                className="aeris-chip min-h-[3rem] justify-start text-left text-body-sm disabled:opacity-60"
              >
                <Icon
                  className={cn("h-4 w-4 shrink-0", s.kind === "report" ? "text-aeris-danger" : "text-aeris-accent")}
                  aria-hidden
                />
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Composer: an auto-growing field with camera and send.
 * ------------------------------------------------------------------------- */

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onCamera,
  isSending,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCamera: () => void;
  isSending: boolean;
  disabled: boolean;
}) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const coarsePointer = React.useRef(false);

  React.useEffect(() => {
    coarsePointer.current = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  }, []);

  // Grow with the text up to about five lines.
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [value]);

  const canSend = value.trim().length > 0 && !isSending && !disabled;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSubmit();
      }}
      className="flex items-end gap-2 rounded-[22px] border-[1.5px] border-aeris-border bg-aeris-surface p-1.5 shadow-pill transition-colors focus-within:border-aeris-accent"
    >
      <button
        type="button"
        onClick={onCamera}
        disabled={disabled || isSending}
        className="aeris-btn-soft h-11 w-11 shrink-0 p-0"
        aria-label="Take a photo for a report"
      >
        <Camera className="h-5 w-5" aria-hidden />
      </button>
      <label htmlFor="aeris-composer" className="sr-only">
        Message AERIS
      </label>
      <textarea
        id="aeris-composer"
        ref={ref}
        rows={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Desktop: Enter sends, Shift+Enter adds a line. Phones: Enter adds a
          // line and the send button sends, so long reports are easy to write.
          if (event.key === "Enter" && !event.shiftKey && !coarsePointer.current && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (canSend) onSubmit();
          }
        }}
        disabled={disabled}
        placeholder="Message AERIS…"
        className="max-h-[140px] min-h-[2.75rem] flex-1 resize-none bg-transparent px-1 py-2.5 text-base font-semibold leading-6 text-aeris-text placeholder:text-aeris-muted focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed"
      />
      <button
        type="submit"
        disabled={!canSend}
        className="aeris-btn-cta h-11 w-11 shrink-0 p-0"
        aria-label={isSending ? "Sending" : "Send message"}
      >
        {isSending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <ArrowUp className="h-5 w-5" aria-hidden />}
      </button>
    </form>
  );
}

export { Phone };
