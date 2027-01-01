"use client";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { usePathname } from "next/navigation";
import {useEffect,useRef} from "react";
import {swipeDirection} from "@/lib/swipe-navigation";
export function RouteShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const previous=useRef(path);
  const direction=swipeDirection(previous.current,path);
  useEffect(()=>{previous.current=path},[path]);
  const appSurface=/^\/(home|explore|compose|messages|more|reels|vx|post|i|groups|notifications|drafts|ai|hashtag|lists)(\/|$)/.test(path);
  useEffect(()=>{
    if(!appSurface)return;
    const stopNativeMenu=(event:MouseEvent)=>{
      if(!matchMedia("(pointer:coarse)").matches)return;
      const target=event.target instanceof Element?event.target:null;
      if(target?.closest(".vx-app-touch")&&!target.closest("input,textarea,[contenteditable=true],[data-allow-selection]"))event.preventDefault();
    };
    document.addEventListener("contextmenu",stopNativeMenu);
    return()=>document.removeEventListener("contextmenu",stopNativeMenu);
  },[appSurface]);
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={path}
          className={appSurface?"vx-app-touch":undefined}
          initial={{ opacity: 0, x: direction*24, y: direction?0:4 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, y: -2 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
      <motion.div
        key={`${path}-progress`}
        className="vx-progress pointer-events-none fixed left-0 top-0 z-[100] h-[2px] bg-foreground"
        initial={{ width: "0%", opacity: 1 }}
        animate={{ width: ["0%", "42%", "78%", "100%"], opacity: [1, 1, 1, 0] }}
        transition={{ duration: 0.7, times: [0, 0.25, 0.7, 1] }}
      />
    </MotionConfig>
  );
}
