"use client";

import { Chatbot } from "@/components/chat/Chatbot";

export default function ChatPage() {
  // Full-bleed on the sky ground, like the game and dashboard; the chat column
  // centres itself (max-w-3xl) on wide screens.
  return (
    <div className="h-app w-full overflow-hidden bg-sky">
      <Chatbot />
    </div>
  );
}
