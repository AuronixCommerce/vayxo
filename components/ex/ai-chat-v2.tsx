"use client";

import { useMotionPreference } from "./use-motion-preference";
import {
  KeyboardEvent,
  useLayoutEffect,
  useCallback,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildAiPostDraft } from "@/lib/ai-post-draft";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ArrowUpRight,
  Feather,
  Layers,
  PenLine,
  Search,
  Globe,
  Clock,
  Copy,
  Menu,
  MessageSquarePlus,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "./auth-provider";
import {
  createAiThread,
  deleteAiThread,
  sendAiMessage,
  subscribeAiMessages,
  subscribeAiThreads,
  renameAiThreadFromFirstAnswer,
  type AiMessage,
  type AiThread,
} from "@/lib/firebase/realtime";
import "./studio.css";
import { AiMark } from "./ai-mark";
import { ConfirmDialog } from "./vayrox-overlays";
import { AiAnswerContent } from "./ai-answer-content";
import {
  makeAiChatTitle,
  normalizeAiSources,
  revealFrames,
  showPendingAiResponse,
  type AiSource,
} from "@/lib/ai-chat-display";
import { AI_LIMIT } from "@/lib/ai-quota";
import {
  aiActionName,
  explicitAiAction,
  draftActionFromAnswer,
  normalizeAiAction,
  isPostIntent,
  isPublishFollowup,
} from "@/lib/ai-actions";
import {
  parseProgress,
  readAiNdjson,
  normalizeAiProgress,
  normalizeAiTitle,
  type AiProgress,
} from "@/lib/ai-progress";
import { AiProgressPanel } from "./ai-progress-panel";
import { AiActionReview } from "./ai-action-review";

const ideas = [
  ["Write a post", "Draft a post about", Feather],
  ["Polish a reply", "Make this reply clearer and warmer", PenLine],
  ["Build a thread", "Turn this idea into a short thread", Layers],
  ["Explore a topic", "Research this topic and include sources", Globe],
] as const;
type AiResponse = {
  text?: string;
  title?: string;
  error?: string;
  sources?: AiSource[];
  rateLimit?: {
    limit: number;
    remaining: number;
    resetAt: number;
    unlimited?: boolean;
  };
  serverNow?: number;
};

export function AiChatV2() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const reduced = useMotionPreference();
  const scroll = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [scrolledUp, setScrolledUp] = useState(false);
  function latest() {
    pinned.current = true;
    setScrolledUp(false);
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }
  const [retryText, retry] = useState("");
  const [threads, setThreads] = useState<AiThread[]>([]);
  const [id, setId] = useState("");
  const [items, setItems] = useState<AiMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AiThread | null>(null);
  const [notice, setNotice] = useState("");
  const [quota, setQuota] = useState<AiResponse["rateLimit"]>();
  const [clock, setClock] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  const [webSearch, setWebSearch] = useState(false);
  const [reveal, setReveal] = useState("");
  const [pendingAssistantId, setPendingAssistantId] = useState<string | null>(
    null,
  );
  const [progress, setProgress] = useState<AiProgress[]>([]);
  const [reviewItem, setReviewItem] = useState<AiMessage | null>(null);
  const showTransient = showPendingAiResponse(busy, pendingAssistantId, items);
  const remaining = quota?.remaining ?? null;
  const unlimited = quota?.unlimited === true;
  const locked = !unlimited && remaining === 0;
  const resetSeconds = Math.max(
    0,
    Math.ceil(((quota?.resetAt || 0) - (clock + offset)) / 1000),
  );
  const countdown = [
    Math.floor(resetSeconds / 3600),
    Math.floor((resetSeconds % 3600) / 60),
    resetSeconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  const applyQuota = (next: NonNullable<AiResponse["rateLimit"]>) =>
    setQuota((current) =>
      current &&
      current.unlimited === next.unlimited &&
      current.resetAt === next.resetAt &&
      current.remaining < next.remaining
        ? current
        : next,
    );
  const loadQuota = async (signal?: AbortSignal) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/ai", {
        headers: { Authorization: `Bearer ${token}` },
        signal,
        cache: "no-store",
      });
      const payload: AiResponse = await response.json();
      if (!signal?.aborted && response.ok && payload.rateLimit) {
        applyQuota(payload.rateLimit);
        if (payload.serverNow) setOffset(payload.serverNow - Date.now());
      }
    } catch {}
  };
  useEffect(() => {
    setQuota(undefined);
    if (!user) return;
    const controller = new AbortController();
    void loadQuota(controller.signal);
    const refresh = () => {
      if (document.visibilityState === "visible")
        void loadQuota(controller.signal);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user]);
  useEffect(() => {
    if (!locked || resetSeconds > 0) return;
    const controller = new AbortController();
    void loadQuota(controller.signal);
    const timer = setInterval(() => void loadQuota(controller.signal), 5000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [locked, resetSeconds, user]);
  useEffect(() => {
    if (!locked) return;
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [locked]);
  const area = useRef<HTMLTextAreaElement>(null);

  const aborter = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!user) return;
    return subscribeAiThreads(user.uid, (next) => {
      setThreads(next);
    });
  }, [user]);

  useEffect(() => {
    if (!user || !id) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return subscribeAiMessages(user.uid, id, (next) => {
      setItems(Array.isArray(next) ? next : []);
      setLoading(false);
    });
  }, [user, id]);

  useLayoutEffect(() => {
    const box = scroll.current;
    if (!box) return;
    const observer = new ResizeObserver(() => {
      if (pinned.current && box.querySelector(".studio-messages"))
        box.scrollTop = box.scrollHeight;
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (pinned.current && (items.length || busy) && scroll.current)
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [items, busy, loading, reveal, progress]);
  useEffect(() => () => aborter.current?.abort(), []);
  useEffect(() => {
    if (!historyOpen) return;
    const close = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setHistoryOpen(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [historyOpen]);
  useEffect(() => {
    if (!area.current) return;
    area.current.style.height = "0px";
    area.current.style.height = `${Math.min(180, Math.max(48, area.current.scrollHeight))}px`;
  }, [text]);

  const active = useMemo(
    () => threads.find((thread) => thread.id === id),
    [threads, id],
  );

  function flash(value: string) {
    setNotice(value);
    setTimeout(() => setNotice(""), 1800);
  }

  function newChat() {
    latest();
    aborter.current?.abort();
    retry("");
    setBusy(false);
    setReveal("");
    setPendingAssistantId(null);
    setProgress([]);
    setReviewItem(null);
    setId("");
    setItems([]);
    setText("");
    setHistoryOpen(false);
  }

  function choose(threadId: string) {
    if (busy || threadId === id) {
      setHistoryOpen(false);
      return;
    }
    setItems([]);
    retry("");
    setText("");
    latest();
    setId(threadId);
    setHistoryOpen(false);
  }

  async function remove() {
    if (!user || !deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteAiThread(user.uid, target.id);
    } catch {
      flash("Could not delete this chat.");
      return;
    }
    if (id === target.id) newChat();
    flash("Conversation deleted");
  }

  const openPostDraft = useCallback(
    (answer: string) => {
      if (
        !user?.emailVerified ||
        !profile ||
        profile.suspended ||
        profile.uid !== user.uid
      )
        return;
      try {
        const key = `vayrox-drafts:${user.uid}`,
          raw = JSON.parse(localStorage.getItem(key) || "[]");
        const drafts = Array.isArray(raw) ? raw : [];
        if (drafts.length >= 50) {
          flash("Your drafts list is full. Remove an old draft first.");
          return;
        }
        const draft = buildAiPostDraft(
          answer,
          crypto.randomUUID(),
          Date.now(),
          profile.accountVisibility === "private",
        );
        localStorage.setItem(key, JSON.stringify([draft, ...drafts]));
        router.push(`/compose/post?draft=${encodeURIComponent(draft.id)}`);
      } catch (e) {
        flash(e instanceof Error ? e.message : "Could not create post draft.");
      }
    },
    [user, profile, router],
  );
  const copy = useCallback(async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      flash("Copied");
    } catch {
      flash("Could not copy");
    }
  }, []);

  function stop() {
    aborter.current?.abort();
    setReveal("");
    flash("Stopped");
  }

  async function ask(value = text, resend = false) {
    if (!user || !value.trim() || busy || locked || aborter.current) return;
    if (!navigator.onLine) {
      flash("You’re offline. Reconnect to use VAYROX AI.");
      return;
    }

    latest();
    const prompt = value.trim();
    const firstExchange =
      !id || (resend && items.length === 1 && items[0]?.role === "user");
    const steps: AiProgress[] = [{ stage: "understanding" }];
    const noteProgress = (event: AiProgress) => {
      if (!steps.some((x) => x.stage === event.stage)) {
        steps.push(event);
        setProgress([...steps]);
      }
    };
    const lastDraft = isPublishFollowup(prompt)
      ? [...items]
          .reverse()
          .find(
            (item) =>
              item.role === "assistant" &&
              normalizeAiAction(item.action)?.kind === "post",
          )
      : undefined;
    const previousAnswer =
      isPublishFollowup(prompt) && !lastDraft ? items.at(-1) : undefined;
    const previousQuestion =
      isPublishFollowup(prompt) && !lastDraft ? items.at(-2) : undefined;
    const directAction =
      explicitAiAction(prompt) ||
      (lastDraft ? normalizeAiAction(lastDraft.action) : null) ||
      (previousAnswer?.role === "assistant" &&
      previousQuestion?.role === "user" &&
      isPostIntent(previousQuestion.text)
        ? draftActionFromAnswer(previousQuestion.text, previousAnswer.text)
        : null);
    retry("");
    const controller = new AbortController();
    aborter.current = controller;
    setBusy(true);
    setReveal("");
    setPendingAssistantId(null);
    setProgress([...steps]);
    let threadId = id,
      sent = resend;

    try {
      if (!threadId) {
        threadId = await createAiThread(user.uid, makeAiChatTitle(prompt));
        if (controller.signal.aborted) return;
        setId(threadId);
      }

      if (!resend) await sendAiMessage(user.uid, threadId, "user", prompt);
      sent = true;
      if (controller.signal.aborted) return;
      setText("");

      if (directAction) {
        const prepared = `Ready to review: ${aiActionName(directAction)}. Nothing will happen until you approve the exact action.`;
        await sendAiMessage(
          user.uid,
          threadId,
          "assistant",
          prepared,
          [],
          (id) => {
            if (aborter.current === controller) setPendingAssistantId(id);
          },
          directAction,
          steps,
        );
        if (firstExchange)
          await renameAiThreadFromFirstAnswer(
            user.uid,
            threadId,
            aiActionName(directAction),
          ).catch(() => {});
        return;
      }
      noteProgress({ stage: "connecting" });
      const token = await user.getIdToken();
      if (controller.signal.aborted) return;

      const response = await fetch("/api/ai", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt,
          context: "VAYROX AI chat",
          stream: true,
          ...(firstExchange ? { newThread: true } : {}),
          ...(webSearch ? { webSearch: true } : {}),
          memory: (resend ? items.slice(0, -1) : items)
            .slice(-16)
            .map((item) => `${item.role}: ${item.text}`)
            .join("\n"),
        }),
      });

      let payload: AiResponse = {},
        successful = response.ok,
        responseStatus = response.status;
      if (
        response.headers
          .get("content-type")
          ?.includes("application/x-ndjson") &&
        response.body
      ) {
        for await (const event of readAiNdjson(response.body)) {
          if (controller.signal.aborted) return;
          if (event?.type === "status") {
            const stage = parseProgress(event);
            if (stage) noteProgress(stage);
          } else if (event?.type === "quota") {
            if (event.rateLimit) applyQuota(event.rateLimit);
            if (event.serverNow) setOffset(event.serverNow - Date.now());
          } else if (event?.type === "result") {
            payload = event;
            break;
          } else if (event?.type === "error") {
            payload = event;
            successful = false;
            responseStatus = event.status || 502;
            break;
          }
        }
      } else payload = (await response.json()) as AiResponse;
      if (payload.rateLimit) applyQuota(payload.rateLimit);
      if (payload.serverNow) setOffset(payload.serverNow - Date.now());

      if (controller.signal.aborted) return;
      if (!successful || !payload.text?.trim()) {
        retry(prompt);
        if (payload.rateLimit?.unlimited || payload.rateLimit?.remaining !== 0)
          flash(
            responseStatus === 429
              ? "AI is busy. Try again later."
              : payload.error || "Could not generate a response.",
          );
        return;
      }
      const rawAnswer = payload.text.slice(0, 8000),
        sources = normalizeAiSources(payload.sources),
        action = draftActionFromAnswer(prompt, rawAnswer),
        title = normalizeAiTitle(payload.title);
      const answer =
        action?.kind === "post"
          ? action.text.length > 280
            ? action.text +
              "\n\nThis draft is over 280 characters. Review and shorten it before publishing."
            : action.text +
              "\n\nEdit this draft and choose whether to add an image before publishing."
          : rawAnswer;
      if (firstExchange && title)
        await renameAiThreadFromFirstAnswer(user.uid, threadId, title).catch(
          () => {},
        );
      if (!reduced) {
        let visible = "";
        for (const chunk of revealFrames(answer, 46)) {
          if (controller.signal.aborted) return;
          visible += chunk;
          setReveal(visible);
          await new Promise<void>((resolve) => setTimeout(resolve, 22));
        }
      }
      if (controller.signal.aborted) return;
      await sendAiMessage(
        user.uid,
        threadId,
        "assistant",
        answer,
        sources,
        (id) => {
          if (aborter.current === controller) setPendingAssistantId(id);
        },
        action || undefined,
        steps,
      );
    } catch {
      if (!controller.signal.aborted) {
        flash("Could not finish. Check your connection.");
        if (threadId && sent) retry(prompt);
        else setText(prompt);
      }
    } finally {
      if (aborter.current === controller) {
        aborter.current = null;
        setBusy(false);
        setReveal("");
        setPendingAssistantId(null);
        setProgress([]);
      }
    }
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void ask();
    }
  }

  return (
    <main className="studio">
      <aside className="hidden border-r bg-background lg:block">
        <History
          threads={threads}
          activeId={id}
          choose={choose}
          remove={setDeleteTarget}
          newChat={newChat}
        />
      </aside>

      <section className="studio-room">
        <header className="vn-floating-header sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/88 px-3 backdrop-blur-3xl">
          <Link
            href="/messages"
            aria-label="Back to Inbox"
            className="rounded-full p-2 hover:bg-secondary"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <button
            aria-label="Chat history"
            onClick={() => setHistoryOpen(true)}
            className="rounded-full p-2 hover:bg-secondary lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <span className="grid size-9 place-items-center rounded-xl border bg-background">
            <AiMark className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-black">
              {active?.title || "VAYROX AI"}
            </h1>
            {remaining !== null && (
              <p className="text-[10px] text-muted-foreground">
                {unlimited
                  ? "Unlimited · Owner"
                  : `${remaining}/${quota?.limit || AI_LIMIT} requests available`}
              </p>
            )}
          </div>
          <button
            aria-label="New chat"
            onClick={newChat}
            className="ml-auto flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold hover:bg-secondary"
          >
            <MessageSquarePlus className="size-4" />
            <span>New chat</span>
          </button>
        </header>

        <div
          className="studio-scroll"
          ref={scroll}
          onScroll={(e) => {
            if (!items.length && !busy) return;
            const el = e.currentTarget;
            pinned.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            setScrolledUp(!pinned.current);
          }}
        >
          {loading && !items.length ? (
            <ChatLoader />
          ) : items.length || busy ? (
            <div
              className="space-y-7 studio-messages"
              role="log"
              aria-label="Conversation"
              aria-busy={busy}
            >
              {items.map((item) => (
                <Message
                  key={item.id}
                  item={item}
                  copy={copy}
                  openPostDraft={openPostDraft}
                  reviewAction={setReviewItem}
                />
              ))}
              {showTransient && reveal && (
                <div className="studio-reply vx-bubble flex gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center">
                    <AiMark className="size-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <AiAnswerContent text={reveal} live />
                  </div>
                </div>
              )}
              {showTransient && !reveal && (
                <div className="flex gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center">
                    <AiMark className="size-6" />
                  </span>
                  <div className="min-w-0 pt-1">
                    <AiProgressPanel
                      steps={
                        progress.length
                          ? progress
                          : [{ stage: "understanding" }]
                      }
                      active
                    />
                    <button
                      onClick={stop}
                      className="ml-4 inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold"
                    >
                      <Square className="size-3" fill="currentColor" />
                      Stop
                    </button>
                  </div>
                </div>
              )}
              {retryText && !busy && !locked && (
                <button
                  className="studio-retry"
                  onClick={() => void ask(retryText, true)}
                >
                  Try again
                </button>
              )}
            </div>
          ) : (
            <div className="studio-start">
              <AiMark hero className="studio-iris" />
              <h2>
                {profile?.displayName
                  ? "Hi, " +
                    profile.displayName.trim().split(/\s+/)[0].slice(0, 22) +
                    "."
                  : "Welcome."}
                <br />
                <em>What’s on your mind?</em>
              </h2>
              <div className="studio-ideas">
                {ideas.map(([title, seed, Icon]) => (
                  <button
                    key={title}
                    onClick={() => {
                      if (Icon === Globe) setWebSearch(true);
                      setText(seed + " ");
                      area.current?.focus();
                    }}
                  >
                    <span>
                      <Icon size={19} />
                    </span>
                    <b>{title}</b>
                    <ArrowUpRight size={16} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void ask();
          }}
          className="studio-footer"
        >
          {scrolledUp && (
            <button
              className="studio-latest"
              type="button"
              onClick={latest}
              aria-label="Jump to latest message"
            >
              <ArrowDown size={16} /> Latest
            </button>
          )}
          <div className="mx-auto max-w-3xl">
            {locked ? (
              <div className="studio-quota" role="status">
                <Clock size={22} />
                <div>
                  <b>AI limit reached</b>
                  <small>
                    Your {quota?.limit || AI_LIMIT} requests reset in
                  </small>
                </div>
                <strong>{countdown}</strong>
              </div>
            ) : (
              <>
                <div className="studio-compose">
                  <textarea
                    aria-label="Message VAYROX AI"
                    dir="auto"
                    ref={area}
                    rows={1}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={keyDown}
                    disabled={busy}
                    maxLength={4000}
                    placeholder="Ask VAYROX AI…"
                    className="min-h-12 max-h-44 flex-1 resize-none overflow-y-auto bg-transparent px-4 py-3 outline-none disabled:opacity-50"
                  />
                  {busy ? (
                    <button
                      aria-label="Stop response"
                      type="button"
                      onClick={stop}
                      className="grid size-11 place-items-center rounded-full bg-foreground text-background"
                    >
                      <Square className="size-4" fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      aria-label="Send message"
                      disabled={!text.trim()}
                      className="grid size-11 place-items-center rounded-full bg-foreground text-background disabled:opacity-30"
                    >
                      <ArrowUp className="size-5" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-pressed={webSearch}
                    onClick={() => setWebSearch((v) => !v)}
                    disabled={busy}
                    className={`studio-scout${webSearch ? " is-on" : ""}`}
                  >
                    <Globe size={15} /> Scout search
                  </button>
                </div>
              </>
            )}
            <p className="studio-credit">
              Auronix Intelligence processes this chat. Check important details.
            </p>
          </div>
        </form>
      </section>

      <AnimatePresence>
        {historyOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm lg:hidden"
            onMouseDown={() => setHistoryOpen(false)}
          >
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              onMouseDown={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Chat history"
              className="h-full w-[86%] max-w-sm bg-background"
            >
              <button
                autoFocus
                aria-label="Close chat history"
                onClick={() => setHistoryOpen(false)}
                className="absolute right-4 top-4 z-10 rounded-full p-2 hover:bg-secondary"
              >
                <X className="size-5" />
              </button>
              <History
                threads={threads}
                activeId={id}
                choose={choose}
                remove={setDeleteTarget}
                newChat={newChat}
              />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {reviewItem && normalizeAiAction(reviewItem.action)?.kind !== "post" && (
        <AiActionReview
          item={reviewItem}
          threadId={id}
          onClose={() => setReviewItem(null)}
        />
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete conversation?"
        description={
          deleteTarget
            ? `“${deleteTarget.title}” will be permanently removed from your AI history.`
            : ""
        }
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={remove}
      />

      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed bottom-24 left-1/2 z-[120] -translate-x-1/2 vx-compact-toast bg-foreground text-sm font-bold text-background shadow-2xl"
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

const Message = memo(function Message({
  item,
  copy,
  openPostDraft,
  reviewAction,
}: {
  item: AiMessage;
  copy: (value: string) => void;
  openPostDraft: (value: string) => void;
  reviewAction: (item: AiMessage) => void;
}) {
  if (item.role === "user") {
    return (
      <div className="vx-bubble flex justify-end">
        <div className="group relative max-w-[82%] rounded-[24px] bg-secondary px-5 py-3.5 leading-7">
          <p dir="auto" className="whitespace-pre-wrap break-words">
            {item.text}
          </p>
          <button
            onClick={() => copy(item.text)}
            className="absolute -bottom-7 right-1 flex items-center gap-1 text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100"
          >
            <Copy className="size-3" />
            Copy
          </button>
        </div>
      </div>
    );
  }
  const action = normalizeAiAction(item.action),
    completed = item.actionState;
  return (
    <div className="studio-reply vx-bubble group flex gap-3">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center">
        <AiMark className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        {normalizeAiProgress(item.progress).length > 0 && (
          <div className="mb-3">
            <AiProgressPanel
              steps={normalizeAiProgress(item.progress)}
              active={false}
            />
          </div>
        )}
        <AiAnswerContent text={item.text} sources={item.sources} />
        {action && (
          <div className="studio-action-card">
            <Feather size={20} />
            <div>
              <b>{aiActionName(action)}</b>
              <small>
                {completed?.result ||
                  (completed?.status === "executing"
                    ? "Executing…"
                    : "Requires your approval")}
              </small>
            </div>
            {!completed && (
              <button
                onClick={() =>
                  action.kind === "post"
                    ? openPostDraft(action.text)
                    : reviewAction(item)
                }
              >
                {action.kind === "post" ? "Edit draft" : "Review"}
              </button>
            )}
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            onClick={() => copy(item.text)}
            className="flex items-center gap-1 rounded-full px-3 py-2 text-xs text-muted-foreground hover:bg-secondary"
          >
            <Copy className="size-3" /> Copy
          </button>
          {!action && (
            <button
              onClick={() => openPostDraft(item.text)}
              className="flex items-center gap-1.5 rounded-full border border-violet-500/20 bg-violet-500/[0.07] px-3 py-2 text-xs font-bold text-violet-600 dark:text-violet-300"
            >
              <Feather className="size-3.5" /> Use as post draft
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

function History({
  threads,
  activeId,
  choose,
  remove,
  newChat,
}: {
  threads: AiThread[];
  activeId: string;
  choose: (id: string) => void;
  remove: (thread: AiThread) => void;
  newChat: () => void;
}) {
  const [search, filter] = useState("");
  const found = threads.filter((t) =>
    t.title?.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <div className="studio-history flex h-full flex-col p-3">
      <div className="mb-3 flex items-center gap-2 px-2 py-2">
        <AiMark className="size-7" />
        <b>VAYROX AI</b>
      </div>
      <button
        onClick={newChat}
        className="flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold hover:bg-secondary"
      >
        <MessageSquarePlus className="size-4" />
        New chat
      </button>
      <label>
        <Search size={16} />
        <input
          type="search"
          value={search}
          placeholder="Search chats"
          aria-label="Search chats"
          onChange={(e) => filter(e.target.value)}
        />
      </label>
      <div className="mt-4 flex-1 overflow-y-auto">
        <p className="px-2 pb-2 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
          Chats
        </p>
        {found.length ? (
          found.map((thread) => (
            <div
              key={thread.id}
              className={`group flex items-center rounded-xl ${activeId === thread.id ? "bg-secondary" : ""}`}
            >
              <button
                onClick={() => choose(thread.id)}
                className="min-w-0 flex-1 truncate px-3 py-2.5 text-left text-sm"
              >
                {thread.title || "New chat"}
              </button>
              <button
                aria-label={"Delete " + thread.title}
                onClick={() => remove(thread)}
                className="mr-1 rounded-full p-2 text-muted-foreground opacity-0 hover:bg-background hover:text-red-500 group-hover:opacity-100"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))
        ) : (
          <p className="px-3 py-6 text-sm text-muted-foreground">
            {search
              ? "No chats found."
              : "Your conversations will appear here."}
          </p>
        )}
      </div>
    </div>
  );
}

function ChatLoader() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="flex gap-3">
        <div className="size-8 rounded-full bg-secondary" />
        <div className="h-4 w-3/4 rounded bg-secondary" />
      </div>
      <div className="ml-auto h-12 w-1/2 rounded-3xl bg-secondary" />
      <div className="flex gap-3">
        <div className="size-8 rounded-full bg-secondary" />
        <div className="flex-1 space-y-3">
          <div className="h-4 w-11/12 rounded bg-secondary" />
          <div className="h-4 w-8/12 rounded bg-secondary" />
        </div>
      </div>
    </div>
  );
}
