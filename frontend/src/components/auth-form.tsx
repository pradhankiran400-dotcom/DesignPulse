"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronRight,
  Compass,
  Loader2,
  ShieldCheck,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { UserRole } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type AuthMode = "login" | "signup";
type SelectedRole = "user" | "product_designer";

interface AuthCardProps {
  initialMode?: AuthMode;
  subtitle?: string;
  onSuccess?: () => void;
}

function toDbRole(selected: SelectedRole): UserRole {
  return selected === "product_designer" ? "designer" : "user";
}

function GitHubMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 shrink-0 fill-current"
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

export function AuthCard({
  initialMode = "login",
  subtitle,
  onSuccess,
}: AuthCardProps) {
  const router = useRouter();
  const supabase = createClient();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [selectedRole, setSelectedRole] = useState<SelectedRole>("user");
  const [step, setStep] = useState<"email" | "password">("email");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"github" | "google" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleOAuth(provider: "github" | "google") {
    setError(null);
    setNotice(null);
    setOauthLoading(provider);

    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?role=${selectedRole}`,
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setOauthLoading(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not start ${provider} sign in.`
      );
      setOauthLoading(null);
    }
  }

  function handleContinueEmail(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setStep("password");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step === "email") {
      handleContinueEmail(e);
      return;
    }

    setError(null);
    setNotice(null);
    setLoading(true);
    const dbRole = toDbRole(selectedRole);

    try {
      if (mode === "signup") {
        const trimmedName = name.trim();
        if (!trimmedName) {
          setError("Please enter your full name.");
          setLoading(false);
          return;
        }

        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              name: trimmedName,
              role: dbRole,
            },
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          setLoading(false);
          return;
        }

        if (data.user && data.session) {
          await supabase.from("profiles").upsert({
            id: data.user.id,
            name: trimmedName,
            role: dbRole,
          });
        }

        if (!data.session) {
          setNotice(
            "Account created. Check your email to confirm your address, then sign in."
          );
          setMode("login");
          setStep("email");
          setLoading(false);
          return;
        }

        onSuccess?.();
        router.push("/feed");
        router.refresh();
      } else {
        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });

        if (signInError) {
          setError(signInError.message);
          setLoading(false);
          return;
        }

        // If user explicitly picked Product Designer before signing in, reflect it.
        if (data.user && dbRole === "designer") {
          await supabase
            .from("profiles")
            .update({ role: "designer" })
            .eq("id", data.user.id);
        }

        onSuccess?.();
        router.push("/feed");
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong. Try again."
      );
      setLoading(false);
    }
  }

  function switchMode(next: AuthMode) {
    setMode(next);
    setError(null);
    setNotice(null);
  }

  return (
    <div className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-[#DCD8D0] bg-[#FDFCFA] shadow-[0_12px_36px_rgba(20,20,19,0.12)]">
      <div className="px-7 pb-6 pt-7">
        {/* Header */}
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3.5 h-11 w-11 overflow-hidden rounded-lg border border-[#DCD8D0] bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="DesignPulse"
              className="h-full w-full scale-[2.9] object-cover object-[50%_36%]"
            />
          </div>
          <h1 className="font-display text-lg font-semibold tracking-tight text-[#141413]">
            {mode === "login"
              ? "Sign in to DesignPulse"
              : "Create your account"}
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#7C7870]">
            {subtitle ||
              "Sign in to post reviews, vote, and share design fixes"}
          </p>
        </div>

        {/* Prominent 2-Column Role Selector ABOVE OAuth & Email */}
        <div className="mb-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedRole("user")}
            className={cn(
              "relative flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-all duration-150",
              selectedRole === "user"
                ? "border-[#141413] bg-[#F5F3EE] ring-1 ring-[#141413]"
                : "border-[#DCD8D0] bg-[#FDFCFA] hover:border-[#141413]/40"
            )}
          >
            <div className="flex w-full items-center justify-between">
              <User
                className={cn(
                  "h-4 w-4",
                  selectedRole === "user"
                    ? "text-[#141413]"
                    : "text-[#7C7870]"
                )}
              />
              <span
                className={cn(
                  "flex h-4 w-4 items-center justify-center rounded-full border transition-colors",
                  selectedRole === "user"
                    ? "border-[#141413] bg-[#141413] text-[#FDFCFA]"
                    : "border-[#DCD8D0] bg-transparent"
                )}
              >
                {selectedRole === "user" && <Check className="h-2.5 w-2.5" />}
              </span>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#141413]">User</p>
              <p className="text-[11px] leading-tight text-[#7C7870]">
                Report issues &amp; vote
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedRole("product_designer")}
            className={cn(
              "relative flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-all duration-150",
              selectedRole === "product_designer"
                ? "border-[#2563EB] bg-[#EFF6FF] ring-1 ring-[#2563EB]"
                : "border-[#DCD8D0] bg-[#FDFCFA] hover:border-[#2563EB]/40"
            )}
          >
            <div className="flex w-full items-center justify-between">
              <Compass
                className={cn(
                  "h-4 w-4",
                  selectedRole === "product_designer"
                    ? "text-[#2563EB]"
                    : "text-[#7C7870]"
                )}
              />
              <span
                className={cn(
                  "flex h-4 w-4 items-center justify-center rounded-full border transition-colors",
                  selectedRole === "product_designer"
                    ? "border-[#2563EB] bg-[#2563EB] text-white"
                    : "border-[#DCD8D0] bg-transparent"
                )}
              >
                {selectedRole === "product_designer" && (
                  <Check className="h-2.5 w-2.5" />
                )}
              </span>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#141413]">
                Product Designer
              </p>
              <p className="text-[11px] leading-tight text-[#7C7870]">
                Upload fixes &amp; AI Studio
              </p>
            </div>
          </button>
        </div>

        {/* 2-Column OAuth Row */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={oauthLoading !== null || loading}
            onClick={() => handleOAuth("github")}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-[#DCD8D0] bg-[#FDFCFA] px-3 text-xs font-medium text-[#141413] transition-colors duration-150 hover:bg-[#F5F3EE] disabled:opacity-50"
          >
            {oauthLoading === "github" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <GitHubMark />
            )}
            <span>GitHub</span>
          </button>

          <button
            type="button"
            disabled={oauthLoading !== null || loading}
            onClick={() => handleOAuth("google")}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-[#DCD8D0] bg-[#FDFCFA] px-3 text-xs font-medium text-[#141413] transition-colors duration-150 hover:bg-[#F5F3EE] disabled:opacity-50"
          >
            {oauthLoading === "google" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <GoogleMark />
            )}
            <span>Google</span>
          </button>
        </div>

        {/* "or" Divider */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#DCD8D0]" />
          <span className="text-[11px] font-medium lowercase text-[#7C7870]">
            or
          </span>
          <div className="h-px flex-1 bg-[#DCD8D0]" />
        </div>

        {/* Progressive Email / Password Flow */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label
                htmlFor="auth-email"
                className="text-xs font-medium text-[#141413]"
              >
                Email address
              </Label>
              {step === "password" && (
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setPassword("");
                    setError(null);
                  }}
                  className="text-[11px] font-medium text-[#2563EB] hover:underline"
                >
                  Change
                </button>
              )}
            </div>
            <Input
              id="auth-email"
              type="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              disabled={step === "password" || loading}
              required
              className="h-9"
            />
          </div>

          {step === "password" && (
            <div className="space-y-4">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="auth-name"
                    className="text-xs font-medium text-[#141413]"
                  >
                    Full name
                  </Label>
                  <Input
                    id="auth-name"
                    type="text"
                    placeholder="Alex Morgan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    required
                    className="h-9"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label
                  htmlFor="auth-password"
                  className="text-xs font-medium text-[#141413]"
                >
                  Password
                </Label>
                <Input
                  id="auth-password"
                  type="password"
                  placeholder={
                    mode === "signup"
                      ? "At least 6 characters"
                      : "Enter your password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  minLength={6}
                  autoFocus
                  required
                  className="h-9"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-xs text-[#BE123C]">
              {error}
            </div>
          )}

          {notice && (
            <div className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2 text-xs text-[#0D9488]">
              {notice}
            </div>
          )}

          <Button
            type="submit"
            disabled={loading || oauthLoading !== null}
            className="h-9 w-full bg-[#141413] text-[#FDFCFA] hover:bg-[#2B2A28]"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>
                  {step === "email"
                    ? "Continue"
                    : mode === "login"
                    ? "Sign in"
                    : "Create account"}
                </span>
                <ChevronRight className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </form>
      </div>

      {/* Tiered Footer Band 1: Mode Switch */}
      <div className="border-t border-[#DCD8D0] bg-[#F5F3EE] px-7 py-3.5 text-center text-xs text-[#7C7870]">
        {mode === "login" ? (
          <>
            Don&apos;t have an account?{" "}
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className="font-semibold text-[#141413] hover:underline"
            >
              Sign up
            </button>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="font-semibold text-[#141413] hover:underline"
            >
              Sign in
            </button>
          </>
        )}
      </div>

      {/* Tiered Footer Band 2: Secured by Supabase */}
      <div className="flex items-center justify-center gap-1.5 border-t border-[#DCD8D0] bg-[#F5F3EE]/60 px-7 py-2.5 text-[11px] text-[#7C7870]">
        <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488]" />
        <span>
          Secured by{" "}
          <strong className="font-medium text-[#4A4843]">Supabase</strong>
        </span>
      </div>
    </div>
  );
}

/** Standalone centered /login & /signup page wrapper */
export function AuthForm({ initialMode = "login" }: { initialMode?: AuthMode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F3EE] px-4 py-12">
      <AuthCard initialMode={initialMode} />
    </div>
  );
}
