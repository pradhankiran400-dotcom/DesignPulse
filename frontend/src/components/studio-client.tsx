"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type {
  Evidence,
  Issue,
  Profile,
  RankedProduct,
  Recommendation,
} from "@/lib/types";
import { AppFooter } from "@/components/app-footer";
import { MarkdownReport } from "@/components/markdown-report";
import { Navbar } from "@/components/navbar";
import { SolutionComposer } from "@/components/solution-composer";
import { Badge } from "@/components/ui/badge";
import { cn, formatRelativeTime } from "@/lib/utils";

const PIPELINE_STEPS = [
  { key: "review_analyst", label: "Review Analyst" },
  { key: "design_research", label: "Design Research" },
  { key: "design_advisor", label: "Design Advisor" },
  { key: "solution_agent", label: "Solution Agent" },
] as const;

type StepStatus = "pending" | "running" | "done" | "error";

interface StepState {
  status: StepStatus;
  duration_ms?: number;
  detail?: string;
}

interface LoadStatusSnapshot {
  status: "healthy" | "elevated" | "shedding";
  active_ai_jobs: number;
  max_ai_jobs: number;
  requests_last_minute: number;
  blocked_requests: number;
  shed_heavy_load: boolean;
}

interface StudioClientProps {
  profile: Profile;
  initialProducts: RankedProduct[];
  initialSolutionsCount: number;
}

function makeInitialSteps(): Record<string, StepState> {
  return {
    review_analyst: { status: "pending" },
    design_research: { status: "pending" },
    design_advisor: { status: "pending" },
    solution_agent: { status: "pending" },
  };
}

function severityClasses(severity: string): string {
  const s = severity.toLowerCase();
  if (s === "critical" || s === "high") {
    return "border-[#FECDD3] bg-[#FFF1F2] text-[#FF5A5F]";
  }
  if (s === "medium") {
    return "border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]";
  }
  return "border-[#DCD8D0] bg-[#F5F3EE] text-[#4A4843]";
}

function cragBadgeClasses(grade: string): string {
  const g = grade.toLowerCase();
  if (g === "correct") {
    return "border-[#99F6E4] bg-[#F0FDFA] text-[#0D9488]";
  }
  if (g === "ambiguous") {
    return "border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]";
  }
  return "border-[#FECDD3] bg-[#FFF1F2] text-[#FF5A5F]";
}

export function StudioClient({
  profile,
  initialProducts,
  initialSolutionsCount,
}: StudioClientProps) {
  const backendUrl = useMemo(
    () =>
      (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000").replace(
        /\/$/,
        ""
      ),
    []
  );

  const [products, setProducts] = useState<RankedProduct[]>(initialProducts);
  const [solutionsCount, setSolutionsCount] = useState(initialSolutionsCount);
  const [selectedId, setSelectedId] = useState<string>(
    initialProducts[0]?.id ?? ""
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [steps, setSteps] = useState<Record<string, StepState>>(makeInitialSteps);
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);
  const [loadStatus, setLoadStatus] = useState<LoadStatusSnapshot | null>(null);
  const [togglingShed, setTogglingShed] = useState(false);

  const fetchLoadStatus = useCallback(async () => {
    try {
      const res = await fetch(`${backendUrl}/load-status`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as LoadStatusSnapshot;
      setLoadStatus(data);
    } catch {
      // Backend unreachable; leave last snapshot as-is
    }
  }, [backendUrl]);

  useEffect(() => {
    fetchLoadStatus();
    const timer = window.setInterval(fetchLoadStatus, 10000);
    return () => window.clearInterval(timer);
  }, [fetchLoadStatus]);

  async function handleToggleShed() {
    if (!loadStatus || togglingShed) return;
    setTogglingShed(true);
    try {
      const res = await fetch(`${backendUrl}/load-control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shed_heavy_load: !loadStatus.shed_heavy_load }),
      });
      if (res.ok) {
        const updated = (await res.json()) as LoadStatusSnapshot;
        setLoadStatus(updated);
      }
    } finally {
      setTogglingShed(false);
    }
  }

  const selectedProduct = products.find((p) => p.id === selectedId) ?? null;

  const visibleEvidence = useMemo(() => {
    if (!selectedProduct) return [];
    return selectedProduct.evidence.filter((item) => {
      const g = item.crag_grade.toLowerCase();
      return g === "correct" || g === "ambiguous";
    });
  }, [selectedProduct]);

  async function handleAnalyze(productId: string) {
    setAnalyzing(true);
    setRunError(null);
    setLastDurationMs(null);
    setSteps(makeInitialSteps());

    try {
      const response = await fetch(`${backendUrl}/analyze/${productId}`, {
        method: "POST",
        headers: { Accept: "text/event-stream" },
      });

      if (!response.ok || !response.body) {
        const errBody = await response.json().catch(() => ({}));
        const detail =
          typeof errBody.detail === "string"
            ? errBody.detail
            : `Analysis request failed (${response.status})`;
        throw new Error(detail);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const rawEvents = buffer.split(/\r?\n\r?\n/);
        buffer = rawEvents.pop() ?? "";

        for (const chunk of rawEvents) {
          let eventName = "message";
          const dataLines: string[] = [];

          for (const line of chunk.split(/\r?\n/)) {
            if (line.startsWith("event:")) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (dataLines.length === 0) continue;

          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(dataLines.join("\n"));
          } catch {
            continue;
          }

          if (eventName === "node_start") {
            const node = String(payload.node || "");
            if (node) {
              setSteps((prev) => ({
                ...prev,
                [node]: { ...prev[node], status: "running" },
              }));
            }
          } else if (eventName === "node_complete") {
            const node = String(payload.node || "");
            if (node) {
              let detail: string | undefined;
              if (node === "review_analyst") {
                detail = `${payload.issues_count ?? 0} issues`;
              } else if (node === "design_research") {
                const crag = (payload.crag_summary || {}) as Record<
                  string,
                  number
                >;
                detail = `${crag.Correct ?? 0} ok / ${crag.Ambiguous ?? 0} amb`;
              } else if (node === "design_advisor") {
                detail = "Report ready";
              } else if (node === "solution_agent") {
                detail = "Summary ready";
              }

              setSteps((prev) => ({
                ...prev,
                [node]: {
                  status: "done",
                  duration_ms:
                    typeof payload.duration_ms === "number"
                      ? payload.duration_ms
                      : undefined,
                  detail,
                },
              }));
            }
          } else if (eventName === "complete") {
            const recommendation = payload.recommendation as
              | Recommendation
              | undefined;
            const issues = (payload.issues ?? []) as Issue[];
            const evidence = (payload.evidence ?? []) as Evidence[];
            if (typeof payload.total_duration_ms === "number") {
              setLastDurationMs(payload.total_duration_ms);
            }

            setProducts((prev) =>
              prev.map((product) =>
                product.id === productId
                  ? {
                      ...product,
                      latest_recommendation:
                        recommendation ?? product.latest_recommendation,
                      issues: issues.length > 0 ? issues : product.issues,
                      evidence:
                        evidence.length > 0 ? evidence : product.evidence,
                    }
                  : product
              )
            );
          } else if (eventName === "error") {
            const message =
              typeof payload.message === "string"
                ? payload.message
                : "Pipeline failed during analysis.";
            setRunError(message);
            setSteps((prev) => {
              const next = { ...prev };
              for (const key of Object.keys(next)) {
                if (next[key].status === "running") {
                  next[key] = { ...next[key], status: "error" };
                }
              }
              return next;
            });
          }
        }
      }
    } catch (err) {
      setRunError(
        err instanceof Error ? err.message : "Could not reach backend."
      );
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F3EE]">
      <Navbar
        profile={profile}
        showSearch={false}
        solutionsCount={solutionsCount}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        <div className="mb-6 flex flex-col gap-4 border-b border-[#DCD8D0] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-[#141413]">
              Engineering Workbench
            </h1>
            <p className="text-sm text-[#7C7870]">
              Prioritized product queue ranked by review volume and same-feel
              reactions.
            </p>
          </div>

          {loadStatus && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                {loadStatus.shed_heavy_load ? (
                  <ShieldAlert className="h-4 w-4 text-[#FF5A5F]" />
                ) : (
                  <Activity className="h-4 w-4 text-[#0D9488]" />
                )}
                <span className="font-semibold capitalize text-[#141413]">
                  {loadStatus.status}
                </span>
              </div>
              <span className="h-4 w-px bg-[#DCD8D0]" />
              <span className="tabular-nums text-[#4A4843]">
                AI jobs:{" "}
                <strong className="font-semibold text-[#141413]">
                  {loadStatus.active_ai_jobs}/{loadStatus.max_ai_jobs}
                </strong>
              </span>
              <span className="tabular-nums text-[#4A4843]">
                Req/min:{" "}
                <strong className="font-semibold text-[#141413]">
                  {loadStatus.requests_last_minute}
                </strong>
              </span>
              <span className="tabular-nums text-[#4A4843]">
                Blocked:{" "}
                <strong className="font-semibold text-[#FF5A5F]">
                  {loadStatus.blocked_requests}
                </strong>
              </span>
              <button
                type="button"
                onClick={handleToggleShed}
                disabled={togglingShed}
                className={cn(
                  "rounded-sm border px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 disabled:opacity-50",
                  loadStatus.shed_heavy_load
                    ? "border-[#99F6E4] bg-[#F0FDFA] text-[#0D9488] hover:bg-[#CCFBF1]"
                    : "border-[#FECDD3] bg-[#FFF1F2] text-[#FF5A5F] hover:bg-[#FFE4E6]"
                )}
              >
                {loadStatus.shed_heavy_load ? "Resume AI" : "Shed Load"}
              </button>
            </div>
          )}
        </div>

        {products.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DCD8D0] bg-[#FDFCFA] p-12 text-center">
            <p className="text-sm font-semibold text-[#141413]">
              No products queued
            </p>
            <p className="mt-1 text-xs text-[#7C7870]">
              Submit a product review from Live Feed to populate the workbench.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Master Queue */}
            <aside className="self-start overflow-hidden rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] lg:col-span-4">
              <div className="border-b border-[#DCD8D0] bg-[#F5F3EE]/60 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#7C7870]">
                  Priority Queue ({products.length})
                </p>
              </div>
              <div className="divide-y divide-[#DCD8D0]">
                {products.map((product, index) => {
                  const active = product.id === selectedId;
                  const analyzed = Boolean(product.latest_recommendation);
                  const rank = String(index + 1).padStart(2, "0");

                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(product.id);
                        setRunError(null);
                      }}
                      className={cn(
                        "flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150",
                        active
                          ? "bg-[#141413] text-[#FDFCFA]"
                          : "bg-[#FDFCFA] text-[#141413] hover:bg-[#F5F3EE]"
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "font-mono text-xs tabular-nums",
                              active ? "text-[#9C978E]" : "text-[#7C7870]"
                            )}
                          >
                            #{rank}
                          </span>
                          <span className="truncate text-sm font-semibold tracking-tight">
                            {product.name}
                          </span>
                        </div>
                        <p
                          className={cn(
                            "text-xs tabular-nums",
                            active ? "text-[#B5B0A8]" : "text-[#7C7870]"
                          )}
                        >
                          {product.review_count} reviews ·{" "}
                          {product.same_feel_total} same-feel · Score{" "}
                          {product.weighted_score}
                        </p>
                      </div>

                      <span
                        className={cn(
                          "shrink-0 rounded-sm border px-2 py-0.5 text-[10px] font-medium",
                          analyzed
                            ? "border-[#99F6E4] bg-[#F0FDFA] text-[#0D9488]"
                            : "border-[#FECDD3] bg-[#FFF1F2] text-[#FF5A5F]"
                        )}
                      >
                        {analyzed ? "Analyzed" : "Needs Review"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Right Specification Canvas */}
            <section className="space-y-6 lg:col-span-8">
              {selectedProduct && (
                <>
                  {/* Product Header Bar */}
                  <div className="flex flex-col gap-4 rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold tracking-tight text-[#141413]">
                          {selectedProduct.name}
                        </h2>
                        <Badge variant="secondary">
                          {selectedProduct.category}
                        </Badge>
                      </div>
                      <p className="text-xs tabular-nums text-[#7C7870]">
                        {selectedProduct.review_count} reviews ·{" "}
                        {selectedProduct.same_feel_total} same-feel votes ·
                        Impact score {selectedProduct.weighted_score}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAnalyze(selectedProduct.id)}
                      disabled={analyzing || selectedProduct.review_count === 0}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-[#2563EB] px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {analyzing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      {analyzing ? "Analyzing..." : "Analyze & Research Fixes"}
                    </button>
                  </div>

                  {runError && (
                    <div className="flex items-start gap-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs text-[#BE123C]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{runError}</span>
                    </div>
                  )}

                  {/* Horizontal 4-Step Illuminated CRAG Circuit Trace */}
                  <div className="spec-card rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
                    <div className="mb-4 flex items-center justify-between">
                      <p className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7C7870]">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            analyzing
                              ? "animate-ping bg-[#2563EB]"
                              : "bg-[#0D9488]"
                          )}
                        />
                        CRAG Circuit Trace
                      </p>
                      {lastDurationMs !== null && (
                        <span className="rounded-sm border border-[#DCD8D0] bg-[#F5F3EE] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#7C7870]">
                          {(lastDurationMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>
                    <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {/* Horizontal circuit rail connecting cards on desktop */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-8 top-6 hidden h-[2px] bg-[#DCD8D0] sm:block"
                      />

                      {PIPELINE_STEPS.map((step, idx) => {
                        const state = steps[step.key] ?? { status: "pending" };
                        return (
                          <div
                            key={step.key}
                            className={cn(
                              "relative rounded-md border p-3.5 transition-all duration-200",
                              state.status === "running"
                                ? "animate-node-glow border-[#2563EB] bg-[#EFF6FF]"
                                : state.status === "done"
                                ? "border-[#99F6E4] bg-[#F0FDFA]"
                                : state.status === "error"
                                ? "border-[#FECDD3] bg-[#FFF1F2]"
                                : "border-[#DCD8D0] bg-[#F5F3EE]"
                            )}
                          >
                            <div className="mb-2 flex items-center justify-between">
                              <span
                                className={cn(
                                  "rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
                                  state.status === "running"
                                    ? "bg-[#2563EB] text-white"
                                    : state.status === "done"
                                    ? "bg-[#0D9488] text-white"
                                    : "bg-[#EAE6DF] text-[#7C7870]"
                                )}
                              >
                                0{idx + 1}
                              </span>
                              {state.status === "running" && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                              )}
                              {state.status === "done" && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" />
                              )}
                              {state.status === "error" && (
                                <AlertCircle className="h-3.5 w-3.5 text-[#FF5A5F]" />
                              )}
                              {state.status === "pending" && (
                                <Circle className="h-3.5 w-3.5 text-[#DCD8D0]" />
                              )}
                            </div>
                            <p className="font-display text-xs font-semibold text-[#141413]">
                              {step.label}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-[#7C7870]">
                              {state.detail ||
                                (typeof state.duration_ms === "number"
                                  ? `${(state.duration_ms / 1000).toFixed(2)}s`
                                  : state.status === "running"
                                  ? "EXECUTING..."
                                  : "STANDBY")}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Ranked Issues */}
                  {selectedProduct.issues.length > 0 && (
                    <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
                      <p className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-[#7C7870]">
                        Extracted Design Issues
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {selectedProduct.issues.map((issue) => (
                          <div
                            key={issue.id}
                            className="flex flex-col justify-between gap-2 rounded-md border border-[#DCD8D0] bg-[#F5F3EE] p-3.5"
                          >
                            <p className="text-sm font-medium text-[#141413]">
                              {issue.label}
                            </p>
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-sm border px-2 py-0.5 text-[10px] font-medium capitalize",
                                  severityClasses(issue.severity)
                                )}
                              >
                                {issue.severity}
                              </span>
                              <span className="text-xs tabular-nums text-[#7C7870]">
                                {issue.frequency}{" "}
                                {issue.frequency === 1 ? "report" : "reports"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Designer Report */}
                  {selectedProduct.latest_recommendation ? (
                    <div className="overflow-hidden rounded-lg border border-[#DCD8D0] bg-[#FDFCFA]">
                      <div className="flex items-center justify-between border-b border-[#DCD8D0] bg-[#141413] px-5 py-3 text-[#FDFCFA]">
                        <div className="flex items-center gap-2 text-xs font-medium tracking-tight">
                          <FileText className="h-3.5 w-3.5 text-[#FF5A5F]" />
                          <span>Designer Report</span>
                        </div>
                        <span
                          suppressHydrationWarning
                          className="text-[11px] text-[#9C978E]"
                        >
                          Updated{" "}
                          {formatRelativeTime(
                            selectedProduct.latest_recommendation.created_at
                          )}
                        </span>
                      </div>
                      <div className="p-6">
                        <MarkdownReport
                          content={
                            selectedProduct.latest_recommendation
                              .designer_report
                          }
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-[#DCD8D0] bg-[#FDFCFA] p-12 text-center">
                      <FileText className="mx-auto mb-2.5 h-6 w-6 text-[#7C7870]" />
                      <p className="text-sm font-semibold text-[#141413]">
                        No specification generated
                      </p>
                      <p className="mt-1 text-xs text-[#7C7870]">
                        Click &ldquo;Analyze &amp; Research Fixes&rdquo; to
                        execute the pipeline and generate the report.
                      </p>
                    </div>
                  )}

                  {/* CRAG Evidence Grid */}
                  {visibleEvidence.length > 0 && (
                    <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
                      <div className="mb-3 flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
                        <p className="text-[11px] font-semibold uppercase tracking-widest text-[#7C7870]">
                          CRAG Evidence Sources ({visibleEvidence.length})
                        </p>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {visibleEvidence.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-col justify-between gap-3 rounded-md border border-[#DCD8D0] bg-[#F5F3EE] p-4"
                          >
                            <div className="space-y-2">
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-sm border px-2 py-0.5 text-[10px] font-semibold",
                                  cragBadgeClasses(item.crag_grade)
                                )}
                              >
                                {item.crag_grade}
                              </span>
                              <p className="line-clamp-3 text-xs leading-relaxed text-[#4A4843]">
                                &ldquo;{item.snippet}&rdquo;
                              </p>
                            </div>
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 truncate text-xs font-medium text-[#2563EB] hover:underline"
                            >
                              <ExternalLink className="h-3 w-3 shrink-0" />
                              <span className="truncate">{item.url}</span>
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Solution Upload (pre-selected to current product) */}
                  <SolutionComposer
                    profile={profile}
                    products={products}
                    defaultProductId={selectedProduct.id}
                    lockProduct
                    heading="Publish Redesign Concept"
                    subheading={`Upload a visual fix directly for ${selectedProduct.name}.`}
                    onSolutionCreated={() =>
                      setSolutionsCount((prev) => prev + 1)
                    }
                  />
                </>
              )}
            </section>
          </div>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
