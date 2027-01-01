"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Bell,
  Bookmark,
  Compass,
  Feather,
  Home,
  Mail,
  Search,
  Settings,
  UserRound,
  Users,
} from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "./auth-provider";
import {
  followUser,
  subscribeFollowing,
  subscribeReactionCounts,
  subscribeReplyCounts,
  subscribeUserReactions,
  subscribeUsers,
  type RealtimePost,
  type UserProfile,
} from "@/lib/firebase/realtime";
import {
  subscribeMutedWords,
  subscribeProductTimeline,
} from "@/lib/firebase/product";
import { SocialPostCard } from "./social-post-card";
import { Brand } from "./brand";
import { AiMark } from "./ai-mark";
import { PageSkeleton } from "./vayrox-overlays";
const text = (v: unknown) => (typeof v === "string" ? v : "");
const handle = (p?: Partial<UserProfile> | null) =>
  text(p?.username).trim() || "user";
const name = (p?: Partial<UserProfile> | null) =>
  text(p?.displayName).trim() || handle(p) || "VAYROX user";
export function HomeV2() {
  const { user, profile, configured } = useAuth(),
    [posts, setPosts] = useState<RealtimePost[]>([]),
    [users, setUsers] = useState<UserProfile[]>([]),
    [following, setFollowing] = useState(new Set<string>()),
    [likes, setLikes] = useState(new Set<string>()),
    [reposts, setReposts] = useState(new Set<string>()),
    [bookmarks, setBookmarks] = useState(new Set<string>()),
    [likeCounts, setLikeCounts] = useState<Record<string, number>>({}),
    [repostCounts, setRepostCounts] = useState<Record<string, number>>({}),
    [replyCounts, setReplyCounts] = useState<Record<string, number>>({}),
    [muted, setMuted] = useState<string[]>([]),
    [tab, setTab] = useState<"foryou" | "following">("foryou"),
    [loading, setLoading] = useState(true),
    [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const a = subscribeProductTimeline(
        user?.uid,
        (x) => {
          setPosts(Array.isArray(x) ? x.filter(Boolean) : []);
          setLoading(false);
        },
        180,
      ),
      b = subscribeUsers((x) =>
        setUsers(Array.isArray(x) ? x.filter(Boolean) : []),
      ),
      c = subscribeReactionCounts("likes", setLikeCounts),
      d = subscribeReactionCounts("reposts", setRepostCounts),
      e = subscribeReplyCounts(setReplyCounts);
    return () => {
      a();
      b();
      c();
      d();
      e();
    };
  }, [configured, user?.uid, pulse]);
  useEffect(() => {
    if (!user) return;
    const a = subscribeFollowing(user.uid, setFollowing),
      b = subscribeUserReactions(user.uid, "likes", setLikes),
      c = subscribeUserReactions(user.uid, "reposts", setReposts),
      d = subscribeUserReactions(user.uid, "bookmarks", setBookmarks),
      e = subscribeMutedWords(user.uid, (x) =>
        setMuted(
          Array.isArray(x)
            ? x.filter((v): v is string => typeof v === "string")
            : [],
        ),
      );
    return () => {
      a();
      b();
      c();
      d();
      e();
    };
  }, [user]);
  const people = useMemo(
    () => new Map(users.filter((x) => x?.uid).map((x) => [x.uid, x] as const)),
    [users],
  );
  const visible = useMemo(
    () =>
      posts
        .filter((p) => p && p.id && p.authorId && !p.replyTo)
        .filter(
          (p) =>
            !muted.some((w) =>
              text(p.text).toLowerCase().includes(w.toLowerCase()),
            ),
        )
        .filter(
          (p) =>
            tab === "foryou" ||
            p.authorId === user?.uid ||
            following.has(p.authorId),
        ),
    [posts, muted, tab, user?.uid, following],
  );
  const trends = useMemo(() => {
    const m = new Map<string, number>();
    visible
      .flatMap((p) => text(p.text).match(/#[\p{L}\d_]+/gu) || [])
      .forEach((t) => m.set(t, (m.get(t) || 0) + 1));
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [visible]);
  const [followMsg, setFollowMsg] = useState("");
  const [pending, setPending] = useState("");
  const [requests, setRequests] = useState<Record<string, boolean>>({});
  const suggestions = users
    .filter(
      (p) =>
        p?.uid &&
        p.uid !== user?.uid &&
        !p.suspended &&
        handle(p) !== "user" &&
        !following.has(p.uid),
    )
    .slice(0, 5);
  async function follow(p: UserProfile) {
    if (!user) {
      location.href = "/login";
      return;
    }
    if (pending) return;
    setPending(p.uid);
    try {
      const { state } = await followUser(user.uid, p.uid);
      setRequests((prev) => ({ ...prev, [p.uid]: state === "requested" }));
      setFollowMsg(
        {
          following: "Following @" + handle(p),
          requested: "Follow request sent to @" + handle(p),
          cancelled: "Follow request cancelled.",
          unfollowed: "Unfollowed @" + handle(p),
        }[state],
      );
    } catch {
      setFollowMsg("Could not update this follow. Try again.");
    } finally {
      setPending("");
    }
  }
  return (
    <div className="vx-feed min-h-[100dvh]">
      <div className="mx-auto grid max-w-[1280px] grid-cols-1 md:grid-cols-[92px_minmax(0,650px)] lg:grid-cols-[248px_minmax(0,650px)_340px]">
        <Sidebar username={profile?.username} />
        <main className="min-h-[100dvh] border-x bg-background/60">
          <header className="sticky top-0 z-30 border-b bg-background/86 backdrop-blur-3xl">
            <div className="flex h-14 items-center px-4">
              <div className="md:hidden">
                <Brand compact />
              </div>
              <h1 className="ml-3 text-lg font-black md:ml-0">Home</h1>
              <Link
                href="/i/bookmarks"
                aria-label="Bookmarks"
                className="ml-auto rounded-full p-2 hover:bg-secondary md:hidden"
              >
                <Bookmark size={19} />
              </Link>
              <Link
                href="/analytics"
                aria-label="Analytics"
                className="rounded-full p-2 hover:bg-secondary md:hidden"
              >
                <BarChart3 size={19} />
              </Link>
              <Link
                aria-label="Settings"
                href="/settings"
                className="ml-auto rounded-full p-2 hover:bg-secondary"
              >
                <Settings className="size-5" />
              </Link>
            </div>
            <div className="grid grid-cols-2">
              <Tab active={tab === "foryou"} onClick={() => setTab("foryou")}>
                For you
              </Tab>
              <Tab
                active={tab === "following"}
                onClick={() => setTab("following")}
              >
                Following
              </Tab>
            </div>
          </header>
          <Link
            href="/compose/post"
            className="flex gap-3 border-b p-4 transition hover:bg-secondary/30"
          >
            <Avatar p={profile} />
            <div className="flex-1 rounded-2xl border bg-background/60 px-4 py-3 text-muted-foreground">
              What’s happening?
            </div>
            <span className="grid size-10 place-items-center rounded-full bg-foreground text-background">
              <Feather className="size-4" />
            </span>
          </Link>
          {loading ? (
            <PageSkeleton rows={7} />
          ) : visible.length ? (
            visible.map((p) => (
              <SocialPostCard
                key={p.id}
                post={p}
                author={people.get(p.authorId)}
                liked={likes.has(p.id)}
                reposted={reposts.has(p.id)}
                bookmarked={bookmarks.has(p.id)}
                likeCount={likeCounts[p.id] || 0}
                repostCount={repostCounts[p.id] || 0}
                replyCount={replyCounts[p.id] || 0}
                onChanged={() => setPulse((v) => v + 1)}
              />
            ))
          ) : (
            <Empty tab={tab} />
          )}
        </main>
        <aside className="hidden px-5 lg:block">
          <div className="sticky top-0 space-y-5 py-3">
            <Link
              href="/explore"
              className="flex h-11 items-center gap-3 rounded-full border bg-background/70 px-4 text-muted-foreground backdrop-blur-xl hover:bg-secondary"
            >
              <Search className="size-5" />
              Search VAYROX
            </Link>
            <Rail title="Trends for you">
              {loading ? (
                <div className="space-y-3 p-4">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-secondary" />
                  <div className="h-4 w-1/2 animate-pulse rounded bg-secondary" />
                </div>
              ) : trends.length ? (
                trends.map(([tag, count]) => (
                  <Link
                    key={tag}
                    href={`/hashtag/${encodeURIComponent(tag.slice(1))}`}
                    className="block px-4 py-3 hover:bg-secondary"
                  >
                    <b className="block">{tag}</b>
                    <small className="text-muted-foreground">
                      {count} posts
                    </small>
                  </Link>
                ))
              ) : (
                <p className="p-4 text-sm text-muted-foreground">
                  Trends appear when posts use hashtags.
                </p>
              )}
            </Rail>
            <Rail title="Who to follow">
              {followMsg && (
                <p role="status" className="px-4 py-2 text-sm">
                  {followMsg}
                </p>
              )}
              {!suggestions.length && (
                <Link className="block p-4 text-sm" href="/explore">
                  Discover people in Explore →
                </Link>
              )}
              {suggestions.map((p) => (
                <div key={p.uid} className="flex items-center gap-3 px-4 py-3">
                  <Avatar p={p} />
                  <Link
                    href={`/vx/${encodeURIComponent(handle(p))}`}
                    className="min-w-0 flex-1"
                  >
                    <b className="block truncate text-sm">{name(p)}</b>
                    <small className="text-muted-foreground">
                      @{handle(p)}
                    </small>
                  </Link>
                  <button
                    disabled={!!pending}
                    onClick={() => void follow(p)}
                    className="rounded-full bg-foreground px-3 py-2 text-xs font-bold text-background"
                  >
                    {pending === p.uid
                      ? "Saving…"
                      : requests[p.uid]
                        ? "Cancel request"
                        : "Follow"}
                  </button>
                </div>
              ))}
            </Rail>
            <Rail title="Your tools">
              <div className="grid grid-cols-2 gap-2 p-3">
                <Quick
                  href="/analytics"
                  icon={<BarChart3 className="size-4" />}
                >
                  Analytics
                </Quick>
                <Quick href="/lists" icon={<Users className="size-4" />}>
                  Lists
                </Quick>
                <Quick href="/drafts" icon={<Feather className="size-4" />}>
                  Drafts
                </Quick>
                <Quick
                  href="/settings/notifications"
                  icon={<Bell className="size-4" />}
                >
                  Alerts
                </Quick>
              </div>
            </Rail>
          </div>
        </aside>
      </div>
      <Link
        aria-label="Write a post"
        href="/compose/post"
        className="fixed bottom-24 right-4 z-30 grid size-14 place-items-center rounded-full bg-foreground text-background shadow-2xl md:hidden"
      >
        <Feather className="size-6" />
      </Link>
    </div>
  );
}
const nav = [
  ["/home", "Home", Home],
  ["/explore", "Explore", Compass],
  ["/notifications", "Notifications", Bell],
  ["/messages", "Messages", Mail],
  ["/i/bookmarks", "Bookmarks", Bookmark],
  ["/analytics", "Analytics", BarChart3],
] as const;
function Sidebar({ username }: { username?: string }) {
  const profileHref = username
    ? `/vx/${encodeURIComponent(username)}`
    : "/login";
  return (
    <aside className="fixed bottom-0 z-40 flex w-full justify-around border-t bg-background/86 p-2 backdrop-blur-3xl md:sticky md:top-0 md:h-[100dvh] md:w-auto md:flex-col md:justify-start md:border-r md:border-t-0 md:px-4 md:py-4">
      <Link href="/home" className="mb-5 hidden px-3 md:block">
        <Brand />
      </Link>
      <nav className="flex w-full justify-around md:flex-col">
        {nav.map(([href, label, Icon]) => (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={href === "/home" ? "page" : undefined}
            className="flex items-center gap-4 rounded-2xl p-3 hover:bg-secondary"
          >
            <Icon className="size-[22px]" />
            <span className="hidden lg:block">{label}</span>
          </Link>
        ))}
        <Link
          aria-label="VAYROX AI"
          href="/ai"
          className="flex items-center gap-4 rounded-2xl p-3 hover:bg-secondary"
        >
          <AiMark className="size-[22px]" />
          <span className="hidden lg:block">VAYROX AI</span>
        </Link>
        <Link
          aria-label="Profile"
          href={profileHref}
          className="flex items-center gap-4 rounded-2xl p-3 hover:bg-secondary"
        >
          <UserRound className="size-[22px]" />
          <span className="hidden lg:block">Profile</span>
        </Link>
      </nav>
      <Link
        href="/compose/post"
        className="mt-5 hidden h-12 items-center justify-center gap-2 rounded-full bg-foreground font-bold text-background md:flex"
      >
        <Feather className="size-5" />
        <span className="hidden lg:inline">Post</span>
      </Link>
    </aside>
  );
}
function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className="relative h-12 text-sm font-bold hover:bg-secondary/60"
    >
      {children}
      {active && (
        <motion.span
          layoutId="home-v2-tab"
          className="absolute inset-x-10 bottom-0 h-[3px] rounded-full bg-foreground"
        />
      )}
    </button>
  );
}
function Avatar({ p }: { p?: Partial<UserProfile> | null }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-xs font-black">
      {p?.avatarUrl ? (
        <img src={p.avatarUrl} alt="" className="size-full object-cover" />
      ) : (
        name(p).slice(0, 2).toUpperCase()
      )}
    </span>
  );
}
function Rail({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-[24px] border bg-background/55">
      <h2 className="px-4 pt-4 text-xl font-black">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}
function Quick({
  href,
  icon,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-xl bg-secondary p-3 text-xs font-bold hover:-translate-y-0.5"
    >
      {icon}
      {children}
    </Link>
  );
}
function Empty({ tab }: { tab: string }) {
  return (
    <div className="px-8 py-24 text-center">
      <h2 className="text-xl font-black">
        {tab === "following" ? "Your following feed is quiet" : "No posts yet"}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {tab === "following"
          ? "Follow more people or check back later."
          : "Be the first to start a conversation."}
      </p>
      <Link
        href={tab === "following" ? "/explore" : "/compose/post"}
        className="vx-empty-link"
      >
        {tab === "following" ? "Find people" : "Write a post"}
      </Link>
    </div>
  );
}
