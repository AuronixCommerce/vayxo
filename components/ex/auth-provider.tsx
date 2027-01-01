"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth, firebaseConfigured } from "@/lib/firebase/client";
import {
  getProfileByUsername,
  subscribeProfile,
  upsertProfile,
  type UserProfile,
} from "@/lib/firebase/realtime";
import { validateUsername } from "@/lib/usernames";

type AuthState = {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  configured: boolean;
  failed: boolean;
  retry: () => void;
};
const Context = createContext<AuthState>({
  user: null,
  profile: null,
  loading: true,
  configured: firebaseConfigured,
  failed: false,
  retry: () => {},
});
let registration: { name: string; handle: string; email: string } | null = null;
export function registerDetails(value: typeof registration) {
  registration = value;
}
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null),
    [profile, setProfile] = useState<UserProfile | null>(null),
    [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const client = auth;
    if (!client) {
      setLoading(false);
      return;
    }
    let off = () => {},
      generation = 0,
      closed = false;
    const fail = () => {
      if (!closed) {
        setFailed(true);
        setLoading(false);
      }
    };
    let timer = setTimeout(fail, 15000);
    const unsubscribe = onAuthStateChanged(
      client,
      (u) => {
        const current = ++generation;
        const valid = () => !closed && current === generation;
        clearTimeout(timer);
        off();
        setUser(u);
        setProfile(null);
        setFailed(false);
        if (!u) {
          setLoading(false);
          return;
        }
        setLoading(true);
        timer = setTimeout(fail, 15000);
        let creating = false;
        const requested =
          registration && registration.email === u.email?.toLowerCase()
            ? registration
            : null;
        registration = null;
        off = subscribeProfile(
          u.uid,
          async (p) => {
            if (!valid()) return;
            if (p) {
              clearTimeout(timer);
              setProfile(p);
              setFailed(false);
              setLoading(false);
              return;
            }
            if (creating) return;
            creating = true;
            try {
              const fallback =
                "user_" +
                u.uid
                  .toLowerCase()
                  .replace(/[^a-z0-9]/g, "")
                  .slice(0, 12);
              let handle = requested?.handle || fallback;
              if (validateUsername(handle)) handle = fallback;
              const claimed = await getProfileByUsername(handle);
              if (!valid()) return;
              if (claimed && claimed.uid !== u.uid) handle = fallback;
              const next: UserProfile = {
                uid: u.uid,
                username: handle,
                displayName: (requested?.name || u.displayName || handle).slice(
                  0,
                  60,
                ),
                bio: "",
                accountVisibility: "public",
                ...(u.photoURL ? { avatarUrl: u.photoURL } : {}),
              };
              await upsertProfile(next, true);
            } catch {
              if (valid()) fail();
            }
          },
          () => {
            if (valid()) fail();
          },
        );
      },
      fail,
    );
    return () => {
      closed = true;
      clearTimeout(timer);
      off();
      unsubscribe();
    };
  }, [attempt]);
  return (
    <Context.Provider
      value={{
        user,
        profile,
        loading,
        configured: firebaseConfigured,
        failed,
        retry: () => {
          setFailed(false);
          setLoading(true);
          retry((v) => v + 1);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useAuth = () => useContext(Context);
