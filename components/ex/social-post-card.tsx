"use client";
import { BadgeCheck } from "lucide-react";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  X,
  Bookmark,
  Heart,
  Lock,
  MessageCircle,
  Quote,
  Repeat2,
  Share2,
  Users,
} from "lucide-react";
import { motion } from "framer-motion";
import {
  createNotification,
  subscribePost,
  toggleReaction,
  type RealtimePost,
  type UserProfile,
} from "@/lib/firebase/realtime";
import { subscribePostMeta, type PostMeta } from "@/lib/firebase/product";
import { useAuth } from "./auth-provider";
import {isVideoPost} from "@/lib/video-policy";
import { usePostAuthor } from "./use-post-author";
import {VideoPreview} from "./video-preview";
import {ReactionIcon} from "./reaction-icon";
import {CommentSheet} from "./comment-sheet";
import {DeletePostButton} from "./delete-post-button";

const safeText = (value: unknown) => (typeof value === "string" ? value : "");
const safeHandle = (value: unknown, fallback = "user") => {
  const handle = safeText(value).trim();
  return handle || fallback;
};
const safeName = (value: unknown, fallback = "VAYROX user") => {
  const name = safeText(value).trim();
  return name || fallback;
};
const safeMedia = (value: unknown) =>
  Array.isArray(value)
    ? value.filter(
        (item): item is string => typeof item === "string" && Boolean(item),
      )
    : [];

export function SocialPostCard({
  post,
  author,
  likeCount = 0,
  repostCount = 0,
  replyCount = 0,
  liked = false,
  reposted = false,
  bookmarked = false,
  onChanged,
}: {
  post: RealtimePost;
  author?: UserProfile;
  likeCount?: number;
  repostCount?: number;
  replyCount?: number;
  liked?: boolean;
  reposted?: boolean;
  bookmarked?: boolean;
  onChanged?: () => void;
}) {
  const { user, profile } = useAuth();
  const [notice, setNotice] = useState("");
  const [photo, setPhoto] = useState("");
  const [comments,setComments]=useState(false);
  const viewer = useRef<HTMLDialogElement>(null);
  const reactionPending=useRef(false);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 2800);
    return () => clearTimeout(t);
  }, [notice]);
  const [meta, setMeta] = useState<PostMeta>({
    audience: "everyone",
    replyPermission: "everyone",
  });
  const postId = safeText(post?.id);
  const { username, name: authorName, profile: currentAuthor } = usePostAuthor(post, author);
  const text = safeText(post?.text);
  const media = safeMedia(post?.media);
  const quotePostId = safeText(post?.quotePostId);

  useEffect(() => {
    if (!postId) return;
    try {
      return subscribePostMeta(postId, (value) => {
        const audience =
          value?.audience === "followers" ||
          value?.audience === "close_friends" ||
          value?.audience === "only_me"
            ? value.audience
            : "everyone";
        const replyPermission =
          value?.replyPermission === "following" ||
          value?.replyPermission === "mentioned" ||
          value?.replyPermission === "nobody"
            ? value.replyPermission
            : "everyone";
        setMeta({ ...value, audience, replyPermission });
      });
    } catch (error) {
      console.error("VAYROX could not subscribe to post metadata", error);
      return;
    }
  }, [postId]);

  async function react(type: "likes" | "reposts" | "bookmarks") {
    if (!user || !profile) {
      location.href = "/login";
      return;
    }
    if (!postId||reactionPending.current) return;
    reactionPending.current=true;
    try {
      const active = await toggleReaction(user.uid, postId, type);
      if (
        active &&
        type !== "bookmarks" &&
        post.authorId &&
        post.authorId !== user.uid
      ) {
        await createNotification(post.authorId, {
          actorId: user.uid,
          actorName: safeName(
            profile.displayName,
            safeHandle(profile.username),
          ),
          type: type === "likes" ? "like" : "repost",
          postId,
        }).catch(() => {});
      }
      if (type === "bookmarks")
        setNotice(active ? "Saved to bookmarks" : "Bookmark removed");
      // Reaction subscriptions deliver the new state and counts in place. Do not reset the feed.
    } catch {
      setNotice("Could not save this change. Please try again.");
    } finally {reactionPending.current=false;}
  }

  async function share() {
    if (!postId) return;
    const url = `${location.origin}/vx/${encodeURIComponent(username)}/status/${encodeURIComponent(postId)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${authorName} on VAYROX`,
          ...(post.isPrivate ? {} : { text }),
          url,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setNotice("Link copied");
      } else setNotice("Sharing is unavailable in this browser.");
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        setNotice("Could not share this post.");
    }
  }

  const statusHref = postId
    ? `/vx/${encodeURIComponent(username)}/status/${encodeURIComponent(postId)}`
    : "/home";
  const profileHref = `/vx/${encodeURIComponent(username)}`;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="vx-card border-b px-4 py-4 transition hover:bg-secondary/20"
    >
      <div className="flex gap-3">
        <Link href={profileHref} className="shrink-0">
          <Avatar p={currentAuthor} fallback={authorName} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1 text-sm">
            <Link
              href={profileHref}
              className="truncate font-black hover:underline"
            >
              {authorName}
              {currentAuthor?.verified && currentAuthor.verificationBadge === "issued-v2" && (
                <BadgeCheck
                  size={17}
                  aria-label="Verified"
                  className="vx-trusted"
                />
              )}
            </Link>
            <span className="truncate text-muted-foreground">@{username}</span>
            <span className="text-muted-foreground">
              · {time(post?.createdAt)}
            </span>
            {(Boolean(post?.isPrivate) || meta.audience !== "everyone") && (
              <Audience meta={meta} privatePost={Boolean(post?.isPrivate)} />
            )}
            <DeletePostButton post={post} onDeleted={onChanged} className="ml-auto shrink-0"/>
            {meta.editedAt && (
              <span className="ml-auto text-[10px] text-muted-foreground">
                Edited
              </span>
            )}
          </div>

          <div>
            <RichText text={text} href={statusHref} />
            {isVideoPost(post)&&<VideoPreview src={post.videoUrl!} postId={post.id} label={post.text||"Post video"} className="mt-3"/>}
            {media.length ? (
              <div
                className={`mt-3 grid overflow-hidden rounded-2xl border ${media.length > 1 ? "grid-cols-2" : ""}`}
              >
                {media.map((url) => (
                  <button
                    key={url}
                    className="vx-open-photo"
                    aria-label="View full image"
                    onClick={() => {
                      setPhoto(url);
                      viewer.current?.showModal();
                    }}
                  >
                    <img
                      loading="lazy"
                      decoding="async"
                      src={url}
                      alt="Post media"
                      className="max-h-[460px] size-full object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {media.length > 0 && (
            <dialog
              className="vx-viewer"
              ref={viewer}
              aria-label="Full image"
              onClose={() => setPhoto("")}
              onClick={(e) => {
                if (e.target === e.currentTarget) viewer.current?.close();
              }}
            >
              <button
                aria-label="Close image"
                onClick={() => viewer.current?.close()}
              >
                <X size={21} />
              </button>
              {photo && <img src={photo} alt={"Image from @" + username} />}
            </dialog>
          )}
          {quotePostId && <QuotePreview id={quotePostId} />}

          <div className="mt-3 flex max-w-md items-center justify-between text-muted-foreground">
            <Action
              label="Reply"
              count={replyCount}
              onClick={() => setComments(true)}
            >
              <ReactionIcon kind="comment" className="size-[19px]"/>
            </Action>
            <Action
              label="Repost"
              count={repostCount}
              active={reposted}
              onClick={() => react("reposts")}
            >
              <ReactionIcon kind="repost" active={reposted} className="size-[19px]"/>
            </Action>
            <Action
              label="Like"
              count={likeCount}
              active={liked}
              onClick={() => react("likes")}
            >
              <ReactionIcon kind="like" active={liked} className="size-[19px]"/>
            </Action>
            <Link
              href={
                postId
                  ? `/compose/post?quote=${encodeURIComponent(postId)}`
                  : "/compose/post"
              }
              className="rounded-full p-2 hover:bg-secondary"
              aria-label="Quote post"
            >
              <ReactionIcon kind="quote" className="size-[19px]"/>
            </Link>
            <button
              onClick={() => react("bookmarks")}
              className={`vx-reaction-btn rounded-full p-2 hover:bg-secondary ${bookmarked ? "text-foreground" : ""}`}
              aria-pressed={bookmarked}
              aria-label="Bookmark"
            >
              <ReactionIcon kind="bookmark" active={bookmarked} className="size-[19px]"/>
            </button>
            <button
              onClick={share}
              className="vx-reaction-btn rounded-full p-2 hover:bg-secondary"
              aria-label="Share"
            >
              <ReactionIcon kind="share" className="size-[19px]"/>
            </button>
          </div>
        </div>
      </div>
      {comments&&<CommentSheet post={post} onClose={()=>setComments(false)}/>}
      {notice && (
        <p role="status" className="vx-feedback">
          {notice}
        </p>
      )}
    </motion.article>
  );
}

function Action({
  children,
  label,
  count,
  active = false,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  count: number;
  active?: boolean;
  onClick: () => void;
}) {
  const safeCount = Number.isFinite(Number(count)) ? Number(count) : 0;
  return (
    <button
      onClick={onClick}
      className={`vx-reaction-btn flex items-center gap-1 rounded-full p-2 hover:bg-secondary ${active ? "text-foreground" : ""}`}
      aria-pressed={label === "Reply" ? undefined : !!active}
      aria-label={label}
    >
      {children}
      {safeCount > 0 && <span className="text-xs">{safeCount}</span>}
    </button>
  );
}

function Avatar({ p, fallback }: { p?: UserProfile; fallback?: string }) {
  const label = safeName(
    p?.displayName,
    safeName(fallback, safeHandle(p?.username)),
  );
  const avatarUrl = typeof p?.avatarUrl === "string" ? p.avatarUrl : "";
  return (
    <span className="grid size-10 place-items-center overflow-hidden rounded-full bg-secondary text-xs font-black ring-1 ring-border">
      {avatarUrl ? (
        <img src={avatarUrl} alt="" className="size-full object-cover" />
      ) : (
        label.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}

function Audience({
  meta,
  privatePost,
}: {
  meta: PostMeta;
  privatePost?: boolean;
}) {
  const audience =
    meta?.audience === "followers" ||
    meta?.audience === "close_friends" ||
    meta?.audience === "only_me"
      ? meta.audience
      : "everyone";
  const icon =
    audience === "close_friends" ? (
      <Users className="size-3" />
    ) : (
      <Lock className="size-3" />
    );
  return (
    <span
      title={privatePost ? "Followers only" : audience.replace("_", " ")}
      className="ml-1 inline-flex items-center text-muted-foreground"
    >
      {privatePost || audience !== "everyone" ? icon : null}
    </span>
  );
}

function RichText({ text, href }: { text?: string | null; href?: string }) {
  const safe = safeText(text);
  const parts = useMemo(() => safe.split(/([@#][\p{L}\d_]+)/gu), [safe]);
  return (
    <p className="mt-1 whitespace-pre-wrap text-[15.5px] leading-[1.52]">
      {parts.map((part, index) =>
        part.startsWith("@") ? (
          <Link
            key={index}
            href={`/vx/${encodeURIComponent(part.slice(1))}`}
            className="font-semibold underline-offset-2 hover:underline"
          >
            {part}
          </Link>
        ) : part.startsWith("#") ? (
          <Link
            key={index}
            href={`/hashtag/${encodeURIComponent(part.slice(1))}`}
            className="font-semibold underline-offset-2 hover:underline"
          >
            {part}
          </Link>
        ) : href && part ? (
          <Link key={index} href={href}>
            {part}
          </Link>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </p>
  );
}

function QuotePreview({ id }: { id: string }) {
  const [quoted, setQuoted] = useState<RealtimePost | null>(null);
  useEffect(() => {
    if (!id) return;
    try {
      return subscribePost(id, setQuoted);
    } catch (error) {
      console.error("VAYROX could not subscribe to quoted post", error);
      return;
    }
  }, [id]);

  const { username, name: authorName } = usePostAuthor(quoted);
  if (!quoted) {
    return (
      <Link
        href={`/post/${encodeURIComponent(id)}`}
        className="mt-3 block rounded-2xl border p-3 text-sm text-muted-foreground"
      >
        Quoted post unavailable · Open →
      </Link>
    );
  }

  const text = safeText(quoted.text);
  const media = safeMedia(quoted.media);
  const quotedId = safeText(quoted.id) || id;

  return (
    <Link
      href={`/vx/${encodeURIComponent(username)}/status/${encodeURIComponent(quotedId)}`}
      className="mt-3 block rounded-2xl border p-3 transition hover:bg-secondary/40"
    >
      <div className="text-sm">
        <b>{authorName}</b>{" "}
        <span className="text-muted-foreground">@{username}</span>
      </div>
      <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-sm leading-6">
        {text}
      </p>
      {media[0] && (
        <img
          src={media[0]}
          alt="Quoted media"
          className="mt-2 max-h-44 w-full rounded-xl object-cover"
        />
      )}
    </Link>
  );
}

const time = (value: unknown) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return "now";
  const seconds = Math.max(0, Math.floor((Date.now() - numeric) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  const date = new Date(numeric);
  return Number.isNaN(date.getTime())
    ? "now"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};
