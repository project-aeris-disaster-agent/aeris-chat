"use client";

import React from "react";
import {
  AlertTriangle,
  Camera,
  ChevronRight,
  ImagePlus,
} from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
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

type IncidentDetectionPopupProps = {
  isOpen: boolean;
  draft: DraftIncidentReport | null;
  /** User chose not to file a report. */
  onDismiss: () => void;
  /**
   * User finished the photo step. `photoFile` is the captured image, or null
   * if the user skipped the photo. The parent opens the report form next.
   */
  onProceed: (photoFile: File | null) => void;
};

type Step = "detected" | "photo";

export function IncidentDetectionPopup({
  isOpen,
  draft,
  onDismiss,
  onProceed,
}: IncidentDetectionPopupProps) {
  const [step, setStep] = React.useState<Step>("detected");
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(null);
  const photoInputRef = React.useRef<HTMLInputElement>(null);

  // Reset to the first step whenever the popup re-opens.
  React.useEffect(() => {
    if (isOpen) {
      setStep("detected");
      setPhotoFile(null);
      setPhotoPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
    }
  }, [isOpen]);

  React.useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  if (!isOpen || !draft) return null;

  const handlePhotoSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    setPhotoFile(file);
    setPhotoPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
  };

  const urgent = draft.urgent || draft.suggestedSeverity === "critical";

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onDismiss}
      size="sm"
      title="Possible incident detected"
      subtitle={step === "detected" ? "Step 1 of 2 · confirm what's happening" : "Step 2 of 2 · add a photo"}
      icon={AlertTriangle}
      tone={urgent ? "danger" : "warm"}
      closeLabel="Dismiss incident detection"
      footer={
        step === "detected" ? (
          <>
            <button type="button" className="aeris-btn-soft flex-1 sm:flex-none" onClick={onDismiss}>
              Not now
            </button>
            <button
              type="button"
              className={cn(urgent ? "aeris-btn-danger" : "aeris-btn-cta", "flex-1 sm:flex-none")}
              onClick={() => setStep("photo")}
            >
              Yes, file a report
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </>
        ) : (
          <>
            {!photoFile && (
              <button type="button" className="aeris-btn-soft flex-1 sm:flex-none" onClick={() => onProceed(null)}>
                Skip photo
              </button>
            )}
            <button type="button" className="aeris-btn-cta flex-1 sm:flex-none" onClick={() => onProceed(photoFile)}>
              {photoFile ? (
                <>
                  <ImagePlus className="h-4 w-4" aria-hidden />
                  Continue with photo
                </>
              ) : (
                <>
                  Continue
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </>
              )}
            </button>
          </>
        )
      }
    >
      {step === "detected" ? (
        <div className="flex flex-col gap-4">
          {urgent && (
            <span className="aeris-kicker self-start" data-tone="danger">
              Urgent
            </span>
          )}
          <div className="aeris-notice px-4 py-3" data-tone={urgent ? "danger" : undefined}>
            <p className="text-body-sm font-semibold text-aeris-text">
              <span className="font-black">{CATEGORY_LABELS[draft.category]}</span> · {draft.description}
            </p>
            {draft.locationHint && (
              <p className="mt-1 text-chrome font-semibold text-aeris-muted">Near {draft.locationHint}</p>
            )}
          </div>
          <p className="text-body-sm font-semibold text-aeris-ink2">
            Want AERIS to help you file a disaster report? It takes a moment, step by step.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-body-sm font-semibold text-aeris-ink2">
            A photo helps responders verify the situation. Take one if it&apos;s safe, or skip and add it later.
          </p>

          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handlePhotoSelected}
          />

          {photoPreview ? (
            <div className="aeris-row relative w-full overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoPreview} alt="Captured evidence preview" className="max-h-56 w-full object-cover" />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="aeris-round absolute bottom-2 right-2 px-3 text-chrome"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden />
                Retake
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed border-aeris-rim bg-aeris-chip-on/60 px-4 py-8 text-aeris-kicker-ink transition-colors hover:bg-aeris-chip-on"
            >
              <Camera className="h-8 w-8" aria-hidden />
              <span className="text-body-sm font-extrabold">Take a photo</span>
              <span className="text-chrome font-semibold text-aeris-muted">Opens your camera</span>
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
