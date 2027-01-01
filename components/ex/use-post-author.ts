"use client";

import { useEffect, useState } from "react";
import { subscribeProfile, type RealtimePost, type UserProfile } from "@/lib/firebase/realtime";
import { resolvePostAuthor } from "@/lib/post-author";
import { useAuth } from "./auth-provider";

export function usePostAuthor(post: RealtimePost | null | undefined, supplied?: UserProfile) {
  const { user, profile: own } = useAuth();
  const uid = post?.authorId;
  const suppliedMatches = supplied?.uid === uid && Boolean(uid);
  const [live, setLive] = useState<UserProfile | null>(null);
  useEffect(() => {
    if (!uid || !user || user.uid === uid || suppliedMatches) return;
    let active = true;
    setLive(null);
    const off = subscribeProfile(uid, value => {
      if (active) setLive(value);
    }, () => {
      if (active) setLive(null);
    });
    return () => { active = false; off(); };
  }, [uid, user?.uid, suppliedMatches]);
  const current = !user ? undefined : own?.uid === uid ? own : suppliedMatches ? supplied : live?.uid === uid ? live : undefined;
  return resolvePostAuthor(post, current);
}
