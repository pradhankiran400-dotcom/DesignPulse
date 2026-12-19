"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

interface ImageLightboxProps {
  src: string;
  alt: string;
  onClose: () => void;
}

export function ImageLightbox({ src, alt, onClose }: ImageLightboxProps) {
  useEffect(() => {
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
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={onClose}
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#141413]/92 p-4 backdrop-blur-sm sm:p-8"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mb-3 flex w-full max-w-[92vw] items-center justify-between gap-4"
      >
        <p className="truncate text-xs font-medium text-[#FDFCFA]">{alt}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close full-size image"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/20 bg-white/10 text-[#FDFCFA] transition-colors duration-150 hover:bg-white/20"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] max-w-[92vw] rounded-md border border-white/15 bg-[#141413] object-contain"
      />
    </div>
  );
}
