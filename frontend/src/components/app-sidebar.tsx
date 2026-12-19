"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bookmark,
  ClipboardCheck,
  Flame,
  LayoutList,
  Lock,
  PenTool,
  Tag,
  User,
  X,
} from "lucide-react";
import { QUICK_TAGS, type UserRole } from "@/lib/types";
import { cn } from "@/lib/utils";

export type FeedView = "live" | "trending" | "verdicts" | "mine" | "saved";

interface CommunityStats {
  totalReviews: number;
  totalSameFeel: number;
  productsAnalyzed: number;
}

interface AppSidebarProps {
  role: UserRole;
  activeView: FeedView;
  onSelectView: (view: FeedView) => void;
  activeTag: string;
  onSelectTag: (tag: string) => void;
  savedCount: number;
  stats: CommunityStats;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isStudioPage?: boolean;
}

const NAV_ITEMS: { id: FeedView; label: string; icon: typeof LayoutList }[] = [
  { id: "live", label: "Live Feed", icon: LayoutList },
  { id: "trending", label: "Trending Issues", icon: Flame },
  { id: "verdicts", label: "AI Verdicts", icon: ClipboardCheck },
  { id: "mine", label: "My Reviews", icon: User },
  { id: "saved", label: "Saved", icon: Bookmark },
];

export function AppSidebar({
  role,
  activeView,
  onSelectView,
  activeTag,
  onSelectTag,
  savedCount,
  stats,
  collapsed,
  mobileOpen,
  onCloseMobile,
  isStudioPage = false,
}: AppSidebarProps) {
  const isDesigner = role === "designer";
  const [showLockNote, setShowLockNote] = useState(false);

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between gap-6 p-4">
      <div className="space-y-6">
        {/* Mobile drawer header */}
        {isMobile && (
          <div className="flex items-center justify-between border-b border-border pb-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Navigation
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="rounded-lg p-1.5 text-muted-foreground transition-colors duration-150 hover:bg-white hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main Navigation */}
        <nav className="space-y-1.5">
          {(!collapsed || isMobile) && (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Explore
            </p>
          )}

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !isStudioPage && activeView === item.id;
            const isTrending = item.id === "trending";

            return (
              <button
                key={item.id}
                type="button"
                title={collapsed && !isMobile ? item.label : undefined}
                onClick={() => {
                  onSelectView(item.id);
                  if (isMobile) onCloseMobile();
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150",
                  collapsed && !isMobile && "justify-center px-2.5",
                  active
                    ? "bg-surface text-foreground shadow-sm ring-1 ring-border"
                    : "text-body hover:bg-surface/70 hover:text-foreground"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active
                      ? isTrending
                        ? "text-pulse"
                        : "text-primary"
                      : "text-muted-foreground"
                  )}
                />
                {(!collapsed || isMobile) && (
                  <span className="flex flex-1 items-center justify-between truncate">
                    <span>{item.label}</span>
                    {item.id === "saved" && savedCount > 0 && (
                      <span className="rounded-full bg-sidebar px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground ring-1 ring-border">
                        {savedCount}
                      </span>
                    )}
                  </span>
                )}
              </button>
            );
          })}

          {/* Designer Studio link */}
          <div className="pt-2">
            {isDesigner ? (
              <Link
                href="/studio"
                title={collapsed && !isMobile ? "Designer Studio" : undefined}
                onClick={() => {
                  if (isMobile) onCloseMobile();
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors duration-150",
                  collapsed && !isMobile && "justify-center px-2.5",
                  isStudioPage
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-primary/25 bg-primary-soft text-primary-hover hover:border-primary/40"
                )}
              >
                <PenTool
                  className={cn(
                    "h-4 w-4 shrink-0",
                    isStudioPage ? "text-primary-foreground" : "text-primary"
                  )}
                />
                {(!collapsed || isMobile) && <span>Designer Studio</span>}
              </Link>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  title={
                    collapsed && !isMobile
                      ? "Designer Studio (Designer role)"
                      : undefined
                  }
                  onClick={() => setShowLockNote((prev) => !prev)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg border border-dashed border-zinc-300 px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-surface/60 hover:text-foreground",
                    collapsed && !isMobile && "justify-center px-2.5"
                  )}
                >
                  <Lock className="h-4 w-4 shrink-0" />
                  {(!collapsed || isMobile) && (
                    <span className="truncate">Designer Studio</span>
                  )}
                </button>
                {showLockNote && (!collapsed || isMobile) && (
                  <div className="rounded-lg border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground shadow-sm">
                    Available to{" "}
                    <strong className="font-medium text-foreground">
                      Product Designer
                    </strong>{" "}
                    accounts to analyze reviews and generate reports.
                  </div>
                )}
              </div>
            )}
          </div>
        </nav>

        {/* Quick Tag Filter */}
        {(!collapsed || isMobile) && !isStudioPage && (
          <div className="space-y-3 border-t border-border pt-6">
            <div className="flex items-center gap-2 px-3">
              <Tag className="h-3.5 w-3.5 text-muted-foreground" />
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Quick Tags
              </p>
            </div>
            <div className="flex flex-wrap gap-2 px-2">
              {["All", ...QUICK_TAGS].map((tag) => {
                const active = activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      onSelectTag(tag);
                      if (isMobile) onCloseMobile();
                    }}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-surface text-body hover:border-zinc-300 hover:text-foreground"
                    )}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Community Pulse mini-card */}
      {(!collapsed || isMobile) && (
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Activity className="h-4 w-4 text-pulse" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground">
              Community Pulse
            </span>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Total Reviews</span>
              <span className="font-semibold tabular-nums text-foreground">
                {stats.totalReviews}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Same Feel Votes</span>
              <span className="font-semibold tabular-nums text-pulse">
                {stats.totalSameFeel}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Products Analyzed</span>
              <span className="font-semibold tabular-nums text-primary">
                {stats.productsAnalyzed}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 border-r border-border bg-sidebar transition-[width] duration-200 lg:block",
          collapsed ? "w-20" : "w-64"
        )}
      >
        <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
          {sidebarContent(false)}
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-foreground/30 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-border bg-sidebar shadow-xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
