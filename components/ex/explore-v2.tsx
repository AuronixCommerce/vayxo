"use client";
import { BadgeCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Clock3,
  Flame,
  Search,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import {
  subscribeReactionCounts,
  subscribeReplyCounts,
  subscribeUserReactions,
  subscribeUsers,
  type RealtimePost,
  type UserProfile,
} from "@/lib/firebase/realtime";
import { subscribeProductTimeline } from "@/lib/firebase/product";
import { useAuth } from "./auth-provider";
import { resolvePostAuthor } from "@/lib/post-author";
import { SocialPostCard } from "./social-post-card";
import { PageSkeleton } from "./vayrox-overlays";
const safe = (v: unknown) => (typeof v === "string" ? v : "");
export function ExploreV2() {
  const router = useRouter(),
    params = useSearchParams(),
    { user } = useAuth(),
    [posts, setPosts] = useState<RealtimePost[]>([]),
    [users, setUsers] = useState<UserProfile[]>([]),
    [q, setQ] = useState(params.get("q") || ""),
    [tab, setTab] = useState<"trending" | "latest" | "people" | "media">(
      "trending",
    ),
    [recent, setRecent] = useState<string[]>([]),
    [loading, setLoading] = useState(true),
    eng = useEngagement();
  useEffect(() => {
    setLoading(true);
    const a = subscribeProductTimeline(
        user?.uid,
        (x) => {
          setPosts((Array.isArray(x) ? x : []).filter((p) => p && !p.replyTo));
          setLoading(false);
        },
        200,
      ),
      b = subscribeUsers((x) =>
        setUsers(Array.isArray(x) ? x.filter(Boolean) : []),
      );
    try {
      const rows = JSON.parse(
        localStorage.getItem("vayrox-recent-searches:" + user?.uid) || "[]",
      );
      setRecent(
        Array.isArray(rows)
          ? rows.filter((v) => typeof v === "string").slice(0, 8)
          : [],
      );
    } catch {}
    return () => {
      a();
      b();
    };
  }, [user?.uid]);
  function remember(v: string) {
    const clean = v.trim();
    if (!clean) return;
    const next = [clean, ...recent.filter((x) => x !== clean)].slice(0, 8);
    setRecent(next);
    try {
      localStorage.setItem(
        "vayrox-recent-searches:" + user?.uid,
        JSON.stringify(next),
      );
    } catch {}
  }
  const authorProfiles = useMemo(() => new Map(users.map(p => [p.uid, p])), [users]);
  const term = q.trim().toLowerCase(),
    hashtags = useMemo(() => {
      const m = new Map<string, number>();
      posts
        .flatMap((p) => safe(p.text).match(/#[\p{L}\d_]+/gu) || [])
        .forEach((t) => m.set(t, (m.get(t) || 0) + 1));
      return [...m].sort((a, b) => b[1] - a[1]).slice(0, 18);
    }, [posts]),
    foundPeople = users
      .filter(
        (x) =>
          x &&
          !x.suspended &&
          (!term ||
            `${safe(x.displayName)} ${safe(x.username)} ${safe(x.bio)}`
              .toLowerCase()
              .includes(term)),
      )
      .slice(0, 30),
    foundPosts = posts.filter((p) => {
      const author = resolvePostAuthor(p, authorProfiles.get(p.authorId));
      return !term || `${safe(p.text)} ${author.name} ${author.username}`.toLowerCase().includes(term);
    }),
    shown =
      tab === "media"
        ? foundPosts.filter((p) => Array.isArray(p.media) && p.media.length)
        : foundPosts;
  return (
    <main className="vx-discover mx-auto min-h-[100dvh] max-w-3xl border-x bg-background/60">
      <header className="vn-floating-header sticky top-0 z-30 border-b bg-background/88 px-4 py-3 backdrop-blur-3xl">
        <div className="flex items-center gap-3">
          <button
            aria-label="Go back"
            onClick={() =>
              window.history.length > 1 ? router.back() : router.push("/home")
            }
            className="rounded-full p-2 hover:bg-secondary"
          >
            <ArrowLeft className="size-5" />
          </button>
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-secondary px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") remember(q);
              }}
              aria-label="Search VAYROX"
              placeholder="Search VAYROX"
              className="h-11 w-full bg-transparent outline-none"
            />
            {q && (
              <button aria-label="Clear search" onClick={() => setQ("")}>
                <X className="size-4" />
              </button>
            )}
          </label>
        </div>
        <nav className="mt-3 grid grid-cols-4">
          {(["trending", "latest", "people", "media"] as const).map((x) => (
            <button
              key={x}
              aria-pressed={tab === x}
              onClick={() => setTab(x)}
              className="relative py-3 text-xs font-bold capitalize"
            >
              {x}
              {tab === x && (
                <motion.span
                  layoutId="explore-v2-tab"
                  className="absolute inset-x-4 bottom-0 h-[3px] rounded-full bg-foreground"
                />
              )}
            </button>
          ))}
        </nav>
      </header>
      {loading ? (
        <PageSkeleton rows={6} />
      ) : (
        <>
          {!term && recent.length > 0 && (
            <section className="border-b p-4">
              <div className="flex items-center">
                <h2 className="text-sm font-black">Recent searches</h2>
                <button
                  onClick={() => {
                    setRecent([]);
                    try {
                      localStorage.removeItem(
                        "vayrox-recent-searches:" + user?.uid,
                      );
                    } catch {}
                  }}
                  className="ml-auto text-xs text-muted-foreground"
                >
                  Clear
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {recent.map((x) => (
                  <button
                    key={x}
                    onClick={() => {
                      setQ(x);
                      remember(x);
                    }}
                    className="flex items-center gap-1 rounded-full bg-secondary px-3 py-2 text-xs font-bold"
                  >
                    <Clock3 className="size-3" />
                    {x}
                  </button>
                ))}
              </div>
            </section>
          )}
          {tab === "trending" && !term ? (
            <section className="vx-trends">
              <div className="vx-trends-title flex items-center gap-2 px-5 py-4">
                <Flame className="size-5" />
                <h2 className="text-xl font-black">Trending now</h2>
                <span className="ml-auto text-xs">
                  {hashtags.length} {hashtags.length === 1 ? "topic" : "topics"}
                </span>
              </div>
              {hashtags.length ? (
                hashtags.map(([tag, n], i) => (
                  <Link
                    href={`/hashtag/${encodeURIComponent(tag.slice(1))}`}
                    key={tag}
                    className="flex items-center gap-4 border-b px-5 py-4 hover:bg-secondary/40"
                  >
                    <span className="grid size-9 place-items-center rounded-xl bg-secondary text-xs font-black">
                      {i + 1}
                    </span>
                    <div>
                      <b className="text-lg">{tag}</b>
                      <p className="text-xs text-muted-foreground">
                        {n} recent {n === 1 ? "post" : "posts"}
                      </p>
                    </div>
                    <TrendingUp className="ml-auto size-4 text-muted-foreground" />
                  </Link>
                ))
              ) : (
                <Empty text="Trends will appear as hashtags gain activity." />
              )}
            </section>
          ) : tab === "people" ? (
            <section>
              {foundPeople.length ? (
                foundPeople.map((p) => <Person key={p.uid} p={p} />)
              ) : (
                <Empty text="No people match this search." />
              )}
            </section>
          ) : (
            <section>
              {shown.length ? (
                shown.map((p) => (
                  <SocialPostCard
                    key={p.id}
                    post={p}
                    author={users.find((x) => x.uid === p.authorId)}
                    {...eng.props(p.id)}
                  />
                ))
              ) : (
                <Empty
                  text={
                    tab === "media"
                      ? "No media posts match this search."
                      : "No posts match this search."
                  }
                />
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
export function HashtagV2({ tag }: { tag: string }) {
  const router = useRouter(),
    { user } = useAuth(),
    [posts, setPosts] = useState<RealtimePost[]>([]),
    [users, setUsers] = useState<UserProfile[]>([]),
    [tab, setTab] = useState<"top" | "latest" | "media">("top"),
    [loading, setLoading] = useState(true),
    eng = useEngagement();
  useEffect(() => {
    setLoading(true);
    const a = subscribeProductTimeline(
        user?.uid,
        (x) => {
          setPosts((Array.isArray(x) ? x : []).filter((p) => p && !p.replyTo));
          setLoading(false);
        },
        240,
      ),
      b = subscribeUsers((x) =>
        setUsers(Array.isArray(x) ? x.filter(Boolean) : []),
      );
    return () => {
      a();
      b();
    };
  }, [user?.uid]);
  const clean = decodeURIComponent(tag).replace(/^#/, "").toLowerCase(),
    matched = posts.filter((p) =>
      (safe(p.text).match(/#[\p{L}\d_]+/gu) || []).some(
        (x) => x.slice(1).toLowerCase() === clean,
      ),
    ),
    shown = (
      tab === "media" ? matched.filter((p) => p.media?.length) : [...matched]
    ).sort((a, b) =>
      tab === "top"
        ? (eng.likes[b.id] || 0) +
          (eng.reposts[b.id] || 0) -
          ((eng.likes[a.id] || 0) + (eng.reposts[a.id] || 0))
        : b.createdAt - a.createdAt,
    );
  return (
    <main className="vx-discover mx-auto min-h-[100dvh] max-w-2xl border-x">
      <header className="vn-floating-header sticky top-0 z-30 border-b bg-background/88 backdrop-blur-3xl">
        <div className="flex h-16 items-center gap-3 px-4">
          <button
            aria-label="Go back"
            onClick={() =>
              window.history.length > 1 ? router.back() : router.push("/home")
            }
            className="rounded-full p-2 hover:bg-secondary"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div>
            <h1 className="text-xl font-black">#{clean}</h1>
            <p className="text-xs text-muted-foreground">
              {loading ? "Loading…" : `${matched.length} posts`}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3">
          {(["top", "latest", "media"] as const).map((x) => (
            <button
              key={x}
              aria-pressed={tab === x}
              onClick={() => setTab(x)}
              className="relative py-3 text-sm font-bold capitalize"
            >
              {x}
              {tab === x && (
                <motion.span
                  layoutId="hashtag-v2-tab"
                  className="absolute inset-x-8 bottom-0 h-[3px] rounded-full bg-foreground"
                />
              )}
            </button>
          ))}
        </div>
      </header>
      {loading ? (
        <PageSkeleton rows={6} />
      ) : shown.length ? (
        shown.map((p) => (
          <SocialPostCard
            key={p.id}
            post={p}
            author={users.find((x) => x.uid === p.authorId)}
            {...eng.props(p.id)}
          />
        ))
      ) : (
        <Empty text={`No ${tab} posts for #${clean} yet.`} />
      )}
    </main>
  );
}
function useEngagement() {
  const { user } = useAuth(),
    [likeCounts, setLikeCounts] = useState<Record<string, number>>({}),
    [repostCounts, setRepostCounts] = useState<Record<string, number>>({}),
    [replyCounts, setReplyCounts] = useState<Record<string, number>>({}),
    [liked, setLiked] = useState(new Set<string>()),
    [reposted, setReposted] = useState(new Set<string>()),
    [bookmarked, setBookmarked] = useState(new Set<string>());
  useEffect(() => {
    const a = subscribeReactionCounts("likes", setLikeCounts),
      b = subscribeReactionCounts("reposts", setRepostCounts),
      c = subscribeReplyCounts(setReplyCounts);
    return () => {
      a();
      b();
      c();
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    const a = subscribeUserReactions(user.uid, "likes", setLiked),
      b = subscribeUserReactions(user.uid, "reposts", setReposted),
      c = subscribeUserReactions(user.uid, "bookmarks", setBookmarked);
    return () => {
      a();
      b();
      c();
    };
  }, [user]);
  return {
    likes: likeCounts,
    reposts: repostCounts,
    props: (id: string) => ({
      likeCount: likeCounts[id] || 0,
      repostCount: repostCounts[id] || 0,
      replyCount: replyCounts[id] || 0,
      liked: liked.has(id),
      reposted: reposted.has(id),
      bookmarked: bookmarked.has(id),
    }),
  };
}
function Person({ p }: { p: UserProfile }) {
  const n = safe(p.displayName) || safe(p.username) || "VAYROX user",
    u = safe(p.username) || "user";
  return (
    <Link
      href={`/vx/${encodeURIComponent(u)}`}
      className="flex items-center gap-3 border-b p-4 hover:bg-secondary/40"
    >
      <span className="grid size-11 place-items-center overflow-hidden rounded-full bg-secondary text-xs font-black">
        {p.avatarUrl ? (
          <img src={p.avatarUrl} alt="" className="size-full object-cover" />
        ) : (
          n.slice(0, 2).toUpperCase()
        )}
      </span>
      <div className="min-w-0">
        <b className="block truncate">
          {n}
          {p.verified && p.verificationBadge === "issued-v2" && (
            <BadgeCheck
              size={17}
              aria-label="Verified"
              className="vx-trusted"
            />
          )}
        </b>
        <span className="text-sm text-muted-foreground">@{u}</span>
        {p.bio && <p className="mt-1 line-clamp-2 text-sm">{p.bio}</p>}
      </div>
      <Users className="ml-auto size-4 text-muted-foreground" />
    </Link>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <div className="px-8 py-24 text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}
