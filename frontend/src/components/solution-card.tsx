"use client";

import { useState } from "react";
import { BadgeCheck, Heart, Loader2, Trash2 } from "lucide-react";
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
}

export function SolutionCard({
  solution,
  currentUserId,
  hasVoted,
  onToggleVote,
  onDelete,
}: SolutionCardProps) {
  const [voting, setVoting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const productName = solution.products?.name || "Product";
  const designerName = solution.profiles?.name || "Designer";
  const isOwner = Boolean(currentUserId && solution.designer_id === currentUserId);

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
      className="flex flex-col overflow-hidden rounded-lg border border-[#DCD8D0] bg-[#FDFCFA]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#DCD8D0] px-5 py-3.5">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">For: {productName}</Badge>
            <span className="inline-flex items-center gap-1 rounded-sm border border-[#99F6E4] bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-medium text-[#0D9488]">
              <BadgeCheck className="h-3 w-3" />
              Verified Designer
            </span>
          </div>
          <h3 className="text-base font-semibold leading-snug tracking-tight text-[#141413]">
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

      {/* High-res redesign image */}
      {solution.image_url && (
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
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
      )}

      {/* Key Improvements */}
      <div className="flex-1 px-5 py-4">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#7C7870]">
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
              "rounded-sm px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
              hasVoted
                ? "bg-[#FF5A5F]/15 text-[#BE123C]"
                : "bg-[#EAE6DF] text-[#141413]"
            )}
          >
            {solution.endorse_count}
          </span>
        </button>

        <span className="text-[11px] tabular-nums text-[#7C7870]">
          {solution.endorse_count === 1
            ? "1 endorsement"
            : `${solution.endorse_count} endorsements`}
        </span>
      </div>

      {lightboxOpen && solution.image_url && (
        <ImageLightbox
          src={solution.image_url}
          alt={solution.title}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </article>
  );
}
