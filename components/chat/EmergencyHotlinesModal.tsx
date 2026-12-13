"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  Phone,
  Siren,
  HelpCircle,
  Radio,
  ShieldAlert,
  Flame,
  Shield,
  HeartPulse,
  Cross,
  type LucideIcon,
} from "lucide-react";
import {
  emergencyHotlines,
  HOTLINE_REGION_FILTERS,
  matchesHotlineRegionFilter,
  normalizePhoneNumber,
  sortHotlinesForNaga,
  type EmergencyHotline,
  type HotlineRegionFilter,
  type QuickAccessHotlineIcon,
} from "@/data/emergency-hotlines";
import { getHotlineLocale } from "@/lib/emergency/hotlines";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/ui/sheet";
import { HotlineTutorialPopup } from "@/components/chat/HotlineTutorialPopup";


const QUICK_ACCESS_ICONS: Record<QuickAccessHotlineIcon, LucideIcon> = {
  radio: Radio,
  "shield-alert": ShieldAlert,
  flame: Flame,
  shield: Shield,
  "heart-pulse": HeartPulse,
  cross: Cross,
};

// Token tones only: blue for coordination, amber for rescue and fire, red for medical.
const QUICK_ACCESS_ICON_STYLES: Record<
  QuickAccessHotlineIcon,
  { bg: string; text: string }
> = {
  radio: { bg: "bg-aeris-kicker", text: "text-aeris-kicker-ink" },
  "shield-alert": { bg: "bg-aeris-warm-bg", text: "text-aeris-warn" },
  flame: { bg: "bg-aeris-warm-bg", text: "text-aeris-warn" },
  shield: { bg: "bg-aeris-kicker", text: "text-aeris-kicker-ink" },
  "heart-pulse": { bg: "bg-aeris-red-bg", text: "text-aeris-danger" },
  cross: { bg: "bg-aeris-red-bg", text: "text-aeris-danger" },
};

interface EmergencyHotlinesModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** [lng, lat] of the detected user location; tunes quick access + default tab. */
  position?: [number, number] | null;
}

export function EmergencyHotlinesModal({ isOpen, onClose, position }: EmergencyHotlinesModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState<HotlineRegionFilter>("naga-city");
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);

  // Location-aware defaults; falls back to the Naga set without a location.
  const locale = useMemo(
    () => getHotlineLocale(position?.[1], position?.[0]),
    [position],
  );

  useEffect(() => {
    if (isOpen) {
      setSearchQuery("");
      setSelectedArea(locale.defaultFilter);
      // Open on the numbers. The guide is one tap away ("Who to call?") but
      // never stands between someone in an emergency and the list.
      setIsTutorialOpen(false);
    }
  }, [isOpen, locale.defaultFilter]);

  const filteredHotlines = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = emergencyHotlines.filter((hotline) => {
      if (query) {
        const agencyMatch = hotline.agency.toLowerCase().includes(query);
        const hotlineMatch = hotline.hotline?.toLowerCase().includes(query);
        const trunkMatch = hotline.trunkDirectLine.some((line) =>
          line.toLowerCase().includes(query),
        );
        const areaMatch = hotline.area?.toLowerCase().includes(query);
        return agencyMatch || hotlineMatch || trunkMatch || areaMatch;
      }

      return matchesHotlineRegionFilter(hotline, selectedArea);
    });

    if (selectedArea === "naga-city") {
      filtered.sort(sortHotlinesForNaga);
    } else {
      filtered.sort((a, b) => a.agency.localeCompare(b.agency));
    }

    return filtered;
  }, [searchQuery, selectedArea]);

  const selectedFilterLabel =
    HOTLINE_REGION_FILTERS.find((filter) => filter.id === selectedArea)?.label ??
    "Hotlines";

  const handlePhoneClick = (phone: string) => {
    const normalized = normalizePhoneNumber(phone);
    // Check if it's a valid phone number (not a text instruction or empty)
    if (normalized && normalized.length > 0 && /^[\d+]+$/.test(normalized.replace(/\s/g, ''))) {
      window.location.href = `tel:${normalized}`;
    }
  };

  const handleCall911 = () => {
    window.location.href = "tel:911";
  };

  if (!isOpen) return null;

  return (
    <>
      <Sheet
        isOpen={isOpen}
        onClose={onClose}
        title="Emergency hotlines"
        subtitle={locale.subtitle}
        icon={Phone}
        tone="danger"
        size="lg"
        tall
        closeLabel="Close hotlines"
        headerActions={
          <button
            type="button"
            onClick={() => setIsTutorialOpen(true)}
            aria-label="Who to call? Open guide"
            className="aeris-round px-3 text-chrome"
          >
            <HelpCircle className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Who to call?</span>
          </button>
        }
      >
        <div className="flex flex-col gap-5">
          {/* Call 911: the primary action, always first. */}
          <div>
            <button
              type="button"
              onClick={handleCall911}
              aria-label="Call 911 emergency hotline"
              className="aeris-btn-danger min-h-[3.5rem] w-full text-body-lg"
            >
              <Siren className="h-6 w-6 shrink-0" aria-hidden />
              Call 911
            </button>
            <p className="mt-1.5 text-center text-chrome font-semibold text-aeris-muted">
              National emergency hotline · police, fire and medical
            </p>
          </div>

          {/* Location-aware quick-dial (Naga set preserved when near Naga) */}
          <section>
            <p className="aeris-label mb-2">Quick access · {locale.quickLabel}</p>
            <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:grid-cols-3">
              {locale.quickAccess.map((entry) => {
                const Icon = QUICK_ACCESS_ICONS[entry.icon];
                const iconStyle = QUICK_ACCESS_ICON_STYLES[entry.icon];
                return (
                  <button
                    key={entry.shortLabel}
                    type="button"
                    onClick={() => handlePhoneClick(entry.number)}
                    aria-label={`Call ${entry.label}: ${entry.number}`}
                    className="aeris-row flex min-h-[3.5rem] items-center gap-2.5 px-3 py-2 text-left transition-colors hover:border-aeris-rim"
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                        iconStyle.bg,
                      )}
                    >
                      <Icon className={cn("h-4 w-4", iconStyle.text)} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-sm font-extrabold text-aeris-text">
                        {entry.shortLabel}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-chrome font-bold text-aeris-accent">
                        <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {entry.number}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Search and region filter */}
          <section className="flex flex-col gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-aeris-muted" aria-hidden />
              <label htmlFor="hotline-search" className="sr-only">
                Search hotlines
              </label>
              <input
                id="hotline-search"
                type="search"
                placeholder="Search agency, hotline or number"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="aeris-input h-11 w-full pl-10 pr-4 text-base"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Region">
              {HOTLINE_REGION_FILTERS.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={selectedArea === filter.id}
                  onClick={() => setSelectedArea(filter.id)}
                  className="aeris-chip min-h-[2.25rem] shrink-0 px-3 text-chrome"
                >
                  {filter.label}
                </button>
              ))}
            </div>

            <p className="text-chrome font-semibold text-aeris-muted">
              {searchQuery.trim() ? (
                <>
                  {filteredHotlines.length} result{filteredHotlines.length === 1 ? "" : "s"}
                </>
              ) : (
                <>
                  {filteredHotlines.length} {selectedFilterLabel.toLowerCase()} hotline
                  {filteredHotlines.length === 1 ? "" : "s"}
                </>
              )}
            </p>
          </section>

          {/* Hotline list */}
          <div className="flex flex-col gap-2.5">
            {filteredHotlines.length === 0 ? (
              <p className="py-10 text-center text-body-sm font-semibold text-aeris-muted">
                No hotlines match your search.
              </p>
            ) : (
              filteredHotlines.map((hotline, index) => (
                <HotlineCard
                  key={`${hotline.agency}-${index}`}
                  hotline={hotline}
                  onPhoneClick={handlePhoneClick}
                />
              ))
            )}
          </div>
        </div>
      </Sheet>

      <HotlineTutorialPopup
        isOpen={isTutorialOpen}
        onClose={() => setIsTutorialOpen(false)}
        onCall={handlePhoneClick}
      />
    </>
  );
}

interface HotlineCardProps {
  hotline: EmergencyHotline;
  onPhoneClick: (phone: string) => void;
}

function HotlineCard({ hotline, onPhoneClick }: HotlineCardProps) {
  const isClickable = (phone: string): boolean => {
    const normalized = normalizePhoneNumber(phone);
    return Boolean(
      normalized &&
        normalized.length > 0 &&
        /^[\d+]+$/.test(normalized.replace(/\s/g, "")),
    );
  };

  // Every number becomes a tap-to-call chip; the hotline (if any) leads.
  const numbers = [hotline.hotline, ...hotline.trunkDirectLine].filter(
    (n, i, all): n is string => Boolean(n) && all.indexOf(n) === i,
  );

  return (
    <article className="aeris-row p-3.5">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-body-sm font-extrabold leading-snug text-aeris-text">{hotline.agency}</h3>
        {hotline.area && <span className="aeris-kicker shrink-0 px-2 py-0.5">{hotline.area}</span>}
      </div>
      {numbers.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {numbers.map((line) =>
            isClickable(line) ? (
              <button
                key={line}
                type="button"
                onClick={() => onPhoneClick(line)}
                className="aeris-chip min-h-[2.5rem] px-3 text-body-sm text-aeris-accent"
                aria-label={`Call ${hotline.agency}: ${line}`}
              >
                <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="tabular-nums">{line}</span>
              </button>
            ) : (
              <span key={line} className="aeris-btn-soft min-h-[2.5rem] cursor-default px-3 text-body-sm tabular-nums">
                {line}
              </span>
            ),
          )}
        </div>
      )}
    </article>
  );
}
