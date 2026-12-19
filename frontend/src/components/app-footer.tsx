"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";

interface MetricsSnapshot {
  helpful_rate: number;
  total_feedback: number;
}

export function AppFooter() {
  const backendUrl = useMemo(
    () =>
      (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000").replace(
        /\/$/,
        ""
      ),
    []
  );

  const [status, setStatus] = useState<"checking" | "online" | "offline">(
    "checking"
  );
  const [metrics, setMetrics] = useState<MetricsSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${backendUrl}/metrics`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Metrics unavailable");
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setStatus("online");
        setMetrics({
          helpful_rate: Number(data?.helpful_rate ?? 0),
          total_feedback: Number(data?.total_feedback ?? 0),
        });
      })
      .catch(() => {
        if (!active) return;
        setStatus("offline");
      });

    return () => {
      active = false;
    };
  }, [backendUrl]);

  const helpfulPercent = metrics
    ? `${Math.round(metrics.helpful_rate * 100)}%`
    : "—";

  return (
    <footer className="mt-auto border-t border-[#DCD8D0] bg-[#141413] text-[#FDFCFA]">
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 sm:grid-cols-3">
        {/* Column 1: Brand */}
        <div className="space-y-3">
          <Link href="/feed" className="inline-flex items-center gap-2.5">
            <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded border border-white/15 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="DesignPulse"
                className="h-full w-full scale-[2.9] object-cover object-[50%_36%]"
              />
            </div>
            <span className="whitespace-nowrap text-[15px] font-semibold leading-none tracking-tight text-[#FDFCFA]">
              Design<span className="text-[#FF5A5F]">Pulse</span>
            </span>
          </Link>
          <p className="text-xs font-medium uppercase tracking-wider text-[#B5B0A8]">
            Product Reviews &amp; Solutions
          </p>
          <p className="max-w-xs text-xs leading-relaxed text-[#9C978E]">
            Real hardware friction converted into evidence-backed engineering
            specifications.
          </p>
        </div>

        {/* Column 2: Quick links */}
        <div className="space-y-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-widest text-[#9C978E]">
            Directory
          </h3>
          <ul className="space-y-2 text-xs">
            <li>
              <Link
                href="/feed"
                className="text-[#E6E2DA] transition-colors duration-150 hover:text-white"
              >
                Live Feed
              </Link>
            </li>
            <li>
              <Link
                href="/feed?view=trending"
                className="text-[#E6E2DA] transition-colors duration-150 hover:text-white"
              >
                Trending Issues
              </Link>
            </li>
            <li>
              <Link
                href="/studio"
                className="text-[#E6E2DA] transition-colors duration-150 hover:text-white"
              >
                Designer Studio
              </Link>
            </li>
            <li>
              <a
                href={`${backendUrl}/docs`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#E6E2DA] transition-colors duration-150 hover:text-white"
              >
                API Docs
                <ExternalLink className="h-3 w-3 text-[#7C7870]" />
              </a>
            </li>
          </ul>
        </div>

        {/* Column 3: System Status */}
        <div className="space-y-3 sm:text-right">
          <h3 className="text-[11px] font-semibold uppercase tracking-widest text-[#9C978E]">
            Telemetry
          </h3>
          <div className="inline-flex items-center gap-2 rounded-sm border border-white/15 bg-white/5 px-3 py-1.5 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                status === "online"
                  ? "bg-[#0D9488]"
                  : status === "offline"
                  ? "bg-[#FF5A5F]"
                  : "bg-[#7C7870]"
              }`}
            />
            <span className="font-medium text-[#FDFCFA]">
              {status === "online"
                ? "API Operational"
                : status === "offline"
                ? "API Offline"
                : "Checking status..."}
            </span>
          </div>
          <p className="text-xs tabular-nums text-[#9C978E]">
            {status === "online"
              ? metrics && metrics.total_feedback > 0
                ? `Helpful rate: ${helpfulPercent} (${metrics.total_feedback} ratings)`
                : "Helpful rate: awaiting ratings"
              : "Live metrics currently unreachable"}
          </p>
          <p className="pt-1 text-[11px] text-[#7C7870]">
            © 2026 DesignPulse
          </p>
        </div>
      </div>
    </footer>
  );
}
