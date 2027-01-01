"use client";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize2, Send, X } from "lucide-react";
import Link from "next/link";
import { useAuth } from "./auth-provider";
import { AiMark } from "./ai-mark";
export function AiDock() {
  const { user } = useAuth(),
    [open, setOpen] = useState(false),
    [text, setText] = useState(""),
    [answer, setAnswer] = useState(""),
    [busy, setBusy] = useState(false);
  const path = usePathname();
  if (
    !user ||
    !user.emailVerified ||
    path === "/ai" || path === "/messages/ai" ||
    path.startsWith("/login") ||
    path === "/signup"
  )
    return null;
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setAnswer("");
    try {
      const token = await user!.getIdToken(),
        r = await fetch("/api/ai", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ prompt: text, context: location.pathname }),
        }),
        j = await r.json();
      setAnswer(r.ok ? j.text : j.error);
    } catch {
      setAnswer("VAYROX AI is unavailable right now.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-24 right-4 z-40 hidden items-center gap-2 rounded-full border bg-background/80 px-4 py-3 shadow-xl backdrop-blur-3xl md:bottom-6 md:flex"
      >
        <AiMark className="size-5" />
        VAYROX AI
      </button>
      <AnimatePresence>
        {open && (
          <motion.aside
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18 }}
            className="fixed bottom-4 right-3 z-50 flex h-[min(560px,85vh)] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-[30px] border bg-background/94 shadow-2xl backdrop-blur-3xl"
          >
            <header className="flex items-center gap-3 border-b p-4">
              <span className="grid size-9 place-items-center rounded-xl border">
                <AiMark className="size-6" />
              </span>
              <b>VAYROX AI</b>
              <Link
                href="/messages/ai"
                className="ml-auto rounded-full p-2 hover:bg-secondary"
                aria-label="Full AI chat"
              >
                <Maximize2 className="size-4" />
              </Link>
              <button
                aria-label="Close AI chat"
                onClick={() => setOpen(false)}
                className="rounded-full p-2 hover:bg-secondary"
              >
                <X className="size-4" />
              </button>
            </header>
            <div className="flex-1 overflow-auto p-5">
              <div className="flex gap-3">
                <AiMark className="mt-1 size-5 shrink-0" />
                <p className="text-sm leading-6">
                  Ask me to draft a post, improve a reply, brainstorm, or help
                  with VAYROX.
                </p>
              </div>
              {answer && (
                <div className="mt-5 flex gap-3">
                  <AiMark className="mt-1 size-5 shrink-0" />
                  <p className="whitespace-pre-wrap text-sm leading-6">
                    {answer}
                  </p>
                </div>
              )}
              {busy && (
                <div className="mt-5 flex items-center gap-3 text-sm text-muted-foreground">
                  <AiMark className="size-5" />
                  <span className="vayxo-loader">
                    <i />
                    <i />
                    <i />
                  </span>
                  Thinking
                </div>
              )}
            </div>
            <form onSubmit={ask} className="flex gap-2 border-t p-3">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Message VAYROX AI"
                className="min-w-0 flex-1 rounded-full bg-secondary px-4 outline-none"
              />
              <button
                aria-label="Send message"
                disabled={busy || !text.trim()}
                className="rounded-full bg-foreground p-3 text-background disabled:opacity-40"
              >
                <Send className="size-4" />
              </button>
            </form>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
