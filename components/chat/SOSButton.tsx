"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type TorchVideoCapabilities = MediaTrackCapabilities & { torch?: boolean };

export interface SOSButtonProps {
  isActive: boolean;
  onToggleSOS: () => void;
}

export function SOSButton({ isActive: externalIsActive, onToggleSOS }: SOSButtonProps) {
  const [isActive, setIsActive] = useState(externalIsActive);
  // Set once the torch has been asked for during this SOS, so a denied or
  // unsupported camera is not prompted for again on every flash.
  const torchRequestedRef = useRef(false);

  const screenFlashRef = useRef<HTMLDivElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const morsePatternRef = useRef<Array<[number, boolean]>>([]);
  const currentStepRef = useRef<number>(0);
  const isActiveRef = useRef<boolean>(false);

  // S.O.S. Morse code pattern: ... --- ...
  // Short = 200ms, Long = 600ms, Gap = 200ms
  // Pattern: [duration, isOn] pairs
  // S = ... (3 short flashes with gaps)
  // O = --- (3 long flashes with gaps)
  // S = ... (3 short flashes with gaps)
  const SOS_PATTERN: Array<[number, boolean]> = [
    [200, true],   // S: short flash ON
    [200, false],  // gap OFF
    [200, true],   // short flash ON
    [200, false],  // gap OFF
    [200, true],   // short flash ON
    [200, false],  // letter gap OFF
    [600, true],   // O: long flash ON
    [200, false],  // gap OFF
    [600, true],   // long flash ON
    [200, false],  // gap OFF
    [600, true],   // long flash ON
    [200, false],  // letter gap OFF
    [200, true],   // S: short flash ON
    [200, false],  // gap OFF
    [200, true],   // short flash ON
    [200, false],  // gap OFF
    [200, true],   // short flash ON
    [1000, false], // long gap OFF before repeat
  ];

  // Ask for the rear camera only when SOS is activated (a user gesture), never
  // on page load: a camera prompt before the user has done anything reads as
  // intrusive and gets denied, which then also breaks photo reports.
  const requestFlashlightPermission = async (): Promise<boolean> => {
    if (torchRequestedRef.current) return trackRef.current !== null;
    torchRequestedRef.current = true;
    if (!navigator.mediaDevices?.getUserMedia) return false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });

      const track = stream.getVideoTracks()[0];
      const capabilities = track?.getCapabilities?.() as TorchVideoCapabilities | undefined;

      if (capabilities?.torch && isActiveRef.current) {
        streamRef.current = stream;
        trackRef.current = track;
        return true;
      }
      stream.getTracks().forEach((t) => t.stop());
      return false;
    } catch (error) {
      console.log("Flashlight unavailable:", error);
      return false;
    }
  };

  const releaseFlashlight = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    trackRef.current = null;
  };

  // Control flashlight
  const controlFlashlight = async (on: boolean) => {
    if (!trackRef.current) return;

    try {
      if (trackRef.current && "applyConstraints" in trackRef.current) {
        await trackRef.current.applyConstraints({
          advanced: [{ torch: on } as any],
        });
      }
    } catch (error) {
      console.error("Flashlight control error:", error);
    }
  };

  // Start sound alarm
  const startSoundAlarm = () => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      const audioContext = audioContextRef.current;
      
      if (audioContext.state === "suspended") {
        audioContext.resume();
      }

      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
      
      // Alternating frequency pattern
      oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(1200, audioContext.currentTime + 0.5);
      oscillator.frequency.exponentialRampToValueAtTime(800, audioContext.currentTime + 1.0);

      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.start();
      
      // Create alternating pattern
      const alternateFrequency = () => {
        const now = audioContext.currentTime;
        oscillator.frequency.cancelScheduledValues(now);
        oscillator.frequency.setValueAtTime(800, now);
        oscillator.frequency.exponentialRampToValueAtTime(1200, now + 0.5);
        oscillator.frequency.exponentialRampToValueAtTime(800, now + 1.0);
      };

      const intervalId = setInterval(alternateFrequency, 1000);

      oscillatorRef.current = oscillator;
      gainNodeRef.current = gainNode;

      // Store interval ID for cleanup
      (oscillatorRef.current as any).__intervalId = intervalId;

      oscillator.onended = () => {
        clearInterval(intervalId);
      };
    } catch (error) {
      console.error("Sound alarm error:", error);
    }
  };

  // Stop sound alarm
  const stopSoundAlarm = () => {
    if (oscillatorRef.current) {
      try {
        const intervalId = (oscillatorRef.current as any).__intervalId;
        if (intervalId) {
          clearInterval(intervalId);
        }
        oscillatorRef.current.stop();
        oscillatorRef.current.disconnect();
      } catch (error) {
        console.error("Error stopping sound:", error);
      }
      oscillatorRef.current = null;
    }
    if (gainNodeRef.current) {
      gainNodeRef.current.disconnect();
      gainNodeRef.current = null;
    }
  };

  // Process one segment of the Morse code pattern
  const processPatternSegment = (segmentIndex: number) => {
    if (!isActiveRef.current || segmentIndex >= morsePatternRef.current.length) {
      // Restart pattern cycle if still active
      if (isActiveRef.current) {
        processPatternSegment(0);
      }
      return;
    }

    const [duration, isOn] = morsePatternRef.current[segmentIndex];

    if (screenFlashRef.current) {
      // Ensure overlay is visible
      screenFlashRef.current.style.display = "block";
      screenFlashRef.current.style.opacity = "1";
      
      // Flash between white (isOn=true) and black (isOn=false)
      screenFlashRef.current.style.backgroundColor = isOn ? "white" : "black";
    }

    // Control flashlight with same pattern (only ON when white). Read the
    // ref, not state: this loop runs from the closure created at activation.
    if (trackRef.current) {
      controlFlashlight(isOn).catch(console.error);
    }

    // Schedule next segment
    if (isActiveRef.current) {
      timeoutRef.current = setTimeout(() => {
        processPatternSegment(segmentIndex + 1);
      }, duration);
    }
  };

  // Start SOS features
  const startSOS = () => {
    setIsActive(true);
    isActiveRef.current = true;
    morsePatternRef.current = SOS_PATTERN;
    currentStepRef.current = 0;

    // Start screen flash - ensure it's visible
    if (screenFlashRef.current) {
      screenFlashRef.current.style.display = "block";
      screenFlashRef.current.style.opacity = "1";
    }

    // Start sound alarm
    startSoundAlarm();

    // Ask for the torch now that the user has asked for SOS.
    torchRequestedRef.current = false;
    void requestFlashlightPermission();

    // Start pattern from the beginning
    processPatternSegment(0);
  };

  // Stop SOS features
  const stopSOS = () => {
    setIsActive(false);
    isActiveRef.current = false;

    // Stop screen flash
    if (screenFlashRef.current) {
      screenFlashRef.current.style.display = "none";
      screenFlashRef.current.style.opacity = "0";
      screenFlashRef.current.style.backgroundColor = "white";
    }

    // Stop sound alarm
    stopSoundAlarm();

    // Turn the torch off and release the camera so the in-use light goes out.
    if (trackRef.current) {
      const track = trackRef.current;
      controlFlashlight(false)
        .catch(console.error)
        .finally(() => {
          if (trackRef.current === track) releaseFlashlight();
        });
    }

    // Cancel timeout
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  // Sync external state with internal state
  useEffect(() => {
    if (externalIsActive !== isActiveRef.current) {
      isActiveRef.current = externalIsActive;
      setIsActive(externalIsActive);
      
      if (externalIsActive) {
        startSOS();
      } else {
        stopSOS();
      }
    }
  }, [externalIsActive]);

  // Toggle SOS
  const toggleSOS = () => {
    onToggleSOS();
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopSOS();
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      releaseFlashlight();
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        audioContextRef.current.close().catch(console.error);
      }
    };
  }, []);

  return (
    <>
      {/* Screen flash overlay */}
      <div
        ref={screenFlashRef}
        className="fixed inset-0 z-[9998] pointer-events-none"
        style={{ 
          display: "none", 
          opacity: 1, 
          backgroundColor: "white"
        }}
      />

      {/* Stop control, shown only while SOS is on. SOS is started from the
          dock; this is the way out, so it must stay reachable above the flash
          overlay and the SOS confirm dialog (z 10003). Portalled to <body> to
          escape the parent's stacking context without lifting the overlay. */}
      {isActive && typeof document !== "undefined" && createPortal(
        <Button
          onClick={toggleSOS}
          variant="ghost"
          className={cn(
            "fixed z-[10010] pointer-events-auto",
            "top-[calc(env(safe-area-inset-top,0px)+0.5rem)] left-[calc(env(safe-area-inset-left,0px)+0.5rem)] md:top-4 md:left-4",
            "h-11 gap-1.5 rounded-full border-2 border-red-800 bg-red-600 px-4 text-sm font-bold uppercase tracking-wide text-white shadow-lg shadow-red-500/50",
            "hover:bg-red-700 hover:text-white",
          )}
          aria-label="Stop SOS"
        >
          <X className="h-5 w-5" aria-hidden />
          Stop SOS
        </Button>,
        document.body,
      )}
    </>
  );
}

