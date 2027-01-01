"use client";
import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  Flag,
  Archive,
  ArrowDown,
  ArrowUpRight,
  Pin,
  ArrowLeft,
  CheckCheck,
  Copy,
  ImagePlus,
  Inbox,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "./auth-provider";
import { AiMark } from "./ai-mark";
import {
  subscribeConversations,
  subscribeMessages,
  subscribeUsers,
  type Conversation,
  type UserProfile,
} from "@/lib/firebase/realtime";
import {
  ensureSafeConversation,
  subscribeSafetyIds,
} from "@/lib/firebase/safety";
import {
  deleteChatMessage,
  editChatMessage,
  markConversationRead,
  messageSeenBy,
  sendChatMessage,
  setConversationPreference,
  setConversationTyping,
  subscribeConversationPreferences,
  subscribeConversationRead,
  subscribeConversationTyping,
  subscribeMessageReactions,
  subscribeReadStates,
  toggleMessageReaction,
  type ConversationPreference,
  type MessageReactionMap,
  type RichChatMessage,
} from "@/lib/firebase/chat";

type RichConversation = Conversation & { lastSenderId?: string };
const clock = (n?: number) =>
  n
    ? new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
      }).format(n)
    : "";
const dateLabel = (n: number) => {
  const d = new Date(n),
    t = new Date(),
    y = new Date();
  y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(d);
};
export function MessagesPage() {
  const router = useRouter(),
    params = useSearchParams(),
    { user, profile } = useAuth(),
    [conversations, setConversations] = useState<RichConversation[]>([]),
    [users, setUsers] = useState<UserProfile[]>([]),
    [blocked, setBlocked] = useState(new Set<string>()),
    [reads, setReads] = useState<Record<string, number>>({}),
    [prefs, setPrefs] = useState<Record<string, ConversationPreference>>({}),
    [active, setActive] = useState(""),
    [messages, setMessages] = useState<RichChatMessage[]>([]),
    [reactions, setReactions] = useState<MessageReactionMap>({}),
    [recipientRead, setRecipientRead] = useState(0),
    [typing, setTyping] = useState(false),
    [listLoading, setListLoading] = useState(true),
    [chatLoading, setChatLoading] = useState(false),
    [sending, setSending] = useState(false),
    [text, setText] = useState(""),
    [query, setQuery] = useState(""),
    [messageQuery, setMessageQuery] = useState(""),
    [listMode, setListMode] = useState<"all" | "unread" | "archived">("all"),
    [replyTo, setReplyTo] = useState<RichChatMessage | null>(null),
    [editing, setEditing] = useState<RichChatMessage | null>(null),
    [media, setMedia] = useState(""),
    [uploading, setUploading] = useState(false),
    [notice, setNotice] = useState(""),
    [atBottom, setAtBottom] = useState(true),
    [menu, setMenu] = useState(false),
    end = useRef<HTMLDivElement>(null),
    pane = useRef<HTMLDivElement>(null),
    textarea = useRef<HTMLTextAreaElement>(null),
    file = useRef<HTMLInputElement>(null),
    typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    typingActive = useRef(false),
    autoStarted = useRef(false);
  useEffect(() => {
    if (!user) return;
    let aLoaded = false,
      bLoaded = false;
    const done = () => {
      if (aLoaded && bLoaded) setListLoading(false);
    };
    const a = subscribeConversations(user.uid, (x) => {
        setConversations(x as RichConversation[]);
        aLoaded = true;
        done();
      }),
      b = subscribeUsers((x) => {
        setUsers(x.filter((p) => !p.suspended && p.uid !== user.uid));
        bLoaded = true;
        done();
      }),
      c = subscribeSafetyIds(user.uid, "blocks", setBlocked),
      d = subscribeReadStates(user.uid, setReads),
      e = subscribeConversationPreferences(user.uid, setPrefs);
    return () => {
      a();
      b();
      c();
      d();
      e();
    };
  }, [user]);
  useEffect(() => {
    if (!active || !user) {
      setMessages([]);
      setTyping(false);
      setReactions({});
      return;
    }
    setChatLoading(true);
    const a = subscribeMessages(active, (x) => {
        setMessages(x as RichChatMessage[]);
        setChatLoading(false);
        void markConversationRead(user.uid, active);
      }),
      b = subscribeConversationTyping(active, user.uid, setTyping),
      c = subscribeMessageReactions(active, setReactions);
    const read = () => void markConversationRead(user.uid, active);
    window.addEventListener("focus", read);
    return () => {
      a();
      b();
      c();
      window.removeEventListener("focus", read);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (typingActive.current) {
        typingActive.current = false;
        void setConversationTyping(active, user.uid, false);
      }
    };
  }, [active, user]);
  const activeConversation = conversations.find((c) => c.id === active),
    other = useMemo(() => {
      if (!activeConversation || !user) return null;
      const id = Object.keys(activeConversation.members || {}).find(
        (x) => x !== user.uid,
      );
      return id ? users.find((x) => x.uid === id) || null : null;
    }, [activeConversation, user, users]);
  useEffect(() => {
    if (!active || !other) return;
    setRecipientRead(0);
    return subscribeConversationRead(other.uid, active, setRecipientRead);
  }, [active, other]);
  useEffect(() => {
    if (!profile || !user || autoStarted.current || listLoading) return;
    const target = params.get("to")?.toLowerCase();
    if (!target) return;
    const p = users.find((x) => x.username.toLowerCase() === target);
    if (!p) return;
    autoStarted.current = true;
    void start(p);
  }, [params, users, profile, user, listLoading]);
  useEffect(() => {
    if (!textarea.current) return;
    textarea.current.style.height = "0px";
    textarea.current.style.height = `${Math.min(130, Math.max(44, textarea.current.scrollHeight))}px`;
  }, [text]);
  useEffect(() => {
    if (atBottom || sending)
      end.current?.scrollIntoView({
        behavior: chatLoading ? "auto" : "smooth",
      });
  }, [messages, sending, typing, atBottom, chatLoading]);
  const peopleSearch = users
      .filter(
        (p) =>
          !blocked.has(p.uid) &&
          `${p.displayName} ${p.username}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      )
      .slice(0, 10),
    lastOwn = [...messages].reverse().find((m) => m.senderId === user?.uid),
    shownMessages = messageQuery
      ? messages.filter((m) =>
          m.text.toLowerCase().includes(messageQuery.toLowerCase()),
        )
      : messages,
    shownConversations = conversations.filter((c) => {
      const archived = !!prefs[c.id]?.archived,
        unread =
          !!user &&
          c.lastSenderId !== user.uid &&
          Number(c.lastMessageAt || 0) > Number(reads[c.id] || 0);
      return listMode === "archived"
        ? archived
        : listMode === "unread"
          ? !archived && unread
          : !archived;
    });
  const reportDialog = useRef<HTMLDialogElement>(null),
    [caseMessage, selectMessage] = useState<{
      chat: string;
      mid: string;
    } | null>(null),
    [why, explain] = useState(""),
    [reporting, setReporting] = useState(false),
    [issue, setIssue] = useState("");
  async function submitReport(e: FormEvent) {
    e.preventDefault();
    if (!user || !caseMessage || reporting) return;
    setReporting(true);
    try {
      const token = await user.getIdToken();
      const r = await fetch("/api/moderation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          op: "reportMessage",
          ...caseMessage,
          reason: why,
        }),
      });
      if (!r.ok) {
        const data = await r.json();
        setIssue(data.error || "Could not submit. Please retry.");
        return;
      }
      reportDialog.current?.close();
      flash("Message reported for review.");
    } catch {
      setIssue("Could not send your report. Please retry.");
    } finally {
      setReporting(false);
    }
  }
  function flash(v: string) {
    setNotice(v);
    setTimeout(() => setNotice(""), 2200);
  }
  async function start(p: UserProfile) {
    if (!profile || !user) return;
    setChatLoading(true);
    try {
      const id = await ensureSafeConversation(profile, p);
      setActive(id);
      setQuery("");
      setAtBottom(true);
      await markConversationRead(user.uid, id);
    } catch (e) {
      flash(e instanceof Error ? e.message : "Could not start chat");
      setChatLoading(false);
    }
  }
  function changeText(v: string) {
    setText(v);
    if (!active || !user) return;
    if (!typingActive.current) {
      typingActive.current = true;
      void setConversationTyping(active, user.uid, true);
    }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      typingActive.current = false;
      void setConversationTyping(active, user.uid, false);
    }, 1200);
  }
  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!user || !active || sending) return;
    if (editing) {
      if (!text.trim()) return;
      setSending(true);
      try {
        await editChatMessage(active, editing.id, user.uid, text);
        setEditing(null);
        setText("");
        flash("Message edited");
      } catch (e) {
        flash(e instanceof Error ? e.message : "Could not edit");
      } finally {
        setSending(false);
      }
      return;
    }
    if (!text.trim() && !media) return;
    if (!navigator.onLine) {
      flash("You’re offline. Reconnect before sending.");
      return;
    }
    if (other && blocked.has(other.uid)) {
      flash("Unblock this account before messaging them.");
      return;
    }
    const value = text.trim(),
      image = media;
    setText("");
    setMedia("");
    setSending(true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingActive.current = false;
    void setConversationTyping(active, user.uid, false);
    try {
      await sendChatMessage(active, user.uid, value, {
        mediaUrl: image || undefined,
        replyTo: replyTo?.id,
      });
      setReplyTo(null);
      await markConversationRead(user.uid, active);
    } catch (e) {
      setText(value);
      setMedia(image);
      flash(e instanceof Error ? e.message : "Could not send message");
    } finally {
      setSending(false);
    }
  }
  function keyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  }
  function onScroll() {
    const el = pane.current;
    if (el) setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 120);
  }
  async function copy(v: string) {
    if (!v) return;
    try {
      await navigator.clipboard.writeText(v);
      flash("Copied");
    } catch {}
  }
  async function pref(key: "muted" | "archived") {
    if (!user || !active) return;
    const next = !prefs[active]?.[key];
    await setConversationPreference(user.uid, active, key, next);
    flash(
      next
        ? `${key === "muted" ? "Muted" : "Archived"} conversation`
        : `${key === "muted" ? "Unmuted" : "Restored"} conversation`,
    );
    if (key === "archived" && next) setActive("");
    setMenu(false);
  }
  function beginEdit(m: RichChatMessage) {
    setEditing(m);
    setReplyTo(null);
    setMedia("");
    setText(m.text);
    textarea.current?.focus();
  }
  function beginReply(m: RichChatMessage) {
    setReplyTo(m);
    setEditing(null);
    setText("");
    textarea.current?.focus();
  }
  const blockedActive = !!other && blocked.has(other.uid);
  return (
    <main data-vn-chat-active={active?"true":"false"} className="mx-auto grid min-h-[100dvh] max-w-6xl md:grid-cols-[360px_1fr]">
      <aside
        className={`${active ? "hidden md:block" : "block"} border-x bg-background/70`}
      >
        <header className="vn-floating-header sticky top-0 z-30 border-b bg-background/90 p-4 backdrop-blur-3xl">
          <div className="flex items-center gap-3">
            <Link href="/home" aria-label="Back to Home" className="rounded-full p-2 hover:bg-secondary">
              <ArrowLeft className="size-5" />
            </Link>
            <div>
              <h1 className="text-xl font-black">Inbox</h1>
              <p className="text-[11px] text-muted-foreground">
                Private conversations
              </p>
            </div>
            <Link
              href="/groups"
              className="ml-auto rounded-full p-2 hover:bg-secondary"
              aria-label="Group chats"
            >
              <Users className="size-5" />
            </Link>
            <Link
              href="/settings/safety"
              className="rounded-full p-2 hover:bg-secondary"
              aria-label="Safety Center"
            >
              <ShieldCheck className="size-5" />
            </Link>
          </div>
          <label className="mt-3 flex items-center gap-2 rounded-full bg-secondary px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search inbox or people"
              className="h-10 w-full bg-transparent text-sm outline-none"
            />
          </label>
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-secondary p-1">
            {(["all", "unread", "archived"] as const).map((x) => (
              <button
                key={x}
                onClick={() => setListMode(x)}
                className={`rounded-full px-2 py-2 text-xs font-bold capitalize ${listMode === x ? "bg-background shadow-sm" : ""}`}
              >
                {x}
              </button>
            ))}
          </div>
        </header>
        {listMode === "all" && (!query || "vayrox ai auronix intelligence assistant".includes(query.trim().toLowerCase())) && (
          <Link href="/messages/ai" aria-label="Open VAYROX AI conversation" className="group mx-3 mt-2 mb-1 flex items-center gap-3 rounded-2xl border border-violet-500/20 bg-violet-500/[0.06] p-3 hover:bg-violet-500/[0.12] focus-visible:outline-2 focus-visible:outline-violet-500">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-violet-500/20 bg-background shadow-sm"><AiMark className="size-10" /></span>
            <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5"><b className="text-sm">VAYROX AI</b><Pin className="size-3 text-muted-foreground" /></span><span className="block truncate text-xs text-muted-foreground">Powered by Auronix Intelligence</span></span>
            <ArrowUpRight className="size-4 shrink-0 text-violet-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        )}
        {listLoading ? (
          <ConversationLoader />
        ) : (
          <>
            {query && (
              <section className="border-b">
                <p className="px-4 pt-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Start a chat
                </p>
                {peopleSearch.map((p) => (
                  <button
                    key={p.uid}
                    onClick={() => start(p)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-secondary"
                  >
                    <Avatar p={p} />
                    <span className="min-w-0">
                      <b className="block truncate text-sm">{p.displayName}</b>
                      <small className="text-muted-foreground">
                        @{p.username}
                      </small>
                    </span>
                    <MessageSquarePlus className="ml-auto size-4" />
                  </button>
                ))}
              </section>
            )}
            <section>
              {shownConversations.length ? (
                shownConversations.map((c) => {
                  const otherId = user
                      ? Object.keys(c.members || {}).find((x) => x !== user.uid)
                      : undefined,
                    p = otherId
                      ? users.find((x) => x.uid === otherId)
                      : undefined,
                    unread =
                      !!user &&
                      c.lastSenderId !== user.uid &&
                      Number(c.lastMessageAt || 0) > Number(reads[c.id] || 0);
                  return (
                    <button
                      key={c.id}
                      onClick={() => {
                        setActive(c.id);
                        setMessageQuery("");
                        if (user) void markConversationRead(user.uid, c.id);
                      }}
                      className={`flex w-full items-center gap-3 border-b px-4 py-4 text-left hover:bg-secondary ${active === c.id ? "bg-secondary/70" : ""}`}
                    >
                      <div className="relative">
                        <Avatar p={p} />
                        {unread && (
                          <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-background bg-foreground" />
                        )}
                      </div>
                      <span className="min-w-0 flex-1">
                        <span className="flex">
                          <b className="truncate text-sm">
                            {p?.displayName ||
                              c.memberProfiles?.[otherId || ""]?.displayName ||
                              "Conversation"}
                          </b>
                          <small className="ml-auto text-[10px] text-muted-foreground">
                            {clock(c.lastMessageAt)}
                          </small>
                        </span>
                        <span
                          className={`block truncate text-sm ${unread ? "font-bold" : "text-muted-foreground"}`}
                        >
                          {c.lastMessage || "Start the conversation"}
                        </span>
                      </span>
                      {prefs[c.id]?.muted && (
                        <VolumeX className="size-3.5 text-muted-foreground" />
                      )}
                    </button>
                  );
                })
              ) : (
                <Empty
                  text={
                    listMode === "unread"
                      ? "No unread messages."
                      : listMode === "archived"
                        ? "No archived conversations."
                        : "No other conversations yet."
                  }
                />
              )}
            </section>
          </>
        )}
      </aside>
      <motion.div initial={{opacity:0,scale:.85}} animate={{opacity:1,scale:1}} transition={{duration:.22}} className="vy-ai-launch">
        <Link href="/messages/ai" aria-label="Open VAYROX AI chat" className="grid size-full place-items-center rounded-full"><AiMark className="size-12"/></Link>
      </motion.div>
      <section
        className={`${active ? "flex" : "hidden md:flex"} min-h-[100dvh] min-w-0 flex-col border-r`}
      >
        {!active ? (
          <div className="m-auto max-w-sm px-6 text-center">
            <span className="mx-auto grid size-16 place-items-center rounded-[24px] bg-foreground text-background">
              <Inbox className="size-7" />
            </span>
            <h2 className="mt-5 text-3xl font-black">Your conversations</h2>
            <p className="mt-3 text-muted-foreground">
              Choose VAYROX AI or a private conversation, search for someone new, or open your group chats.
            </p>
            <Link
              href="/groups"
              className="mt-6 inline-flex rounded-full border px-5 py-3 font-bold"
            >
              Open groups
            </Link>
          </div>
        ) : (
          <>
            <header className="vn-floating-header sticky top-0 z-30 border-b bg-background/90 backdrop-blur-3xl">
              <div className="relative flex h-16 items-center gap-3 px-4">
                <button
                  onClick={() => setActive("")}
                  className="rounded-full p-2 hover:bg-secondary md:hidden"
                >
                  <ArrowLeft className="size-5" />
                </button>
                <Avatar p={other} />
                <Link
                  href={other ? `/vx/${other.username}` : "#"}
                  className="min-w-0"
                >
                  <b className="block truncate text-sm">
                    {other?.displayName || "Conversation"}
                  </b>
                  <small
                    className={typing ? "font-bold" : "text-muted-foreground"}
                  >
                    {typing
                      ? "typing…"
                      : other
                        ? `@${other.username}`
                        : "Private chat"}
                  </small>
                </Link>
                <Link
                  href="/settings/safety"
                  className="ml-auto rounded-full p-2 hover:bg-secondary"
                >
                  <ShieldCheck className="size-5" />
                </Link>
                <button
                  onClick={() => setMenu((v) => !v)}
                  className="rounded-full p-2 hover:bg-secondary"
                >
                  <MoreHorizontal className="size-5" />
                </button>
                <AnimatePresence>
                  {menu && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.96, y: -5 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="absolute right-4 top-14 z-40 w-52 rounded-2xl border bg-background p-1 shadow-2xl"
                    >
                      <MenuAction
                        icon={prefs[active]?.muted ? Volume2 : VolumeX}
                        label={prefs[active]?.muted ? "Unmute" : "Mute"}
                        onClick={() => pref("muted")}
                      />
                      <MenuAction
                        icon={Archive}
                        label="Archive"
                        onClick={() => pref("archived")}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <label className="mx-4 mb-3 flex items-center gap-2 rounded-full bg-secondary px-4">
                <Search className="size-3.5 text-muted-foreground" />
                <input
                  value={messageQuery}
                  onChange={(e) => setMessageQuery(e.target.value)}
                  placeholder="Search this conversation"
                  className="h-9 w-full bg-transparent text-xs outline-none"
                />
                {messageQuery && (
                  <button onClick={() => setMessageQuery("")}>
                    <X className="size-3.5" />
                  </button>
                )}
              </label>
            </header>
            {blockedActive && (
              <div className="border-b bg-secondary/70 px-4 py-3 text-center text-sm font-semibold">
                You blocked this account. Unblock them in Safety Center to send
                new messages.
              </div>
            )}
            <div
              ref={pane}
              onScroll={onScroll}
              className="relative flex-1 overflow-y-auto px-3 py-5 sm:px-5"
            >
              {chatLoading ? (
                <ChatLoader />
              ) : (
                <div className="space-y-1">
                  {shownMessages.map((m, i) => {
                    const prev = shownMessages[i - 1],
                      showDay =
                        !prev ||
                        new Date(prev.createdAt).toDateString() !==
                          new Date(m.createdAt).toDateString(),
                      mine = m.senderId === user?.uid,
                      reply = messages.find((x) => x.id === m.replyTo),
                      seen =
                        mine &&
                        m.id === lastOwn?.id &&
                        messageSeenBy(recipientRead, m),
                      rx = reactions[m.id] || {};
                    return (
                      <div key={m.id}>
                        {showDay && <Day label={dateLabel(m.createdAt)} />}
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`group flex ${mine ? "justify-end" : "justify-start"}`}
                        >
                          <div className="max-w-[82%]">
                            <div
                              className={`rounded-[23px] px-4 py-2.5 text-sm leading-6 ${mine ? "rounded-br-[7px] bg-foreground text-background" : "rounded-bl-[7px] bg-secondary"}`}
                            >
                              {reply && (
                                <div
                                  className={`mb-2 rounded-xl border-l-2 px-2 py-1 text-[11px] ${mine ? "bg-background/10" : "bg-background/60"}`}
                                >
                                  {reply.text.slice(0, 120) || "Image message"}
                                </div>
                              )}
                              {m.mediaUrl && (
                                <img
                                  src={m.mediaUrl}
                                  alt="Message attachment"
                                  className="mb-2 max-h-80 w-full rounded-2xl object-cover"
                                />
                              )}
                              {m.text && (
                                <p className="whitespace-pre-wrap break-words">
                                  {m.text}
                                </p>
                              )}
                              <div
                                className={`mt-1 flex justify-end gap-1 text-[9px] ${mine ? "text-background/60" : "text-muted-foreground"}`}
                              >
                                <span>{clock(m.createdAt)}</span>
                                {m.editedAt && <span>· edited</span>}
                                {seen && <CheckCheck className="size-3" />}
                              </div>
                            </div>
                            <div
                              className={`mt-1 flex items-center gap-1 ${mine ? "justify-end" : ""}`}
                            >
                              {!mine && (
                                <button
                                  aria-label="Report message"
                                  onClick={() => {
                                    selectMessage({ chat: active, mid: m.id });
                                    explain("");
                                    setIssue("");
                                    reportDialog.current?.showModal();
                                  }}
                                  className="rounded-full p-2 text-muted-foreground hover:bg-secondary"
                                >
                                  <Flag size={15} />
                                </button>
                              )}
                              <button
                                aria-label="Reply"
                                onClick={() => beginReply(m)}
                                className="rounded-full p-1.5 text-muted-foreground opacity-0 hover:bg-secondary group-hover:opacity-100 focus:opacity-100"
                              >
                                <Reply className="size-3.5" />
                              </button>
                              {(["like", "heart", "laugh"] as const).map(
                                (r, idx) => (
                                  <button
                                    key={r}
                                    onClick={() =>
                                      user &&
                                      toggleMessageReaction(
                                        active,
                                        m.id,
                                        user.uid,
                                        r,
                                      )
                                    }
                                    className="rounded-full px-1.5 py-1 text-xs hover:bg-secondary"
                                  >
                                    {idx === 0 ? "👍" : idx === 1 ? "❤️" : "😂"}
                                  </button>
                                ),
                              )}
                              {mine && (
                                <>
                                  <button
                                    onClick={() => beginEdit(m)}
                                    className="rounded-full p-1.5 text-muted-foreground opacity-0 hover:bg-secondary group-hover:opacity-100 focus:opacity-100"
                                  >
                                    <Pencil className="size-3.5" />
                                  </button>
                                  <button
                                    onClick={() =>
                                      user &&
                                      confirm("Delete this message?") &&
                                      deleteChatMessage(active, m.id, user.uid)
                                    }
                                    className="rounded-full p-1.5 text-red-500 opacity-0 hover:bg-red-500/10 group-hover:opacity-100 focus:opacity-100"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                </>
                              )}
                              <button
                                onClick={() => copy(m.text)}
                                className="rounded-full p-1.5 text-muted-foreground opacity-0 hover:bg-secondary group-hover:opacity-100 focus:opacity-100"
                              >
                                <Copy className="size-3.5" />
                              </button>
                            </div>
                            {Object.entries(rx).some(
                              ([, v]) => Object.keys(v || {}).length > 0,
                            ) && (
                              <div
                                className={`flex gap-1 ${mine ? "justify-end" : ""}`}
                              >
                                {Object.entries(rx).map(([k, v]) =>
                                  Object.keys(v || {}).length ? (
                                    <span
                                      key={k}
                                      className="rounded-full border bg-background px-2 py-0.5 text-[10px]"
                                    >
                                      {k === "heart"
                                        ? "❤️"
                                        : k === "like"
                                          ? "👍"
                                          : "😂"}{" "}
                                      {Object.keys(v).length}
                                    </span>
                                  ) : null,
                                )}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      </div>
                    );
                  })}
                  {typing && (
                    <div className="flex">
                      <div className="rounded-3xl bg-secondary px-4 py-3">
                        <span className="vayxo-loader">
                          <i />
                          <i />
                          <i />
                        </span>
                      </div>
                    </div>
                  )}
                  <div ref={end} />
                </div>
              )}
              {!atBottom && (
                <button
                  onClick={() => {
                    setAtBottom(true);
                    end.current?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="sticky bottom-3 left-1/2 grid size-10 -translate-x-1/2 place-items-center rounded-full border bg-background shadow-xl"
                >
                  <ArrowDown className="size-4" />
                </button>
              )}
            </div>
            {replyTo && (
              <ContextBar
                icon={Reply}
                text={`Replying to: ${replyTo.text || "image"}`}
                close={() => setReplyTo(null)}
              />
            )}{" "}
            {editing && (
              <ContextBar
                icon={Pencil}
                text="Editing your message"
                close={() => {
                  setEditing(null);
                  setText("");
                }}
              />
            )}
            {media && (
              <div className="flex items-center gap-3 border-t bg-secondary/30 px-4 py-2">
                <img
                  src={media}
                  alt="Upload preview"
                  className="size-14 rounded-xl object-cover"
                />
                <span className="text-xs font-bold">Image attached</span>
                <button
                  onClick={() => setMedia("")}
                  className="ml-auto rounded-full p-2"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}
            <form
              onSubmit={submit}
              className="sticky bottom-0 border-t bg-background/92 p-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-3xl"
            >
              <div className="flex items-end gap-1 rounded-[26px] border bg-background p-2 shadow-lg">
                <textarea
                  ref={textarea}
                  value={text}
                  onChange={(e) => changeText(e.target.value)}
                  onKeyDown={keyDown}
                  maxLength={2000}
                  rows={1}
                  disabled={blockedActive}
                  placeholder={
                    blockedActive
                      ? "Messaging disabled"
                      : editing
                        ? "Edit message"
                        : "Message"
                  }
                  className="min-h-10 max-h-32 flex-1 resize-none bg-transparent px-2 py-2.5 outline-none disabled:opacity-50"
                />
                <button
                  disabled={
                    sending ||
                    uploading ||
                    blockedActive ||
                    (!text.trim() && !media)
                  }
                  className="grid size-10 place-items-center rounded-full bg-foreground text-background disabled:opacity-30"
                >
                  <Send className="size-4" />
                </button>
              </div>
              <Link
                href="/legal/privacy"
                className="block w-full text-center text-[11px] text-muted-foreground py-1"
              >
                Admins may review messages for safety. Privacy details
              </Link>
            </form>
          </>
        )}
      </section>
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-foreground px-5 py-3 text-sm font-bold text-background"
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
      <dialog
        className="vx-report"
        ref={reportDialog}
        aria-label="Report message"
        onCancel={(e) => {
          if (reporting) e.preventDefault();
        }}
      >
        <form onSubmit={submitReport}>
          <Flag size={23} />
          <h2>Report message</h2>
          <p>
            An administrator can review this message and the surrounding
            conversation. Your report is private.
          </p>
          <label>
            What happened?
            <textarea
              required
              minLength={5}
              maxLength={300}
              value={why}
              onChange={(e) => explain(e.target.value)}
            />
          </label>
          {issue && <p role="alert">{issue}</p>}
          <div>
            <button
              type="button"
              disabled={reporting}
              onClick={() => reportDialog.current?.close()}
            >
              Cancel
            </button>
            <button disabled={reporting || why.trim().length < 5}>
              {reporting ? "Sending…" : "Submit report"}
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
function Avatar({ p }: { p?: UserProfile | null }) {
  return (
    <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-xs font-black">
      {p?.avatarUrl ? (
        <img src={p.avatarUrl} alt="" className="size-full object-cover" />
      ) : (
        (p?.displayName || "?").slice(0, 2).toUpperCase()
      )}
    </span>
  );
}
function Day({ label }: { label: string }) {
  return (
    <div className="my-5 flex items-center gap-3">
      <span className="h-px flex-1 bg-border" />
      <span className="rounded-full bg-secondary px-3 py-1 text-[10px] font-bold text-muted-foreground">
        {label}
      </span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
function ContextBar({
  icon: Icon,
  text,
  close,
}: {
  icon: LucideIcon;
  text: string;
  close: () => void;
}) {
  return (
    <div className="flex items-center gap-3 border-t bg-secondary/30 px-4 py-2 text-xs">
      <Icon className="size-3.5" />
      <span className="min-w-0 flex-1 truncate">{text}</span>
      <button onClick={close}>
        <X className="size-4" />
      </button>
    </div>
  );
}
function MenuAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-secondary"
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <div className="px-8 py-20 text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}
function ConversationLoader() {
  return (
    <div>
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="flex animate-pulse gap-3 border-b px-4 py-4">
          <div className="size-11 rounded-full bg-secondary" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/2 rounded bg-secondary" />
            <div className="h-3 w-4/5 rounded bg-secondary/70" />
          </div>
        </div>
      ))}
    </div>
  );
}
function ChatLoader() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className={`flex animate-pulse ${i % 2 ? "justify-end" : ""}`}
        >
          <div
            className={`h-12 rounded-3xl bg-secondary ${i % 3 === 0 ? "w-2/3" : "w-1/2"}`}
          />
        </div>
      ))}
    </div>
  );
}
