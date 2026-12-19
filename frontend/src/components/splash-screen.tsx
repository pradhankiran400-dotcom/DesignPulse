"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "designpulse_splash_seen";

export function SplashScreen() {
  const [mounted, setMounted] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(STORAGE_KEY) === "1") {
        return;
      }
      window.sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      return;
    }

    setMounted(true);

    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, 2400);

    const unmountTimer = window.setTimeout(() => {
      setMounted(false);
    }, 2950);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
    };
  }, []);

  function handleSkip() {
    setFading(true);
    window.setTimeout(() => {
      setMounted(false);
    }, 500);
  }

  if (!mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#F5F3EE] transition-opacity duration-500 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      aria-label="DesignPulse loading screen"
    >
      <button
        type="button"
        onClick={handleSkip}
        className="absolute right-6 top-6 rounded-md border border-[#DCD8D0] bg-[#FDFCFA] px-3 py-1.5 text-xs font-medium text-[#4A4843] transition-colors duration-150 hover:border-[#141413] hover:text-[#141413]"
      >
        Skip
      </button>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/into.gif"
        alt="DesignPulse"
        className="h-auto w-72 select-none md:w-96"
      />
    </div>
  );
}
