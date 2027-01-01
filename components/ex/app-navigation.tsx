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
import { Brand } from "./brand";
import { subscribeNotifications } from "@/lib/firebase/realtime";
import "./app-navigation.css";
import {SWIPE_TABS,swipeDestination} from "@/lib/swipe-navigation";
export function AppNavigation({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth(),
    path = usePathname(), router=useRouter();
  const gesture = useRef<{x:number;y:number;t:number;path:string}|null>(null);
  const navigating=useRef(false);
  useEffect(()=>{
    gesture.current=null;navigating.current=false;
    if(!user?.emailVerified||!profile||!SWIPE_TABS.some(tab=>tab===path))return;
    const i=SWIPE_TABS.findIndex(tab=>tab===path);
    for(const next of [SWIPE_TABS[i-1],SWIPE_TABS[i+1]])if(next)router.prefetch(next);
  },[path,router,user?.emailVerified,profile?.uid]);
  function start(e:React.TouchEvent<HTMLDivElement>){
    gesture.current=null;
    if(navigating.current||e.touches.length!==1||!matchMedia("(max-width:767px) and (pointer:coarse)").matches||!SWIPE_TABS.some(tab=>tab===path))return;
    const el=e.target instanceof Element?e.target:null,t=e.touches[0];
    if(!el||t.clientX<24||t.clientX>window.innerWidth-24||el.closest("input,textarea,select,button,a,[contenteditable],video,dialog,[role=dialog],[data-no-swipe],.vx-video-card,.vx-comment-sheet,.vn-bar,[data-vn-chat-active=true]")||document.querySelector("dialog[open]")||window.getSelection()?.toString())return;
    for(let node:Element|null=el;node&&node!==e.currentTarget;node=node.parentElement){if(node.scrollWidth>node.clientWidth+4&&/auto|scroll/.test(getComputedStyle(node).overflowX))return;}
    gesture.current={x:t.clientX,y:t.clientY,t:performance.now(),path};
  }
  function move(e:React.TouchEvent<HTMLDivElement>){
    const g=gesture.current,t=e.touches[0];if(!g)return;
    if(e.touches.length!==1||!t||(Math.abs(t.clientY-g.y)>20&&Math.abs(t.clientY-g.y)>Math.abs(t.clientX-g.x)))gesture.current=null;
  }
  function end(e:React.TouchEvent<HTMLDivElement>){
    const g=gesture.current,t=e.changedTouches[0];gesture.current=null;
    if(!g||!t||g.path!==path||e.touches.length||navigating.current)return;
    const target=swipeDestination(path,t.clientX-g.x,t.clientY-g.y,performance.now()-g.t);
    if(target){navigating.current=true;router.push(target);window.setTimeout(()=>{navigating.current=false},950);}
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
  if (
    !user?.emailVerified ||
    !profile ||
    profile.suspended ||
    /^\/(ai|login|signup|admin|verify-email|messages\/ai|groups\/|reels|offline)(\/|$)/.test(
      path,
    ) ||
    path.startsWith("/groups/") || path.startsWith("/compose/") ||
    path === "/"
  )
    return <>{children}</>;
  const primary = [
    ["/home", "Home", House],
    ["/explore", "Search", Search],
    ["/compose", "Create", Plus],
    ["/messages", "Inbox", Mail],
  ] as const;
  const secondary = [
    ["/notifications", "Notifications", Bell],
    ["/vx/" + encodeURIComponent(profile.username), "Profile", UserRound],
    ["/i/bookmarks", "Bookmarks", Bookmark],
    ["/drafts", "Drafts", NotebookPen],
    ["/groups", "Groups", Users],
    ["/analytics", "Analytics", ChartNoAxesCombined],
    ["/settings", "Settings", Settings2],
    ["/help", "Help", LifeBuoy],
  ] as const;
  return (
    <div className="vn-shell" onContextMenu={e=>{if(matchMedia("(pointer:coarse)").matches&&e.target instanceof Element&&e.target.closest(".vn-bar,.vn-more-page")&&!e.target.closest("input,textarea,[contenteditable=true]"))e.preventDefault();}} onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={()=>{gesture.current=null;}}>
      <nav aria-label="App navigation" className="vn-bar">
        {primary.map(([href, label, Icon]) => (
          <Link
            key={href}
            aria-label={label}
            href={href}
            aria-current={path === href ? "page" : undefined}
          >
            <Icon strokeWidth={2} />
            <span>{label}</span>
          </Link>
        ))}
        <Link href="/more"
          aria-label="More"
          className="vn-more"
          aria-current={path==="/more"?"page":undefined}
        >
          <Ellipsis />
          <span>More</span>
          {unread > 0 && <i aria-label={`${unread} unread notifications`}>{unread > 99 ? "99+" : unread}</i>}
        </Link>
      </nav>
      {path==="/more"?<main className="vn-more-page" aria-label="More destinations">
        <div>
          <header>
            <Brand />
            <h1>More</h1>
          </header>
          <section>
            {secondary.map(([href, label, Icon]) => (
              <Link
                key={href}
                href={href}
              >
                <Icon />
                {label}
                {href === "/notifications" && unread > 0 && <span className="vn-menu-badge">{unread > 99 ? "99+" : unread}</span>}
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
      </main>:children}
    </div>
  );
}
