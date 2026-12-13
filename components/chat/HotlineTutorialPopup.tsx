"use client";

import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Droplet,
  Flame,
  HeartPulse,
  LifeBuoy,
  Phone,
  Power,
  ShieldAlert,
  Siren,
  Tent,
  type LucideIcon,
} from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type CallTarget = {
  label: string;
  number: string;
};

type GuideStep = {
  id: string;
  icon: LucideIcon;
  situation: string;
  guidance: string;
  calls: CallTarget[];
  urgent?: boolean;
};

/**
 * Scenario-based guide that tells Naga City citizens which agency to call for
 * each kind of emergency. Numbers mirror the entries in emergency-hotlines.ts.
 */
const GUIDE_STEPS: GuideStep[] = [
  {
    id: "life-threat",
    icon: Siren,
    situation: "Life-threatening emergency",
    guidance:
      "Always call 911 first. It's the national hotline that connects you to police, fire, medical, and rescue anywhere in the Philippines.",
    calls: [{ label: "National Emergency", number: "911" }],
    urgent: true,
  },
  {
    id: "rescue",
    icon: LifeBuoy,
    situation: "Trapped, flooding, or need rescue",
    guidance:
      "Call the Naga City Central Command Center (Comcen) or CDRRMO. They dispatch rescue teams and coordinate disaster response 24/7.",
    calls: [
      { label: "Central Command Center", number: "0963-220-9700" },
      { label: "CDRRMO", number: "0947-633-0066" },
    ],
    urgent: true,
  },
  {
    id: "medical",
    icon: HeartPulse,
    situation: "Medical emergency or injury",
    guidance:
      "Call the hospital emergency room directly for ambulance dispatch and trauma care, or dial 911 if no one can drive.",
    calls: [
      { label: "Bicol Medical Center ER", number: "(054) 472-6125" },
      { label: "National Emergency", number: "911" },
    ],
  },
  {
    id: "fire",
    icon: Flame,
    situation: "Fire or smoke",
    guidance:
      "Report fires immediately to the Bureau of Fire Protection (Naga City). Give your exact street and nearest landmark.",
    calls: [{ label: "BFP Naga City", number: "0923-083-9429" }],
    urgent: true,
  },
  {
    id: "evacuation",
    icon: Tent,
    situation: "Need evacuation center info",
    guidance:
      "CDRRMO manages evacuation centers and relief operations. Call to find the nearest open shelter before a storm or flood worsens.",
    calls: [{ label: "Naga City CDRRMO", number: "0947-633-0066" }],
  },
  {
    id: "police",
    icon: ShieldAlert,
    situation: "Crime, accident, or safety threat",
    guidance:
      "Call the Naga City Police Office for crimes, road accidents, or any threat to your safety.",
    calls: [{ label: "Naga City Police Office", number: "0908-325-4787" }],
  },
  {
    id: "power",
    icon: Power,
    situation: "Power outage or downed lines",
    guidance:
      "Report to CASURECO II. Stay far away from fallen electrical wires and never touch flooded outlets.",
    calls: [{ label: "CASURECO II", number: "(054) 205-2900" }],
  },
  {
    id: "water",
    icon: Droplet,
    situation: "No water or burst pipe",
    guidance:
      "Report leaks, burst pipes, or no-water incidents to the Metro Naga Water District 24/7 hotline.",
    calls: [{ label: "Metro Naga Water District", number: "(054) 206-3040" }],
  },
];

type HotlineTutorialPopupProps = {
  isOpen: boolean;
  onClose: () => void;
  /** Called when the user taps a number so the parent can place the call. */
  onCall: (phone: string) => void;
};

export function HotlineTutorialPopup({
  isOpen,
  onClose,
  onCall,
}: HotlineTutorialPopupProps) {
  const [stepIndex, setStepIndex] = React.useState(0);

  React.useEffect(() => {
    if (isOpen) setStepIndex(0);
  }, [isOpen]);

  if (!isOpen) return null;

  const totalSteps = GUIDE_STEPS.length;
  const step = GUIDE_STEPS[stepIndex];
  const Icon = step.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const urgent = step.urgent;

  const goNext = () => {
    if (isLast) {
      onClose();
    } else {
      setStepIndex((index) => Math.min(index + 1, totalSteps - 1));
    }
  };

  const goBack = () => {
    setStepIndex((index) => Math.max(index - 1, 0));
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      layer="top"
      size="sm"
      title="Who should I call?"
      subtitle={`Step ${stepIndex + 1} of ${totalSteps} · AERIS hotline guide`}
      icon={Icon}
      tone={urgent ? "danger" : "default"}
      closeLabel="Close hotline guide"
      footer={
        <>
          <button type="button" className="aeris-btn-soft" onClick={goBack} disabled={isFirst}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
            Back
          </button>
          <button type="button" className="aeris-btn-cta ml-auto flex-1 sm:flex-none" onClick={goNext}>
            {isLast ? (
              "Done"
            ) : (
              <>
                Next
                <ChevronRight className="h-4 w-4" aria-hidden />
              </>
            )}
          </button>
        </>
      }
    >
      {/* Progress */}
      <div className="flex items-center gap-1.5" aria-hidden>
        {GUIDE_STEPS.map((guideStep, index) => (
          <span
            key={guideStep.id}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors",
              index <= stepIndex ? "bg-aeris-accent" : "bg-aeris-elev",
            )}
          />
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-4">
        <div>
          {urgent && (
            <span className="aeris-kicker mb-2" data-tone="danger">
              Urgent
            </span>
          )}
          <h3 className="text-body-lg font-black text-aeris-text">{step.situation}</h3>
          <p className="mt-1.5 text-body-sm font-semibold text-aeris-ink2">{step.guidance}</p>
        </div>

        <div className="flex flex-col gap-2">
          {step.calls.map((call) => (
            <button
              key={`${call.label}-${call.number}`}
              type="button"
              onClick={() => onCall(call.number)}
              aria-label={`Call ${call.label}: ${call.number}`}
              className={cn(
                "aeris-notice flex min-h-[3.5rem] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-aeris-chip-on",
              )}
              data-tone={urgent ? "danger" : "accent"}
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-body-sm font-extrabold text-aeris-text">{call.label}</span>
                <span className="text-chrome font-semibold text-aeris-muted">Tap to call now</span>
              </span>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-body-sm font-black text-white",
                  urgent ? "bg-cta-danger" : "bg-cta",
                )}
              >
                <Phone className="h-3.5 w-3.5" aria-hidden />
                {call.number}
              </span>
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
