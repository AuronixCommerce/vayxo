"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Bell,
  Bookmark,
  Compass,
  Feather,
  Film,
  Layers,
  Home,
  Mail,
  Search,
  Settings,
  UserRound,
  Users,
} from "lucide-react";
import { useMotionPreference } from "./use-motion-preference";
import { motion } from "framer-motion";
import { VideoFeedCard } from "./video-feed-card";
import { isVideoPost } from "@/lib/video-policy";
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
import {
  nextFilterScroll,
  type FilterScrollState,
} from "@/lib/home-filter-scroll";
import "./home-filters.css";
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
    [feedModes, setFeedModes] = useState<{
      foryou: "posts" | "videos";
      following: "posts" | "videos";
    }>({ foryou: "posts", following: "posts" }),
    [loading, setLoading] = useState(true),
    [feedReady, setFeedReady] = useState(false),
    [filtersHidden, setFiltersHidden] = useState(false);
  const hiddenRef = useRef(false),
    scrollState = useRef<FilterScrollState>({
      position: 0,
      direction: 0,
      distance: 0,
    }),
    videoPane = useRef<HTMLDivElement>(null),
    lastSwitch = useRef(0),
    finger = useRef<{ x: number; y: number } | null>(null);
  function showFilters(hidden: boolean) {
    if (hiddenRef.current === hidden) return;
    hiddenRef.current = hidden;
    lastSwitch.current = performance.now();
    setFiltersHidden(hidden);
  }
  function trackScroll(position: number) {
    if (performance.now() - lastSwitch.current < 180) {
      scrollState.current = { position, direction: 0, distance: 0 };
      return;
    }
    const next = nextFilterScroll(
      scrollState.current,
      position,
      hiddenRef.current,
    );
    scrollState.current = next.state;
    showFilters(next.hidden);
  }
  useEffect(() => {
    try {
      const last = JSON.parse(
        sessionStorage.getItem("vayrox-home-filter") || "null",
      );
      if (last?.tab === "following" || last?.tab === "foryou") setTab(last.tab);
      if (
        last?.modes &&
        ["posts", "videos"].includes(last.modes.foryou) &&
        ["posts", "videos"].includes(last.modes.following)
      )
        setFeedModes(last.modes);
    } catch {}
    setFeedReady(true);
  }, []);
  useEffect(() => {
    if (feedReady)
      try {
        sessionStorage.setItem(
          "vayrox-home-filter",
          JSON.stringify({ tab, modes: feedModes }),
        );
      } catch {}
  }, [tab, feedModes, feedReady]);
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
  }, [configured, user?.uid]);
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
  const mode = feedModes[tab];
  useEffect(() => {
    hiddenRef.current = false;
    setFiltersHidden(false);
    lastSwitch.current = 0;
    scrollState.current = {
      position:
        mode === "videos" ? videoPane.current?.scrollTop || 0 : window.scrollY,
      direction: 0,
      distance: 0,
    };
    if (mode === "videos") return;
    const onScroll = () => trackScroll(window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [mode, tab]);
  const feed = useMemo(
    () =>
      visible.filter((p) =>
        mode === "videos" ? isVideoPost(p) : !isVideoPost(p),
      ),
    [visible, mode],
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
        <main className="min-h-[100dvh] border-x bg-background/60">
          <header className="vn-floating-header vx-home-head z-30">
            <div className="vx-mast">
              <h1>
                <Link href="/home" aria-label="VAYROX Home">
                  <Brand />
                </Link>
              </h1>
              <Link href="/i/bookmarks" aria-label="Bookmarks">
                <Bookmark size={19} />
              </Link>
              <Link href="/analytics" aria-label="Analytics">
                <BarChart3 size={19} />
              </Link>
              <Link href="/notifications" aria-label="Notifications">
                <Bell size={19} />
              </Link>
              <Link href="/settings" aria-label="Settings">
                <Settings size={19} />
              </Link>
              <Link aria-label="Open VAYROX AI" href="/messages/ai">
                <AiMark className="vx-ai-link" />
              </Link>
            </div>
            <div
              className={`vx-home-filter-wrap ${filtersHidden ? "is-collapsed" : ""}`}
              inert={filtersHidden}
              aria-hidden={filtersHidden}
            >
              <div className="vx-home-filter-inner">
                <div role="group" aria-label="Feed source">
                  <FeedTab
                    active={tab === "foryou"}
                    onClick={() => setTab("foryou")}
                    layoutId="home-source"
                  >
                    For you
                  </FeedTab>
                  <FeedTab
                    active={tab === "following"}
                    onClick={() => setTab("following")}
                    layoutId="home-source"
                  >
                    Following
                  </FeedTab>
                </div>
                <div role="group" aria-label="Post type">
                  <FeedTab
                    active={mode === "posts"}
                    onClick={() =>
                      setFeedModes((p) => ({ ...p, [tab]: "posts" }))
                    }
                    layoutId="home-content"
                    label="Posts"
                  >
                    <Layers size={17} />
                    <b>Posts</b>
                  </FeedTab>
                  <FeedTab
                    active={mode === "videos"}
                    onClick={() =>
                      setFeedModes((p) => ({ ...p, [tab]: "videos" }))
                    }
                    layoutId="home-content"
                    label="Videos"
                  >
                    <Film size={17} />
                    <b>Videos</b>
                  </FeedTab>
                </div>
              </div>
            </div>
          </header>
          <div className="vx-feed-content" key={tab + "-" + mode}>
            {loading ? (
              <PageSkeleton rows={6} />
            ) : feed.length ? (
              mode === "videos" ? (
                <div
                  ref={videoPane}
                  onScroll={(e) => trackScroll(e.currentTarget.scrollTop)}
                  onTouchStart={(e) => {
                    finger.current =
                      e.touches.length === 1
                        ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
                        : null;
                  }}
                  onTouchCancel={() => {
                    finger.current = null;
                  }}
                  onTouchEnd={(e) => {
                    const f = finger.current,
                      t = e.changedTouches[0];
                    finger.current = null;
                    if (!f || !t || e.touches.length) return;
                    const dx = t.clientX - f.x,
                      dy = t.clientY - f.y;
                    if (Math.abs(dy) < Math.abs(dx) * 1.5) return;
                    if (dy < -35) showFilters(true);
                    else if (dy > 18) showFilters(false);
                  }}
                  className={`vx-home-video-scroll mx-auto min-h-[320px] snap-y snap-mandatory overflow-y-auto overscroll-contain px-3 [scrollbar-width:none] ${filtersHidden ? "filters-hidden" : ""}`}
                  aria-label={`${tab} videos`}
                >
                  {feed.map((p) => (
                    <div key={p.id} className="h-full pb-3 snap-start">
                      <VideoFeedCard
                        preview
                        feed={tab}
                        post={p}
                        author={people.get(p.authorId)}
                        liked={likes.has(p.id)}
                        reposted={reposts.has(p.id)}
                        bookmarked={bookmarks.has(p.id)}
                        likeCount={likeCounts[p.id] || 0}
                        repostCount={repostCounts[p.id] || 0}
                        replyCount={replyCounts[p.id] || 0}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                feed.map((p) => (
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
                    onChanged={() =>
                      setPosts((rows) => rows.filter((x) => x.id !== p.id))
                    }
                  />
                ))
              )
            ) : (
              <Empty tab={tab} mode={mode} />
            )}
          </div>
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
    </div>
  );
}
function FeedTab({
  active,
  onClick,
  layoutId,
  children,
  label,
}: {
  active: boolean;
  onClick: () => void;
  layoutId: string;
  children: React.ReactNode;
  label?: string;
}) {
  const reduced = useMotionPreference();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      title={label}
    >
      {active && (
        <motion.i
          aria-hidden="true"
          layoutId={reduced ? undefined : layoutId}
          transition={{ type: "spring", stiffness: 460, damping: 35 }}
        />
      )}
      {children}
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
function Empty({ tab, mode }: { tab: string; mode: "posts" | "videos" }) {
  return (
    <div className="px-8 py-24 text-center">
      <h2 className="text-xl font-black">
        {tab === "following"
          ? "Your following feed is quiet"
          : mode === "videos"
            ? "No videos yet"
            : "No posts yet"}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {tab === "following"
          ? "Follow more people or check back later."
          : mode === "videos"
            ? "Be the first to share a short video."
            : "Be the first to start a conversation."}
      </p>
      <Link
        href={
          tab === "following"
            ? "/explore"
            : mode === "videos"
              ? "/compose/video"
              : "/compose/post"
        }
        className="vx-empty-link"
      >
        {tab === "following"
          ? "Find people"
          : mode === "videos"
            ? "Create a video"
            : "Write a post"}
      </Link>
    </div>
  );
}
