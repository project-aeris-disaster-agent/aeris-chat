"use client";

import React, { useState } from "react";
import { ExternalLink, Copy, Check, HandHeart } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/ui/sheet";
import aerisAdsBanner from "@/assets/ads_v1_2026.gif";

interface DonationWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const WALLET_ADDRESS = "0xf4526c10dfdeaf7c4b8942793373cb0b139e60db";

// Generate QR code URL using a QR code service
// Navy on white, the theme's ink.
const getQRCodeUrl = (address: string) => {
  const bgColor = "FFFFFF";
  const fgColor = "0F2A47";
  return `https://api.qrserver.com/v1/create-qr-code/?size=256x256&bgcolor=${bgColor}&color=${fgColor}&data=${encodeURIComponent(address)}`;
};

export function DonationWalletModal({ isOpen, onClose }: DonationWalletModalProps) {
  const [copied, setCopied] = useState(false);
  const qrImageUrl = getQRCodeUrl(WALLET_ADDRESS);

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(WALLET_ADDRESS);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy address:", err);
      // Fallback for older browsers
      const textArea = document.createElement("textarea");
      textArea.value = WALLET_ADDRESS;
      textArea.style.position = "fixed";
      textArea.style.opacity = "0";
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (fallbackErr) {
        console.error("Fallback copy failed:", fallbackErr);
      }
      document.body.removeChild(textArea);
    }
  };

  const handleOpenMetaMask = () => {
    window.open(
      `https://metamask.app.link/send/${WALLET_ADDRESS}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  if (!isOpen) return null;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Donate to relief"
      subtitle="Crypto donations fund disaster information and relief work."
      icon={HandHeart}
      tone="warm"
      size="sm"
      closeLabel="Close donation wallet"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="aeris-row p-3 shadow-pill">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrImageUrl}
            alt="QR code for the AERIS donation wallet address"
            className="h-44 w-44 object-contain md:h-52 md:w-52"
            onError={(e) => {
              // Fallback if the QR code service fails: the address below still works.
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        </div>

        <div className="w-full text-center">
          <p className="aeris-label">ERC-20 address</p>
          <p className="mt-1 text-body-sm font-semibold text-aeris-ink2">
            Send from any EVM network: <span className="font-extrabold text-aeris-text">ETH, Base, BNB, Arbitrum, Polygon</span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyAddress}
          className="aeris-row flex w-full min-w-0 items-center gap-2 px-3 py-3 text-left transition-colors hover:border-aeris-rim"
          title="Tap to copy"
        >
          <span className="min-w-0 flex-1 truncate font-mono text-chrome font-bold text-aeris-ink2">{WALLET_ADDRESS}</span>
          <span className={cn("aeris-kicker shrink-0", copied && "bg-aeris-green-bg text-aeris-ok")}>
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </span>
        </button>

        <button type="button" onClick={handleOpenMetaMask} className="aeris-btn-warm w-full">
          <ExternalLink className="h-4 w-4" aria-hidden />
          Open MetaMask
        </button>

        <aside aria-label="Sponsored" className="aeris-row w-full overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={typeof aerisAdsBanner === "string" ? aerisAdsBanner : aerisAdsBanner.src}
            alt="Para sa impormasyon at tulong: disaster information and relief"
            className="block h-auto w-full min-w-0 object-contain"
          />
        </aside>
      </div>
    </Sheet>
  );
}

