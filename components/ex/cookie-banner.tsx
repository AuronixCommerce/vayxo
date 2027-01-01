"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
export function CookieBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(
        !localStorage.getItem("vayrox-cookie-choice") &&
          !localStorage.getItem("ex-cookie-choice"),
      );
    } catch {
      setShow(true);
    }
  }, []);
  if (!show) return null;
  function choose(value: "necessary" | "all") {
    try {
      localStorage.setItem("vayrox-cookie-choice", value);
    } catch {}
    setShow(false);
  }
  return (
    <aside
      role="dialog"
      aria-label="Cookie choices"
      className="vx-privacy fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-3xl rounded-[26px] border border-white/50 bg-white/80 p-5 shadow-2xl backdrop-blur-3xl dark:bg-[#111]/90"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm leading-6">
          <b className="block text-base">Your privacy choices</b>VAYROX uses
          essential storage for authentication, security, and your preferences.
          Optional analytics stay off unless you accept them.{" "}
          <Link
            href="/legal/cookies"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Cookie Policy
          </Link>
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => choose("necessary")}
            className="rounded-full border px-4 py-2 text-sm font-bold"
          >
            Necessary only
          </button>
          <button
            onClick={() => choose("all")}
            className="rounded-full bg-foreground px-4 py-2 text-sm font-bold text-background"
          >
            Accept all
          </button>
        </div>
      </div>
    </aside>
  );
}
