"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  House,
  Search,
  Bell,
  Mail,
  Plus,
  Ellipsis,
  UserRound,
  Bookmark,
  ChartNoAxesCombined,
  Settings2,
  ShieldCheck,
  Users,
  LifeBuoy,
  NotebookPen,
} from "lucide-react";
import { useAuth } from "./auth-provider";
import { AiMark } from "./ai-mark";
import { RouteShell } from "./route-shell";
import { motion, MotionConfig } from "framer-motion";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { useMotionPreference } from "./use-motion-preference";
import { subscribeNotifications } from "@/lib/firebase/realtime";
import "./app-navigation.css";
import { SWIPE_TABS, swipeDestination } from "@/lib/swipe-navigation";
export function AppNavigation({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth(),
    path = usePathname(),
    router = useRouter();
  const gesture = useRef<{
    x: number;
    y: number;
    t: number;
    path: string;
  } | null>(null);
  const navigating = useRef(false);
  useEffect(() => {
    gesture.current = null;
    navigating.current = false;
    if (
      !user?.emailVerified ||
      !profile ||
      !SWIPE_TABS.some((tab) => tab === path)
    )
      return;
    const i = SWIPE_TABS.findIndex((tab) => tab === path);
    for (const next of [SWIPE_TABS[i - 1], SWIPE_TABS[i + 1]])
      if (next) router.prefetch(next);
  }, [path, router, user?.emailVerified, profile?.uid]);
  function start(e: React.TouchEvent<HTMLDivElement>) {
    gesture.current = null;
    if (
      navigating.current ||
      e.touches.length !== 1 ||
      !matchMedia("(max-width:767px) and (pointer:coarse)").matches ||
      !SWIPE_TABS.some((tab) => tab === path)
    )
      return;
    const el = e.target instanceof Element ? e.target : null,
      t = e.touches[0];
    if (
      !el ||
      t.clientX < 24 ||
      t.clientX > window.innerWidth - 24 ||
      el.closest(
        "input,textarea,select,button,a,[contenteditable],video,dialog,[role=dialog],[data-no-swipe],.vx-video-card,.vx-comment-sheet,.vn-bar,[data-vn-chat-active=true]",
      ) ||
      document.querySelector("dialog[open]") ||
      window.getSelection()?.toString()
    )
      return;
    for (
      let node: Element | null = el;
      node && node !== e.currentTarget;
      node = node.parentElement
    ) {
      if (
        node.scrollWidth > node.clientWidth + 4 &&
        /auto|scroll/.test(getComputedStyle(node).overflowX)
      )
        return;
    }
    gesture.current = {
      x: t.clientX,
      y: t.clientY,
      t: performance.now(),
      path,
    };
  }
  function move(e: React.TouchEvent<HTMLDivElement>) {
    const g = gesture.current,
      t = e.touches[0];
    if (!g) return;
    if (
      e.touches.length !== 1 ||
      !t ||
      (Math.abs(t.clientY - g.y) > 20 &&
        Math.abs(t.clientY - g.y) > Math.abs(t.clientX - g.x))
    )
      gesture.current = null;
  }
  function end(e: React.TouchEvent<HTMLDivElement>) {
    const g = gesture.current,
      t = e.changedTouches[0];
    gesture.current = null;
    if (!g || !t || g.path !== path || e.touches.length || navigating.current)
      return;
    const target = swipeDestination(
      path,
      t.clientX - g.x,
      t.clientY - g.y,
      performance.now() - g.t,
    );
    if (target) {
      navigating.current = true;
      router.push(target);
      window.setTimeout(() => {
        navigating.current = false;
      }, 950);
    }
  }
  const [unread, count] = useState(0),
    [owner, setOwner] = useState(false);
  useEffect(() => {
    let live = true;
    setOwner(false);
    count(0);
    if (!user?.emailVerified || profile?.suspended) return;
    void user
      .getIdToken()
      .then((token) =>
        fetch("/api/moderation", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          body: JSON.stringify({ op: "status" }),
        }),
      )
      .then((r) => r.json())
      .then((r) => {
        if (live) setOwner(r.owner === true);
      })
      .catch(() => {});
    const off = subscribeNotifications(user.uid, (rows) =>
      count(rows.filter((x) => !x.read).length),
    );
    return () => {
      live = false;
      off();
    };
  }, [user, profile?.suspended]);
  const reduced = useMotionPreference();
  const shell = useRef<HTMLDivElement>(null);
  const visible = !!(
    user?.emailVerified &&
    profile &&
    !profile.suspended &&
    !/^\/(login|signup|verify-email|offline)(\/|$)/.test(path) &&
    path !== "/"
  );
  useEffect(() => {
    const el = shell.current,
      vp = window.visualViewport;
    if (!el || !visible || !vp) return;
    let frame = 0;
    function measure() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!el || !vp) return;
        const typing = document.activeElement?.matches(
          "input,textarea,[contenteditable=true]",
        );
        const diff =
          typing && vp.scale === 1
            ? Math.round(window.innerHeight - vp.height - vp.offsetTop)
            : 0;
        el.style.setProperty("--kb", Math.max(0, diff) + "px");
        el.toggleAttribute("data-typing", !!typing && vp.height < 550);
      });
    }
    measure();
    vp.addEventListener("resize", measure);
    vp.addEventListener("scroll", measure);
    document.addEventListener("focusin", measure);
    document.addEventListener("focusout", measure);
    return () => {
      cancelAnimationFrame(frame);
      vp.removeEventListener("resize", measure);
      vp.removeEventListener("scroll", measure);
      document.removeEventListener("focusin", measure);
      document.removeEventListener("focusout", measure);
    };
  }, [visible, path]);
  if (!visible || !profile) return <>{children}</>;
  const active = /^\/(home|reels|post)(\/|$)/.test(path)
    ? "/home"
    : /^\/(explore|hashtag)(\/|$)/.test(path)
      ? "/explore"
      : /^\/compose(\/|$)/.test(path)
        ? "/compose"
        : /^\/(messages|groups|ai)(\/|$)/.test(path)
          ? "/messages"
          : "/more";
  const primary = [
    ["/home", "Home", House],
    ["/explore", "Search", Search],
    ["/compose", "Create", Plus],
    ["/messages", "Inbox", Mail],
    ["/more", "More", Ellipsis],
  ] as const;
  const secondary = [
    ["/notifications", "Notifications", Bell],

    ["/i/bookmarks", "Bookmarks", Bookmark],
    ["/drafts", "Drafts", NotebookPen],
    ["/groups", "Groups", Users],
    ["/analytics", "Analytics", ChartNoAxesCombined],
    ["/settings", "Settings", Settings2],
    ["/help", "Help", LifeBuoy],
  ] as const;
  return (
    <MotionConfig
      reducedMotion={reduced ? "always" : "user"}
      transition={reduced ? { duration: 0 } : undefined}
    >
      <div
        ref={shell}
        data-page={path.split("/")[1]}
        data-route={path}
        className="vn-shell"
        onContextMenu={(e) => {
          if (
            matchMedia("(pointer:coarse)").matches &&
            e.target instanceof Element &&
            e.target.closest(".vn-bar,.vn-more-page") &&
            !e.target.closest("input,textarea,[contenteditable=true]")
          )
            e.preventDefault();
        }}
        onTouchStart={start}
        onTouchMove={move}
        onTouchEnd={end}
        onTouchCancel={() => {
          gesture.current = null;
        }}
      >
        <nav aria-label="App navigation" className="vn-bar">
          {primary.map(([href, label, Icon]) => (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active === href ? "page" : undefined}
            >
              {active === href && (
                <motion.span
                  aria-hidden="true"
                  className="vn-selected"
                  layoutId={reduced ? undefined : "dock-active"}
                  transition={{ type: "spring", stiffness: 470, damping: 36 }}
                />
              )}
              <Icon strokeWidth={active === href ? 2.4 : 1.9} />
              <span>{label}</span>
              {href === "/more" && unread > 0 && (
                <i aria-label={unread + " unread notifications"}>
                  {unread > 99 ? "99+" : unread}
                </i>
              )}
            </Link>
          ))}
          <Link className="vn-wide" href="/messages/ai" aria-label="VAYROX AI">
            <AiMark className="vn-mini" />
            AI
          </Link>
          <Link
            className="vn-wide"
            href={"/vx/" + encodeURIComponent(profile.username)}
            aria-label="My profile"
          >
            {profile.avatarUrl ? (
              <img className="vn-face" src={profile.avatarUrl} alt="" />
            ) : (
              <UserRound />
            )}
            Profile
          </Link>
        </nav>
        {path === "/more" ? (
          <RouteShell>
            <main className="vn-more-page" aria-label="More destinations">
              <h1>More</h1>
              <Link
                className="vn-account"
                href={"/vx/" + encodeURIComponent(profile.username)}
              >
                {profile.avatarUrl ? (
                  <img src={profile.avatarUrl} alt="" />
                ) : (
                  <span>{profile.username.slice(0, 1).toUpperCase()}</span>
                )}
                <div>
                  <b>{profile.displayName || profile.username}</b>
                  <small>@{profile.username}</small>
                </div>
                <ChevronRight />
              </Link>
              <Link className="vn-assistant" href="/messages/ai">
                <AiMark className="vn-assistant-art" />
                <div>
                  <b>VAYROX AI</b>
                  <small>Ask a question or draft a post</small>
                </div>
                <ArrowUpRight />
              </Link>
              <section>
                {secondary.map(([href, label, Icon]) => (
                  <Link key={href} href={href}>
                    <Icon />
                    {label}
                    {href === "/notifications" && unread > 0 && (
                      <span className="vn-menu-badge">
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </Link>
                ))}
                {owner && (
                  <Link href="/admin">
                    <ShieldCheck />
                    Admin
                  </Link>
                )}
              </section>
            </main>
          </RouteShell>
        ) : (
          children
        )}
      </div>
    </MotionConfig>
  );
}
