"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  House,
  Compass,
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
  X,
  Sparkles,
} from "lucide-react";
import { useAuth } from "./auth-provider";
import { Brand } from "./brand";
import { subscribeNotifications } from "@/lib/firebase/realtime";
import "./app-navigation.css";
export function AppNavigation({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth(),
    path = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const [unread, count] = useState(0),
    [owner, setOwner] = useState(false);
  useEffect(() => {
    menu.current?.close();
  }, [path]);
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
  if (
    !user?.emailVerified ||
    !profile ||
    profile.suspended ||
    /^\/(ai|login|signup|admin|verify-email|messages|groups\/|compose|offline)(\/|$)/.test(
      path,
    ) ||
    path.startsWith("/groups/") ||
    path === "/"
  )
    return <>{children}</>;
  const primary = [
    ["/home", "Home", House],
    ["/explore", "Explore", Compass],
    ["/compose/post", "Create", Plus],
    ["/ai", "AI", Sparkles],
    ["/messages", "Inbox", Mail],
    ["/notifications", "Alerts", Bell],
  ] as const;
  const secondary = [
    ["/vx/" + encodeURIComponent(profile.username), "Profile", UserRound],
    ["/i/bookmarks", "Bookmarks", Bookmark],
    ["/drafts", "Drafts", NotebookPen],
    ["/groups", "Groups", Users],
    ["/analytics", "Analytics", ChartNoAxesCombined],
    ["/settings", "Settings", Settings2],
    ["/help", "Help", LifeBuoy],
  ] as const;
  return (
    <div className="vn-shell">
      <nav aria-label="App navigation" className="vn-bar">
        <Link className="vn-brand" href="/home" aria-label="VAYROX">
          <Brand compact />
        </Link>
        {primary.map(([href, label, Icon]) => (
          <Link
            key={href}
            aria-label={label}
            href={href}
            aria-current={path === href ? "page" : undefined}
          >
            <Icon strokeWidth={2} />
            <span>{label}</span>
            {href === "/notifications" && unread > 0 && (
              <i>{unread > 99 ? "99+" : unread}</i>
            )}
          </Link>
        ))}
        <button
          aria-label="More"
          className="vn-more"
          onClick={() => menu.current?.showModal()}
        >
          <Ellipsis />
          <span>More</span>
        </button>
      </nav>
      <dialog
        ref={menu}
        aria-label="More destinations"
        className="vn-menu"
        onClick={(e) => {
          if (e.target === menu.current) menu.current.close();
        }}
      >
        <div>
          <header>
            <Brand />
            <button
              aria-label="Close menu"
              onClick={() => menu.current?.close()}
            >
              <X size={19} />
            </button>
          </header>
          <section>
            {secondary.map(([href, label, Icon]) => (
              <Link
                key={href}
                href={href}
                onClick={() => menu.current?.close()}
              >
                <Icon />
                {label}
              </Link>
            ))}
            {owner && (
              <Link href="/admin">
                <ShieldCheck />
                Admin
              </Link>
            )}
          </section>
        </div>
      </dialog>
      {children}
    </div>
  );
}
