"use client";
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Users,
  Search,
  MessageCircle,
  Flag,
  ShieldCheck,
  Clock3,
  Headphones,
  FileText,
  BadgeCheck,
  RefreshCw,
  ChevronRight,
  LockKeyhole,
  Ban,
  Check,
  X,
  Trash2,
  History,
  Inbox,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "./auth-provider";
import { Brand } from "./brand";
import "./moderation.css";
const navigation = [
  ["Members", Users],
  ["Reports", Flag],
  ["Chats", MessageCircle],
  ["Verification", BadgeCheck],
  ["Posts", FileText],
  ["Support", Headphones],
  ["Activity", History],
] as const;
type View = (typeof navigation)[number][0];
type Member = {
  id: string;
  name: string;
  handle: string;
  banned: boolean;
  verified: boolean;
  until: number;
  at: number;
  deletionStage?: string;
  deletionEligible?: boolean;
};
type Case = {
  id: string;
  uid: string;
  status: string;
  type: string;
  reason: string;
  chat?: string;
  kind?: string;
  mid?: string;
  post?: string;
  at: number;
};
type Summary = {
  deletionEnabled?: boolean;
  deletionReadiness?: string;
  users: Member[];
  flags: Case[];
  reports: Case[];
  requests: {
    uid: string;
    note: string;
    status: string;
    type: string;
    at: number;
  }[];
  tickets: {
    id: string;
    uid: string;
    text: string;
    title: string;
    status: string;
    at: number;
  }[];
};
type Room = {
  id: string;
  kind: string;
  members: string[];
  name: string;
  at: number;
};
type Message = {
  id: string;
  uid: string;
  text: string;
  attachment: boolean;
  edited: boolean;
  at: number;
};
type Feed = { earlier: string; messages: Message[] };
type Action = {
  op: string;
  uid?: string;
  hours?: number;
  category?: string;
  chat?: string;
  kind?: string;
  mid?: string;
  status?: string;
  id?: string;
  before?: string;
  confirmUid?: string;
  reason?: string;
};
type Prompt = { action: Action; title: string; detail: string };
type Log = {
  actor: string;
  subject: string;
  reason: string;
  action: string;
  at: number;
  id: string;
  until?: number;
};
const date = (v: number) =>
  v
    ? new Date(v).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
function Status({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={"mc-status " + tone}>{children}</span>;
}
const info = (err: unknown) =>
  err instanceof Error ? err.message : "Try again in a moment.";
const labels: Record<string, string> = {
  ban: "Account banned",
  unban: "Access restored",
  verify: "Badge issued",
  revoke: "Badge revoked",
  reject: "Verification declined",
  flag: "Message flagged",
  review: "Chat opened",
  removeMessage: "Message removed",
  removePost: "Post removed",
  deleteAccount: "Account deleted",
  ticket: "Ticket updated",
  resolve: "Report resolved",
  reviewed: "Report reviewed",
  closeFlag: "Flag resolved",
};
export function AdminDashboard() {
  const { user } = useAuth(),
    [summary, setSummary] = useState<Summary | null>(null),
    [view, setView] = useState<View>("Members"),
    [q, search] = useState(""),
    [filter, setFilter] = useState("All"),
    [rooms, setRooms] = useState<Room[]>([]),
    [posts, setPosts] = useState<Message[]>([]),
    [events, setEvents] = useState<Log[]>([]),
    [review, setReview] = useState<
      (Feed & { room: Room; focus?: string }) | null
    >(null),
    [error, setError] = useState(""),
    [busy, working] = useState(false),
    [notice, notify] = useState(""),
    [pending, ask] = useState<Prompt | null>(null),
    [note, setNote] = useState(""),
    [confirmUid,setConfirmUid]=useState(""),
    [deletionProgress,setDeletionProgress]=useState(""),
    [hours, setHours] = useState(24),
    [category, setCategory] = useState("person"),
    [problem, setProblem] = useState(""),
    [denied, setDenied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    version = useRef(0);
  const api = useCallback(
    async <T,>(action: Action): Promise<T> => {
      if (!user) throw Error("Sign in first.");
      const token = await user.getIdToken();
      const r = await fetch("/api/moderation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        cache: "no-store",
        body: JSON.stringify(action),
        signal: AbortSignal.timeout(action.op==="deleteAccount"?65000:25000),
      });
      const value = await r.json();
      if (!r.ok) {
        if (r.status === 401 || r.status === 403) {
          setDenied(true);
          setSummary(null);
          setReview(null);
          ask(null);
        }
        throw Error(value.error || "Please retry.");
      }
      return value;
    },
    [user],
  );
  const load = useCallback(
    async (view: View) => {
      const mark = ++version.current;
      working(true);
      setError("");
      try {
        const data = await api<Summary>({ op: "summary" });
        if (mark !== version.current) return;
        setSummary(data);
        if (view === "Chats") {
          const rows = await api<Room[]>({ op: "rooms" });
          if (mark === version.current) setRooms(rows);
        }
        if (view === "Posts") {
          const rows = await api<Message[]>({ op: "posts" });
          if (mark === version.current) setPosts(rows);
        }
        if (view === "Activity") {
          const rows = await api<Log[]>({ op: "audit" });
          if (mark === version.current) setEvents(rows);
        }
      } catch (e) {
        if (mark === version.current) setError(info(e));
      } finally {
        if (mark === version.current) working(false);
      }
    },
    [api],
  );
  useEffect(() => {
    if (!user) return;
    setDenied(false);
    setSummary(null);
    setReview(null);
    setRooms([]);
    setEvents([]);
    setPosts([]);
    void load("Members");
    return () => {
      version.current++;
    };
  }, [user, load]);
  useEffect(() => {
    if (pending) dialog.current?.showModal();
    else dialog.current?.close();
  }, [pending]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!review) return;
    const t = setTimeout(() => {
      setReview(null);
      notify("Review closed after five minutes.");
    }, 300000);
    return () => clearTimeout(t);
  }, [review]);
  function go(next: View, filter = "All", query = "") {
    setReview(null);
    setView(next);
    search(query);
    setFilter(filter);
    void load(next);
  }
  function prompt(action: Action, title: string, detail: string) {
    setHours(24);
    setNote("");
    setConfirmUid("");
    setDeletionProgress("");
    setCategory(action.category || "person");
    setProblem("");
    ask({ action, title, detail });
  }
  const people = new Map(summary?.users.map((p) => [p.id, p]));
  const handle = (id: string) =>
    people.get(id)?.handle ? "@" + people.get(id)?.handle : id;
  const title = (r: Room) =>
    r.name || r.members.map(handle).join(" · ") || "Direct chat";
  const match = (...fields: unknown[]) =>
    fields.join(" ").toLowerCase().includes(q.trim().toLowerCase());
  const flags = summary
    ? [...summary.flags, ...summary.reports].sort((a, b) => b.at - a.at)
    : [];
  const open = flags.filter((x) => x.status !== "resolved").length;
  const restricted = (p: Member) =>
    p.banned && (!p.until || p.until > Date.now());
  const list =
    summary?.users.filter(
      (p) =>
        match(p.name, p.handle, "@" + p.handle, p.id) &&
        (filter === "All" ||
          (filter === "Verified" && p.verified) ||
          (filter === "Banned" && restricted(p))),
    ) || [];
  function ban(uid: string) {
    const p = people.get(uid);
    if (!p || uid === user?.uid || p.deletionStage) return null;
    const restore = restricted(p);
    return (
      <button
        className={restore ? "" : "mc-danger"}
        onClick={() =>
          prompt(
            { op: restore ? "unban" : "ban", uid },
            restore ? "Restore access" : "Ban account",
            handle(uid),
          )
        }
      >
        {restore ? <Check /> : <Ban />}
        {restore ? "Restore" : "Ban"}
      </button>
    );
  }
  function badge(uid: string) {
    const p = people.get(uid);
    if(p?.deletionStage)return null;
    return (
      <button
        onClick={() =>
          prompt(
            { op: p?.verified ? "revoke" : "verify", uid },
            p?.verified ? "Revoke badge" : "Give verified badge",
            handle(uid),
          )
        }
      >
        <BadgeCheck />
        {p?.verified ? "Revoke" : "Verify"}
      </button>
    );
  }
  function reviewPrompt(r: Room, mid?: string, before?: string) {
    prompt(
      { op: "review", chat: r.id, kind: r.kind, mid, before },
      "Review messages",
      title(r),
    );
  }
  async function confirm() {
    if (!pending || busy) return;
    const { action } = pending;
    if(action.op==="deleteAccount"&&(!summary?.deletionEnabled||confirmUid!==action.uid||!action.uid||!people.get(action.uid)?.deletionEligible))return;
    working(true);
    setProblem("");
    try {
      if(action.op==="deleteAccount"){
        const result=await api<{ok:boolean;complete:boolean;stage:string}>({...action,confirmUid,reason:note.trim()});
        if(!result.ok)throw Error("Deletion has not completed. Retry safely.");
        if(!result.complete){
          setDeletionProgress("Deletion is paused at "+result.stage+". The old account stays fenced. Continue to process the next stage.");
          await load(view);return;
        }
        notify("Account deleted. The person can register again.");ask(null);await load(view);return;
      }
      const result = await api<Feed>({
        ...action,
        ...(action.op === "ban" ? { hours } : {}),
        ...(action.op === "verify" ? { category } : {}),
        ...{ reason: note.trim() },
      });
      if (action.op === "review") {
        const room = rooms.find(
          (x) => x.id === action.chat && x.kind === action.kind,
        ) || {
          id: action.chat!,
          kind: action.kind!,
          name: pending.detail,
          members: [],
          at: 0,
        };
        setReview({ ...result, room, focus: action.mid });
        setView("Chats");
        search("");
        setFilter("All");
      } else {
        if (action.op === "removeMessage")
          setReview((old) =>
            old
              ? {
                  ...old,
                  messages: old.messages.filter((x) => x.id !== action.mid),
                }
              : null,
          );
        notify(labels[action.op] || "Saved");
        await load(view);
      }
      ask(null);
    } catch (e) {
      setProblem(info(e));
    } finally {
      working(false);
    }
  }
  if (!summary || denied)
    return (
      <main className="mc mc-locked">
        <section>
          <Brand />
          <LockKeyhole size={30} />
          <h1>
            {denied
              ? "Owner access required"
              : error
                ? "Couldn’t load moderation"
                : "Checking access"}
          </h1>
          <p>
            {denied
              ? "Sign in with the verified owner account to open this workspace."
              : error || "Verifying your session…"}
          </p>
          {error && !denied && (
            <button onClick={() => void load("Members")}>Try again</button>
          )}
          <Link href="/home">Back to VAYROX</Link>
        </section>
      </main>
    );
  const tabs =
    view === "Members"
      ? ["All", "Verified", "Banned"]
      : view === "Reports"
        ? ["All", "Open", "Resolved"]
        : view === "Verification"
          ? ["All", "Pending", "Approved", "Rejected"]
          : view === "Chats" && !review
            ? ["All", "Direct", "Group"]
            : view === "Support"
              ? ["All", "Open", "Resolved"]
              : [];
  const rows: ReactNode[] = [];
  if (view === "Members")
    for (const p of list)
      rows.push(
        <div className="mc-row" key={p.id}>
          <span className="mc-avatar">
            {(p.name || p.handle || "?").slice(0, 2).toUpperCase()}
          </span>
          <div className="mc-name">
            <b>
              {p.name}
              {p.verified && <BadgeCheck className="mc-badge" size={17} />}
            </b>
            <small>
              {handle(p.id)} · {date(p.at) || "Member"}
            </small>
          </div>
          {p.deletionStage ? <Status tone="red">Deletion: {p.deletionStage}</Status> : restricted(p) ? (
            <Status tone="red">
              {p.until ? "Until " + date(p.until) : "Permanent"}
            </Status>
          ) : (
            <Status tone="green">
              {p.id === user?.uid ? "You" : "Active"}
            </Status>
          )}
          <div className="mc-tools">
            {badge(p.id)}
            {ban(p.id)}
            {p.id!==user?.uid && (p.deletionEligible ? <button className="mc-danger" disabled={!summary.deletionEnabled}
              title={summary.deletionEnabled?"Permanently delete account":"Account deletion not ready: "+(summary.deletionReadiness||"verification pending")}
              onClick={()=>prompt({op:"deleteAccount",uid:p.id},p.deletionStage?"Continue account deletion":"Permanently delete account",handle(p.id))}>
              <Trash2/> {p.deletionStage?"Continue deletion":"Delete account"}
            </button> : <small title="Only explicitly verified VAYROX-exclusive identities can be deleted. Shared or unverified identities are protected.">Deletion unavailable · shared/unverified identity</small>)}
            <Link
              href={"/vx/" + encodeURIComponent(p.handle)}
              aria-label={"Open " + p.name}
            >
              <ArrowUpRight />
            </Link>
          </div>
        </div>,
      );
  if (view === "Reports")
    for (const r of flags.filter(
      (x) =>
        match(x.type, handle(x.uid), x.reason, x.id) &&
        (filter === "All" ||
          (filter === "Resolved") === (x.status === "resolved")),
    ))
      rows.push(
        <div className="mc-case" key={r.id}>
          <div>
            <b>
              {handle(r.uid)} · {r.type}
            </b>
            <Status>{r.status}</Status>
          </div>
          <p dir="auto">{r.reason}</p>
          <small>{date(r.at)}</small>
          <div className="mc-tools">
            {r.chat && (
              <button
                onClick={() =>
                  reviewPrompt(
                    {
                      id: r.chat!,
                      kind: r.kind!,
                      members: [r.uid],
                      name: "Flagged message by " + handle(r.uid),
                      at: r.at,
                    },
                    r.mid,
                  )
                }
              >
                Review chat
              </button>
            )}
            {r.post && (
              <Link href={"/post/" + encodeURIComponent(r.post)}>
                View post
              </Link>
            )}
            {ban(r.uid)}
            {!r.chat && r.status === "open" && (
              <button
                onClick={() =>
                  prompt(
                    { op: "reviewed", uid: r.uid, id: r.id },
                    "Mark reviewed",
                    r.reason,
                  )
                }
              >
                Mark reviewed
              </button>
            )}
            {r.status !== "resolved" && (
              <button
                onClick={() =>
                  prompt(
                    {
                      op: r.chat ? "closeFlag" : "resolve",
                      uid: r.uid,
                      id: r.id,
                    },
                    "Resolve case",
                    r.reason,
                  )
                }
              >
                Resolve
              </button>
            )}
          </div>
        </div>,
      );
  if (view === "Chats" && !review)
    for (const r of rooms.filter(
      (x) =>
        match(title(x), x.id, x.members.map(handle).join(" ")) &&
        (filter === "All" || filter.toLowerCase() === x.kind),
    ))
      rows.push(
        <button
          className="mc-room"
          key={r.kind + r.id}
          onClick={() => reviewPrompt(r)}
        >
          <span className="mc-avatar">
            <MessageCircle />
          </span>
          <span className="mc-name">
            <b>{title(r)}</b>
            <small>
              {r.kind === "direct" ? "Direct" : "Group"} · {r.members.length}{" "}
              members · {date(r.at)}
            </small>
          </span>
          <LockKeyhole />
          <ChevronRight />
        </button>,
      );
  if (view === "Chats" && review)
    for (const m of review.messages.filter((x) => match(x.text, handle(x.uid))))
      rows.push(
        <div
          key={m.id}
          className={"mc-case " + (review.focus === m.id ? "mc-focus" : "")}
        >
          <div>
            <b>{handle(m.uid)}</b>
            <small>
              {date(m.at)} {m.edited ? " · Edited" : ""}
            </small>
          </div>
          <p dir="auto">
            {m.text}
            {m.attachment ? " [Image attached]" : ""}
          </p>
          <div className="mc-tools">
            <button
              onClick={() =>
                prompt(
                  {
                    op: "flag",
                    chat: review.room.id,
                    kind: review.room.kind,
                    mid: m.id,
                    uid: m.uid,
                  },
                  "Flag message",
                  handle(m.uid),
                )
              }
            >
              <Flag />
              Flag
            </button>
            {ban(m.uid)}
            <button
              className="mc-danger"
              onClick={() =>
                prompt(
                  {
                    op: "removeMessage",
                    chat: review.room.id,
                    kind: review.room.kind,
                    mid: m.id,
                    uid: m.uid,
                  },
                  "Remove message",
                  handle(m.uid) + " · This cannot be undone.",
                )
              }
            >
              <Trash2 />
              Remove
            </button>
          </div>
        </div>,
      );
  if (view === "Verification")
    for (const r of summary.requests.filter(
      (x) =>
        match(handle(x.uid), x.note, x.type) &&
        (filter === "All" || x.status === filter.toLowerCase()),
    ))
      rows.push(
        <div className="mc-case" key={r.uid}>
          <div>
            <b>
              {handle(r.uid)} · {r.type}
            </b>
            <Status>{r.status}</Status>
          </div>
          <p>{r.note}</p>
          {r.status === "pending" && (
            <div className="mc-tools">
              <button
                onClick={() =>
                  prompt(
                    { op: "verify", uid: r.uid, category: r.type },
                    "Approve verification",
                    handle(r.uid),
                  )
                }
              >
                Approve
              </button>
              <button
                onClick={() =>
                  prompt(
                    { op: "reject", uid: r.uid },
                    "Decline request",
                    handle(r.uid),
                  )
                }
              >
                Decline
              </button>
            </div>
          )}
        </div>,
      );
  if (view === "Support")
    for (const t of summary.tickets.filter(
      (x) =>
        match(handle(x.uid), x.title, x.text) &&
        (filter === "All" ||
          (filter === "Resolved") === (x.status === "resolved")),
    ))
      rows.push(
        <div className="mc-case" key={t.uid + t.id}>
          <div>
            <b>
              {t.title} · {handle(t.uid)}
            </b>
            <Status>{t.status}</Status>
          </div>
          <p>{t.text}</p>
          <small>{date(t.at)}</small>
          <div className="mc-tools">
            {["in-progress", "resolved", "open"]
              .filter((x) => x !== t.status)
              .map((x) => (
                <button
                  key={x}
                  onClick={() =>
                    prompt(
                      { op: "ticket", id: t.id, uid: t.uid, status: x },
                      "Set ticket to " + x,
                      t.title,
                    )
                  }
                >
                  {x === "open"
                    ? "Reopen"
                    : x === "resolved"
                      ? "Resolve"
                      : "Start review"}
                </button>
              ))}
          </div>
        </div>,
      );
  if (view === "Posts")
    for (const p of posts.filter((x) => match(x.text, handle(x.uid), x.id)))
      rows.push(
        <div key={p.id} className="mc-case">
          <div>
            <b>{handle(p.uid)}</b>
            <small>{date(p.at)}</small>
          </div>
          <p dir="auto">{p.text}</p>
          <div className="mc-tools">
            <Link href={"/post/" + encodeURIComponent(p.id)}>Open post</Link>
            {ban(p.uid)}
            <button
              className="mc-danger"
              onClick={() =>
                prompt(
                  { op: "removePost", uid: p.uid, id: p.id },
                  "Remove post",
                  "This cannot be undone. " + p.text,
                )
              }
            >
              Remove
            </button>
          </div>
        </div>,
      );
  if (view === "Activity")
    for (const e of events.filter((x) =>
      match(
        x.action,
        labels[x.action],
        x.reason,
        handle(x.actor),
        handle(x.subject),
      ),
    ))
      rows.push(
        <div key={e.id} className="mc-case">
          <div>
            <b>{labels[e.action] || e.action}</b>
            <small>{date(e.at)}</small>
          </div>
          <p>{e.reason}</p>
          <small>
            {handle(e.actor)} → {handle(e.subject)}{" "}
            {e.action === "ban"
              ? e.until
                ? " · Until " + date(e.until)
                : " · Permanent"
              : ""}
          </small>
        </div>,
      );
  return (
    <main className="mc">
      <aside>
        <Link href="/home">
          <Brand />
        </Link>
        <small>TRUST & SAFETY</small>
        <nav>
          {navigation.map(([v, Icon]) => (
            <button
              key={v}
              aria-current={v === view ? "page" : undefined}
              disabled={busy}
              onClick={() => go(v)}
            >
              <Icon />
              {v}
              {v === "Reports" && open > 0 && <i>{open}</i>}
            </button>
          ))}
        </nav>
        <Link href="/home">
          <ArrowLeft size={17} />
          Back to app
        </Link>
      </aside>
      <section className="mc-main">
        <header>
          <div>
            <small>
              <ShieldCheck size={15} /> OWNER WORKSPACE
            </small>
            <h1>Moderation</h1>
          </div>
          <Link href="/home" className="mc-exit">
            Home
          </Link>
          <button
            aria-label="Refresh workspace"
            disabled={busy}
            onClick={() => go(view, filter, q)}
          >
            <RefreshCw className={busy ? "animate-spin" : ""} />
          </button>
        </header>
        {!review && (
          <div className="mc-metrics">
            {(
              [
                ["Members", summary.users.length, Users, "All", "Members"],
                ["Open cases", open, Flag, "Open", "Reports"],
                [
                  "Verified",
                  summary.users.filter((x) => x.verified).length,
                  BadgeCheck,
                  "Verified",
                  "Members",
                ],
                [
                  "Banned",
                  summary.users.filter(restricted).length,
                  Ban,
                  "Banned",
                  "Members",
                ],
              ] as const
            ).map(([name, total, Icon, f, v]) => (
              <button disabled={busy} key={name} onClick={() => go(v, f)}>
                <Icon />
                <span>{name}</span>
                <strong>{total}</strong>
              </button>
            ))}
          </div>
        )}
        <article key={view + (review?.room.id || "")}>
          {review && (
            <button className="mc-back" onClick={() => go("Chats")}>
              <ArrowLeft />
              Close review
            </button>
          )}
          <div className="mc-top">
            <h2>{review ? title(review.room) : view}</h2>
            <label>
              <Search size={16} />
              <input
                type="search"
                value={q}
                onChange={(e) => search(e.target.value)}
                placeholder={
                  "Search " + (review ? "messages" : view.toLowerCase())
                }
                aria-label="Search current section"
              />
            </label>
          </div>
          {tabs.length > 0 && (
            <div className="mc-tabs">
              {tabs.map((x) => (
                <button
                  aria-pressed={x === filter}
                  key={x}
                  onClick={() => setFilter(x)}
                >
                  {x}
                </button>
              ))}
            </div>
          )}
          {view === "Chats" && (
            <p className="mc-note">
              <LockKeyhole />
              {review
                ? "Review logged. Closes automatically in five minutes."
                : "Only open chats for safety reviews. Each review requires a reason and is logged."}
            </p>
          )}
          {view === "Activity" && (
            <p className="mc-note">
              <History />
              Most recent 500 actions
            </p>
          )}
          {view === "Posts" && (
            <p className="mc-note">
              <FileText />
              Latest 300 public posts
            </p>
          )}
          {error ? (
            <p className="mc-note" role="alert">
              <AlertCircle />
              {error}
            </p>
          ) : busy && !pending ? (
            <div className="mc-empty">Loading…</div>
          ) : rows.length ? (
            rows
          ) : (
            <div className="mc-empty">
              <Inbox />
              {q ? "No results. Try another search." : "Nothing here yet."}
            </div>
          )}
          {review?.earlier && (
            <button
              className="mc-back"
              onClick={() =>
                reviewPrompt(review.room, undefined, review.earlier)
              }
            >
              <Clock3 />
              Review earlier messages
            </button>
          )}
        </article>
      </section>
      {notice && (
        <div className="mc-toast" role="status">
          {notice}
        </div>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="mc-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) ask(null);
        }}
      >
        {pending && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            <div>
              <h2 id="mc-title">{pending.title}</h2>
              <button
                type="button"
                aria-label="Cancel"
                disabled={busy}
                onClick={() => ask(null)}
              >
                <X />
              </button>
            </div>
            <p>{pending.detail}</p>
            {pending.action.op === "ban" && (
              <fieldset>
                <legend>Duration</legend>
                {[1, 24, 72, 168, 720, 0].map((v, i) => (
                  <button
                    type="button"
                    key={v}
                    aria-pressed={hours === v}
                    onClick={() => setHours(v)}
                  >
                    {
                      [
                        "1 hour",
                        "24 hours",
                        "3 days",
                        "7 days",
                        "30 days",
                        "Permanent",
                      ][i]
                    }
                  </button>
                ))}
              </fieldset>
            )}
            {pending.action.op === "verify" && (
              <fieldset>
                <legend>Badge type</legend>
                {["person", "business", "organization"].map((x) => (
                  <button
                    key={x}
                    type="button"
                    aria-pressed={x === category}
                    onClick={() => setCategory(x)}
                  >
                    {x}
                  </button>
                ))}
              </fieldset>
            )}
            {pending.action.op==="deleteAccount"&&<>
              <p>This permanently removes the sign-in identity and supported account records. The old account is locked while processing, and the person can register again after completion. Shared records belonging to others, moderation history and legacy images may remain. This cannot be undone.</p>
              <label>Type this exact account UID to confirm: <b className="break-all">{pending.action.uid}</b>
                <input value={confirmUid} onChange={e=>setConfirmUid(e.target.value)} autoComplete="off" required aria-label="Confirm exact account UID" className="w-full rounded-lg border bg-transparent p-3"/>
              </label>
              {deletionProgress&&<p role="status">{deletionProgress}</p>}
            </>}
            <label>
              Reason for the activity log
              <textarea
                autoFocus
                required
                value={note}
                maxLength={300}
                placeholder="Enter the case or policy reason"
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {problem && <p role="alert">{problem}</p>}
            <button
              className={
                "mc-confirm " +
                (["ban", "removeMessage", "removePost", "deleteAccount"].includes(
                  pending.action.op,
                )
                  ? "mc-warn"
                  : "")
              }
              disabled={busy || note.trim().length < 5 || (pending.action.op==="deleteAccount"&&confirmUid!==pending.action.uid)}
            >
              {busy
                ? "Working…"
                : pending.action.op==="deleteAccount"&&deletionProgress ? "Continue deletion" : pending.action.op === "ban" && !hours
                  ? "Confirm permanent ban"
                  : pending.title}
            </button>
          </form>
        )}
      </dialog>
    </main>
  );
}
