"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardCheck,
  Flame,
  LayoutList,
  Lightbulb,
  Loader2,
  LogOut,
  Menu,
  Moon,
  PenTool,
  Search,
  Sun,
  User,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { applyTheme, readStoredTheme, type ThemeMode } from "@/lib/theme";
import type { Profile } from "@/lib/types";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type TopNavView = "live" | "trending" | "verdicts" | "solutions" | "saved";

interface NavbarProps {
  profile: Profile | null;
  activeView?: TopNavView;
  onSelectView?: (view: TopNavView) => void;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  showSearch?: boolean;
  solutionsCount?: number;
  onOpenAuth?: (mode: "login" | "signup") => void;
}

export function Navbar({
  profile,
  activeView = "live",
  onSelectView,
  searchQuery = "",
  onSearchChange,
  showSearch = true,
  solutionsCount = 0,
  onOpenAuth,
}: NavbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();
  const [signingOut, setSigningOut] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    setTheme(readStoredTheme());
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen]);

  const isDesigner = profile?.role === "designer";
  const isStudio = pathname.startsWith("/studio");
  const isProfile = pathname.startsWith("/profile");

  function openAuth(mode: "login" | "signup") {
    setDrawerOpen(false);
    if (onOpenAuth) {
      onOpenAuth(mode);
      return;
    }
    router.push(mode === "signup" ? "/signup" : "/login");
  }

  async function handleLogout() {
    setSigningOut(true);
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  function handleNavClick(view: TopNavView) {
    setDrawerOpen(false);
    if (onSelectView && !isStudio && !isProfile) {
      onSelectView(view);
      return;
    }
    router.push(view === "live" ? "/feed" : `/feed?view=${view}`);
  }

  function handleToggleTheme(next: ThemeMode) {
    setTheme(next);
    applyTheme(next);
  }

  const navItems: {
    id: TopNavView;
    label: string;
    icon: typeof LayoutList;
    count?: number;
  }[] = [
    { id: "live", label: "Live Feed", icon: LayoutList },
    { id: "trending", label: "Trending", icon: Flame },
    { id: "verdicts", label: "AI Verdicts", icon: ClipboardCheck },
    {
      id: "solutions",
      label: "Designer Solutions",
      icon: Lightbulb,
      count: solutionsCount,
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#DCD8D0] bg-[#FDFCFA]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:gap-6 sm:px-6">
          {/* Left: Mobile slidebar trigger + Brand mark + tactile pill desktop nav */}
          <div className="flex shrink-0 items-center gap-3 md:gap-6">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#DCD8D0] bg-[#F5F3EE] text-[#141413] transition-colors duration-150 hover:border-[#141413] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <Link
              href="/feed"
              className="flex shrink-0 items-center gap-2 transition-opacity duration-150 hover:opacity-85"
            >
              <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded border border-[#DCD8D0] bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="DesignPulse"
                  className="h-full w-full scale-[2.9] object-cover object-[50%_36%]"
                />
              </div>
              <span className="whitespace-nowrap font-display text-[15px] font-semibold leading-none tracking-tight text-[#141413]">
                Design<span className="text-[#FF5A5F]">Pulse</span>
              </span>
            </Link>

            <nav className="hidden items-center gap-1 rounded-lg border border-[#DCD8D0] bg-[#F5F3EE]/70 p-1 md:flex">
              {navItems.map((item) => {
                const active = !isStudio && !isProfile && activeView === item.id;
                const isLive = item.id === "live";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-all duration-200",
                      active
                        ? "bg-[#141413] text-[#FDFCFA] shadow-sm"
                        : "text-[#4A4843] hover:bg-[#FDFCFA] hover:text-[#141413]"
                    )}
                  >
                    {isLive && (
                      <span className="relative flex h-1.5 w-1.5 shrink-0">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF5A5F] opacity-75" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#FF5A5F]" />
                      </span>
                    )}
                    <span>{item.label}</span>
                    {typeof item.count === "number" && (
                      <span
                        className={cn(
                          "rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums",
                          active
                            ? "bg-white/20 text-[#FDFCFA]"
                            : "bg-[#EAE6DF] text-[#141413]"
                        )}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}

              {isDesigner && (
                <Link
                  href="/studio"
                  className={cn(
                    "inline-flex items-center whitespace-nowrap rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-all duration-200",
                    isStudio
                      ? "bg-[#2563EB] text-white shadow-sm"
                      : "text-[#2563EB] hover:bg-[#EFF6FF]"
                  )}
                >
                  Designer Studio
                </Link>
              )}
            </nav>
          </div>

          {/* Center: Compact search input (desktop) */}
          {showSearch && (
            <div className="hidden max-w-sm flex-1 lg:block">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7C7870]" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  placeholder="Search products, tags, or issues..."
                  className="h-9 rounded-md border-[#DCD8D0] bg-[#F5F3EE] pl-9 text-sm"
                />
              </div>
            </div>
          )}

          {/* Right: Authenticated controls OR Guest Sign in / Get started */}
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            {profile ? (
              <>
                <Badge
                  variant={isDesigner ? "default" : "secondary"}
                  className="hidden font-mono text-[10px] font-semibold uppercase tracking-wider sm:inline-flex"
                >
                  {isDesigner ? "DESIGNER" : "USER"}
                </Badge>

                <Link
                  href="/profile"
                  title="Profile & Settings"
                  className={cn(
                    "flex items-center gap-2 rounded-md border px-2 py-1 text-[13px] font-medium transition-colors duration-150",
                    isProfile
                      ? "border-[#141413] bg-[#F5F3EE] text-[#141413]"
                      : "border-transparent text-[#4A4843] hover:border-[#DCD8D0] hover:bg-[#F5F3EE] hover:text-[#141413]"
                  )}
                >
                  <Avatar
                    name={profile.name || "User"}
                    src={profile.avatar_url}
                    className="h-6 w-6 text-[10px]"
                  />
                  <span className="hidden max-w-[110px] truncate xl:inline">
                    {profile.name || "Profile"}
                  </span>
                </Link>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLogout}
                  disabled={signingOut}
                  className="hidden h-8 gap-1.5 border-[#DCD8D0] bg-[#FDFCFA] px-3 text-xs text-[#141413] hover:bg-[#F5F3EE] sm:inline-flex"
                >
                  {signingOut ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <LogOut className="h-3.5 w-3.5" />
                  )}
                  <span>Log out</span>
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openAuth("login")}
                  className="h-8 border-[#DCD8D0] bg-[#FDFCFA] px-3 text-xs text-[#141413] hover:bg-[#F5F3EE]"
                >
                  Sign in
                </Button>
                <Button
                  size="sm"
                  onClick={() => openAuth("signup")}
                  className="hidden h-8 bg-[#141413] px-3 text-xs text-[#FDFCFA] hover:bg-[#2B2A28] sm:inline-flex"
                >
                  Get started
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Mobile search bar */}
        {showSearch && (
          <div className="border-t border-[#DCD8D0] bg-[#FDFCFA] px-4 py-2.5 md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7C7870]" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder="Search products, tags, or issues..."
                className="h-9 rounded-md border-[#DCD8D0] bg-[#F5F3EE] pl-9 text-sm"
              />
            </div>
          </div>
        )}
      </header>

      {/* Responsive Mobile Slidebar Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-[#141413]/50 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            aria-label="Mobile navigation"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col justify-between border-r border-[#DCD8D0] bg-[#FDFCFA] p-5"
          >
            <div className="space-y-6">
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-[#DCD8D0] pb-4">
                <Link
                  href="/feed"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-2"
                >
                  <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded border border-[#DCD8D0] bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/logo.png"
                      alt="DesignPulse"
                      className="h-full w-full scale-[2.9] object-cover object-[50%_36%]"
                    />
                  </div>
                  <span className="text-[15px] font-semibold tracking-tight text-[#141413]">
                    Design<span className="text-[#FF5A5F]">Pulse</span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DCD8D0] bg-[#F5F3EE] text-[#141413]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* User Summary (or Guest prompt) */}
              {profile ? (
                <Link
                  href="/profile"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-3 rounded-md border border-[#DCD8D0] bg-[#F5F3EE] p-3"
                >
                  <Avatar name={profile.name || "User"} src={profile.avatar_url} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#141413]">
                      {profile.name || "User"}
                    </p>
                    <p className="text-[11px] text-[#7C7870]">
                      {isDesigner ? "Product Designer" : "User"} · Manage profile
                    </p>
                  </div>
                </Link>
              ) : (
                <div className="space-y-2 rounded-md border border-[#DCD8D0] bg-[#F5F3EE] p-3">
                  <p className="text-xs font-medium text-[#141413]">
                    Browsing as guest
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openAuth("login")}
                    >
                      Sign in
                    </Button>
                    <Button size="sm" onClick={() => openAuth("signup")}>
                      Get started
                    </Button>
                  </div>
                </div>
              )}

              {/* Drawer Nav Links */}
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    !isStudio && !isProfile && activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150",
                        active
                          ? "bg-[#141413] text-[#FDFCFA]"
                          : "text-[#4A4843] hover:bg-[#F5F3EE] hover:text-[#141413]"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {typeof item.count === "number" && (
                        <span
                          className={cn(
                            "rounded-sm px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                            active
                              ? "bg-white/20 text-white"
                              : "bg-[#EAE6DF] text-[#141413]"
                          )}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}

                {isDesigner && (
                  <Link
                    href="/studio"
                    onClick={() => setDrawerOpen(false)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150",
                      isStudio
                        ? "bg-[#2563EB] text-white"
                        : "text-[#2563EB] hover:bg-[#EFF6FF]"
                    )}
                  >
                    <PenTool className="h-4 w-4 shrink-0" />
                    <span>Designer Studio</span>
                  </Link>
                )}

                {profile && (
                  <Link
                    href="/profile"
                    onClick={() => setDrawerOpen(false)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150",
                      isProfile
                        ? "bg-[#141413] text-[#FDFCFA]"
                        : "text-[#4A4843] hover:bg-[#F5F3EE] hover:text-[#141413]"
                    )}
                  >
                    <User className="h-4 w-4 shrink-0" />
                    <span>Your Profile</span>
                  </Link>
                )}
              </nav>
            </div>

            {/* Drawer Footer: Theme Toggle + Logout (when signed in) */}
            <div className="space-y-3 border-t border-[#DCD8D0] pt-4">
              <div className="grid grid-cols-2 gap-1.5 rounded-md border border-[#DCD8D0] bg-[#F5F3EE] p-1">
                <button
                  type="button"
                  onClick={() => handleToggleTheme("light")}
                  className={cn(
                    "inline-flex items-center justify-center gap-1.5 rounded-sm py-1.5 text-xs font-medium transition-colors",
                    theme === "light"
                      ? "border border-[#DCD8D0] bg-[#FDFCFA] text-[#141413]"
                      : "text-[#7C7870]"
                  )}
                >
                  <Sun className="h-3.5 w-3.5" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleTheme("dark")}
                  className={cn(
                    "inline-flex items-center justify-center gap-1.5 rounded-sm py-1.5 text-xs font-medium transition-colors",
                    theme === "dark"
                      ? "bg-[#141413] text-[#FDFCFA]"
                      : "text-[#7C7870]"
                  )}
                >
                  <Moon className="h-3.5 w-3.5" />
                  Dark
                </button>
              </div>

              {profile && (
                <Button
                  variant="outline"
                  className="h-10 w-full gap-2 border-[#DCD8D0] bg-[#FDFCFA] text-[#141413]"
                  onClick={handleLogout}
                  disabled={signingOut}
                >
                  {signingOut ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogOut className="h-4 w-4" />
                  )}
                  Log out
                </Button>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
