"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PenTool, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { UserRole } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type AuthMode = "login" | "signup";

export function AuthForm({ initialMode = "login" }: { initialMode?: AuthMode }) {
  const router = useRouter();
  const supabase = createClient();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("user");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === "signup") {
        const trimmedName = name.trim();
        if (!trimmedName) {
          setError("Please enter your name.");
          setLoading(false);
          return;
        }

        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              name: trimmedName,
              role,
            },
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          setLoading(false);
          return;
        }

        if (!data.session) {
          setNotice(
            "Account created. Check your email to confirm your address, then sign in."
          );
          setMode("login");
          setLoading(false);
          return;
        }

        router.push("/feed");
        router.refresh();
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) {
          setError(signInError.message);
          setLoading(false);
          return;
        }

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

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      {/* Left half: Deep Carbon Editorial Showcase */}
      <div className="flex flex-col justify-between bg-[#141413] p-8 text-[#FDFCFA] lg:p-12">
        <div className="flex items-center gap-2.5">
          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded border border-white/15 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="DesignPulse"
              className="h-full w-full scale-[2.9] object-cover object-[50%_36%]"
            />
          </div>
          <span className="whitespace-nowrap text-lg font-semibold leading-none tracking-tight text-[#FDFCFA]">
            Design<span className="text-[#FF5A5F]">Pulse</span>
          </span>
        </div>

        <div className="my-12 max-w-lg space-y-6 lg:my-0">
          <p className="inline-flex items-center gap-2 rounded-sm border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium uppercase tracking-widest text-[#B5B0A8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF5A5F]" />
            Industrial Design Intelligence
          </p>
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-[#FDFCFA] lg:text-4xl">
            Real hardware friction, turned into verified engineering fixes.
          </h1>
          <p className="text-sm leading-relaxed text-[#9C978E]">
            Capture product flaws in the field, validate them against community
            signal, and synthesize CRAG-verified design specifications.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
          <div>
            <p className="font-mono text-xl font-semibold tabular-nums text-[#FDFCFA]">
              04
            </p>
            <p className="mt-0.5 text-[11px] uppercase tracking-wider text-[#9C978E]">
              Agent Nodes
            </p>
          </div>
          <div>
            <p className="font-mono text-xl font-semibold tabular-nums text-[#0D9488]">
              CRAG
            </p>
            <p className="mt-0.5 text-[11px] uppercase tracking-wider text-[#9C978E]">
              Source Grading
            </p>
          </div>
          <div>
            <p className="font-mono text-xl font-semibold tabular-nums text-[#FF5A5F]">
              LIVE
            </p>
            <p className="mt-0.5 text-[11px] uppercase tracking-wider text-[#9C978E]">
              Pulse Stream
            </p>
          </div>
        </div>
      </div>

      {/* Right half: Warm Stone Form Surface */}
      <div className="flex items-center justify-center bg-[#F5F3EE] p-8">
        <div className="w-full max-w-md rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-8">
          <div className="mb-6 grid grid-cols-2 rounded-md border border-[#DCD8D0] bg-[#F5F3EE] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
                setNotice(null);
              }}
              className={cn(
                "rounded-sm px-3 py-1.5 text-xs font-medium transition-colors duration-150",
                mode === "login"
                  ? "bg-[#141413] text-[#FDFCFA]"
                  : "text-[#4A4843] hover:text-[#141413]"
              )}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
                setNotice(null);
              }}
              className={cn(
                "rounded-sm px-3 py-1.5 text-xs font-medium transition-colors duration-150",
                mode === "signup"
                  ? "bg-[#141413] text-[#FDFCFA]"
                  : "text-[#4A4843] hover:text-[#141413]"
              )}
            >
              Create account
            </button>
          </div>

          <div className="mb-6 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight text-[#141413]">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h2>
            <p className="text-xs text-[#7C7870]">
              {mode === "login"
                ? "Sign in to report issues and track product verdicts."
                : "Select your role to contribute reviews or access the workbench."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="name"
                    className="text-[11px] uppercase tracking-wider text-[#7C7870]"
                  >
                    Full Name
                  </Label>
                  <Input
                    id="name"
                    type="text"
                    placeholder="Alex Morgan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] uppercase tracking-wider text-[#7C7870]">
                    Role
                  </Label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRole("user")}
                      className={cn(
                        "flex flex-col items-start gap-1.5 rounded-md border p-3 text-left transition-colors duration-150",
                        role === "user"
                          ? "border-[#141413] bg-[#F5F3EE]"
                          : "border-[#DCD8D0] bg-[#FDFCFA] hover:border-[#141413]/50"
                      )}
                    >
                      <User
                        className={cn(
                          "h-4 w-4",
                          role === "user" ? "text-[#141413]" : "text-[#7C7870]"
                        )}
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#141413]">
                          User
                        </p>
                        <p className="text-[11px] text-[#7C7870]">
                          Report issues
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRole("designer")}
                      className={cn(
                        "flex flex-col items-start gap-1.5 rounded-md border p-3 text-left transition-colors duration-150",
                        role === "designer"
                          ? "border-[#2563EB] bg-[#EFF6FF]"
                          : "border-[#DCD8D0] bg-[#FDFCFA] hover:border-[#141413]/50"
                      )}
                    >
                      <PenTool
                        className={cn(
                          "h-4 w-4",
                          role === "designer"
                            ? "text-[#2563EB]"
                            : "text-[#7C7870]"
                        )}
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#141413]">
                          Product Designer
                        </p>
                        <p className="text-[11px] text-[#7C7870]">
                          Run research
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <Label
                htmlFor="email"
                className="text-[11px] uppercase tracking-wider text-[#7C7870]"
              >
                Email
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="password"
                className="text-[11px] uppercase tracking-wider text-[#7C7870]"
              >
                Password
              </Label>
              <Input
                id="password"
                type="password"
                placeholder={
                  mode === "signup" ? "At least 6 characters" : "Enter password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
                minLength={6}
                required
              />
            </div>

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

            <Button type="submit" className="h-10 w-full" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "login" ? "Sign in" : "Create account"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
