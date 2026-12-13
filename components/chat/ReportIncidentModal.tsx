"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ImagePlus,
  Loader2,
  LocateFixed,
  Megaphone,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/ui/sheet";
import { getAnonymousSessionId } from "@/lib/utils/anonymous-session";
import { mapInteractionGuard } from "./location-map-guard";
import aerisAdsBanner from "@/assets/ads_v1_2026.gif";
import aerisAgentAvatar from "@/assets/AERIS_char.svg";

/** Draft details detected by AERIS, used to prefill the report form. */
export type ReportInitialDraft = {
  category?: string;
  description?: string;
  locationHint?: string | null;
};

type ReportIncidentModalProps = {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string | null;
  onSubmitted?: () => void;
  initialPhotoFile?: File | null;
  onInitialPhotoConsumed?: () => void;
  /** Prefill the form from an AERIS-detected incident draft. */
  initialDraft?: ReportInitialDraft | null;
  onInitialDraftConsumed?: () => void;
  /** When true, run the step-by-step walkthrough after the modal opens. */
  startTutorial?: boolean;
};

type TutorialTarget = "category" | "location" | "photo" | "description" | "submit";

type TutorialStep = {
  target: TutorialTarget;
  title: string;
  body: string;
};

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    target: "category",
    title: "Step 1 · Situation type",
    body: "Pick the option that best matches what's happening. AERIS pre-selected one based on your message — change it if needed.",
  },
  {
    target: "location",
    title: "Step 2 · Location",
    body: "We auto-detect your location. Drag the map or search an address to pin the exact spot for responders.",
  },
  {
    target: "photo",
    title: "Step 3 · Photo evidence",
    body: "Add a photo if it's safe. Photos help operators verify the situation faster.",
  },
  {
    target: "description",
    title: "Step 4 · Description",
    body: "Briefly describe what's happening — landmarks, how urgent it is, and any visible risks.",
  },
  {
    target: "submit",
    title: "Step 5 · Send",
    body: "Tap Send report when you're ready. You can verify your phone later from the Report Inbox.",
  },
];

const CATEGORIES = [
  { value: "flood", label: "Flood", emoji: "🌊", dotColor: "bg-aeris-accent" },
  { value: "landslide", label: "Landslide", emoji: "⛰️", dotColor: "bg-aeris-warn" },
  { value: "stranded", label: "Stranded / Rescue Needed", emoji: "🆘", dotColor: "bg-aeris-warm" },
  { value: "SOS", label: "SOS / Life Threat", emoji: "🚨", dotColor: "bg-aeris-danger" },
  { value: "infra_damage", label: "Infrastructure Damage", emoji: "🏚️", dotColor: "bg-aeris-warn" },
  { value: "power_out", label: "Power Outage", emoji: "⚡", dotColor: "bg-aeris-gold" },
  { value: "road_closed", label: "Road Closed", emoji: "🚧", dotColor: "bg-aeris-gold" },
  { value: "other", label: "Other", emoji: "📍", dotColor: "bg-aeris-muted" },
] as const;

type FormState = {
  category: string;
  description: string;
  position?: [number, number];
  locationAccuracyM?: number;
  locationSource?: "browser" | "ip" | "manual";
  detectedLocationLabel?: string;
  metadata?: Record<string, unknown>;
};

const EMPTY_FORM: FormState = {
  category: "flood",
  description: "",
};

type DetectedLocation = {
  position: [number, number];
  accuracyM?: number;
  source: "browser" | "ip";
  label: string;
  metadata: Record<string, unknown>;
};

type SubmittedReport = {
  id: string;
  messageId?: string;
};

type ReportFieldHint = "category" | "description" | "location";

function fieldHintFromApiError(message: string): { field: ReportFieldHint; message: string } | null {
  const lower = message.toLowerCase();
  if (lower.includes("description")) {
    return { field: "description", message };
  }
  if (lower.includes("position") || lower.includes("location")) {
    return { field: "location", message };
  }
  if (lower.includes("category")) {
    return { field: "category", message };
  }
  return null;
}

const IP_LOCATION_ACCURACY_M = 25000
const IP_LOCATION_CACHE_KEY = 'aeris_ip_location_cache'
const IP_LOCATION_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAP_CENTER: [number, number] = [121.027802, 14.566146];
const DEFAULT_PHONE_PREFIX = "+63";

const LocationMapPicker = dynamic(
  async () => (await import("./LocationMapPicker")).LocationMapPicker,
  { ssr: false },
);

function formatCoordinatesLabel(position: [number, number]): string {
  const [longitude, latitude] = position;
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

// Downscale + re-encode the image on the client to keep uploads small (free-tier
// friendly) and to strip EXIF/GPS metadata. Animated GIFs are passed through
// untouched so we don't flatten them to a single frame.
async function compressImage(file: File, maxDim = 1600, quality = 0.7): Promise<File> {
  if (file.type === "image/gif") return file;

  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Failed to read image"));
      reader.readAsDataURL(file);
    });

    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Failed to decode image"));
      img.src = dataUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), "image/jpeg", quality),
    );
    if (!blob) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "") || "evidence";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    // If anything goes wrong, fall back to the original file; the server still
    // validates type and size.
    return file;
  }
}

async function getBrowserLocation(): Promise<DetectedLocation | null> {
  if (!navigator.geolocation) return null;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const longitude = Number(position.coords.longitude.toFixed(6));
        const latitude = Number(position.coords.latitude.toFixed(6));

        resolve({
          position: [longitude, latitude],
          accuracyM: Math.round(position.coords.accuracy),
          source: "browser",
          label: "Precise device location detected",
          metadata: {
            geolocation: {
              source: "browser",
              accuracyM: Math.round(position.coords.accuracy),
            },
          },
        });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  });
}

async function getGeolocationPermission(): Promise<PermissionState | "unsupported"> {
  if (!navigator.permissions?.query) return "unsupported";

  try {
    const result = await navigator.permissions.query({ name: "geolocation" as PermissionName });
    return result.state;
  } catch {
    return "unsupported";
  }
}

type CachedIpLocation = DetectedLocation & { cachedAt: number };

function readIpLocationCache(): DetectedLocation | null {
  try {
    const raw = sessionStorage.getItem(IP_LOCATION_CACHE_KEY);
    if (!raw) return null;
    const cached: CachedIpLocation = JSON.parse(raw);
    if (Date.now() - cached.cachedAt > IP_LOCATION_CACHE_TTL_MS) {
      sessionStorage.removeItem(IP_LOCATION_CACHE_KEY);
      return null;
    }
    return cached;
  } catch {
    return null;
  }
}

function writeIpLocationCache(location: DetectedLocation): void {
  try {
    const entry: CachedIpLocation = { ...location, cachedAt: Date.now() };
    sessionStorage.setItem(IP_LOCATION_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // sessionStorage unavailable — silently skip caching
  }
}

async function getIpLocation(): Promise<DetectedLocation | null> {
  const cached = readIpLocationCache();
  if (cached) return cached;

  const result = await fetchIpLocationFromServer();
  if (result) {
    writeIpLocationCache(result);
    return result;
  }

  const fallback = await fetchIpApiLocationDirect();
  if (fallback) {
    writeIpLocationCache(fallback);
    return fallback;
  }

  const last = await fetchIpWhoIsLocationDirect();
  if (last) writeIpLocationCache(last);
  return last;
}

async function fetchIpLocationFromServer(): Promise<DetectedLocation | null> {
  try {
    const response = await fetch("/api/location", { cache: "no-store" });
    if (!response.ok) return null;
    const data = await response.json();
    const longitude = Number(data.position?.[0]);
    const latitude = Number(data.position?.[1]);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;
    return {
      position: [longitude, latitude],
      accuracyM: data.accuracyM ?? IP_LOCATION_ACCURACY_M,
      source: "ip",
      label: data.label || "Approximate IP location detected",
      metadata: data.metadata ?? {},
    };
  } catch {
    return null;
  }
}

async function fetchIpApiLocationDirect(): Promise<DetectedLocation | null> {
  try {
    const response = await fetch("https://ipapi.co/json/", { cache: "no-store" });
    if (!response.ok) return null;

    const data = await response.json();
    const longitude = Number(data.longitude);
    const latitude = Number(data.latitude);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;

    const label = [data.city, data.region, data.country_name].filter(Boolean).join(", ");
    return {
      position: [longitude, latitude],
      accuracyM: IP_LOCATION_ACCURACY_M,
      source: "ip",
      label: label || "Approximate IP location detected",
      metadata: {
        clientIp: typeof data.ip === "string" ? data.ip : undefined,
        ipLocation: {
          provider: "ipapi.co",
          city: data.city,
          region: data.region,
          country: data.country_name,
          countryCode: data.country_code,
          latitude,
          longitude,
        },
      },
    };
  } catch {
    return null;
  }
}

async function fetchIpWhoIsLocationDirect(): Promise<DetectedLocation | null> {
  try {
    const response = await fetch("https://ipwho.is/", { cache: "no-store" });
    if (!response.ok) return null;

    const data = await response.json();
    const longitude = Number(data.longitude);
    const latitude = Number(data.latitude);
    if (!data.success || !Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;

    const label = [data.city, data.region, data.country].filter(Boolean).join(", ");
    return {
      position: [longitude, latitude],
      accuracyM: IP_LOCATION_ACCURACY_M,
      source: "ip",
      label: label || "Approximate IP location detected",
      metadata: {
        clientIp: typeof data.ip === "string" ? data.ip : undefined,
        ipLocation: {
          provider: "ipwho.is",
          city: data.city,
          region: data.region,
          country: data.country,
          countryCode: data.country_code,
          latitude,
          longitude,
        },
      },
    };
  } catch {
    return null;
  }
}

async function reverseGeocode(position: [number, number]): Promise<string | null> {
  const [longitude, latitude] = position;
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: latitude.toString(),
    lon: longitude.toString(),
  });

  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
      cache: "no-store",
      headers: {
        "accept-language": "en",
      },
    });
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

async function searchLocationByAddress(query: string): Promise<{ position: [number, number]; label: string } | null> {
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "1",
  });

  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      cache: "no-store",
      headers: {
        "accept-language": "en",
      },
    });
    if (!response.ok) return null;

    const data = (await response.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
    const first = data[0];
    if (!first) return null;

    const latitude = Number(first.lat);
    const longitude = Number(first.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

    return {
      position: [Number(longitude.toFixed(6)), Number(latitude.toFixed(6))],
      label: typeof first.display_name === "string" ? first.display_name : formatCoordinatesLabel([longitude, latitude]),
    };
  } catch {
    return null;
  }
}

export function ReportIncidentModal({
  isOpen,
  onClose,
  sessionId,
  onSubmitted,
  initialPhotoFile,
  onInitialPhotoConsumed,
  initialDraft,
  onInitialDraftConsumed,
  startTutorial,
}: ReportIncidentModalProps) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const categorySectionRef = useRef<HTMLDivElement>(null);
  const locationSectionRef = useRef<HTMLDivElement>(null);
  const photoSectionRef = useRef<HTMLDivElement>(null);
  const descriptionSectionRef = useRef<HTMLLabelElement>(null);
  const submitSectionRef = useRef<HTMLDivElement>(null);
  const draftAppliedRef = useRef(false);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; message: string } | null>(null);
  const [fieldHint, setFieldHint] = useState<{
    field: ReportFieldHint;
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submittedReport, setSubmittedReport] = useState<SubmittedReport | null>(null);
  const [phoneNumber, setPhoneNumber] = useState(DEFAULT_PHONE_PREFIX);
  const [otpCode, setOtpCode] = useState("");
  const [otpStatus, setOtpStatus] = useState<{ tone: "ok" | "error"; message: string } | null>(null);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [reverseGeocoding, setReverseGeocoding] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [showVerificationPopup, setShowVerificationPopup] = useState(false);
  const [redetecting, setRedetecting] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const isPhoneNumberReady = phoneNumber.replace(/\D/g, "").length >= 11;

  const clearPhoto = useCallback(() => {
    setPhotoPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setPhotoUrl(null);
    setPhotoError(null);
  }, []);

  const uploadPhoto = useCallback(async (file: File) => {
    setPhotoError(null);
    setPhotoUploading(true);
    try {
      const compressed = await compressImage(file);
      const formData = new FormData();
      formData.append("file", compressed);
      formData.append("anonymousId", getAnonymousSessionId());

      const response = await fetch("/api/reports/photo", {
        method: "POST",
        body: formData,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error ?? `Photo upload failed (${response.status})`);
      }

      setPhotoUrl(body.photoUrl);
      setPhotoPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return URL.createObjectURL(compressed);
      });
    } catch (error) {
      setPhotoError((error as Error).message);
    } finally {
      setPhotoUploading(false);
    }
  }, []);

  const onPhotoSelected = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        setPhotoError("Please choose an image file.");
        return;
      }
      void uploadPhoto(file);
    },
    [uploadPhoto],
  );

  const applyDetectedLocation = useCallback((location: DetectedLocation) => {
    setForm((current) => {
      if (current.locationSource === "manual" || mapInteractionGuard.active) {
        return current;
      }

      return {
        ...current,
        position: location.position,
        locationAccuracyM: location.accuracyM,
        locationSource: location.source,
        detectedLocationLabel: location.label,
        metadata: {
          ...current.metadata,
          ...location.metadata,
          locationSource: location.source,
        },
      };
    });
  }, []);

  const detectLocation = useCallback(
    async ({ allowBrowserPrompt = false }: { allowBrowserPrompt?: boolean } = {}) => {
      setLocating(true);
      setStatus(null);

      try {
        const ipLocation = await getIpLocation();
        if (ipLocation) {
          applyDetectedLocation(ipLocation);
        }

        const permission = await getGeolocationPermission();
        const shouldUseBrowserLocation = permission === "granted" || allowBrowserPrompt;
        if (shouldUseBrowserLocation) {
          const browserLocation = await getBrowserLocation();
          if (browserLocation) {
            applyDetectedLocation({
              ...browserLocation,
              metadata: {
                ...ipLocation?.metadata,
                ...browserLocation.metadata,
                geolocationPermission: permission,
              },
            });
            return browserLocation;
          }
        }

        if (ipLocation) {
          return ipLocation;
        }

        setStatus({
          tone: "error",
          message: "Unable to detect your location automatically. Please check browser location access or network connectivity.",
        });
        return null;
      } finally {
        setLocating(false);
      }
    },
    [applyDetectedLocation],
  );

  const redetectLocation = useCallback(async () => {
    try {
      sessionStorage.removeItem(IP_LOCATION_CACHE_KEY);
    } catch {
      // ignore
    }
    setForm((current) => ({
      ...current,
      position: undefined,
      locationAccuracyM: undefined,
      locationSource: undefined,
      detectedLocationLabel: undefined,
    }));
    setLocationQuery("");
    setRedetecting(true);
    try {
      await detectLocation({ allowBrowserPrompt: true });
    } finally {
      setRedetecting(false);
    }
  }, [detectLocation]);

  const applyManualPinnedLocation = useCallback((position: [number, number], label?: string) => {
    const coordinateLabel = formatCoordinatesLabel(position);

    setForm((current) => ({
      ...current,
      position,
      locationAccuracyM: undefined,
      locationSource: "manual",
      detectedLocationLabel: label ?? `Pinned at ${coordinateLabel}`,
      metadata: {
        ...current.metadata,
        locationSource: "manual",
        mapPin: {
          latitude: position[1],
          longitude: position[0],
          pinnedAt: new Date().toISOString(),
        },
        ...(label ? { reverseGeocodedAddress: label } : {}),
      },
    }));
  }, []);

  const pinLocationFromMap = useCallback(async (position: [number, number]) => {
    const coordinateLabel = formatCoordinatesLabel(position);
    applyManualPinnedLocation(position);
    setLocationQuery(coordinateLabel);

    setReverseGeocoding(true);
    try {
      const resolvedLabel = await reverseGeocode(position);
      if (!resolvedLabel) return;

      setForm((current) => {
        if (!current.position) return current;
        const [currentLongitude, currentLatitude] = current.position;
        if (currentLongitude !== position[0] || currentLatitude !== position[1]) {
          return current;
        }

        return {
          ...current,
          detectedLocationLabel: resolvedLabel,
          metadata: {
            ...current.metadata,
            reverseGeocodedAddress: resolvedLabel,
          },
        };
      });
      setLocationQuery(resolvedLabel);
    } finally {
      setReverseGeocoding(false);
    }
  }, [applyManualPinnedLocation]);

  const searchAndPinLocation = useCallback(async () => {
    const query = locationQuery.trim();
    if (!query) {
      setStatus({ tone: "error", message: "Enter an address to search." });
      return;
    }

    setSearchingLocation(true);
    setStatus(null);
    try {
      const result = await searchLocationByAddress(query);
      if (!result) {
        setStatus({ tone: "error", message: "Address not found. Try a more specific location." });
        return;
      }

      applyManualPinnedLocation(result.position, result.label);
      setLocationQuery(result.label);
    } finally {
      setSearchingLocation(false);
    }
  }, [applyManualPinnedLocation, locationQuery]);

  useEffect(() => {
    if (!isOpen) return;
    void detectLocation();
  }, [detectLocation, isOpen]);

  // When the modal is opened with a photo captured from the chat camera button,
  // upload it immediately so it appears pre-attached.
  useEffect(() => {
    if (!isOpen || !initialPhotoFile) return;
    void uploadPhoto(initialPhotoFile);
    onInitialPhotoConsumed?.();
  }, [isOpen, initialPhotoFile, uploadPhoto, onInitialPhotoConsumed]);

  useEffect(() => {
    if (!form.detectedLocationLabel) return;
    setLocationQuery(form.detectedLocationLabel);
  }, [form.detectedLocationLabel]);

  // Prefill the form from an AERIS-detected incident draft (category +
  // description). Applied once per open so it never clobbers user edits.
  useEffect(() => {
    if (!isOpen) {
      draftAppliedRef.current = false;
      return;
    }
    if (draftAppliedRef.current || !initialDraft) return;
    draftAppliedRef.current = true;

    const validCategory = CATEGORIES.some((c) => c.value === initialDraft.category);
    setForm((current) => ({
      ...current,
      category: validCategory ? (initialDraft.category as string) : current.category,
      description: initialDraft.description?.trim()
        ? initialDraft.description.trim()
        : current.description,
    }));
    if (initialDraft.locationHint && initialDraft.locationHint.trim()) {
      setLocationQuery(initialDraft.locationHint.trim());
    }
    onInitialDraftConsumed?.();
  }, [isOpen, initialDraft, onInitialDraftConsumed]);

  // Kick off the guided walkthrough once the modal is open.
  useEffect(() => {
    if (isOpen && startTutorial) {
      setTutorialStep(0);
    }
  }, [isOpen, startTutorial]);

  // When closed, reset form state so the next open starts clean.
  useEffect(() => {
    if (!isOpen) {
      setTutorialStep(null);
      setFieldHint(null);
      setForm(EMPTY_FORM);
      setStatus(null);
      setSubmittedReport(null);
      setPhoneNumber(DEFAULT_PHONE_PREFIX);
      setOtpCode("");
      setOtpStatus(null);
      setShowVerificationPopup(false);
      setLocationQuery("");
      clearPhoto();
    }
  }, [isOpen, clearPhoto]);

  // Scroll the highlighted section into view as the walkthrough advances.
  useEffect(() => {
    if (tutorialStep === null) return;
    const target = TUTORIAL_STEPS[tutorialStep]?.target;
    const node: HTMLElement | null =
      target === "category"
        ? categorySectionRef.current
        : target === "location"
          ? locationSectionRef.current
          : target === "photo"
            ? photoSectionRef.current
            : target === "description"
              ? descriptionSectionRef.current
              : target === "submit"
                ? submitSectionRef.current
                : null;
    node?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [tutorialStep]);

  const showFieldHelp = useCallback((hint: { field: ReportFieldHint; message: string }) => {
    setFieldHint(hint);
    setStatus(null);

    const targetRef =
      hint.field === "description"
        ? descriptionSectionRef
        : hint.field === "category"
          ? categorySectionRef
          : locationSectionRef;
    targetRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });

    requestAnimationFrame(() => {
      if (hint.field === "description") {
        descriptionSectionRef.current?.querySelector("textarea")?.focus();
      } else if (hint.field === "location") {
        locationSectionRef.current?.querySelector("input")?.focus();
      }
    });
  }, []);

  useEffect(() => {
    if (fieldHint?.field === "description" && form.description.trim()) {
      setFieldHint(null);
    }
    if (fieldHint?.field === "location" && form.position) {
      setFieldHint(null);
    }
  }, [form.description, form.position, fieldHint]);

  if (!isOpen) return null;

  const activeTutorial = tutorialStep !== null ? TUTORIAL_STEPS[tutorialStep] : null;
  const highlightTarget = activeTutorial?.target ?? null;
  // Spotlight effect: clean ring on the focused section, blur + dim the rest.
  const sectionTutorialClass = (target: TutorialTarget): string => {
    if (!activeTutorial) return "";
    return highlightTarget === target
      ? "relative z-10 rounded-xl ring-2 ring-aeris-accent ring-offset-4 ring-offset-aeris-panel-solid shadow-pop transition-all duration-300"
      : "pointer-events-none select-none opacity-40 blur-[2px] transition-all duration-300";
  };

  const endTutorial = () => setTutorialStep(null);
  const nextTutorialStep = () =>
    setTutorialStep((step) =>
      step === null || step >= TUTORIAL_STEPS.length - 1 ? null : step + 1,
    );
  const prevTutorialStep = () =>
    setTutorialStep((step) => (step === null || step <= 0 ? step : step - 1));

  const fieldHintClass = (field: ReportFieldHint): string =>
    fieldHint?.field === field
      ? "rounded-xl ring-2 ring-aeris-warm ring-offset-2 ring-offset-aeris-panel-solid transition-shadow"
      : "";

  const fieldHintMessage = (field: ReportFieldHint): string | null =>
    fieldHint?.field === field ? fieldHint.message : null;

  const submitReport = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!form.description.trim()) {
      showFieldHelp({
        field: "description",
        message: "Add a brief description of what's happening before sending your report.",
      });
      return;
    }

    setSubmitting(true);
    setFieldHint(null);
    try {
      const detectedLocation = form.position ? null : await detectLocation({ allowBrowserPrompt: true });
      const position = form.position ?? detectedLocation?.position;

      if (!position) {
        showFieldHelp({
          field: "location",
          message: "Pin the incident on the map, search an address, or tap Auto-detect to set a location.",
        });
        return;
      }

      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          category: form.category,
          description: form.description,
          position,
          locationAccuracyM: form.locationAccuracyM ?? detectedLocation?.accuracyM,
          photoUrl: photoUrl ?? undefined,
          anonymousId: getAnonymousSessionId(),
          sessionId: sessionId ?? undefined,
          metadata: {
            ...form.metadata,
            ...detectedLocation?.metadata,
          },
        }),
      });

      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error ?? `Report failed (${response.status})`);
      }

      onSubmitted?.();
      onClose();
    } catch (error) {
      const message = (error as Error).message;
      const fieldError = fieldHintFromApiError(message);
      if (fieldError) {
        showFieldHelp(fieldError);
      } else {
        setStatus({ tone: "error", message });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const requestOtp = async () => {
    if (!submittedReport) return;
    setRequestingOtp(true);
    setOtpStatus(null);

    try {
      const response = await fetch("/api/reports/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "request",
          reportId: submittedReport.id,
          anonymousId: getAnonymousSessionId(),
          phoneNumber,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error ?? `Unable to request OTP (${response.status})`);
      }

      setOtpStatus({
        tone: "ok",
        message: body.devOtpCode
          ? `Development OTP: ${body.devOtpCode}`
          : body.message ?? "OTP request recorded. SMS delivery will be enabled when the provider is configured.",
      });
    } catch (error) {
      setOtpStatus({ tone: "error", message: (error as Error).message });
    } finally {
      setRequestingOtp(false);
    }
  };

  const verifyOtp = async () => {
    if (!submittedReport) return;
    setVerifyingOtp(true);
    setOtpStatus(null);

    try {
      const response = await fetch("/api/reports/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          reportId: submittedReport.id,
          anonymousId: getAnonymousSessionId(),
          phoneNumber,
          otpCode,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error ?? `Unable to verify OTP (${response.status})`);
      }

      setOtpStatus({
        tone: "ok",
        message: "Mobile verified. Proxy wallet assigned and BASE mint queued.",
      });
      setShowVerificationPopup(false);
      onSubmitted?.();
    } catch (error) {
      setOtpStatus({ tone: "error", message: (error as Error).message });
    } finally {
      setVerifyingOtp(false);
    }
  };

  const skipVerification = () => {
    setShowVerificationPopup(false);
    setStatus({
      tone: "ok",
      message:
        "Verification skipped for now. Unverified reports are queued after verified reports (FIFO within each queue).",
    });
  };

  return (
    <>
      <Sheet
        isOpen={isOpen}
        onClose={onClose}
        title="Report an incident"
        subtitle="Public reports reach the dashboard as unverified intelligence."
        icon={Megaphone}
        tone="warm"
        size="md"
        tall
        closeLabel="Close report form"
        bodyClassName="flex flex-col p-0"
      >
          <form onSubmit={submitReport} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
            <div
              className={cn(
                "-mx-4 -mt-4 mb-1 overflow-hidden border-b border-aeris-border",
                activeTutorial && "pointer-events-none select-none opacity-40 blur-[2px] transition-all duration-300",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={typeof aerisAdsBanner === "string" ? aerisAdsBanner : aerisAdsBanner.src}
                alt="Para sa impormasyon at tulong: disaster information and relief"
                className="h-auto w-full object-cover object-center"
              />
            </div>
            <div
              ref={categorySectionRef}
              className={cn(
                "space-y-2",
                fieldHintClass("category"),
                sectionTutorialClass("category"),
              )}
            >
              <span className="aeris-label block">Situation type</span>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((category) => {
                  const selected = form.category === category.value;
                  return (
                    <button
                      key={category.value}
                      type="button"
                      onClick={() => setForm({ ...form, category: category.value })}
                      aria-pressed={selected}
                      className={cn(
                        "flex min-h-[3.25rem] items-center gap-2 rounded-[14px] border-[1.5px] px-3 py-2.5 text-left transition-colors active:scale-[0.98]",
                        selected
                          ? "border-aeris-accent bg-aeris-chip-on shadow-pill"
                          : "border-aeris-border bg-aeris-panel-solid hover:border-aeris-rim",
                      )}
                    >
                      <span
                        className={cn("h-2 w-2 shrink-0 rounded-full", category.dotColor)}
                        aria-hidden
                      />
                      <span className="shrink-0 text-base leading-none" aria-hidden>
                        {category.emoji}
                      </span>
                      <span className="text-body-sm font-extrabold leading-tight text-aeris-text">
                        {category.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              {fieldHintMessage("category") && (
                <p
                  role="status"
                  className="aeris-notice flex items-start gap-2 px-3 py-2 text-body-sm font-bold text-aeris-warn" data-tone="warm"
                >
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{fieldHintMessage("category")}</span>
                </p>
              )}
            </div>

            <div
              ref={locationSectionRef}
              className={cn(
                "space-y-2",
                fieldHintClass("location"),
                sectionTutorialClass("location"),
              )}
            >
              <div className="flex items-center gap-2">
                <span className="aeris-label block">Location</span>
                <button
                  type="button"
                  onClick={() => void redetectLocation()}
                  disabled={locating || redetecting}
                  className="aeris-btn-soft ml-auto min-h-[2.25rem] px-3 text-chrome"
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden />
                  {redetecting ? "Detecting…" : "Detect my location"}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  aria-label="Search or edit address"
                  value={locationQuery}
                  onChange={(event) => setLocationQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void searchAndPinLocation();
                    }
                  }}
                  placeholder="Search or edit address"
                  className="aeris-input h-11 min-w-0 flex-1 px-3 text-base"
                />
                <button
                  type="button"
                  onClick={() => void searchAndPinLocation()}
                  disabled={searchingLocation}
                  className="aeris-btn-soft"
                >
                  <Search className="h-4 w-4" aria-hidden />
                  {searchingLocation ? "Searching…" : "Search"}
                </button>
              </div>
              <div className="aeris-row space-y-2 overflow-hidden p-2">
                <LocationMapPicker
                  center={form.position ?? DEFAULT_MAP_CENTER}
                  selected={form.position}
                  onSelect={(position) => void pinLocationFromMap(position)}
                />
                <p className="px-1 text-chrome font-semibold text-aeris-muted">
                  Drag the map so the pin sits over the exact house or building.
                </p>
              </div>
              <div
                className="aeris-notice px-3 py-2 text-chrome font-bold leading-snug text-aeris-ink2"
                data-tone="accent"
              >
                {locating
                  ? "Detecting location automatically..."
                  : reverseGeocoding
                    ? "Resolving pinned location details..."
                  : form.detectedLocationLabel
                    ? `${form.detectedLocationLabel}${
                        form.locationAccuracyM ? `, accuracy about ${form.locationAccuracyM}m` : ""
                      }`
                    : "Drag the map or search to set the incident location."}
              </div>
              {fieldHintMessage("location") && (
                <p
                  role="status"
                  className="aeris-notice flex items-start gap-2 px-3 py-2 text-body-sm font-bold text-aeris-warn" data-tone="warm"
                >
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{fieldHintMessage("location")}</span>
                </p>
              )}
            </div>

            <div
              ref={photoSectionRef}
              className={cn(
                "space-y-2",
                sectionTutorialClass("photo"),
              )}
            >
              <span className="aeris-label block">Photo evidence (optional)</span>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={onPhotoSelected}
              />
              {photoPreview ? (
                <div className="aeris-row relative w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoPreview}
                    alt="Selected evidence preview"
                    className="max-h-48 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={clearPhoto}
                    className="aeris-round absolute right-2 top-2 text-aeris-danger"
                    aria-label="Remove photo"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={photoUploading}
                  className="aeris-btn-soft w-full"
                >
                  {photoUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  {photoUploading ? "Uploading…" : "Add photo"}
                </button>
              )}
              {photoError && (
                <p role="alert" className="text-chrome font-bold text-aeris-danger">{photoError}</p>
              )}
              <p className="text-chrome font-semibold leading-snug text-aeris-muted">
                Photos help operators verify the situation. Avoid faces and other
                sensitive details when you can.
              </p>
            </div>

            <label
              ref={descriptionSectionRef}
              className={cn(
                "block space-y-1.5",
                fieldHintClass("description"),
                sectionTutorialClass("description"),
              )}
            >
              <span className="aeris-label block">Description</span>
              <textarea
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                maxLength={280}
                placeholder="What is happening? Include landmarks, urgency, and visible risks."
                className="aeris-input min-h-24 w-full resize-none px-3 py-2.5 text-base"
              />
              {fieldHintMessage("description") && (
                <p
                  role="status"
                  className="aeris-notice flex items-start gap-2 px-3 py-2 text-body-sm font-bold text-aeris-warn" data-tone="warm"
                >
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{fieldHintMessage("description")}</span>
                </p>
              )}
            </label>

            {submittedReport && !showVerificationPopup && (
              <div className="aeris-notice px-3 py-2.5 text-body-sm" data-tone="ok">
                <p className="font-extrabold text-aeris-text">
                  Report ID: {submittedReport.messageId ?? submittedReport.id}
                </p>
                <p className="mt-1 text-chrome font-semibold text-aeris-muted">
                  Phone verification is optional. You can do it later from My reports.
                </p>
                <button
                  type="button"
                  className="aeris-btn-soft mt-2 min-h-[2.25rem] text-chrome"
                  onClick={() => setShowVerificationPopup(true)}
                >
                  Verify phone (optional)
                </button>
              </div>
            )}
            </div>

            <div
              ref={submitSectionRef}
              className={cn(
                "shrink-0 border-t border-aeris-border bg-aeris-panel-solid p-4 pb-[max(1rem,env(safe-area-inset-bottom))]",
                sectionTutorialClass("submit"),
              )}
            >
              {status?.tone === "error" && (
                <p role="alert" className="aeris-notice mb-3 px-3 py-2 text-body-sm font-bold text-aeris-danger" data-tone="danger">
                  {status.message}
                </p>
              )}

              <div className="flex gap-2">
                <button type="button" className="aeris-btn-soft flex-1" onClick={onClose}>
                  Close
                </button>
                <button
                  type="submit"
                  className="aeris-btn-warm flex-[2]"
                  disabled={submitting || (locating && !form.position)}
                >
                  {submitting ? "Sending…" : locating && !form.position ? "Detecting location…" : "Send report"}
                </button>
              </div>
            </div>
          </form>
      </Sheet>

      {/* Guided walkthrough — floating agent avatar + speech bubble. */}
      {activeTutorial && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-sheet-top flex justify-center px-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]">
          <div className="flex w-full max-w-lg items-end gap-1 sm:gap-2">
            <img
              src={
                typeof aerisAgentAvatar === "string"
                  ? aerisAgentAvatar
                  : aerisAgentAvatar.src
              }
              alt="A.E.R.I.S. agent"
              className="pointer-events-none h-28 w-auto shrink-0 select-none drop-shadow-2xl sm:h-36"
            />
            <div className="panel-glass pointer-events-auto relative mb-3 flex-1 p-4">
              {/* Speech bubble tail pointing to the avatar */}
              <span
                aria-hidden
                className="absolute -left-1.5 bottom-6 h-3 w-3 rotate-45 border-b border-l border-aeris-rim bg-aeris-panel-solid"
              />
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <p className="aeris-label text-aeris-accent">
                    {activeTutorial.title}
                  </p>
                  <p className="mt-1 text-body-sm font-semibold leading-snug text-aeris-text">
                    {activeTutorial.body}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={endTutorial}
                  className="aeris-btn-soft -mr-1 -mt-1 min-h-[2rem] shrink-0 px-2.5 text-chrome"
                >
                  Skip
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-chrome font-bold text-aeris-muted">
                  {(tutorialStep ?? 0) + 1} of {TUTORIAL_STEPS.length}
                </span>
                <div className="flex items-center gap-2">
                  {(tutorialStep ?? 0) > 0 && (
                    <button
                      type="button"
                      className="aeris-btn-soft min-h-[2.25rem] px-3 text-chrome"
                      onClick={prevTutorialStep}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
                      Back
                    </button>
                  )}
                  <button
                    type="button"
                    className="aeris-btn-cta min-h-[2.25rem] px-3 text-chrome"
                    onClick={nextTutorialStep}
                  >
                    {(tutorialStep ?? 0) >= TUTORIAL_STEPS.length - 1 ? (
                      "Got it"
                    ) : (
                      <>
                        Next
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <Sheet
        isOpen={Boolean(submittedReport && showVerificationPopup)}
        onClose={skipVerification}
        layer="top"
        size="sm"
        title="Verify your mobile number"
        subtitle={submittedReport ? `Message ID: ${submittedReport.messageId ?? submittedReport.id}` : undefined}
        icon={ShieldCheck}
        closeLabel="Verify later"
        footer={
          <button type="button" className="aeris-btn-soft ml-auto" onClick={skipVerification}>
            Verify later
          </button>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-body-sm font-semibold text-aeris-ink2">
            Optional: verifying your number helps operators prioritise your report.
          </p>
          <p className="aeris-notice px-3 py-2 text-chrome font-bold text-aeris-warn" data-tone="warm">
            Skip this in an emergency. Unverified reports still appear on the dashboard.
          </p>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <input
              type="tel"
              aria-label="PH mobile number"
              placeholder="PH mobile number"
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              className="aeris-input h-11 px-3 text-base"
            />
            <button
              type="button"
              className="aeris-btn-soft"
              onClick={() => void requestOtp()}
              disabled={requestingOtp || !isPhoneNumberReady}
            >
              {requestingOtp ? "Sending…" : "Send code"}
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="6-digit code"
              maxLength={6}
              placeholder="6-digit code"
              value={otpCode}
              onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              className="aeris-input h-11 px-3 text-base tabular-nums tracking-widest"
            />
            <button
              type="button"
              className="aeris-btn-cta"
              onClick={() => void verifyOtp()}
              disabled={verifyingOtp || otpCode.length !== 6 || !isPhoneNumberReady}
            >
              {verifyingOtp ? "Verifying…" : "Verify now"}
            </button>
          </div>
          {otpStatus && (
            <p
              role="status"
              className="aeris-notice px-3 py-2 text-chrome font-bold text-aeris-text"
              data-tone={otpStatus.tone === "ok" ? "ok" : "danger"}
            >
              {otpStatus.message}
            </p>
          )}
        </div>
      </Sheet>
    </>
  );
}
