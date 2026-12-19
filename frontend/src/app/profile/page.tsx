import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { DesignSolution, Profile, ReviewPost } from "@/lib/types";
import { ProfileClient } from "@/components/profile-client";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [
    { data: profileData },
    { data: postsData },
    { data: solutionsData },
    { count: solutionsCount },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, name, role, avatar_url")
      .eq("id", user.id)
      .single(),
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
          products ( id, name, category )
        `
      )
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
          products ( id, name, category )
        `
      )
      .eq("designer_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("design_solutions")
      .select("id", { count: "exact", head: true }),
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

  return (
    <ProfileClient
      initialProfile={profile}
      email={user.email || ""}
      initialPosts={(postsData ?? []) as unknown as ReviewPost[]}
      initialSolutions={(solutionsData ?? []) as unknown as DesignSolution[]}
      solutionsCount={solutionsCount ?? 0}
    />
  );
}
