"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  Compass,
  Heart,
  Loader2,
  Moon,
  Sun,
  ThumbsUp,
  Trash2,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/image-utils";
import { applyTheme, readStoredTheme, type ThemeMode } from "@/lib/theme";
import type { DesignSolution, Profile, ReviewPost } from "@/lib/types";
import { AppFooter } from "@/components/app-footer";
import { ImageLightbox } from "@/components/image-lightbox";
import { Navbar } from "@/components/navbar";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn, formatRelativeTime } from "@/lib/utils";

interface ProfileClientProps {
  initialProfile: Profile;
  email: string;
  initialPosts: ReviewPost[];
  initialSolutions: DesignSolution[];
  solutionsCount: number;
}

export function ProfileClient({
  initialProfile,
  email,
  initialPosts,
  initialSolutions,
  solutionsCount,
}: ProfileClientProps) {
  const router = useRouter();
  const supabase = createClient();
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [name, setName] = useState(initialProfile.name || "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    initialProfile.avatar_url
  );
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [theme, setTheme] = useState<ThemeMode>("light");
  const [switchingRole, setSwitchingRole] = useState(false);
  const [posts, setPosts] = useState<ReviewPost[]>(initialPosts);
  const [solutions, setSolutions] = useState<DesignSolution[]>(initialSolutions);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === message ? null : curr));
    }, 2600);
  };

  const isDesigner = profile.role === "designer";

  useEffect(() => {
    setTheme(readStoredTheme());
  }, []);

  function handleSelectTheme(mode: ThemeMode) {
    setTheme(mode);
    applyTheme(mode);
  }

  async function handleSwitchRole(nextRole: "user" | "designer") {
    if (nextRole === profile.role || switchingRole) return;
    setSwitchingRole(true);
    setProfileError(null);

    try {
      const { error } = await supabase
        .from("profiles")
        .update({ role: nextRole })
        .eq("id", profile.id);

      if (error) throw new Error(error.message);

      setProfile((prev) => ({ ...prev, role: nextRole }));
      showToast(
        nextRole === "designer"
          ? "Switched to Product Designer mode"
          : "Switched to User mode"
      );
      router.refresh();
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Could not switch account mode."
      );
    } finally {
      setSwitchingRole(false);
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setProfileError("Please select an image file.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setProfileError("Avatar image must be 3 MB or smaller.");
      return;
    }

    setUploadingAvatar(true);
    setProfileError(null);
    setProfileNotice(null);

    try {
      const compressed = await compressImage(file, {
        maxWidth: 400,
        quality: 0.82,
      });
      const filePath = `${profile.id}/avatar-${Date.now()}.${compressed.ext}`;

      const { error: uploadError } = await supabase.storage
        .from("review-photos")
        .upload(filePath, compressed.blob, {
          cacheControl: "3600",
          contentType: compressed.contentType,
          upsert: true,
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("review-photos").getPublicUrl(filePath);

      setAvatarUrl(publicUrl);
      setProfileNotice("Avatar uploaded — click Save Profile to apply.");
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Avatar upload failed."
      );
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  }

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setProfileError("Display name cannot be empty.");
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setProfileNotice(null);

    try {
      const { error } = await supabase
        .from("profiles")
        .update({ name: trimmed, avatar_url: avatarUrl })
        .eq("id", profile.id);

      if (error) throw new Error(error.message);

      setProfile((prev) => ({ ...prev, name: trimmed, avatar_url: avatarUrl }));
      setProfileNotice("Profile saved.");
      router.refresh();
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Could not save profile."
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleDeletePost(postId: string) {
    if (!window.confirm("Delete this product review? This cannot be undone.")) {
      return;
    }
    setDeletingId(postId);
    const previous = posts;
    setPosts((prev) => prev.filter((p) => p.id !== postId));

    const { error } = await supabase
      .from("review_posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", profile.id);

    if (error) {
      setPosts(previous);
      showToast("Failed to delete review");
    } else {
      showToast("Product review deleted");
    }
    setDeletingId(null);
  }

  async function handleDeleteSolution(solutionId: string) {
    if (!window.confirm("Delete this design solution? This cannot be undone.")) {
      return;
    }
    setDeletingId(solutionId);
    const previous = solutions;
    setSolutions((prev) => prev.filter((s) => s.id !== solutionId));

    const { error } = await supabase
      .from("design_solutions")
      .delete()
      .eq("id", solutionId)
      .eq("designer_id", profile.id);

    if (error) {
      setSolutions(previous);
      showToast("Failed to delete design solution");
    } else {
      showToast("Design solution deleted");
    }
    setDeletingId(null);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F3EE]">
      <Navbar
        profile={profile}
        showSearch={false}
        solutionsCount={solutionsCount}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="border-b border-[#DCD8D0] pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-[#141413]">
            Your Profile
          </h1>
          <p className="mt-1 text-sm text-[#7C7870]">
            Manage your account details, website theme, and published{" "}
            {isDesigner ? "design concepts & posts" : "product reviews"}.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left column: Profile settings + Website Theme */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
              <h2 className="mb-4 border-b border-[#DCD8D0] pb-3 text-[15px] font-semibold tracking-tight text-[#141413]">
                Profile Details
              </h2>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="flex items-center gap-4">
                  <Avatar
                    name={name || profile.name || "User"}
                    src={avatarUrl}
                    className="h-14 w-14 text-base"
                  />
                  <div className="space-y-1.5">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      className="gap-1.5"
                    >
                      {uploadingAvatar ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Camera className="h-3.5 w-3.5" />
                      )}
                      Change photo
                    </Button>
                    <p className="text-[11px] text-[#7C7870]">
                      PNG or JPG up to 3 MB
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="profile-name"
                    className="text-[11px] uppercase tracking-wider text-[#7C7870]"
                  >
                    Display Name
                  </Label>
                  <Input
                    id="profile-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    disabled={savingProfile}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] uppercase tracking-wider text-[#7C7870]">
                    Email
                  </Label>
                  <Input value={email} disabled className="opacity-70" />
                </div>

                <div className="space-y-2 rounded-md border border-[#DCD8D0] bg-[#F5F3EE] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[#7C7870]">
                      Account Mode
                    </span>
                    {switchingRole && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={switchingRole}
                      onClick={() => handleSwitchRole("user")}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors duration-150 disabled:opacity-60",
                        !isDesigner
                          ? "border-[#141413] bg-[#141413] text-[#FDFCFA]"
                          : "border-[#DCD8D0] bg-[#FDFCFA] text-[#4A4843] hover:border-[#141413]"
                      )}
                    >
                      <User className="h-3.5 w-3.5 shrink-0" />
                      <span>User</span>
                    </button>
                    <button
                      type="button"
                      disabled={switchingRole}
                      onClick={() => handleSwitchRole("designer")}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors duration-150 disabled:opacity-60",
                        isDesigner
                          ? "border-[#2563EB] bg-[#2563EB] text-white"
                          : "border-[#DCD8D0] bg-[#FDFCFA] text-[#4A4843] hover:border-[#2563EB]"
                      )}
                    >
                      <Compass className="h-3.5 w-3.5 shrink-0" />
                      <span>Designer</span>
                    </button>
                  </div>
                </div>

                {profileError && (
                  <div className="rounded-md border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-xs text-[#BE123C]">
                    {profileError}
                  </div>
                )}

                {profileNotice && (
                  <div className="flex items-center gap-1.5 rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2 text-xs text-[#0D9488]">
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>{profileNotice}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  className="h-10 w-full"
                  disabled={savingProfile || uploadingAvatar}
                >
                  {savingProfile && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Save Profile
                </Button>
              </form>
            </div>

            {/* Website Theme Selector */}
            <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
              <h2 className="mb-1 text-[15px] font-semibold tracking-tight text-[#141413]">
                Website Theme
              </h2>
              <p className="mb-4 text-xs text-[#7C7870]">
                Choose your preferred appearance across DesignPulse.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectTheme("light")}
                  className={cn(
                    "flex flex-col items-start gap-2 rounded-md border p-3.5 text-left transition-colors duration-150",
                    theme === "light"
                      ? "border-[#141413] bg-[#F5F3EE]"
                      : "border-[#DCD8D0] bg-[#FDFCFA] hover:border-[#141413]/50"
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <Sun className="h-4 w-4 text-[#D97706]" />
                    {theme === "light" && (
                      <Check className="h-3.5 w-3.5 text-[#0D9488]" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#141413]">
                      Light Editorial
                    </p>
                    <p className="text-[11px] text-[#7C7870]">Warm stone</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTheme("dark")}
                  className={cn(
                    "flex flex-col items-start gap-2 rounded-md border p-3.5 text-left transition-colors duration-150",
                    theme === "dark"
                      ? "border-[#2563EB] bg-[#EFF6FF]"
                      : "border-[#DCD8D0] bg-[#FDFCFA] hover:border-[#141413]/50"
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <Moon className="h-4 w-4 text-[#2563EB]" />
                    {theme === "dark" && (
                      <Check className="h-3.5 w-3.5 text-[#0D9488]" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#141413]">
                      Dark Carbon
                    </p>
                    <p className="text-[11px] text-[#7C7870]">Low glare</p>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Right column: Manage Your Posts & Designer Solutions */}
          <div className="space-y-6 lg:col-span-7">
            {isDesigner && (
              <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
                <div className="mb-4 flex items-center justify-between border-b border-[#DCD8D0] pb-3">
                  <h2 className="text-[15px] font-semibold tracking-tight text-[#141413]">
                    Your Design Solutions
                  </h2>
                  <span className="rounded-sm bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#2563EB]">
                    {solutions.length}
                  </span>
                </div>

                {solutions.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#7C7870]">
                    You haven&apos;t published any design solutions yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#DCD8D0]">
                    {solutions.map((sol) => (
                      <div
                        key={sol.id}
                        className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          {sol.image_url && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  src: sol.image_url as string,
                                  alt: sol.title,
                                })
                              }
                              className="h-14 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded border border-[#DCD8D0] bg-[#EAE6DF]"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={sol.image_url}
                                alt={sol.title}
                                className="h-full w-full object-cover"
                              />
                            </button>
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="truncate text-sm font-semibold text-[#141413]">
                              {sol.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#7C7870]">
                              <Badge variant="default">
                                For: {sol.products?.name || "Product"}
                              </Badge>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Heart className="h-3 w-3 text-[#FF5A5F]" />
                                {sol.endorse_count}
                              </span>
                              <span suppressHydrationWarning>· {formatRelativeTime(sol.created_at)}</span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteSolution(sol.id)}
                          disabled={deletingId === sol.id}
                          aria-label="Delete design solution"
                          className="rounded-md p-1.5 text-[#7C7870] transition-colors hover:bg-[#FFF1F2] hover:text-[#DC2626]"
                        >
                          {deletingId === sol.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
              <div className="mb-4 flex items-center justify-between border-b border-[#DCD8D0] pb-3">
                <h2 className="text-[15px] font-semibold tracking-tight text-[#141413]">
                  Your Product Reviews
                </h2>
                <span className="rounded-sm bg-[#EAE6DF] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#141413]">
                  {posts.length}
                </span>
              </div>

              {posts.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#7C7870]">
                  You haven&apos;t posted any product reviews yet.
                </p>
              ) : (
                <div className="divide-y divide-[#DCD8D0]">
                  {posts.map((post) => (
                    <div
                      key={post.id}
                      className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        {post.photo_url && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({
                                src: post.photo_url as string,
                                alt: post.products?.name || "Review photo",
                              })
                            }
                            className="h-14 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded border border-[#DCD8D0] bg-[#EAE6DF]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={post.photo_url}
                              alt={post.products?.name || "Review photo"}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold text-[#141413]">
                              {post.products?.name || "Product"}
                            </p>
                            {post.quick_tag && (
                              <Badge variant="default">{post.quick_tag}</Badge>
                            )}
                          </div>
                          <p className="line-clamp-2 text-xs text-[#4A4843]">
                            {post.issue_text}
                          </p>
                          <p
                            suppressHydrationWarning
                            className="inline-flex items-center gap-1.5 text-[11px] tabular-nums text-[#7C7870]"
                          >
                            <ThumbsUp className="h-3 w-3 text-[#FF5A5F]" />
                            {post.same_feel_count} same-feel ·{" "}
                            {formatRelativeTime(post.created_at)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeletePost(post.id)}
                        disabled={deletingId === post.id}
                        aria-label="Delete review"
                        className="rounded-md p-1.5 text-[#7C7870] transition-colors hover:bg-[#FFF1F2] hover:text-[#DC2626]"
                      >
                        {deletingId === post.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <AppFooter />

      {lightbox && (
        <ImageLightbox
          src={lightbox.src}
          alt={lightbox.alt}
          onClose={() => setLightbox(null)}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-md border border-[#141413] bg-[#141413] px-4 py-2.5 text-xs font-medium text-[#FDFCFA]"
        >
          <Check className="h-3.5 w-3.5 text-[#0D9488]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
