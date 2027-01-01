"use client";
import { useEffect } from "react";
import { returnPath } from "@/lib/destination";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { ShieldAlert } from "lucide-react";
import { signOut } from "firebase/auth";
import { Brand } from "./brand";
import { useAuth } from "./auth-provider";
import { auth } from "@/lib/firebase/client";
const publicPaths = ["/login", "/signup", "/legal", "/help", "/offline"];
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, profile, loading, failed, retry } = useAuth(),
    path = usePathname(),
    router = useRouter();
  const isPublic =
    path === "/" ||
    publicPaths.some((x) => path === x || path.startsWith(`${x}/`));
  useEffect(() => {
    if (loading || failed) return;
    const next = returnPath(
      new URLSearchParams(window.location.search).get("next"),
    );
    if (!user && !isPublic)
      router.replace(
        `/login?next=${encodeURIComponent(path + window.location.search)}`,
      );
    else if (
      user &&
      !user.emailVerified &&
      path !== "/verify-email" &&
      (!isPublic || path === "/" || path === "/login" || path === "/signup")
    )
      router.replace(
        "/verify-email?next=" +
          encodeURIComponent(isPublic ? next : path + window.location.search),
      );
    else if (
      user &&
      user.emailVerified &&
      !profile?.suspended &&
      (path === "/" ||
        path === "/login" ||
        path === "/signup" ||
        path === "/verify-email")
    )
      router.replace(next);
  }, [failed, loading, user, profile?.suspended, isPublic, path, router]);
  if (
    failed &&
    !["/help", "/offline"].includes(path) &&
    !path.startsWith("/legal")
  )
    return (
      <main className="vx-failed">
        <section>
          <Brand />
          <h1>We couldn’t load your account</h1>
          <p>
            Check your connection and retry. Your saved posts and messages
            haven’t been changed.
          </p>
          <button onClick={retry}>Try again</button>
          {user && (
            <button
              onClick={() => {
                if (auth) void signOut(auth).then(retry);
              }}
            >
              Sign out
            </button>
          )}
          <Link href="/help">Get help</Link>
        </section>
      </main>
    );
  if (
    profile?.suspended &&
    (!isPublic || path === "/" || path === "/login" || path === "/signup")
  )
    return (
      <main className="grid min-h-screen place-items-center p-5">
        <section className="w-full max-w-lg rounded-[34px] border bg-background/80 p-8 text-center shadow-2xl backdrop-blur-3xl">
          <ShieldAlert className="mx-auto size-12" />
          <h1 className="mt-5 text-3xl font-black">Account suspended</h1>
          <p className="mt-3 text-muted-foreground">
            This VAYROX account is temporarily restricted. You can still open
            Help & Support to contact the team.
          </p>
          <div className="mt-7 flex justify-center gap-3">
            <Link
              href="/help"
              className="rounded-full bg-foreground px-5 py-3 font-bold text-background"
            >
              Get help
            </Link>
            <button
              onClick={() => auth && signOut(auth)}
              className="rounded-full border px-5 py-3"
            >
              Sign out
            </button>
          </div>
        </section>
      </main>
    );
  if (
    (loading && !isPublic) ||
    (!user && !isPublic) ||
    (user && !user.emailVerified && path !== "/verify-email" && !isPublic) ||
    (user &&
      user.emailVerified &&
      !profile?.suspended &&
      (path === "/" ||
        path === "/login" ||
        path === "/signup" ||
        path === "/verify-email"))
  )
    return (
      <div className="grid min-h-screen place-items-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center gap-5"
        >
          <Brand />
          <span className="vayxo-loader" aria-label="Loading">
            <i />
            <i />
            <i />
          </span>
        </motion.div>
      </div>
    );
  return children;
}
