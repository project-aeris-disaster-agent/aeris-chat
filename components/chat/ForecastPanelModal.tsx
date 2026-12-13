"use client";

import React, { useState } from "react";
import { ExternalLink, CloudRain } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";

interface ForecastPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PANAHON_URL = "https://www.panahon.gov.ph/";

const PAGASA_QUICK_LINKS: Array<{ label: string; url: string }> = [
  { label: "Severe Weather Bulletin", url: "https://www.pagasa.dost.gov.ph/tropical-cyclone/severe-weather-bulletin" },
  { label: "Daily Weather Forecast", url: "https://www.pagasa.dost.gov.ph/weather" },
  { label: "Rainfall / Thunderstorm", url: "https://www.pagasa.dost.gov.ph/weather#rainfall-warning" },
  { label: "Tropical Cyclone Tracker", url: "https://www.pagasa.dost.gov.ph/tropical-cyclone/tropical-cyclone-tracking" },
];

export function ForecastPanelModal({ isOpen, onClose }: ForecastPanelModalProps) {
  const [isFrameLoading, setIsFrameLoading] = useState(true);

  if (!isOpen) return null;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="PAGASA forecast"
      subtitle="Official weather and tropical cyclone bulletins (PANAHON)"
      icon={CloudRain}
      tone="warm"
      size="xl"
      tall
      closeLabel="Close forecast panel"
      bodyClassName="flex flex-col p-0"
      headerActions={
        <a
          href={PANAHON_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="aeris-round"
          title="Open panahon.gov.ph in a new tab"
          aria-label="Open panahon.gov.ph in a new tab"
        >
          <ExternalLink className="h-4 w-4" aria-hidden />
        </a>
      }
    >
      <div className="flex flex-wrap gap-2 border-b border-aeris-border px-4 py-2.5">
        {PAGASA_QUICK_LINKS.map((link) => (
          <a
            key={link.url}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="aeris-chip min-h-[2.25rem] px-3 text-chrome"
          >
            {link.label}
            <ExternalLink className="h-3 w-3 text-aeris-muted" aria-hidden />
          </a>
        ))}
      </div>

      <div className="relative min-h-0 flex-1 bg-aeris-elev/50">
        {isFrameLoading && (
          <div className="absolute inset-0 flex flex-col gap-3 p-4" aria-label="Loading forecast">
            <div className="aeris-skeleton h-10 w-1/2" />
            <div className="aeris-skeleton h-48 w-full" />
            <div className="aeris-skeleton h-24 w-5/6" />
          </div>
        )}
        <iframe
          src={PANAHON_URL}
          title="PANAHON Forecast"
          className="relative h-full w-full border-0"
          onLoad={() => setIsFrameLoading(false)}
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>

      <p className="border-t border-aeris-border px-4 py-2.5 text-chrome font-semibold text-aeris-muted">
        Source: PAGASA / PANAHON (panahon.gov.ph). Not an official AERIS product. Always follow PAGASA, NDRRMC and
        your LGU for evacuation orders.
      </p>
    </Sheet>
  );
}
