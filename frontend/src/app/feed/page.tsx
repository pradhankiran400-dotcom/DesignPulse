import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  DesignSolution,
  FeedbackEntry,
  Product,
  Profile,
  Recommendation,
  ReviewPost,
} from "@/lib/types";
import { FeedClient } from "@/components/feed-client";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [
    { data: profileData },
    { data: productsData },
    { data: postsData },
    { data: reactionsData },
    { data: recsData },
    { data: feedbackData },
    { data: solutionsData },
    { data: solutionVotesData },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, name, role, avatar_url")
      .eq("id", user.id)
      .single(),
    supabase
      .from("products")
      .select("id, name, category, created_at")
      .order("name", { ascending: true }),
    supabase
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
      .order("created_at", { ascending: false }),
    supabase
      .from("post_reactions")
      .select("post_id")
      .eq("user_id", user.id),
    supabase
      .from("recommendations")
      .select("id, product_id, designer_report, user_summary, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("feedback")
      .select("id, recommendation_id, user_id, helpful, comment, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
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
      .order("created_at", { ascending: false }),
    supabase
      .from("solution_votes")
      .select("solution_id")
      .eq("user_id", user.id),
  ]);

  const profile: Profile = (profileData as Profile | null) ?? {
    id: user.id,
    name:
      (user.user_metadata?.name as string | undefined) ||
      user.email?.split("@")[0] ||
      "User",
    role: user.user_metadata?.role === "designer" ? "designer" : "user",
    avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
  };

  const products = (productsData ?? []) as Product[];
  const posts = (postsData ?? []) as unknown as ReviewPost[];
  const reactedPostIds = (reactionsData ?? []).map((r) => r.post_id as string);
  const recommendations = (recsData ?? []) as Recommendation[];
  const feedbackEntries = (feedbackData ?? []) as FeedbackEntry[];
  const solutions = (solutionsData ?? []) as unknown as DesignSolution[];
  const votedSolutionIds = (solutionVotesData ?? []).map(
    (v) => v.solution_id as string
  );

  return (
    <FeedClient
      profile={profile}
      initialProducts={products}
      initialPosts={posts}
      initialReactedPostIds={reactedPostIds}
      initialRecommendations={recommendations}
      initialFeedback={feedbackEntries}
      initialSolutions={solutions}
      initialVotedSolutionIds={votedSolutionIds}
    />
  );
}
