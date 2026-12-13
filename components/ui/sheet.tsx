"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * The one modal shell for AERIS Chat: the game's settings sheet. A frosted
 * panel on a navy scrim; it rises from the bottom on phones and sits centred
 * on wider screens. Every panel (hotlines, map, news, reports, SOS) uses it,
 * so they share a header, close button, radius, shadow and z-index.
 */
export type SheetTone = "default" | "danger" | "warm" | "ok";

export interface SheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Icon shown in a tinted circle before the title. */
  icon?: React.ComponentType<{ className?: string }>;
  tone?: SheetTone;
  /** sm ≈ 28rem, md ≈ 36rem, lg ≈ 48rem, xl ≈ 64rem. */
  size?: "sm" | "md" | "lg" | "xl";
  /** Fill most of the viewport height (maps, long lists). */
  tall?: boolean;
  /** Extra controls placed before the close button. */
  headerActions?: React.ReactNode;
  /** Sticky footer, e.g. primary and secondary buttons. */
  footer?: React.ReactNode;
  /** Stack above another open sheet (a guide over hotlines). */
  layer?: "base" | "top" | "sos";
  /** Hide the close button (flows that must be finished from the footer). */
  hideClose?: boolean;
  closeLabel?: string;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

const SIZE: Record<NonNullable<SheetProps["size"]>, string> = {
  sm: "md:max-w-md",
  md: "md:max-w-xl",
  lg: "md:max-w-3xl",
  xl: "md:max-w-5xl",
};

const TONE_ICON: Record<SheetTone, string> = {
  default: "bg-aeris-kicker text-aeris-kicker-ink",
  danger: "bg-aeris-red-bg text-aeris-danger",
  warm: "bg-aeris-warm-bg text-aeris-warn",
  ok: "bg-aeris-green-bg text-aeris-ok",
};

/** Open sheets, oldest first; the last one owns the Escape key. */
const openSheets: symbol[] = [];

export function Sheet({
  isOpen,
  onClose,
  title,
  subtitle,
  icon: Icon,
  tone = "default",
  size = "md",
  tall = false,
  headerActions,
  footer,
  layer = "base",
  hideClose = false,
  closeLabel = "Close",
  className,
  bodyClassName,
  children,
}: SheetProps) {
  const titleId = React.useId();
  const reduceMotion = useReducedMotion();
  const panelRef = React.useRef<HTMLDivElement>(null);

  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!isOpen) return;
    // Only the most recently opened sheet answers Escape, so closing a
    // stacked sheet (e.g. the hotline guide) leaves the one below it open.
    const token = Symbol("sheet");
    openSheets.push(token);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && openSheets[openSheets.length - 1] === token) {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    // Move focus into the sheet so keyboard and screen-reader users land in it.
    const id = window.setTimeout(() => panelRef.current?.focus(), 30);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(id);
      const index = openSheets.indexOf(token);
      if (index !== -1) openSheets.splice(index, 1);
    };
  }, [isOpen]);

  const z = layer === "sos" ? "z-sos-sheet" : layer === "top" ? "z-sheet-top" : "z-sheet";

  return (
    <AnimatePresence>
      {isOpen && (
        <div className={cn("fixed inset-0", z)}>
          <motion.div
            key="scrim"
            className="aeris-scrim absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden
          />
          <div className="pointer-events-none absolute inset-0 flex items-end justify-center md:items-center md:p-6">
            <motion.div
              key="panel"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              className={cn(
                "aeris-sheet pointer-events-auto flex w-full flex-col overflow-hidden outline-none",
                "rounded-b-none md:rounded-[24px]",
                "max-h-[calc(100dvh-env(safe-area-inset-top,0px)-1.5rem)] md:max-h-[calc(100dvh-3rem)]",
                tall && "h-[calc(100dvh-env(safe-area-inset-top,0px)-1.5rem)] md:h-[min(52rem,calc(100dvh-3rem))]",
                SIZE[size],
                className,
              )}
            >
              <div className="flex justify-center pt-2 md:hidden" aria-hidden>
                <span className="h-1 w-10 rounded-full bg-aeris-border" />
              </div>
              <header className="aeris-sheet-head md:pt-4">
                {Icon && (
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                      TONE_ICON[tone],
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h2 id={titleId} className="truncate text-body-lg font-black leading-tight text-aeris-text">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="mt-0.5 line-clamp-2 text-label font-semibold text-aeris-muted">{subtitle}</p>
                  )}
                </div>
                {headerActions}
                {!hideClose && (
                  <button type="button" onClick={onClose} className="aeris-round" aria-label={closeLabel}>
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                )}
              </header>
              <div
                className={cn(
                  "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4",
                  !footer && "pb-[max(1rem,env(safe-area-inset-bottom))]",
                  bodyClassName,
                )}
              >
                {children}
              </div>
              {footer && (
                <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-aeris-border bg-aeris-surface/70 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                  {footer}
                </footer>
              )}
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
