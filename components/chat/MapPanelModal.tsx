"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ExternalLink, Map } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { AdBanner } from "@/components/chat/BottomNavBar";

// Leaflet must stay client-only; load the pings panel lazily so the map
// libraries aren't pulled into the initial bundle.
const ReportPingsPanel = dynamic(
  () => import("./ReportPingsPanel").then((m) => m.ReportPingsPanel),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full flex-col gap-3 p-4" aria-label="Loading report pings">
        <div className="aeris-skeleton h-full w-full" />
      </div>
    ),
  },
);

interface MapPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const HAZARD_HUNTER_MAP_URL = "https://hazardhunter.georisk.gov.ph/map";
const PANAHON_MAP_URL = "https://www.panahon.gov.ph/";

type MapSource =
  | { id: string; label: string; kind: "iframe"; url: string }
  | { id: string; label: string; kind: "pings" };

const MAP_SOURCES: MapSource[] = [
  { id: "panahon", label: "PANAHON Weather Map", kind: "iframe", url: PANAHON_MAP_URL },
  { id: "hazard", label: "Hazard Map", kind: "iframe", url: HAZARD_HUNTER_MAP_URL },
  { id: "pings", label: "Report Pings", kind: "pings" },
];

export function MapPanelModal({ isOpen, onClose }: MapPanelModalProps) {
  const [activeId, setActiveId] = useState<string>(MAP_SOURCES[0].id);
  const [isFrameLoading, setIsFrameLoading] = useState(true);

  const activeSource = useMemo(
    () => MAP_SOURCES.find((source) => source.id === activeId) ?? MAP_SOURCES[0],
    [activeId],
  );

  if (!isOpen) return null;

  const handleSelect = (id: string) => {
    if (id === activeId) return;
    setIsFrameLoading(true);
    setActiveId(id);
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Hazard maps"
      subtitle="Official Philippine hazard, flood and weather layers"
      icon={Map}
      size="xl"
      tall
      closeLabel="Close map panel"
      bodyClassName="flex flex-col p-0"
      headerActions={
        activeSource.kind === "iframe" ? (
          <a
            href={activeSource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="aeris-round"
            title="Open in a new tab"
            aria-label={`Open ${activeSource.label} in a new tab`}
          >
            <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        ) : null
      }
    >
      <div className="border-b border-aeris-border px-4 py-2.5">
        <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Map layer">
          {MAP_SOURCES.map((source) => {
            const isActive = source.id === activeId;
            return (
              <button
                key={source.id}
                type="button"
                onClick={() => handleSelect(source.id)}
                aria-pressed={isActive}
                className="aeris-chip min-h-[2.25rem] shrink-0 px-3 text-chrome"
              >
                {source.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative min-h-0 flex-1 bg-aeris-elev/50">
        {activeSource.kind === "pings" ? (
          <ReportPingsPanel />
        ) : (
          <>
            {isFrameLoading && (
              <div className="absolute inset-0 flex flex-col gap-3 p-4" aria-label={`Loading ${activeSource.label}`}>
                <div className="aeris-skeleton h-full w-full" />
              </div>
            )}
            <iframe
              key={activeSource.url}
              src={activeSource.url}
              title={activeSource.label}
              className="relative h-full w-full border-0"
              onLoad={() => setIsFrameLoading(false)}
              referrerPolicy="no-referrer-when-downgrade"
            />
          </>
        )}
      </div>

      <div className="border-t border-aeris-border px-4 py-2.5">
        <AdBanner className="mb-2" />
        <p className="text-chrome font-semibold text-aeris-muted">
          {activeSource.kind === "pings"
            ? "Report pings shows individual community reports (view only). Not an official AERIS product. Always follow PAGASA, NDRRMC and your LGU for evacuation orders."
            : "Sources: PANAHON and PAGASA (DOST), HazardHunterPH (GeoRisk Philippines / PHIVOLCS). Not an official AERIS product. Always follow PAGASA, NDRRMC and your LGU for evacuation orders."}
        </p>
      </div>
    </Sheet>
  );
}
