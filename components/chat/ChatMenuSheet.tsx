"use client";

import React from "react";
import { ChevronRight, HandHeart, Inbox, LocateFixed, MessageSquarePlus, Menu } from "lucide-react";

import { Sheet } from "@/components/ui/sheet";
import { AerisAvatar } from "@/components/chat/ChatChrome";

type MenuItem = {
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
};

/**
 * Everything that used to crowd the chat screen (Donate, legal line, new chat)
 * lives here, one tap from the bar.
 */
export function ChatMenuSheet({
  isOpen,
  onClose,
  onNewChat,
  onOpenInbox,
  onOpenDonate,
  onRedetect,
}: {
  isOpen: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onOpenInbox: () => void;
  onOpenDonate: () => void;
  onRedetect: () => void;
}) {
  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };

  const items: MenuItem[] = [
    { label: "New conversation", hint: "Start a fresh chat with AERIS", icon: MessageSquarePlus, onClick: run(onNewChat) },
    { label: "My reports", hint: "Status of reports you have sent", icon: Inbox, onClick: run(onOpenInbox) },
    { label: "Detect my location again", hint: "AERIS uses it for local answers", icon: LocateFixed, onClick: run(onRedetect) },
    { label: "Donate to relief", hint: "Support families hit by storms", icon: HandHeart, onClick: run(onOpenDonate) },
  ];

  return (
    <Sheet isOpen={isOpen} onClose={onClose} title="Menu" icon={Menu} size="sm">
      <div className="flex flex-col gap-2">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="aeris-row flex min-h-[3.5rem] items-center gap-3 px-3 py-2.5 text-left transition-colors hover:border-aeris-rim"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-aeris-kicker text-aeris-kicker-ink">
                <Icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body-sm font-extrabold text-aeris-text">{item.label}</span>
                <span className="block text-chrome font-semibold text-aeris-muted">{item.hint}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-aeris-muted" aria-hidden />
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-start gap-3 rounded-[14px] bg-aeris-elev/70 p-3">
        <AerisAvatar size="sm" />
        <div className="min-w-0">
          <p className="text-body-sm font-extrabold text-aeris-text">About AERIS</p>
          <p className="text-chrome font-semibold leading-relaxed text-aeris-ink2">
            Autonomous Emergency Response Intel System, the disaster-resilience agent of bagyo.app. AERIS can make
            mistakes; for emergencies, always call 911 or your local hotline.
          </p>
          <p className="mt-2 text-chrome font-semibold text-aeris-muted">
            New Prontera Technologies Corp.™ · All rights reserved 2026
          </p>
        </div>
      </div>
    </Sheet>
  );
}
