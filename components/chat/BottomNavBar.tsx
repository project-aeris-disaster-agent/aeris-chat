"use client";

import React from "react";
import Image from "next/image";
import { Map, Newspaper, Phone, Siren, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import adsBanner from "@/assets/ads_v2_2026.gif";

type QuickActionsNavProps = {
  onOpenMap: () => void;
  onOpenHotlines: () => void;
  onActivateSOS: () => void;
  onOpenReport: () => void;
  onOpenNews: () => void;
  className?: string;
};

type DockItemProps = {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
};

function DockItem({ label, icon: Icon, onClick }: DockItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-xl px-1 text-aeris-ink2 transition-colors hover:bg-aeris-chip-on hover:text-aeris-accent"
    >
      <Icon className="h-5 w-5" aria-hidden />
      <span className="text-chrome font-extrabold">{label}</span>
    </button>
  );
}

/** Sponsor banner, shown inside the News panel (not over the conversation). */
export function AdBanner({ className }: { className?: string }) {
  return (
    <aside aria-label="Sponsored" className={cn("aeris-row overflow-hidden", className)}>
      <Image
        src={adsBanner}
        alt="Sponsored message"
        width={600}
        height={68}
        unoptimized
        loading="lazy"
        decoding="async"
        sizes="(max-width: 896px) 100vw, 896px"
        className="block h-auto w-full min-w-0 object-contain"
      />
    </aside>
  );
}

/**
 * The game's dock: a white pill on the sky with SOS raised in the middle.
 * Same pattern as the dashboard's mobile tab bar.
 */
export function QuickActionsNav({
  onOpenMap,
  onOpenHotlines,
  onActivateSOS,
  onOpenReport,
  onOpenNews,
  className,
}: QuickActionsNavProps) {
  return (
    <nav aria-label="Quick actions" className={cn("relative z-chrome w-full flex-shrink-0", className)}>
      <div className="aeris-pill-surface grid grid-cols-5 items-end rounded-[22px] p-1.5">
        <DockItem label="Map" icon={Map} onClick={onOpenMap} />
        <DockItem label="Hotlines" icon={Phone} onClick={onOpenHotlines} />
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={onActivateSOS}
            aria-label="Activate SOS emergency mode"
            className="-mt-7 flex h-[3.75rem] w-[3.75rem] items-center justify-center rounded-full border-4 border-white bg-cta-danger text-white shadow-[0_10px_22px_rgb(200_54_60/0.4)] transition-transform hover:-translate-y-0.5"
          >
            <Siren className="h-7 w-7" aria-hidden />
          </button>
          <span className="mt-0.5 pb-1 text-chrome font-black text-aeris-danger">SOS</span>
        </div>
        <DockItem label="Report" icon={TriangleAlert} onClick={onOpenReport} />
        <DockItem label="News" icon={Newspaper} onClick={onOpenNews} />
      </div>
    </nav>
  );
}
