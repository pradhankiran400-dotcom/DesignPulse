import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const roleParam = searchParams.get("role");
  const next = searchParams.get("next") ?? "/feed";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/feed";

  // Normalize to the DB CHECK constraint values ('user' | 'designer').
  const chosenRole =
    roleParam === "product_designer" || roleParam === "designer"
      ? "designer"
      : null;

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_oauth_code`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(error?.message || "oauth_failed")}`
    );
  }

  const user = data.user;

  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!existingProfile) {
    const meta = user.user_metadata ?? {};
    const name =
      (typeof meta.full_name === "string" && meta.full_name.trim()) ||
      (typeof meta.name === "string" && meta.name.trim()) ||
      (typeof meta.user_name === "string" && meta.user_name.trim()) ||
      user.email?.split("@")[0] ||
      "Member";
    const avatarUrl =
      (typeof meta.avatar_url === "string" && meta.avatar_url) ||
      (typeof meta.picture === "string" && meta.picture) ||
      null;

    await supabase.from("profiles").insert({
      id: user.id,
      name,
      role: chosenRole || "user",
      avatar_url: avatarUrl,
    });
  } else if (chosenRole === "designer" && existingProfile.role !== "designer") {
    await supabase
      .from("profiles")
      .update({ role: "designer" })
      .eq("id", user.id);
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}
