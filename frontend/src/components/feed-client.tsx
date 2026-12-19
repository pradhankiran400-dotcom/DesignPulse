"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Lightbulb, SearchX } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  QUICK_TAGS,
  type DesignSolution,
  type FeedbackEntry,
  type PostReaction,
  type Product,
  type Profile,
  type Recommendation,
  type ReviewPost,
  type SolutionVote,
} from "@/lib/types";
import { AppFooter } from "@/components/app-footer";
import { type AuthMode } from "@/components/auth-form";
import { AuthModal } from "@/components/auth-modal";
import { Navbar, type TopNavView } from "@/components/navbar";
import { PostComposer } from "@/components/post-composer";
import { ReviewPostCard } from "@/components/review-post-card";
import { SolutionCard } from "@/components/solution-card";
import { SolutionComposer } from "@/components/solution-composer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type SortOption = "latest" | "most_agreed" | "analyzed_first";

const BOOKMARKS_KEY = "designpulse_saved_posts";
const PAGE_BATCH_SIZE = 10;

interface FeedClientProps {
  profile: Profile | null;
  initialProducts: Product[];
  initialPosts: ReviewPost[];
  initialReactedPostIds: string[];
  initialRecommendations: Recommendation[];
  initialFeedback: FeedbackEntry[];
  initialSolutions: DesignSolution[];
  initialVotedSolutionIds: string[];
}

export function FeedClient({
  profile,
  initialProducts,
  initialPosts,
  initialReactedPostIds,
  initialRecommendations,
  initialFeedback,
  initialSolutions,
  initialVotedSolutionIds,
}: FeedClientProps) {
  const supabase = useMemo(() => createClient(), []);
  const isDesigner = profile?.role === "designer";
  const currentUserId = profile?.id ?? null;

  const [authModal, setAuthModal] = useState<{
    open: boolean;
    mode: AuthMode;
    subtitle?: string;
  }>({ open: false, mode: "login" });

  const openAuthModal = useCallback(
    (mode: AuthMode = "login", subtitle?: string) => {
      setAuthModal({ open: true, mode, subtitle });
    },
    []
  );

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [posts, setPosts] = useState<ReviewPost[]>(initialPosts);
  const [solutions, setSolutions] = useState<DesignSolution[]>(initialSolutions);
  const [reactedPostIds, setReactedPostIds] = useState<Set<string>>(
    () => new Set(initialReactedPostIds)
  );
  const [votedSolutionIds, setVotedSolutionIds] = useState<Set<string>>(
    () => new Set(initialVotedSolutionIds)
  );
  const [feedbackByRecId, setFeedbackByRecId] = useState<
    Map<string, FeedbackEntry>
  >(() => {
    const map = new Map<string, FeedbackEntry>();
    for (const entry of initialFeedback) {
      if (!map.has(entry.recommendation_id)) {
        map.set(entry.recommendation_id, entry);
      }
    }
    return map;
  });

  const [activeView, setActiveView] = useState<TopNavView>("live");
  const [activeTag, setActiveTag] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("latest");
  const [visiblePostCount, setVisiblePostCount] = useState(PAGE_BATCH_SIZE);
  const [visibleSolutionCount, setVisibleSolutionCount] =
    useState(PAGE_BATCH_SIZE);
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(new Set());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);

  // 300ms search debounce for smooth filtering
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setVisiblePostCount(PAGE_BATCH_SIZE);
      setVisibleSolutionCount(PAGE_BATCH_SIZE);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get("view");
    if (
      viewParam === "trending" ||
      viewParam === "verdicts" ||
      viewParam === "solutions" ||
      viewParam === "saved"
    ) {
      setActiveView(viewParam);
      if (viewParam === "trending") setSortBy("most_agreed");
      if (viewParam === "verdicts") setSortBy("analyzed_first");
    }

    try {
      const raw = window.localStorage.getItem(BOOKMARKS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSavedPostIds(new Set(parsed.filter((v) => typeof v === "string")));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === message ? null : curr));
    }, 2400);
  }, []);

  const latestRecByProductId = useMemo(() => {
    const map = new Map<string, Recommendation>();
    for (const rec of initialRecommendations) {
      if (!map.has(rec.product_id)) {
        map.set(rec.product_id, rec);
      }
    }
    return map;
  }, [initialRecommendations]);

  const solutionCountByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const sol of solutions) {
      map.set(sol.product_id, (map.get(sol.product_id) ?? 0) + 1);
    }
    return map;
  }, [solutions]);

  const parentImageByProductId = useMemo(() => {
    const map = new Map<string, string>();
    for (const post of posts) {
      if (post.photo_url && !map.has(post.product_id)) {
        map.set(post.product_id, post.photo_url);
      }
    }
    return map;
  }, [posts]);

  const frictionBreakdown = useMemo(() => {
    const trackedTags = [
      "Grip",
      "Material",
      "Durability",
      "Size",
      "Leakage",
    ] as const;
    const counts = new Map<string, number>();
    for (const tag of trackedTags) counts.set(tag, 0);
    for (const post of posts) {
      if (post.quick_tag && counts.has(post.quick_tag)) {
        counts.set(post.quick_tag, (counts.get(post.quick_tag) ?? 0) + 1);
      }
    }
    const maxCount = Math.max(1, ...Array.from(counts.values()));
    return trackedTags
      .map((tag) => {
        const count = counts.get(tag) ?? 0;
        return {
          tag,
          count,
          pct: Math.round((count / maxCount) * 100),
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [posts]);

  const stats = useMemo(() => {
    const sameFeel = posts.reduce(
      (sum, post) => sum + (post.same_feel_count ?? 0),
      0
    );
    return {
      totalReviews: posts.length,
      sameFeelVotes: sameFeel,
      analyzedProducts: latestRecByProductId.size,
    };
  }, [posts, latestRecByProductId]);

  const fetchFullPost = useCallback(
    async (postId: string): Promise<ReviewPost | null> => {
      const { data, error } = await supabase
        .from("review_posts")
        .select(
          `
          id,
          user_id,
          product_id,
          photo_url,
          issue_text,
          quick_tag,
          same_feel_count,
          created_at,
          profiles ( id, name, role, avatar_url ),
          products ( id, name, category )
        `
        )
        .eq("id", postId)
        .single();

      if (error || !data) return null;
      return data as unknown as ReviewPost;
    },
    [supabase]
  );

  const fetchFullSolution = useCallback(
    async (solutionId: string): Promise<DesignSolution | null> => {
      const { data, error } = await supabase
        .from("design_solutions")
        .select(
          `
          id,
          product_id,
          designer_id,
          title,
          improvements,
          image_url,
          endorse_count,
          created_at,
          profiles ( id, name, role, avatar_url ),
          products ( id, name, category )
        `
        )
        .eq("id", solutionId)
        .single();

      if (error || !data) return null;
      return data as unknown as DesignSolution;
    },
    [supabase]
  );

  useEffect(() => {
    const channel = supabase
      .channel("designpulse-feed")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "review_posts" },
        async (payload) => {
          const hydrated = await fetchFullPost(payload.new.id as string);
          if (!hydrated) return;
          setPosts((prev) =>
            prev.some((p) => p.id === hydrated.id) ? prev : [hydrated, ...prev]
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "review_posts" },
        (payload) => {
          const updated = payload.new as Partial<ReviewPost> & { id: string };
          setPosts((prev) =>
            prev.map((post) =>
              post.id === updated.id
                ? {
                    ...post,
                    same_feel_count:
                      typeof updated.same_feel_count === "number"
                        ? updated.same_feel_count
                        : post.same_feel_count,
                    issue_text: updated.issue_text ?? post.issue_text,
                    quick_tag: updated.quick_tag ?? post.quick_tag,
                    photo_url:
                      updated.photo_url !== undefined
                        ? updated.photo_url
                        : post.photo_url,
                  }
                : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "review_posts" },
        (payload) => {
          const deletedId = payload.old.id as string;
          setPosts((prev) => prev.filter((post) => post.id !== deletedId));
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "post_reactions" },
        (payload) => {
          const reaction = payload.new as PostReaction;
          if (currentUserId && reaction.user_id === currentUserId) {
            setReactedPostIds((prev) => {
              const next = new Set(prev);
              next.add(reaction.post_id);
              return next;
            });
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "post_reactions" },
        (payload) => {
          const reaction = payload.old as Partial<PostReaction>;
          if (
            currentUserId &&
            reaction.post_id &&
            reaction.user_id === currentUserId
          ) {
            setReactedPostIds((prev) => {
              const next = new Set(prev);
              next.delete(reaction.post_id as string);
              return next;
            });
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "design_solutions" },
        async (payload) => {
          const hydrated = await fetchFullSolution(payload.new.id as string);
          if (!hydrated) return;
          setSolutions((prev) =>
            prev.some((s) => s.id === hydrated.id) ? prev : [hydrated, ...prev]
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "design_solutions" },
        (payload) => {
          const updated = payload.new as Partial<DesignSolution> & { id: string };
          setSolutions((prev) =>
            prev.map((sol) =>
              sol.id === updated.id
                ? {
                    ...sol,
                    endorse_count:
                      typeof updated.endorse_count === "number"
                        ? updated.endorse_count
                        : sol.endorse_count,
                    title: updated.title ?? sol.title,
                    improvements: updated.improvements ?? sol.improvements,
                  }
                : sol
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "design_solutions" },
        (payload) => {
          const deletedId = payload.old.id as string;
          setSolutions((prev) => prev.filter((sol) => sol.id !== deletedId));
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "solution_votes" },
        (payload) => {
          const vote = payload.new as SolutionVote;
          if (currentUserId && vote.user_id === currentUserId) {
            setVotedSolutionIds((prev) => {
              const next = new Set(prev);
              next.add(vote.solution_id);
              return next;
            });
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "solution_votes" },
        (payload) => {
          const vote = payload.old as Partial<SolutionVote>;
          if (
            currentUserId &&
            vote.solution_id &&
            vote.user_id === currentUserId
          ) {
            setVotedSolutionIds((prev) => {
              const next = new Set(prev);
              next.delete(vote.solution_id as string);
              return next;
            });
          }
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setLiveConnected(true);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, fetchFullPost, fetchFullSolution, supabase]);

  async function handlePostCreated(postId: string) {
    const hydrated = await fetchFullPost(postId);
    if (!hydrated) return;
    setPosts((prev) =>
      prev.some((p) => p.id === hydrated.id) ? prev : [hydrated, ...prev]
    );
    showToast("Review published");
  }

  async function handleSolutionCreated(solutionId: string) {
    const hydrated = await fetchFullSolution(solutionId);
    if (!hydrated) return;
    setSolutions((prev) =>
      prev.some((s) => s.id === hydrated.id) ? prev : [hydrated, ...prev]
    );
    showToast("Design solution published");
  }

  function handleProductCreated(product: Product) {
    setProducts((prev) =>
      prev.some((p) => p.id === product.id)
        ? prev
        : [...prev, product].sort((a, b) => a.name.localeCompare(b.name))
    );
  }

  async function handleToggleReaction(postId: string) {
    if (!currentUserId) {
      openAuthModal("login", "Sign in to endorse this issue");
      return;
    }
    const currentlyReacted = reactedPostIds.has(postId);

    setReactedPostIds((prev) => {
      const next = new Set(prev);
      if (currentlyReacted) next.delete(postId);
      else next.add(postId);
      return next;
    });
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              same_feel_count: Math.max(
                0,
                post.same_feel_count + (currentlyReacted ? -1 : 1)
              ),
            }
          : post
      )
    );

    if (currentlyReacted) {
      const { error } = await supabase
        .from("post_reactions")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", currentUserId);

      if (error) {
        setReactedPostIds((prev) => {
          const next = new Set(prev);
          next.add(postId);
          return next;
        });
        setPosts((prev) =>
          prev.map((post) =>
            post.id === postId
              ? { ...post, same_feel_count: post.same_feel_count + 1 }
              : post
          )
        );
      }
    } else {
      const { error } = await supabase
        .from("post_reactions")
        .insert({ post_id: postId, user_id: currentUserId });

      if (error && error.code !== "23505") {
        setReactedPostIds((prev) => {
          const next = new Set(prev);
          next.delete(postId);
          return next;
        });
        setPosts((prev) =>
          prev.map((post) =>
            post.id === postId
              ? {
                  ...post,
                  same_feel_count: Math.max(0, post.same_feel_count - 1),
                }
              : post
          )
        );
      }
    }
  }

  async function handleToggleSolutionVote(solutionId: string) {
    if (!currentUserId) {
      openAuthModal("login", "Sign in to endorse this design fix");
      return;
    }
    const currentlyVoted = votedSolutionIds.has(solutionId);

    setVotedSolutionIds((prev) => {
      const next = new Set(prev);
      if (currentlyVoted) next.delete(solutionId);
      else next.add(solutionId);
      return next;
    });
    setSolutions((prev) =>
      prev.map((sol) =>
        sol.id === solutionId
          ? {
              ...sol,
              endorse_count: Math.max(
                0,
                sol.endorse_count + (currentlyVoted ? -1 : 1)
              ),
            }
          : sol
      )
    );

    if (currentlyVoted) {
      const { error } = await supabase
        .from("solution_votes")
        .delete()
        .eq("solution_id", solutionId)
        .eq("user_id", currentUserId);

      if (error) {
        setVotedSolutionIds((prev) => {
          const next = new Set(prev);
          next.add(solutionId);
          return next;
        });
        setSolutions((prev) =>
          prev.map((sol) =>
            sol.id === solutionId
              ? { ...sol, endorse_count: sol.endorse_count + 1 }
              : sol
          )
        );
      }
    } else {
      const { error } = await supabase
        .from("solution_votes")
        .insert({ solution_id: solutionId, user_id: currentUserId });

      if (error && error.code !== "23505") {
        setVotedSolutionIds((prev) => {
          const next = new Set(prev);
          next.delete(solutionId);
          return next;
        });
        setSolutions((prev) =>
          prev.map((sol) =>
            sol.id === solutionId
              ? { ...sol, endorse_count: Math.max(0, sol.endorse_count - 1) }
              : sol
          )
        );
      }
    }
  }

  async function handleDeleteSolution(solutionId: string) {
    if (!currentUserId) return;
    const previous = solutions;
    setSolutions((prev) => prev.filter((s) => s.id !== solutionId));

    const { error } = await supabase
      .from("design_solutions")
      .delete()
      .eq("id", solutionId)
      .eq("designer_id", currentUserId);

    if (error) {
      setSolutions(previous);
    } else {
      showToast("Design solution deleted");
    }
  }

  function handleToggleBookmark(postId: string) {
    if (!currentUserId) {
      openAuthModal("login", "Sign in to bookmark this review");
      return;
    }
    setSavedPostIds((prev) => {
      const next = new Set(prev);
      const added = !next.has(postId);
      if (added) next.add(postId);
      else next.delete(postId);

      try {
        window.localStorage.setItem(
          BOOKMARKS_KEY,
          JSON.stringify(Array.from(next))
        );
      } catch {
        // ignore
      }

      showToast(added ? "Saved to bookmarks" : "Removed from bookmarks");
      return next;
    });
  }

  async function handleCopyLink(postId: string) {
    const shareUrl = `${window.location.origin}/feed#post-${postId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Link copied");
    } catch {
      showToast("Could not copy link");
    }
  }

  async function handleDeletePost(postId: string) {
    if (!currentUserId) return;
    const previous = posts;
    setPosts((prev) => prev.filter((p) => p.id !== postId));

    const { error } = await supabase
      .from("review_posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", currentUserId);

    if (error) {
      setPosts(previous);
    } else {
      showToast("Review deleted");
    }
  }

  function handleSelectView(view: TopNavView) {
    setActiveView(view);
    if (view === "trending") setSortBy("most_agreed");
    else if (view === "verdicts") setSortBy("analyzed_first");
    else if (view === "live") setSortBy("latest");
  }

  function handleViewProductSolutions(productName: string) {
    setActiveView("solutions");
    setSearchQuery(productName);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const filteredPosts = useMemo(() => {
    const query = debouncedQuery.trim().toLowerCase();

    const matched = posts.filter((post) => {
      if (activeView === "saved" && !savedPostIds.has(post.id)) return false;
      if (
        activeView === "verdicts" &&
        !latestRecByProductId.has(post.product_id)
      ) {
        return false;
      }
      if (activeTag !== "All" && post.quick_tag !== activeTag) return false;
      if (query) {
        const productName = post.products?.name?.toLowerCase() ?? "";
        const tag = post.quick_tag?.toLowerCase() ?? "";
        const issueText = post.issue_text?.toLowerCase() ?? "";
        if (
          !productName.includes(query) &&
          !tag.includes(query) &&
          !issueText.includes(query)
        ) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...matched];
    if (sortBy === "most_agreed") {
      sorted.sort(
        (a, b) => (b.same_feel_count ?? 0) - (a.same_feel_count ?? 0)
      );
    } else if (sortBy === "analyzed_first") {
      sorted.sort((a, b) => {
        const aAnalyzed = latestRecByProductId.has(a.product_id) ? 1 : 0;
        const bAnalyzed = latestRecByProductId.has(b.product_id) ? 1 : 0;
        if (aAnalyzed !== bAnalyzed) return bAnalyzed - aAnalyzed;
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }

    return sorted;
  }, [
    activeTag,
    activeView,
    debouncedQuery,
    latestRecByProductId,
    posts,
    savedPostIds,
    sortBy,
  ]);

  const filteredSolutions = useMemo(() => {
    const query = debouncedQuery.trim().toLowerCase();
    if (!query) return solutions;
    return solutions.filter((sol) => {
      const productName = sol.products?.name?.toLowerCase() ?? "";
      const title = sol.title.toLowerCase();
      const improvements = sol.improvements.toLowerCase();
      const designerName = sol.profiles?.name?.toLowerCase() ?? "";
      return (
        productName.includes(query) ||
        title.includes(query) ||
        improvements.includes(query) ||
        designerName.includes(query)
      );
    });
  }, [debouncedQuery, solutions]);

  const paginatedPosts = useMemo(
    () => filteredPosts.slice(0, visiblePostCount),
    [filteredPosts, visiblePostCount]
  );

  const paginatedSolutions = useMemo(
    () => filteredSolutions.slice(0, visibleSolutionCount),
    [filteredSolutions, visibleSolutionCount]
  );

  const sortOptions: { id: SortOption; label: string }[] = [
    { id: "latest", label: "Latest" },
    { id: "most_agreed", label: "Most Agreed" },
    { id: "analyzed_first", label: "Analyzed First" },
  ];

  const hasFilters = activeTag !== "All" || searchQuery.trim().length > 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F3EE]">
      <Navbar
        profile={profile}
        activeView={activeView}
        onSelectView={handleSelectView}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        solutionsCount={solutions.length}
        onOpenAuth={(mode) => openAuthModal(mode)}
      />

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-8 px-6 py-8 lg:grid-cols-12">
        {/* Left Column: Masthead + Reviews OR Designer Solutions (8 cols) */}
        <section className="space-y-6 lg:col-span-8">
          {/* Compact Industrial Intelligence Masthead */}
          <div className="relative overflow-hidden rounded-xl border border-[#262624] bg-[#141413] px-6 py-5 text-[#FDFCFA]">
            {/* Subtle drafting grid lines */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-[0.14]"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)",
                backgroundSize: "28px 28px",
              }}
            />

            {/* Animated SVG pulse waveform line */}
            <svg
              aria-hidden="true"
              viewBox="0 0 400 44"
              className="pointer-events-none absolute right-0 top-1/2 hidden h-12 w-72 -translate-y-1/2 opacity-80 sm:block"
              fill="none"
            >
              <path
                d="M0 22 H110 L126 10 L142 36 L160 4 L178 30 L194 22 H240 L256 14 L272 28 L286 22 H400"
                stroke="#FF5A5F"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="animate-pulse-trace"
              />
            </svg>

            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-lg space-y-1.5">
                <p className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#9C978E]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FF5A5F]" />
                  DP-SYS // Live Field Telemetry
                </p>
                <h1 className="font-display text-xl font-semibold tracking-tight text-[#FDFCFA] sm:text-2xl">
                  Hardware Friction{" "}
                  <span className="text-[#FF5A5F]">→</span> Verified Engineering
                </h1>
              </div>

              <div className="grid shrink-0 grid-cols-3 divide-x divide-white/10 rounded-lg border border-white/10 bg-black/35 backdrop-blur-sm">
                <div className="px-3.5 py-2 text-center">
                  <p className="font-mono text-base font-semibold tabular-nums text-[#FDFCFA]">
                    {String(stats.totalReviews).padStart(2, "0")}
                  </p>
                  <p className="font-mono text-[9px] uppercase tracking-wider text-[#9C978E]">
                    Reports
                  </p>
                </div>
                <div className="px-3.5 py-2 text-center">
                  <p className="font-mono text-base font-semibold tabular-nums text-[#0D9488]">
                    {String(stats.analyzedProducts).padStart(2, "0")}
                  </p>
                  <p className="font-mono text-[9px] uppercase tracking-wider text-[#9C978E]">
                    AI Verdicts
                  </p>
                </div>
                <div className="px-3.5 py-2 text-center">
                  <p className="font-mono text-base font-semibold tabular-nums text-[#60A5FA]">
                    {String(solutions.length).padStart(2, "0")}
                  </p>
                  <p className="font-mono text-[9px] uppercase tracking-wider text-[#9C978E]">
                    Design Fixes
                  </p>
                </div>
              </div>
            </div>
          </div>

          {activeView === "solutions" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] px-5 py-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-[#2563EB]" />
                    <h1 className="text-base font-semibold tracking-tight text-[#141413]">
                      Designer Solutions
                    </h1>
                    <span className="rounded-sm bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#2563EB]">
                      {filteredSolutions.length}
                    </span>
                  </div>
                  <p className="text-xs text-[#7C7870]">
                    Visual redesigns and engineering concepts submitted by verified product designers.
                  </p>
                </div>

                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="rounded-sm border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-[#DBEAFE]"
                  >
                    {searchQuery.trim()} ×
                  </button>
                )}
              </div>

              {filteredSolutions.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#DCD8D0] bg-[#FDFCFA] px-6 py-14 text-center">
                  <Lightbulb className="mx-auto mb-3 h-6 w-6 text-[#7C7870]" />
                  <p className="text-sm font-semibold text-[#141413]">
                    No designer solutions yet
                  </p>
                  <p className="mt-1 text-xs text-[#7C7870]">
                    {searchQuery.trim()
                      ? "Clear your search filter to view all redesign concepts."
                      : isDesigner
                      ? "Upload the first redesign concept using the panel on the right."
                      : "Verified designers will publish visual fixes here."}
                  </p>
                  {searchQuery.trim() && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-4"
                      onClick={() => setSearchQuery("")}
                    >
                      Clear search
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6">
                  {paginatedSolutions.map((solution) => (
                    <SolutionCard
                      key={solution.id}
                      solution={solution}
                      currentUserId={currentUserId}
                      hasVoted={votedSolutionIds.has(solution.id)}
                      onToggleVote={handleToggleSolutionVote}
                      onDelete={handleDeleteSolution}
                      beforeImageUrl={
                        parentImageByProductId.get(solution.product_id) ?? null
                      }
                    />
                  ))}
                  {filteredSolutions.length > paginatedSolutions.length && (
                    <div className="flex justify-center pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setVisibleSolutionCount((prev) => prev + PAGE_BATCH_SIZE)
                        }
                      >
                        Load More ({filteredSolutions.length - paginatedSolutions.length} remaining)
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Sort & Filter Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {sortOptions.map((opt) => {
                    const active = sortBy === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSortBy(opt.id)}
                        className={cn(
                          "rounded-sm px-2.5 py-1 text-xs font-medium transition-colors duration-150",
                          active
                            ? "bg-[#141413] text-[#FDFCFA]"
                            : "text-[#4A4843] hover:bg-[#F5F3EE] hover:text-[#141413]"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 text-xs text-[#7C7870]">
                  {activeTag !== "All" && (
                    <button
                      type="button"
                      onClick={() => setActiveTag("All")}
                      className="rounded-sm border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-medium text-[#2563EB] hover:bg-[#DBEAFE]"
                    >
                      {activeTag} ×
                    </button>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        liveConnected ? "bg-[#FF5A5F]" : "bg-[#7C7870]"
                      )}
                    />
                    {liveConnected ? "Live" : "Syncing"}
                  </span>
                </div>
              </div>

              {/* Review Cards */}
              {filteredPosts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#DCD8D0] bg-[#FDFCFA] px-6 py-14 text-center">
                  <SearchX className="mx-auto mb-3 h-6 w-6 text-[#7C7870]" />
                  <p className="text-sm font-semibold text-[#141413]">
                    No matching reviews
                  </p>
                  <p className="mt-1 text-xs text-[#7C7870]">
                    {hasFilters
                      ? "Clear your search or tag filter to view all entries."
                      : activeView === "saved"
                      ? "Save a review to keep it accessible here."
                      : activeView === "verdicts"
                      ? "No products have verified verdicts yet."
                      : "No reviews have been posted yet."}
                  </p>
                  {(hasFilters || activeView !== "live") && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-4"
                      onClick={() => {
                        setActiveTag("All");
                        setSearchQuery("");
                        setActiveView("live");
                        setSortBy("latest");
                      }}
                    >
                      Reset filters
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {(() => {
                    const shownVerdictProducts = new Set<string>();
                    return paginatedPosts.map((post) => {
                      const rec = latestRecByProductId.get(post.product_id);
                      const shouldShowVerdict =
                        Boolean(rec) && !shownVerdictProducts.has(post.product_id);
                      if (shouldShowVerdict) {
                        shownVerdictProducts.add(post.product_id);
                      }

                      return (
                        <ReviewPostCard
                          key={post.id}
                          post={post}
                          currentUserId={currentUserId}
                          hasReacted={reactedPostIds.has(post.id)}
                          isBookmarked={savedPostIds.has(post.id)}
                          onToggleReaction={handleToggleReaction}
                          onToggleBookmark={handleToggleBookmark}
                          onCopyLink={handleCopyLink}
                          onDelete={handleDeletePost}
                          onRequireAuth={(subtitle) =>
                            openAuthModal("login", subtitle)
                          }
                          solutionCount={
                            solutionCountByProductId.get(post.product_id) ?? 0
                          }
                          onViewSolutions={handleViewProductSolutions}
                          recommendation={shouldShowVerdict ? rec : null}
                          existingFeedback={
                            shouldShowVerdict && rec
                              ? feedbackByRecId.get(rec.id) ?? null
                              : null
                          }
                          onFeedbackSaved={(entry) => {
                            setFeedbackByRecId((prev) => {
                              const next = new Map(prev);
                              next.set(entry.recommendation_id, entry);
                              return next;
                            });
                          }}
                        />
                      );
                    });
                  })()}
                  {filteredPosts.length > paginatedPosts.length && (
                    <div className="flex justify-center pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setVisiblePostCount((prev) => prev + PAGE_BATCH_SIZE)
                        }
                      >
                        Load More ({filteredPosts.length - paginatedPosts.length} remaining)
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>

        {/* Right Sticky Sidebar (4 cols) — STRICTLY ROLE-BASED */}
        <aside className="space-y-6 self-start lg:sticky lg:top-20 lg:col-span-4">
          <div id="post-review" className="scroll-mt-20">
            {!profile ? (
              <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
                <div className="mb-3 border-b border-[#DCD8D0] pb-3">
                  <h2 className="text-[15px] font-semibold tracking-tight text-[#141413]">
                    Contribute to DesignPulse
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#7C7870]">
                    Anyone can browse reviews, search tags, and inspect design
                    fixes freely. Sign in to report hardware friction or upload
                    redesigns.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() =>
                    openAuthModal(
                      "login",
                      "Sign in to report hardware friction or upload redesigns"
                    )
                  }
                  className="h-10 w-full bg-[#141413] text-[#FDFCFA] hover:bg-[#2B2A28]"
                >
                  Sign in to Post Review
                </Button>
              </div>
            ) : isDesigner ? (
              <SolutionComposer
                profile={profile}
                products={products}
                onSolutionCreated={handleSolutionCreated}
              />
            ) : (
              <PostComposer
                profile={profile}
                products={products}
                onProductCreated={handleProductCreated}
                onPostCreated={handlePostCreated}
              />
            )}
          </div>

          {/* Filter by Tag Panel */}
          {activeView !== "solutions" && (
            <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
              <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-[#7C7870]">
                Filter by Tag
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {["All", ...QUICK_TAGS].map((tag) => {
                  const active = activeTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setActiveTag(tag)}
                      className={cn(
                        "rounded-sm border px-2.5 py-1 text-xs font-medium transition-colors duration-150",
                        active
                          ? "border-[#141413] bg-[#141413] text-[#FDFCFA]"
                          : "border-[#DCD8D0] bg-[#F5F3EE] text-[#4A4843] hover:border-[#141413] hover:text-[#141413]"
                      )}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              {savedPostIds.size > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    handleSelectView(activeView === "saved" ? "live" : "saved")
                  }
                  className={cn(
                    "mt-3 w-full rounded-sm border px-3 py-1.5 text-left text-xs font-medium transition-colors duration-150",
                    activeView === "saved"
                      ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                      : "border-[#DCD8D0] bg-[#F5F3EE] text-[#4A4843] hover:border-[#141413]"
                  )}
                >
                  {activeView === "saved"
                    ? "Showing saved reviews — Show all"
                    : `View saved reviews (${savedPostIds.size})`}
                </button>
              )}
            </div>
          )}

          {/* Community Pulse Telemetry Card */}
          <div className="spec-card rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7C7870]">
                Community Pulse
              </h3>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF5A5F] opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF5A5F]" />
              </span>
            </div>
            <div className="grid grid-cols-3 divide-x divide-[#DCD8D0] rounded-md border border-[#DCD8D0] bg-[#F5F3EE]">
              <div className="p-3 text-center">
                <p className="font-mono text-lg font-semibold tabular-nums tracking-tight text-[#141413]">
                  {stats.totalReviews}
                </p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-[#7C7870]">
                  Reviews
                </p>
              </div>
              <div className="p-3 text-center">
                <p className="font-mono text-lg font-semibold tabular-nums tracking-tight text-[#FF5A5F]">
                  {stats.sameFeelVotes}
                </p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-[#7C7870]">
                  Same-Feel
                </p>
              </div>
              <div className="p-3 text-center">
                <p className="font-mono text-lg font-semibold tabular-nums tracking-tight text-[#2563EB]">
                  {solutions.length}
                </p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-[#7C7870]">
                  Solutions
                </p>
              </div>
            </div>
          </div>

          {/* Friction Signal Breakdown Bento Card */}
          <div className="spec-card rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
            <div className="mb-3.5 flex items-center justify-between">
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7C7870]">
                Friction Signal Breakdown
              </h3>
              <span className="font-mono text-[10px] text-[#7C7870]">
                {posts.length} total
              </span>
            </div>
            <div className="space-y-3">
              {frictionBreakdown.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() => {
                    setActiveView("live");
                    setActiveTag(activeTag === item.tag ? "All" : item.tag);
                  }}
                  className="group block w-full space-y-1 text-left"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#141413] transition-colors group-hover:text-[#2563EB]">
                      {item.tag}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#7C7870]">
                      {String(item.count).padStart(2, "0")}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE6DF]">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500 ease-out",
                        activeTag === item.tag
                          ? "bg-[#2563EB]"
                          : "bg-[#FF5A5F]/85 group-hover:bg-[#FF5A5F]"
                      )}
                      style={{ width: `${item.count > 0 ? Math.max(8, item.pct) : 0}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </main>

      <AppFooter />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-md border border-[#141413] bg-[#141413] px-4 py-2.5 text-xs font-medium text-[#FDFCFA]"
        >
          <Check className="h-3.5 w-3.5 text-[#0D9488]" />
          <span>{toastMessage}</span>
        </div>
      )}

      <AuthModal
        open={authModal.open}
        initialMode={authModal.mode}
        subtitle={authModal.subtitle}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
