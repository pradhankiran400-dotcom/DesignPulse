"use client";

import { useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  Lightbulb,
  Link2,
  Loader2,
  MessageSquareText,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import type { FeedbackEntry, Recommendation, ReviewPost } from "@/lib/types";
import { ImageLightbox } from "@/components/image-lightbox";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatRelativeTime } from "@/lib/utils";
import { useMemo } from "react";

interface ReviewPostCardProps {
  post: ReviewPost;
  currentUserId: string | null;
  hasReacted: boolean;
  isBookmarked: boolean;
  onToggleReaction: (postId: string) => Promise<void>;
  onToggleBookmark: (postId: string) => void;
  onCopyLink: (postId: string) => void;
  onDelete?: (postId: string) => Promise<void>;
  onRequireAuth?: (subtitle: string) => void;
  recommendation?: Recommendation | null;
  existingFeedback?: FeedbackEntry | null;
  onFeedbackSaved?: (entry: FeedbackEntry) => void;
  solutionCount?: number;
  onViewSolutions?: (productName: string) => void;
}

export function ReviewPostCard({
  post,
  currentUserId,
  hasReacted,
  isBookmarked,
  onToggleReaction,
  onToggleBookmark,
  onCopyLink,
  onDelete,
  onRequireAuth,
  recommendation = null,
  existingFeedback = null,
  onFeedbackSaved,
  solutionCount = 0,
  onViewSolutions,
}: ReviewPostCardProps) {
  const backendUrl = useMemo(
    () =>
      (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000").replace(
        /\/$/,
        ""
      ),
    []
  );

  const [reacting, setReacting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [isVerdictOpen, setIsVerdictOpen] = useState(false);

  // Verdict feedback state
  const [selectedHelpful, setSelectedHelpful] = useState<boolean | null>(
    existingFeedback ? existingFeedback.helpful : null
  );
  const [comment, setComment] = useState(existingFeedback?.comment ?? "");
  const [showComment, setShowComment] = useState(false);
  const [submittingFb, setSubmittingFb] = useState(false);
  const [savedFb, setSavedFb] = useState<FeedbackEntry | null>(existingFeedback);
  const [fbError, setFbError] = useState<string | null>(null);

  const authorName = post.profiles?.name || "Member";
  const productName = post.products?.name || "Unknown product";
  const isOwner = Boolean(currentUserId && post.user_id === currentUserId);
  const serialId = `DP-${post.id.replace(/-/g, "").slice(0, 3).toUpperCase()}`;

  async function handleReact() {
    if (reacting) return;
    setReacting(true);
    try {
      await onToggleReaction(post.id);
    } finally {
      setReacting(false);
    }
  }

  async function handleDelete() {
    if (!onDelete || deleting) return;
    setDeleting(true);
    try {
      await onDelete(post.id);
    } finally {
      setDeleting(false);
    }
  }

  async function handleSubmitFeedback() {
    if (!recommendation || selectedHelpful === null || submittingFb) return;
    if (!currentUserId) {
      onRequireAuth?.("Sign in to rate this AI design verdict");
      return;
    }
    setSubmittingFb(true);
    setFbError(null);

    try {
      const response = await fetch(`${backendUrl}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recommendation_id: recommendation.id,
          user_id: currentUserId,
          helpful: selectedHelpful,
          comment: comment.trim() || null,
        }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || `Failed (${response.status})`);
      }

      const data = (await response.json()) as FeedbackEntry;
      setSavedFb(data);
      setShowComment(false);
      onFeedbackSaved?.(data);
    } catch (err) {
      setFbError(
        err instanceof Error ? err.message : "Could not submit feedback."
      );
    } finally {
      setSubmittingFb(false);
    }
  }

  return (
    <article
      id={`post-${post.id}`}
      className="spec-card scroll-mt-20 overflow-hidden rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] hover:-translate-y-0.5"
    >
      {/* Card header */}
      <div className="flex items-center justify-between gap-4 border-b border-[#DCD8D0] px-5 py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar
            name={authorName}
            src={post.profiles?.avatar_url}
            className="h-9 w-9 text-xs"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-sm border border-[#DCD8D0] bg-[#F5F3EE] px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#7C7870]">
                #{serialId}
              </span>
              <h3 className="truncate font-display text-base font-semibold tracking-tight text-[#141413]">
                {productName}
              </h3>
              {post.quick_tag && <Badge variant="default">{post.quick_tag}</Badge>}
            </div>
            <p className="mt-0.5 text-xs text-[#7C7870]">
              Reported by{" "}
              <span className="font-medium text-[#4A4843]">{authorName}</span>
              {post.profiles?.role === "designer" && (
                <span className="ml-1 text-[#2563EB]">· Designer</span>
              )}{" "}
              ·{" "}
              <span suppressHydrationWarning>
                {formatRelativeTime(post.created_at)}
              </span>
            </p>
          </div>
        </div>

        {isOwner && onDelete && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            aria-label="Delete review"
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

      {/* Full-width product image */}
      {post.photo_url && (
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`View full-size photo of ${productName}`}
          className="block w-full cursor-zoom-in overflow-hidden border-b border-[#DCD8D0] bg-[#EAE6DF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.photo_url}
            alt={productName}
            className="aspect-[16/10] w-full object-cover transition-transform duration-200 hover:scale-[1.01]"
          />
        </button>
      )}

      {/* Issue description */}
      <div className="px-5 py-4">
        <p className="text-[15px] leading-relaxed text-[#141413]">
          {post.issue_text}
        </p>
      </div>

      {/* Action footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCD8D0] bg-[#F5F3EE]/60 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReact}
            disabled={reacting}
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-md border px-3 text-xs font-medium transition-colors duration-150 disabled:opacity-60",
              hasReacted
                ? "border-[#FECDD3] bg-[#FFF1F2] text-[#FF5A5F]"
                : "border-[#DCD8D0] bg-[#FDFCFA] text-[#4A4843] hover:border-[#141413] hover:text-[#141413]"
            )}
          >
            <ThumbsUp
              className={cn(
                "h-3.5 w-3.5",
                hasReacted ? "fill-[#FF5A5F] text-[#FF5A5F]" : ""
              )}
            />
            <span>I feel the same</span>
            <span
              className={cn(
                "rounded-sm px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                hasReacted
                  ? "bg-[#FF5A5F]/15 text-[#BE123C]"
                  : "bg-[#EAE6DF] text-[#141413]"
              )}
            >
              {post.same_feel_count}
            </span>
          </button>

          {recommendation && (
            <button
              type="button"
              onClick={() => setIsVerdictOpen((prev) => !prev)}
              aria-expanded={isVerdictOpen}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150",
                isVerdictOpen
                  ? "border-[#2563EB]/40 bg-[#2563EB]/10 text-[#2563EB]"
                  : "border-[#DCD8D0] bg-[#F5F3EE]/70 text-[#141413] hover:bg-[#F5F3EE]"
              )}
            >
              <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
              <span>AI Verdict</span>
              <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488]" />
              <span
                className={cn(
                  "hidden rounded-sm px-1.5 py-0.5 text-[10px] font-semibold leading-none sm:inline",
                  isVerdictOpen
                    ? "bg-[#2563EB]/15 text-[#2563EB]"
                    : "bg-[#F0FDFA] text-[#0D9488]"
                )}
              >
                Verified
              </span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 shrink-0 transition-transform duration-150",
                  isVerdictOpen ? "rotate-180" : ""
                )}
              />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleBookmark(post.id)}
            aria-label={isBookmarked ? "Remove bookmark" : "Bookmark review"}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150",
              isBookmarked
                ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB]"
                : "border-transparent text-[#7C7870] hover:border-[#DCD8D0] hover:bg-[#FDFCFA] hover:text-[#141413]"
            )}
          >
            <Bookmark
              className={cn(
                "h-3.5 w-3.5",
                isBookmarked ? "fill-[#2563EB] text-[#2563EB]" : ""
              )}
            />
            <span className="hidden sm:inline">
              {isBookmarked ? "Saved" : "Save"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onCopyLink(post.id)}
            aria-label="Copy link"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2.5 text-xs font-medium text-[#7C7870] transition-colors duration-150 hover:border-[#DCD8D0] hover:bg-[#FDFCFA] hover:text-[#141413]"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Copy Link</span>
          </button>
        </div>
      </div>

      {/* Compact Designer Idea Available banner */}
      {solutionCount > 0 && onViewSolutions && (
        <button
          type="button"
          onClick={() => onViewSolutions(productName)}
          className="flex w-full items-center justify-between gap-3 border-t border-[#BFDBFE] bg-[#EFF6FF] px-5 py-2.5 text-left text-xs transition-colors duration-150 hover:bg-[#DBEAFE]"
        >
          <span className="inline-flex items-center gap-2 font-medium text-[#2563EB]">
            <Lightbulb className="h-3.5 w-3.5 shrink-0" />
            <span>
              Designer Idea Available —{" "}
              <span className="tabular-nums">{solutionCount}</span>{" "}
              {solutionCount === 1 ? "concept" : "concepts"} for {productName}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[#1D4ED8]">
            View fix
            <ArrowRight className="h-3 w-3" />
          </span>
        </button>
      )}

      {/* Recessed collapsible AI Design Verdict comment-thread drawer */}
      {recommendation && isVerdictOpen && (
        <div className="animate-drawer-reveal border-t border-[#DCD8D0]/80 px-5 pb-4 pt-3">
          <div className="rounded-lg border border-[#DCD8D0] border-l-2 border-l-[#2563EB] bg-[#F5F3EE]/65 p-3.5">
            {/* Compact header row */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488]" />
                <span className="text-xs font-semibold text-[#141413]">
                  AI Design Verdict
                </span>
                <span className="rounded-sm border border-[#99F6E4] bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-medium text-[#0D9488]">
                  Verified Solution
                </span>
                <span
                  suppressHydrationWarning
                  className="text-[11px] text-[#7C7870]"
                >
                  {formatRelativeTime(recommendation.created_at)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsVerdictOpen(false)}
                className="rounded-sm px-2 py-0.5 text-[11px] font-medium text-[#7C7870] transition-colors duration-150 hover:bg-[#EAE6DF] hover:text-[#141413]"
              >
                Hide
              </button>
            </div>

            {/* Body summary */}
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-[#141413]/90">
              {recommendation.user_summary}
            </p>

            {/* Feedback footer */}
            <div className="mt-3.5 border-t border-[#DCD8D0]/80 pt-3">
              {savedFb ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#0D9488]">
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    Feedback recorded:{" "}
                    <strong className="font-semibold text-[#141413]">
                      {savedFb.helpful ? "Helpful" : "Not Helpful"}
                    </strong>
                    {savedFb.comment ? ` — "${savedFb.comment}"` : ""}
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#7C7870]">
                      Was this solution summary helpful?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUserId) {
                            onRequireAuth?.(
                              "Sign in to rate this AI design verdict"
                            );
                            return;
                          }
                          setSelectedHelpful(true);
                          setShowComment(true);
                          setFbError(null);
                        }}
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-sm border px-2.5 text-xs font-medium transition-colors duration-150",
                          selectedHelpful === true
                            ? "border-[#0D9488] bg-[#F0FDFA] text-[#0D9488]"
                            : "border-[#DCD8D0] bg-[#FDFCFA] text-[#4A4843] hover:border-[#141413]"
                        )}
                      >
                        <ThumbsUp className="h-3 w-3" />
                        Helpful
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUserId) {
                            onRequireAuth?.(
                              "Sign in to rate this AI design verdict"
                            );
                            return;
                          }
                          setSelectedHelpful(false);
                          setShowComment(true);
                          setFbError(null);
                        }}
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-sm border px-2.5 text-xs font-medium transition-colors duration-150",
                          selectedHelpful === false
                            ? "border-[#141413] bg-[#141413] text-[#FDFCFA]"
                            : "border-[#DCD8D0] bg-[#FDFCFA] text-[#4A4843] hover:border-[#141413]"
                        )}
                      >
                        <ThumbsDown className="h-3 w-3" />
                        Not Helpful
                      </button>
                    </div>
                  </div>

                  {showComment && (
                    <div className="space-y-2 pt-1">
                      <Textarea
                        rows={2}
                        maxLength={500}
                        placeholder="Optional comment..."
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        disabled={submittingFb}
                        className="text-xs"
                      />
                      {fbError && (
                        <p className="text-xs text-[#DC2626]">{fbError}</p>
                      )}
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowComment(false);
                            setSelectedHelpful(null);
                            setComment("");
                            setFbError(null);
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={submittingFb || selectedHelpful === null}
                          onClick={handleSubmitFeedback}
                        >
                          {submittingFb && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          Submit
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {lightboxOpen && post.photo_url && (
        <ImageLightbox
          src={post.photo_url}
          alt={productName}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </article>
  );
}
