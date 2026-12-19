"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { AuthCard, type AuthMode } from "@/components/auth-form";

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthMode;
  subtitle?: string;
  onClose: () => void;
}

export function AuthModal({
  open,
  initialMode = "login",
  subtitle,
  onClose,
}: AuthModalProps) {
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to DesignPulse"
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#141413]/55 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[400px]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-3.5 top-3.5 z-10 inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#DCD8D0] bg-[#FDFCFA] text-[#7C7870] transition-colors duration-150 hover:text-[#141413]"
        >
          <X className="h-3.5 w-3.5" />
        </button>

        <AuthCard
          key={`${initialMode}-${subtitle ?? ""}`}
          initialMode={initialMode}
          subtitle={subtitle}
          onSuccess={onClose}
        />
      </div>
    </div>
  );
}
