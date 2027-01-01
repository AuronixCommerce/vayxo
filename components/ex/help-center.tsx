"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LifeBuoy, Send } from "lucide-react";
import { useAuth } from "./auth-provider";
import {AiMark} from "./ai-mark";
import {
  createSupportTicket,
  subscribeSupportTickets,
  type SupportTicket,
} from "@/lib/firebase/realtime";
export function HelpCenter() {
  const [sending, setSending] = useState(false),
    { user } = useAuth(),
    [subject, setSubject] = useState(""),
    [message, setMessage] = useState(""),
    [tickets, setTickets] = useState<SupportTicket[]>([]),
    [notice, setNotice] = useState("");
  useEffect(
    () => (user ? subscribeSupportTickets(user.uid, setTickets) : undefined),
    [user],
  );
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return (location.href = "/login?next=/help");
    if (sending) return;
    if (!subject.trim() || !message.trim())
      return setNotice("Enter a subject and a message.");
    setSending(true);
    try {
      await createSupportTicket(user.uid, subject.trim(), message.trim());
      setSubject("");
      setMessage("");
      setNotice("Support ticket submitted");
    } catch {
      setNotice("Could not send. Your message is still here. Please retry.");
    } finally {
      setSending(false);
    }
  }
  return (
    <main className="vx-support mx-auto min-h-screen max-w-3xl px-5 py-8">
      <header className="flex items-center">
        <Link href="/home" aria-label="Home">
          <ArrowLeft />
        </Link>
        <h1 className="ml-3 text-xl font-black">Help & support</h1>
        <Link
          href="/messages/ai"
          className="ml-auto flex items-center gap-2 rounded-full border px-4 py-2 text-sm"
        >
          <AiMark className="size-6" />
          VAYROX AI
        </Link>
      </header>
      <section className="py-12 text-center">
        <LifeBuoy className="mx-auto size-12" />
        <h2 className="mt-4 text-4xl font-black">How can we help?</h2>
        <p className="mt-3 text-muted-foreground">
          Troubleshooting, policies, safety, and realtime support tickets.
        </p>
      </section>
      <div className="grid gap-5 sm:grid-cols-2">
        <section className="rounded-[28px] border bg-background/60 p-6 backdrop-blur-2xl">
          <h3 className="text-xl font-black">Quick links</h3>
          <nav className="mt-4 grid gap-2">
            {[
              "terms",
              "privacy",
              "cookies",
              "disclaimer",
              "community",
              "ai",
            ].map((x) => (
              <Link
                key={x}
                href={`/legal/${x}`}
                className="rounded-2xl bg-secondary p-3 capitalize hover:opacity-80"
              >
                {x}
              </Link>
            ))}
          </nav>
        </section>
        <section className="rounded-[28px] border bg-background/60 p-6 backdrop-blur-2xl">
          <h3 className="text-xl font-black">Open a ticket</h3>
          {user ? (
            <form onSubmit={submit} className="mt-4 space-y-3">
              <input
                aria-label="Subject"
                required
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
                className="h-12 w-full rounded-2xl border bg-transparent px-4 outline-none"
              />
              <textarea
                aria-label="Message"
                required
                maxLength={4000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                placeholder="What happened?"
                className="w-full rounded-2xl border bg-transparent p-4 outline-none"
              />
              <button
                disabled={sending}
                className="flex items-center gap-2 rounded-full bg-foreground px-5 py-3 text-background"
              >
                <Send className="size-4" />
                {sending ? "Sending…" : "Submit"}
              </button>
              {notice && (
                <p role="status" className="text-sm">
                  {notice}
                </p>
              )}
            </form>
          ) : (
            <Link
              href="/login?next=/help"
              className="mt-4 inline-block rounded-full bg-foreground px-5 py-3 text-background"
            >
              Log in to submit
            </Link>
          )}
        </section>
      </div>
      {tickets.length > 0 && (
        <section className="mt-5 rounded-[28px] border bg-background/60 p-6">
          <h3 className="text-xl font-black">Your tickets</h3>
          {tickets.map((t) => (
            <article key={t.id} className="mt-3 rounded-2xl bg-secondary p-4">
              <b>{t.subject}</b>
              <small className="float-right capitalize">{t.status}</small>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                {t.message}
              </p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
