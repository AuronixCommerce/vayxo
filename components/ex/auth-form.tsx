"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  updateProfile,
} from "firebase/auth";
import {
  ArrowRight,
  Eye,
  EyeOff,
  AtSign,
  LockKeyhole,
  Mail,
  UserRound,
  ArrowLeft,
  Check,
  Sun,
  Moon,
} from "lucide-react";
import {
  auth,
  firebaseConfigured,
  googleProvider,
} from "@/lib/firebase/client";
import {
  createNotification,
  getProfileByUsername,
} from "@/lib/firebase/realtime";
import { validateUsername } from "@/lib/usernames";
import { registerDetails, useAuth } from "./auth-provider";
import { returnPath } from "@/lib/destination";

function message(e: unknown) {
  const code = (e as { code?: string })?.code || "";
  if (/invalid-credential|wrong-password|user-not-found/.test(code))
    return "The email or password didn’t match. Try again or reset your password.";
  if (code.includes("email-already-in-use"))
    return "This email is already registered. Log in or reset your password.";
  if (code.includes("network")) return "Check your connection and try again.";
  if (code.includes("popup-blocked"))
    return "Allow Google sign-in in your browser or log in with your email.";
  if (code.includes("popup-closed")) return "Google sign-in was cancelled.";
  if (code.includes("too-many-requests"))
    return "Too many attempts. Wait a few minutes before trying again.";
  if (code.includes("weak-password"))
    return "Choose a stronger password with at least 8 characters.";
  return "We couldn’t complete that request. Please try again.";
}
function Orbit() {
  return (
    <svg className="vx-orbit" aria-hidden viewBox="0 0 720 650" fill="none">
      <defs>
        <linearGradient id="strand" x1="0" x2="1" y1="0" y2=".5">
          <stop stopColor="#80f7ff" />
          <stop offset=".36" stopColor="#a793ff" />
          <stop offset=".68" stopColor="#df9fff" />
          <stop offset="1" stopColor="#ffb591" />
        </linearGradient>
        <radialGradient id="core" cx=".32" cy=".21" r=".81">
          <stop stopColor="#faf8ff" />
          <stop offset=".15" stopColor="#a7e5ff" />
          <stop offset=".46" stopColor="#8875ff" />
          <stop offset=".8" stopColor="#281461" />
          <stop offset="1" stopColor="#090c25" />
        </radialGradient>
      </defs>
      <g stroke="url(#strand)" transform="rotate(-21 350 347)">
        {Array.from({ length: 33 }, (_, i) => (
          <ellipse
            key={i}
            cx="353"
            cy="352"
            rx={385 - i * 5.5}
            ry={88 + i * 3.3}
            transform={"rotate(" + i * 1.75 + " 353 352)"}
            opacity={0.26 + i * 0.012}
            strokeWidth=".85"
          />
        ))}
        <circle cx="353" cy="352" r="93" fill="url(#core)" />
        <g className="vx-drift">
          <circle
            cx="353"
            cy="352"
            r="229"
            strokeOpacity=".4"
            strokeDasharray="3 7"
          />
          <circle cx="582" cy="352" r="12" fill="url(#core)" />
          <circle cx="124" cy="352" r="6" fill="#d6fdff" />
        </g>
      </g>
    </svg>
  );
}
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const [destination, setDestination] = useState("/home");
  useEffect(() => {
    setDestination(
      returnPath(new URLSearchParams(window.location.search).get("next")),
    );
  }, [mode]);
  const [reset, setReset] = useState(false),
    [sent, setSent] = useState(false),
    [name, setName] = useState(""),
    [username, setUsername] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [show, reveal] = useState(false);
  const { loading } = useAuth();
  const disabled = busy || loading || !auth;
  function log(uid: string) {
    void createNotification(uid, {
      actorId: uid,
      actorName: "VAYROX Security",
      type: "login",
    }).catch(() => {});
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!auth || disabled) return;
    const address = email.trim(),
      handle = username.trim().toLowerCase();
    if (signup && (!name.trim() || validateUsername(handle)))
      return setError(
        !name.trim() ? "Enter your display name." : validateUsername(handle),
      );
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      return setError("Enter a valid email address.");
    if (!reset && (!password || (signup && password.length < 8)))
      return setError(
        signup
          ? "Use at least 8 characters for your password."
          : "Enter your password.",
      );
    setBusy(true);
    setError("");
    try {
      if (reset) {
        try {
          await sendPasswordResetEmail(auth, address);
        } catch (e) {
          if ((e as { code?: string }).code !== "auth/user-not-found") throw e;
        }
        setSent(true);
        return;
      }
      if (signup) {
        if (await getProfileByUsername(handle)) {
          setError("That username is taken. Try another.");
          return;
        }
        registerDetails({
          name: name.trim(),
          handle,
          email: address.toLowerCase(),
        });
        const { user } = await createUserWithEmailAndPassword(
          auth,
          address,
          password,
        );
        await Promise.allSettled([
          updateProfile(user, { displayName: name.trim() }),
          sendEmailVerification(user),
        ]);
      } else {
        const { user } = await signInWithEmailAndPassword(
          auth,
          address,
          password,
        );
        if (user.emailVerified) log(user.uid);
      }
    } catch (e) {
      registerDetails(null);
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function google() {
    if (!auth || disabled) return;
    setBusy(true);
    setError("");
    try {
      const { user } = await signInWithPopup(auth, googleProvider);
      if (user.emailVerified) log(user.uid);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function toggleTheme() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("vayrox-theme", dark ? "dark" : "light");
    } catch {}
  }
  return (
    <main className="vx-entry">
      <section className="vx-art">
        <div className="vx-word">
          <span className="vx-mark">
            <Image
              loading="eager"
              width={38}
              height={38}
              src="/vayrox.png"
              alt=""
            />
          </span>
          VAYROX<small>.online</small>
        </div>
        <Orbit />
        <div className="vx-intro">
          <h2>
            Find your
            <br />
            <em>people.</em>
          </h2>
          <p>
            Follow the conversations you care about, share a thought, or take it
            to messages.
          </p>
        </div>
      </section>
      <section className="vx-form-side">
        <button
          type="button"
          className="vx-theme"
          onClick={toggleTheme}
          aria-label="Switch theme"
        >
          <Moon size={19} />
          <Sun size={19} />
        </button>
        <div key={reset ? "reset" : mode} className="vx-panel">
          <h1>
            {reset
              ? sent
                ? "Check your inbox"
                : "Reset password"
              : signup
                ? "Create account"
                : "Welcome back"}
          </h1>
          <p>
            {reset
              ? sent
                ? "If an account matches this email, a reset link is on its way."
                : "Enter your account email to get a reset link."
              : signup
                ? "Choose a name and a unique handle."
                : "Log in to VAYROX to pick up where you left off."}
          </p>
          {!reset && (
            <>
              <button
                className="vx-google"
                type="button"
                disabled={disabled}
                onClick={google}
              >
                <svg aria-hidden viewBox="0 0 24 24" width="19" height="19">
                  <path
                    fill="#4285F4"
                    d="M22.6 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.94c-.26 1.37-1.04 2.53-2.21 3.31v2.76h3.58c2.09-1.92 3.29-4.75 3.29-8.08Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.67l-3.58-2.76c-.99.66-2.26 1.06-3.7 1.06-2.87 0-5.3-1.94-6.17-4.55H2.15v2.84A11 11 0 0 0 12 23Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.83 14.08a6.6 6.6 0 0 1 0-4.16V7.08H2.15a11 11 0 0 0 0 9.84Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.37c1.62 0 3.07.56 4.21 1.63l3.15-3.15A10.52 10.52 0 0 0 12 1a11 11 0 0 0-9.85 6.08l3.68 2.84C6.7 7.31 9.13 5.37 12 5.37Z"
                  />
                </svg>
                Continue with Google
              </button>
              <div className="vx-divider">or use email</div>
            </>
          )}
          {!sent && (
            <form noValidate onSubmit={submit} aria-busy={busy}>
              {signup && (
                <div className="vx-names">
                  <label>
                    Display name
                    <span>
                      <UserRound />
                      <input
                        required
                        autoComplete="name"
                        value={name}
                        maxLength={60}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </span>
                  </label>
                  <label>
                    Username
                    <span>
                      <AtSign />
                      <input
                        autoCapitalize="none"
                        autoComplete="username"
                        required
                        maxLength={20}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                      />
                    </span>
                  </label>
                </div>
              )}
              <label>
                Email address
                <span>
                  <Mail />
                  <input
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    type="email"
                  />
                </span>
              </label>
              {!reset && (
                <label>
                  Password
                  <span>
                    <LockKeyhole />
                    <input
                      required
                      autoComplete={
                        signup ? "new-password" : "current-password"
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        signup ? "At least 8 characters" : "Enter your password"
                      }
                      type={show ? "text" : "password"}
                    />
                    <button
                      type="button"
                      aria-label={show ? "Hide password" : "Show password"}
                      onClick={() => reveal(!show)}
                    >
                      {show ? <EyeOff /> : <Eye />}
                    </button>
                  </span>
                </label>
              )}
              {!signup && !reset && (
                <button
                  type="button"
                  className="vx-forgot"
                  onClick={() => {
                    setReset(true);
                    setError("");
                    setPassword("");
                    reveal(false);
                  }}
                >
                  Forgot password?
                </button>
              )}
              {error && <div role="alert">{error}</div>}
              {!firebaseConfigured && (
                <div role="alert">Sign-in is temporarily unavailable.</div>
              )}
              <button className="vx-go" type="submit" disabled={disabled}>
                {busy ? (
                  <span aria-label="Working" className="vayxo-loader" />
                ) : reset ? (
                  "Send reset link"
                ) : signup ? (
                  "Create account"
                ) : (
                  "Log in"
                )}
                <ArrowRight size={18} />
              </button>
            </form>
          )}
          {sent && <Check className="vx-confirm" />}
          {reset ? (
            <button
              type="button"
              className="vx-return"
              onClick={() => {
                setReset(false);
                setSent(false);
                setError("");
              }}
            >
              <ArrowLeft size={16} /> Back to login
            </button>
          ) : (
            <>
              <p className="vx-alt">
                {signup ? "Already have an account?" : "New to VAYROX?"}{" "}
                <Link
                  href={
                    (signup ? "/login" : "/signup") +
                    (destination === "/home"
                      ? ""
                      : "?next=" + encodeURIComponent(destination))
                  }
                >
                  {signup ? "Log in" : "Create account"}
                </Link>
              </p>
              <p className="vx-terms">
                By continuing, you agree to the{" "}
                <Link href="/legal/terms">Terms</Link> and acknowledge the{" "}
                <Link href="/legal/privacy">Privacy Policy</Link>.
              </p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
