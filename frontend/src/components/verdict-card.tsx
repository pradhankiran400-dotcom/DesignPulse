"use client";

import { useMemo, useState } from "react";
import { Check, ClipboardCheck, Loader2, ThumbsDown, ThumbsUp } from "lucide-react";
import type { FeedbackEntry, Recommendation } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatRelativeTime } from "@/lib/utils";

interface VerdictCardProps {
  productName: string;
  recommendation: Recommendation;
  userId: string;
  existingFeedback?: FeedbackEntry | null;
  onFeedbackSaved?: (entry: FeedbackEntry) => void;
}

export function VerdictCard({
  productName,
  recommendation,
  userId,
  existingFeedback = null,
  onFeedbackSaved,
}: VerdictCardProps) {
  const backendUrl = useMemo(
    () => (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000").replace(/\/$/, ""),
    []
  );

  const [selected, setSelected] = useState<boolean | null>(
    existingFeedback ? existingFeedback.helpful : null
  );
  const [comment, setComment] = useState(existingFeedback?.comment ?? "");
  const [showComment, setShowComment] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState<FeedbackEntry | null>(existingFeedback);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (selected === null || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch(`${backendUrl}/feedback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          recommendation_id: recommendation.id,
          user_id: userId,
          helpful: selected,
          comment: comment.trim() || null,
        }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || `Failed to save feedback (${response.status})`);
      }

      const data = (await response.json()) as FeedbackEntry;
      setSaved(data);
      setShowComment(false);
      onFeedbackSaved?.(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit feedback.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="ml-0 border-primary/20 bg-primary-soft/50 sm:ml-6">
      <CardContent className="p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/20 bg-surface text-primary shadow-sm">
              <ClipboardCheck className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-foreground">
              AI Design Verdict
            </span>
            <Badge variant="outline" className="bg-surface text-[11px]">
              {productName}
            </Badge>
          </div>
          <span
            suppressHydrationWarning
            className="text-xs text-muted-foreground"
          >
            {formatRelativeTime(recommendation.created_at)}
          </span>
        </div>

        <p className="whitespace-pre-line text-sm leading-relaxed text-body">
          {recommendation.user_summary}
        </p>

        <div className="mt-4 border-t border-primary/15 pt-4">
          {saved ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-primary-hover">
              <Check className="h-4 w-4 text-success" />
              <span>
                Feedback saved:{" "}
                <strong className="font-semibold text-foreground">
                  {saved.helpful ? "Helpful" : "Not Helpful"}
                </strong>
                {saved.comment ? ` — "${saved.comment}"` : ""}
              </span>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  Was this summary helpful?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(true);
                      setShowComment(true);
                      setError(null);
                    }}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors duration-150",
                      selected === true
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-surface text-foreground hover:bg-muted/70"
                    )}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    Helpful
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(false);
                      setShowComment(true);
                      setError(null);
                    }}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors duration-150",
                      selected === false
                        ? "border-foreground bg-foreground text-surface"
                        : "border-border bg-surface text-foreground hover:bg-muted/70"
                    )}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    Not Helpful
                  </button>
                </div>
              </div>

              {showComment && (
                <div className="space-y-3 pt-1">
                  <Textarea
                    rows={2}
                    maxLength={500}
                    placeholder="Optional comment..."
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    disabled={submitting}
                    className="bg-surface text-sm"
                  />
                  {error && (
                    <p className="text-xs text-destructive">{error}</p>
                  )}
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={submitting}
                      onClick={() => {
                        setShowComment(false);
                        setSelected(null);
                        setComment("");
                        setError(null);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={submitting || selected === null}
                      onClick={handleSubmit}
                    >
                      {submitting && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Submit feedback
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
