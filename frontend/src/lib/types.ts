export const QUICK_TAGS = [
  "Grip",
  "Material",
  "Size",
  "Durability",
  "Leakage",
  "Other",
] as const;

export type QuickTag = (typeof QUICK_TAGS)[number];

export type UserRole = "user" | "designer";

export interface Profile {
  id: string;
  name: string;
  role: UserRole;
  avatar_url: string | null;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  created_at: string;
}

export interface ReviewPost {
  id: string;
  user_id: string;
  product_id: string;
  photo_url: string | null;
  issue_text: string;
  quick_tag: string | null;
  same_feel_count: number;
  created_at: string;
  profiles?: Profile | null;
  products?: Pick<Product, "id" | "name" | "category"> | null;
}

export interface PostReaction {
  id: string;
  post_id: string;
  user_id: string;
}

export interface Issue {
  id: string;
  product_id: string;
  label: string;
  severity: string;
  frequency: number;
  created_at?: string;
}

export interface Evidence {
  id: string;
  issue_id: string;
  url: string;
  snippet: string;
  crag_grade: string;
  created_at?: string;
}

export interface Recommendation {
  id: string;
  product_id: string;
  designer_report: string;
  user_summary: string;
  created_at: string;
}

export interface FeedbackEntry {
  id: string;
  recommendation_id: string;
  user_id: string;
  helpful: boolean;
  comment: string | null;
  created_at: string;
}

export interface RankedProduct extends Product {
  review_count: number;
  same_feel_total: number;
  weighted_score: number;
  latest_recommendation: Recommendation | null;
  issues: Issue[];
  evidence: Evidence[];
}

export interface DesignSolution {
  id: string;
  product_id: string;
  designer_id: string;
  title: string;
  improvements: string;
  image_url: string | null;
  endorse_count: number;
  created_at: string;
  profiles?: Profile | null;
  products?: Pick<Product, "id" | "name" | "category"> | null;
}

export interface SolutionVote {
  id: string;
  solution_id: string;
  user_id: string;
}


