"use client";

import { useState } from "react";
import {
  BadgeCheck,
  Columns2,
  Heart,
  Loader2,
  MoveHorizontal,
  SlidersHorizontal,
  Trash2,
  ZoomIn,
} from "lucide-react";
import type { DesignSolution } from "@/lib/types";
import { ImageLightbox } from "@/components/image-lightbox";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn, formatRelativeTime } from "@/lib/utils";

interface SolutionCardProps {
  solution: DesignSolution;
  currentUserId: string | null;
  hasVoted: boolean;
  onToggleVote: (solutionId: string) => Promise<void>;
  onDelete?: (solutionId: string) => Promise<void>;
  beforeImageUrl?: string | null;
}

export function SolutionCard({
  solution,
  currentUserId,
  hasVoted,
  onToggleVote,
  onDelete,
  beforeImageUrl = null,
}: SolutionCardProps) {
  const [voting, setVoting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(
    null
  );
  const [compareMode, setCompareMode] = useState<"slider" | "side_by_side">(
    "slider"
  );
  const [sliderPct, setSliderPct] = useState(50);

  const productName = solution.products?.name || "Product";
  const designerName = solution.profiles?.name || "Designer";
  const isOwner = Boolean(currentUserId && solution.designer_id === currentUserId);
  const serialId = `FX-${solution.id.replace(/-/g, "").slice(0, 3).toUpperCase()}`;
  const hasComparison = Boolean(beforeImageUrl && solution.image_url);

  async function handleVote() {
    if (voting) return;
    setVoting(true);
    try {
      await onToggleVote(solution.id);
    } finally {
      setVoting(false);
    }
  }

  async function handleDelete() {
    if (!onDelete || deleting) return;
    setDeleting(true);
    try {
      await onDelete(solution.id);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <article
      id={`solution-${solution.id}`}
      className="spec-card flex flex-col overflow-hidden rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] hover:-translate-y-0.5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#DCD8D0] px-5 py-3.5">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-sm border border-[#DCD8D0] bg-[#F5F3EE] px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#7C7870]">
              #{serialId}
            </span>
            <Badge variant="default">For: {productName}</Badge>
            <span className="inline-flex items-center gap-1 rounded-sm border border-[#99F6E4] bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-medium text-[#0D9488]">
              <BadgeCheck className="h-3 w-3" />
              Verified Designer
            </span>
          </div>
          <h3 className="font-display text-base font-semibold leading-snug tracking-tight text-[#141413]">
            {solution.title}
          </h3>
          <div className="mt-1 flex items-center gap-2">
            <Avatar
              name={designerName}
              src={solution.profiles?.avatar_url}
              className="h-5 w-5 text-[9px]"
            />
            <p className="text-xs text-[#7C7870]">
              By <span className="font-medium text-[#4A4843]">{designerName}</span>{" "}
              ·{" "}
              <span suppressHydrationWarning>
                {formatRelativeTime(solution.created_at)}
              </span>
            </p>
          </div>
        </div>

        {isOwner && onDelete && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            aria-label="Delete design solution"
            className="rounded-md p-1.5 text-[#7C7870] transition-colors duration-150 hover:bg-[#FFF1F2] hover:text-[#DC2626]"
          >
            {deleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Interactive Before / After Slider OR Single High-Res Redesign Image */}
      {hasComparison && beforeImageUrl && solution.image_url ? (
        <div className="border-b border-[#DCD8D0] bg-[#EAE6DF]">
          {/* Mode Switch Bar */}
          <div className="flex items-center justify-between border-b border-[#DCD8D0] bg-[#F5F3EE]/80 px-4 py-2">
            <div className="inline-flex items-center gap-1 rounded-md border border-[#DCD8D0] bg-[#FDFCFA] p-0.5">
              <button
                type="button"
                onClick={() => setCompareMode("slider")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-[11px] font-medium transition-colors",
                  compareMode === "slider"
                    ? "bg-[#141413] text-[#FDFCFA]"
                    : "text-[#7C7870] hover:text-[#141413]"
                )}
              >
                <SlidersHorizontal className="h-3 w-3" />
                Compare Fix
              </button>
              <button
                type="button"
                onClick={() => setCompareMode("side_by_side")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-[11px] font-medium transition-colors",
                  compareMode === "side_by_side"
                    ? "bg-[#141413] text-[#FDFCFA]"
                    : "text-[#7C7870] hover:text-[#141413]"
                )}
              >
                <Columns2 className="h-3 w-3" />
                Side-by-Side
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setLightbox({
                  src: solution.image_url as string,
                  alt: solution.title,
                })
              }
              className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[11px] font-medium text-[#7C7870] transition-colors hover:bg-[#FDFCFA] hover:text-[#141413]"
            >
              <ZoomIn className="h-3 w-3" />
              Zoom
            </button>
          </div>

          {compareMode === "slider" ? (
            <div className="relative aspect-[16/10] w-full select-none overflow-hidden bg-[#141413]">
              {/* After (Designer Solution) full base */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={solution.image_url}
                alt={`After: ${solution.title}`}
                className="h-full w-full object-cover"
              />

              {/* Before (Reported Issue) clipped overlay */}
              <div
                className="pointer-events-none absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={beforeImageUrl}
                  alt={`Before: ${productName}`}
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Corner telemetry labels */}
              <span className="pointer-events-none absolute left-3 top-3 rounded-sm border border-white/15 bg-[#141413]/80 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#FDFCFA] backdrop-blur-sm">
                Before
              </span>
              <span className="pointer-events-none absolute right-3 top-3 rounded-sm border border-[#99F6E4]/40 bg-[#0D9488]/90 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-white backdrop-blur-sm">
                After Fix
              </span>

              {/* Vertical divider line + handle */}
              <div
                className="pointer-events-none absolute inset-y-0 w-px bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)]"
                style={{ left: `${sliderPct}%` }}
              >
                <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#141413]/90 text-white shadow-md">
                  <MoveHorizontal className="h-3.5 w-3.5" />
                </div>
              </div>

              {/* Accessible range slider capturing pointer/keyboard drag */}
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPct}
                onChange={(e) => setSliderPct(Number(e.target.value))}
                aria-label="Drag to compare before and after images"
                className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-px bg-[#DCD8D0] sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  setLightbox({
                    src: beforeImageUrl,
                    alt: `Before — ${productName}`,
                  })
                }
                className="group relative aspect-[16/10] cursor-zoom-in overflow-hidden bg-[#141413]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={beforeImageUrl}
                  alt={`Before: ${productName}`}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
                <span className="absolute left-2.5 top-2.5 rounded-sm bg-[#141413]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#FDFCFA]">
                  Before
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightbox({
                    src: solution.image_url as string,
                    alt: `After — ${solution.title}`,
                  })
                }
                className="group relative aspect-[16/10] cursor-zoom-in overflow-hidden bg-[#141413]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={solution.image_url}
                  alt={`After: ${solution.title}`}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
                <span className="absolute left-2.5 top-2.5 rounded-sm bg-[#0D9488]/90 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white">
                  After Fix
                </span>
              </button>
            </div>
          )}
        </div>
      ) : (
        solution.image_url && (
          <button
            type="button"
            onClick={() =>
              setLightbox({
                src: solution.image_url as string,
                alt: solution.title,
              })
            }
            aria-label={`View full-size design prototype: ${solution.title}`}
            className="block w-full cursor-zoom-in overflow-hidden border-b border-[#DCD8D0] bg-[#EAE6DF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={solution.image_url}
              alt={solution.title}
              className="aspect-[16/10] w-full object-cover transition-transform duration-200 hover:scale-[1.01]"
            />
          </button>
        )
      )}

      {/* Key Improvements */}
      <div className="flex-1 px-5 py-4">
        <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7C7870]">
          Key Improvements
        </p>
        <p className="whitespace-pre-line text-sm leading-relaxed text-[#4A4843]">
          {solution.improvements}
        </p>
      </div>

      {/* Footer with Love This Fix toggle */}
      <div className="flex items-center justify-between border-t border-[#DCD8D0] bg-[#F5F3EE]/60 px-5 py-3">
        <button
          type="button"
          onClick={handleVote}
          disabled={voting}
          className={cn(
            "inline-flex h-8 items-center gap-2 rounded-md border px-3 text-xs font-medium transition-colors duration-150 disabled:opacity-60",
            hasVoted
              ? "border-[#FECDD3] bg-[#FFF1F2] text-[#FF5A5F]"
              : "border-[#DCD8D0] bg-[#FDFCFA] text-[#4A4843] hover:border-[#141413] hover:text-[#141413]"
          )}
        >
          <Heart
            className={cn(
              "h-3.5 w-3.5",
              hasVoted ? "fill-[#FF5A5F] text-[#FF5A5F]" : ""
            )}
          />
          <span>Love This Fix</span>
          <span
            className={cn(
              "rounded-sm px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
              hasVoted
                ? "bg-[#FF5A5F]/15 text-[#BE123C]"
                : "bg-[#EAE6DF] text-[#141413]"
            )}
          >
            {solution.endorse_count}
          </span>
        </button>

        <span className="font-mono text-[11px] tabular-nums text-[#7C7870]">
          {solution.endorse_count === 1
            ? "1 endorsement"
            : `${solution.endorse_count} endorsements`}
        </span>
      </div>

      {lightbox && (
        <ImageLightbox
          src={lightbox.src}
          alt={lightbox.alt}
          onClose={() => setLightbox(null)}
        />
      )}
    </article>
  );
}
