"use client";
import { useState, useEffect } from "react";
import { sendEmailVerification, signOut } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { Brand } from "./brand";
import { useAuth } from "./auth-provider";
import { returnPath } from "@/lib/destination";
export function VerifyEmail() {
  const { user } = useAuth(),
    router = useRouter(),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const id = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);
  async function check(resend = false) {
    if (!user || busy) return;
    setBusy(true);
    setNotice("");
    try {
      await user.reload();
      if (user.emailVerified) {
        await user.getIdToken(true);
        router.replace(
          returnPath(new URLSearchParams(location.search).get("next")),
        );
        return;
      }
      if (resend) {
        await sendEmailVerification(user);
        setCooldown(60);
        setNotice("A new link is on its way. Check your spam folder too.");
      } else
        setNotice(
          "Your email hasn’t been verified yet. Open the link, then try again.",
        );
    } catch {
      setNotice(
        "Couldn’t reach the verification service. Wait a moment and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="vx-failed">
      <section>
        <Brand />
        <MailCheck size={36} />
        <h1>Verify your email</h1>
        <p>
          Open the verification link sent to <b>{user?.email}</b>. You can
          request another link here.
        </p>
        <button disabled={busy} onClick={() => check()}>
          I verified my email
        </button>
        <button disabled={busy || cooldown > 0} onClick={() => check(true)}>
          {cooldown ? "Send again in " + cooldown + "s" : "Send again"}
        </button>
        {notice && <p role="status">{notice}</p>}
        <button
          disabled={busy}
          onClick={async () => {
            if (auth) await signOut(auth);
            router.replace("/login");
          }}
        >
          Use another account
        </button>
      </section>
    </main>
  );
}
