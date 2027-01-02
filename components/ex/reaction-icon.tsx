"use client";
import { useMotionPreference } from "./use-motion-preference";
import { useRef, useEffect } from "react";
import { motion } from "framer-motion";
export type ReactionKind =
  "comment" | "repost" | "like" | "share" | "bookmark" | "quote";
export function ReactionIcon({
  kind,
  active = false,
  className = "size-5",
}: {
  kind: ReactionKind;
  active?: boolean;
  className?: string;
}) {
  const reduced = useMotionPreference(),
    previous = useRef(active),
    icon = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (active && !previous.current && !reduced) {
      icon.current?.animate(
        [
          { transform: "scale(.78)" },
          { transform: "scale(1.32) rotate(-9deg)", offset: 0.42 },
          { transform: "scale(.94)", offset: 0.72 },
          { transform: "scale(1)" },
        ],
        { duration: 370, easing: "ease-out" },
      );
    }
    previous.current = active;
  }, [active, reduced]);
  return (
    <motion.svg
      ref={icon}
      viewBox="0 0 24 24"
      fill={
        active && (kind === "like" || kind === "bookmark")
          ? "currentColor"
          : "none"
      }
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      whileTap={
        reduced
          ? undefined
          : { scale: 0.75, rotate: kind === "repost" ? -16 : 0 }
      }
      transition={{ duration: 0.25 }}
    >
      {kind === "comment" ? (
        <path d="M20.6 11.5a8.6 8.6 0 0 1-8.8 8.2c-1.4 0-2.7-.3-3.9-.9l-4.6 1.3 1.5-4.1a8.1 8.1 0 0 1-1.7-4.5 8.7 8.7 0 0 1 8.8-8.4 8.7 8.7 0 0 1 8.7 8.4Z" />
      ) : kind === "like" ? (
        <path d="M12 20.3 4.4 13a5.2 5.2 0 0 1 0-7.5c2.2-2.1 5.4-1.8 7.6.7 2.2-2.5 5.4-2.8 7.6-.7a5.2 5.2 0 0 1 0 7.5L12 20.3Z" />
      ) : kind === "repost" ? (
        <>
          <path
            d="M4 9V7.3A4.3 4.3 0 0 1 8.3 3H17l-2.8-2.2M17 3l-2.8 2.6M20 15v1.7A4.3 4.3 0 0 1 15.7 21H7l2.8-2.6M7 21l2.8 2.2"
            transform="translate(0 1.1) scale(1 .9)"
          />
          <path d="M4 9l-2-2m2 2 2-2M20 15l2 2m-2-2-2 2" />
        </>
      ) : kind === "share" ? (
        <>
          <path d="m3.1 10.6 17.8-7.2-5.1 17.4-4.6-7-8.1-3.2Z" />
          <path d="m11.1 13.8 9.8-10.4" />
        </>
      ) : kind === "bookmark" ? (
        <path d="M7 3.4h10a2 2 0 0 1 2 2v15.2l-7-4.4-7 4.4V5.4a2 2 0 0 1 2-2Z" />
      ) : (
        <>
          <path d="M6 4h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-7l-5 2v-2a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" />
          <path d="M7 9h4l-2 4m5-4h4l-2 4" />
        </>
      )}
    </motion.svg>
  );
}
