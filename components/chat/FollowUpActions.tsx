"use client";

import React from "react";
import { Phone, ShieldCheck, MessageCircle } from "lucide-react";

export type FollowUpAction = "hotlines" | "verify_phone" | "status_update";

type FollowUpActionsProps = {
  actions: FollowUpAction[];
  reportId?: string;
  reportMessageId?: string;
  onOpenHotlines?: () => void;
  onOpenReportInbox?: () => void;
  onStatusUpdate?: (reportId: string | undefined) => void;
};

const META: Record<FollowUpAction, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  hotlines: { label: "Open emergency hotlines", icon: Phone },
  verify_phone: { label: "Verify phone for this report", icon: ShieldCheck },
  status_update: { label: "Send a status update", icon: MessageCircle },
};

export function FollowUpActions({
  actions,
  reportId,
  onOpenHotlines,
  onOpenReportInbox,
  onStatusUpdate,
}: FollowUpActionsProps) {
  const handle = (action: FollowUpAction) => {
    if (action === "hotlines") {
      onOpenHotlines?.();
    } else if (action === "verify_phone") {
      onOpenReportInbox?.();
    } else if (action === "status_update") {
      onStatusUpdate?.(reportId);
    }
  };

  if (!actions.length) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {actions.map((action, index) => {
        const Icon = META[action].icon;
        return (
          <button
            key={action}
            type="button"
            onClick={() => handle(action)}
            className={
              index === 0
                ? "aeris-btn-cta min-h-[2.5rem] px-3.5 text-chrome"
                : "aeris-btn-soft min-h-[2.5rem] px-3.5 text-chrome"
            }
          >
            <Icon className="h-4 w-4" aria-hidden />
            {META[action].label}
          </button>
        );
      })}
    </div>
  );
}
