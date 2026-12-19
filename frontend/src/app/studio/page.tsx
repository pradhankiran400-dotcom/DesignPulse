import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  Evidence,
  Issue,
  Product,
  Profile,
  RankedProduct,
  Recommendation,
} from "@/lib/types";
import { StudioClient } from "@/components/studio-client";

export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("id, name, role, avatar_url")
    .eq("id", user.id)
    .single();

  const profile: Profile = (profileData as Profile | null) ?? {
    id: user.id,
    name:
      (user.user_metadata?.name as string | undefined) ||
      user.email?.split("@")[0] ||
      "User",
    role: user.user_metadata?.role === "designer" ? "designer" : "user",
    avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
  };

  if (profile.role !== "designer") {
    redirect("/feed");
  }

  const [
    { data: productsData },
    { data: postsData },
    { data: issuesData },
    { data: evidenceData },
    { data: recsData },
    { count: solutionsCount },
  ] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, category, created_at")
      .order("name", { ascending: true }),
    supabase.from("review_posts").select("product_id, same_feel_count"),
    supabase
      .from("issues")
      .select("id, product_id, label, severity, frequency, created_at")
      .order("frequency", { ascending: false }),
    supabase
      .from("evidence")
      .select("id, issue_id, url, snippet, crag_grade, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("recommendations")
      .select("id, product_id, designer_report, user_summary, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("design_solutions")
      .select("id", { count: "exact", head: true }),
  ]);

  const products = (productsData ?? []) as Product[];
  const posts = (postsData ?? []) as { product_id: string; same_feel_count: number }[];
  const issues = (issuesData ?? []) as Issue[];
  const evidence = (evidenceData ?? []) as Evidence[];
  const recs = (recsData ?? []) as Recommendation[];

  const reviewStatsByProduct = new Map<string, { count: number; sameFeel: number }>();
  for (const post of posts) {
    const current = reviewStatsByProduct.get(post.product_id) ?? {
      count: 0,
      sameFeel: 0,
    };
    current.count += 1;
    current.sameFeel += post.same_feel_count ?? 0;
    reviewStatsByProduct.set(post.product_id, current);
  }

  const latestRecByProduct = new Map<string, Recommendation>();
  for (const rec of recs) {
    if (!latestRecByProduct.has(rec.product_id)) {
      latestRecByProduct.set(rec.product_id, rec);
    }
  }

  const issuesByProduct = new Map<string, Issue[]>();
  const productByIssueId = new Map<string, string>();
  for (const issue of issues) {
    productByIssueId.set(issue.id, issue.product_id);
    const list = issuesByProduct.get(issue.product_id) ?? [];
    list.push(issue);
    issuesByProduct.set(issue.product_id, list);
  }

  const evidenceByProduct = new Map<string, Evidence[]>();
  for (const ev of evidence) {
    const productId = productByIssueId.get(ev.issue_id);
    if (!productId) continue;
    const list = evidenceByProduct.get(productId) ?? [];
    list.push(ev);
    evidenceByProduct.set(productId, list);
  }

  const rankedProducts: RankedProduct[] = products
    .map((product) => {
      const stats = reviewStatsByProduct.get(product.id) ?? { count: 0, sameFeel: 0 };
      return {
        ...product,
        review_count: stats.count,
        same_feel_total: stats.sameFeel,
        weighted_score: stats.count + stats.sameFeel,
        latest_recommendation: latestRecByProduct.get(product.id) ?? null,
        issues: issuesByProduct.get(product.id) ?? [],
        evidence: evidenceByProduct.get(product.id) ?? [],
      };
    })
    .sort((a, b) => b.weighted_score - a.weighted_score);

  return (
    <StudioClient
      profile={profile}
      initialProducts={rankedProducts}
      initialSolutionsCount={solutionsCount ?? 0}
    />
  );
}
