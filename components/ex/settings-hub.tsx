"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Eye,
  KeyRound,
  Moon,
  Sun,
  Monitor,
  ShieldCheck,
  LockKeyhole,
  Globe2,
  ShieldAlert,
  SlidersHorizontal,
  UserRound,
  VolumeX,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "./auth-provider";
import { upsertProfile } from "@/lib/firebase/realtime";
const themes: [string, LucideIcon][] = [
  ["light", Sun],
  ["dark", Moon],
  ["system", Monitor],
];
export function SettingsHub() {
  const [mode, setMode] = useState("system"),
    [error, setError] = useState("");
  useEffect(() => {
    try {
      setMode(
        localStorage.getItem("vayrox-theme") ||
          localStorage.getItem("vayxo-theme") ||
          "system",
      );
    } catch {}
  }, []);
  useEffect(() => {
    const q = matchMedia("(prefers-color-scheme:dark)");
    function sync() {
      if (mode === "system")
        document.documentElement.classList.toggle("dark", q.matches);
    }
    q.addEventListener("change", sync);
    return () => q.removeEventListener("change", sync);
  }, [mode]);
  const { profile } = useAuth(),
    [visibility, setVisibility] = useState<"public" | "private">("public"),
    [saved, setSaved] = useState(false),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    if (profile?.accountVisibility) setVisibility(profile.accountVisibility);
  }, [profile]);
  function theme(v: string) {
    document.documentElement.classList.toggle(
      "dark",
      v === "dark" ||
        (v === "system" && matchMedia("(prefers-color-scheme:dark)").matches),
    );
    setMode(v);
    try {
      localStorage.setItem("vayrox-theme", v);
    } catch {
      setError("Your browser could not save this preference.");
    }
  }
  async function save() {
    if (!profile || saving) return;
    setSaving(true);
    setError("");
    try {
      await upsertProfile({ ...profile, accountVisibility: visibility });
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch {
      setError("Could not save privacy settings. Please retry.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <main className="vx-settings mx-auto min-h-[100dvh] max-w-2xl border-x bg-background/55 backdrop-blur-2xl">
      <header className="vn-floating-header sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/80 px-5 backdrop-blur-3xl">
        <Link
          href="/home"
          aria-label="Home"
          className="rounded-full p-2 hover:bg-secondary"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-xl font-black">Settings</h1>
      </header>
      <section className="border-b p-6">
        <h2 className="text-lg font-black">Appearance</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose how VAYROX looks on this device.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {themes.map(([v, Icon]) => (
            <button
              key={v}
              aria-pressed={v === mode}
              onClick={() => theme(v)}
              className="rounded-2xl border p-4 capitalize transition hover:-translate-y-0.5 hover:bg-secondary"
            >
              <Icon className="mx-auto mb-2 size-5" />
              {v}
            </button>
          ))}
        </div>
      </section>
      <section className="border-b p-6">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <ShieldCheck className="size-5" />
          Account privacy
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Approve new followers and limit new posts to followers when your
          account is private. Earlier posts keep their original audience.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {(["public", "private"] as const).map((v) => (
            <button
              key={v}
              aria-pressed={v === visibility}
              onClick={() => setVisibility(v)}
              className={`rounded-2xl border p-4 text-left transition ${visibility === v ? "bg-foreground text-background shadow-lg" : "hover:bg-secondary"}`}
            >
              {v === "public" ? (
                <Globe2 className="mb-3 size-5" />
              ) : (
                <LockKeyhole className="mb-3 size-5" />
              )}
              <b className="block">
                {v === "public" ? "Public account" : "Private account"}
              </b>
              <small
                className={
                  visibility === v
                    ? "text-background/70"
                    : "text-muted-foreground"
                }
              >
                {v === "public" ? "Public by default" : "New posts: followers only"}
              </small>
            </button>
          ))}
        </div>
        {visibility === "private" && <p className="mt-3 text-sm text-muted-foreground">New posts will be restricted to approved followers. Existing public posts stay public until you remove them.</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            disabled={saving}
            onClick={save}
            className="rounded-full bg-foreground px-5 py-3 font-semibold text-background disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save privacy"}
          </button>
          <Link
            href="/notifications"
            className="rounded-full border px-5 py-3 text-sm font-semibold hover:bg-secondary"
          >
            Follow requests
          </Link>
          {error && (
            <p role="alert" className="text-sm text-red-500">
              {error}
            </p>
          )}
          {saved && <span className="text-sm font-bold">Saved</span>}
        </div>
      </section>
      <section className="grid gap-3 border-b p-6">
        <SettingCard
          href="/settings/profile"
          icon={UserRound}
          title="Profile"
          text="Avatar, banner, bio, website, location, birthday and username."
        />
        <SettingCard
          href="/settings/profile-visibility"
          icon={Eye}
          title="Profile visibility"
          text="Manage Reposts and Replies tabs and opt-in profile-view analytics. Likes remain private."
        />
        <SettingCard
          href="/settings/notifications"
          icon={Bell}
          title="Notifications"
          text="Choose activity alerts and browser notification permission."
        />
        <SettingCard
          href="/settings/accessibility"
          icon={SlidersHorizontal}
          title="Accessibility"
          text="Reduced motion, larger text, high contrast and GIF behavior."
        />
        <SettingCard
          href="/settings/safety"
          icon={ShieldAlert}
          title="Safety Center"
          text="Blocks, mutes and who can start private messages."
        />
        <SettingCard
          href="/settings/muted-words"
          icon={VolumeX}
          title="Muted words"
          text="Hide selected words, phrases and hashtags from your feed."
        />
        <SettingCard
          href="/settings/security"
          icon={KeyRound}
          title="Account security"
          text="Verification, password reset and sign out."
        />
      </section>
      <nav className="grid gap-2 p-6">
        <Simple href="/settings/account" text="Account & data" />
        <Simple href="/settings/sessions" text="Sessions & devices" />
        <Simple href="/settings/reports" text="Report Center" />
        <Simple href="/settings/verification" text="Verification request" />
        <Simple href="/close-friends" text="Close Friends" />
        <Simple href="/lists" text="Lists" />
        <Simple href="/groups" text="Group chats" />
        <Simple href="/analytics" text="Analytics" />
        <Simple href="/drafts" text="Drafts" />
        <Simple href="/start" text="VAYROX Start & plans" />
        <Simple href="/legal/privacy" text="Privacy policy" />
        <Simple href="/help" text="Help & support" />
      </nav>
    </main>
  );
}
function SettingCard({
  href,
  icon: Icon,
  title,
  text,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  text: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-3xl border p-5 transition hover:-translate-y-0.5 hover:bg-secondary hover:shadow-lg"
    >
      <span className="grid size-11 place-items-center rounded-2xl bg-secondary transition group-hover:scale-105">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <b className="block">{title}</b>
        <span className="text-sm text-muted-foreground">{text}</span>
      </span>
      <span className="text-xl text-muted-foreground">›</span>
    </Link>
  );
}
function Simple({ href, text }: { href: string; text: string }) {
  return (
    <Link href={href} className="rounded-2xl border p-4 hover:bg-secondary">
      {text}
    </Link>
  );
}
