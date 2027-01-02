"use client";
import {
  ClipboardEvent,
  DragEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ImagePlus,
  LoaderCircle,
  Lock,
  MessageCircle,
  Quote,
  Save,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "./auth-provider";
import { usePostAuthor } from "./use-post-author";
import {
  subscribePost,
  subscribeUsers,
  type RealtimePost,
  type UserProfile,
} from "@/lib/firebase/realtime";
import {
  publishProductPost,
  type PostAudience,
  type ReplyPermission,
} from "@/lib/firebase/product";
import { uploadPostImage } from "@/lib/media";
import { ChoiceSheet, ConfirmDialog } from "./vayrox-overlays";
import { canPublishAiDraft } from "@/lib/ai-post-draft";
import { restoreAutosave } from "@/lib/draft-autosave";
import "./compose-post.css";
const audienceOptions: [PostAudience, string, string][] = [
  ["everyone", "Everyone", "Visible to anyone on VAYROX"],
  ["followers", "Followers", "Only people who follow you"],
  ["close_friends", "Close Friends", "Only people in your Close Friends list"],
  ["only_me", "Only me", "Private to your account"],
];
const replyOptions: [ReplyPermission, string, string][] = [
  ["everyone", "Everyone can reply", "Open the conversation to everyone"],
  ["following", "People I follow", "Only accounts you follow can reply"],
  ["mentioned", "Mentioned only", "Only people mentioned in the post"],
  ["nobody", "No replies", "Turn comments off for this post"],
];
export function ComposeV2() {
  const router = useRouter(),
    search = useSearchParams(),
    { user, profile } = useAuth(),
    input = useRef<HTMLInputElement>(null),
    autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    [text, setText] = useState(""),
    [media, setMedia] = useState(""),
    [uploading, setUploading] = useState(false),
    [busy, setBusy] = useState(false),
    [dragging, setDragging] = useState(false),
    [restoredFor, setRestoredFor] = useState(""),
    [savedDraftId, setSavedDraftId] = useState(""),
    [saved, setSaved] = useState(false),
    [error, setError] = useState(""),
    [audience, setAudience] = useState<PostAudience>(
      profile?.accountVisibility === "private" ? "followers" : "everyone",
    ),
    [replyPermission, setReplyPermission] =
      useState<ReplyPermission>("everyone"),
    [users, setUsers] = useState<UserProfile[]>([]),
    [quote, setQuote] = useState<RealtimePost | null>(null),
    [audienceOpen, setAudienceOpen] = useState(false),
    [replyOpen, setReplyOpen] = useState(false),
    [discardOpen, setDiscardOpen] = useState(false),
    [clearOpen, setClearOpen] = useState(false),
    [aiDraft, setAiDraft] = useState(false),
    choiceInput = useRef<HTMLInputElement>(null),
    reviewDialog = useRef<HTMLDialogElement>(null),
    publishing = useRef(false),
    [step, setStep] = useState<"image" | "review" | null>(null),
    [pendingImage, setPendingImage] = useState<File | null>(null);
  const currentQuote = usePostAuthor(quote);
  const quoteId = search.get("quote") || "",
    draftId = search.get("draft") || "",
    left = 280 - text.length,
    key = user ? `vayrox-post-draft:${user.uid}` : "",
    restoreKey = key + "|" + draftId + "|" + quoteId,
    restored = restoredFor === restoreKey;
  const publicImage =
    audience === "everyone" && profile?.accountVisibility !== "private";
  const canPost =
    !!user?.emailVerified &&
    !!profile &&
    profile.uid === user.uid &&
    !profile.suspended &&
    restored;
  useEffect(() => {
    const dialog = reviewDialog.current;
    if (!dialog) return;
    if (step && canPost && aiDraft) {
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      dialog.querySelector<HTMLElement>("h2")?.focus();
    } else if (dialog.open) dialog.close();
  }, [step, canPost, aiDraft]);
  useEffect(() => subscribeUsers(setUsers), []);
  useEffect(() => {
    if (profile?.accountVisibility === "private" && audience === "everyone")
      setAudience("followers");
  }, [profile?.accountVisibility, audience]);
  useEffect(
    () => (quoteId ? subscribePost(quoteId, setQuote) : undefined),
    [quoteId],
  );
  useEffect(() => {
    if (!key || restored) return;
    try {
      const listKey = `vayrox-drafts:${user!.uid}`,
        stored = JSON.parse(localStorage.getItem(listKey) || "[]"),
        selected =
          draftId && Array.isArray(stored)
            ? stored.find((d) => d?.id === draftId)
            : null,
        raw = draftId
          ? selected
            ? JSON.stringify(selected)
            : null
          : localStorage.getItem(key),
        parsed = raw ? JSON.parse(raw) : {},
        d = draftId ? parsed : restoreAutosave(parsed, stored) || {};
      if (!draftId && parsed.id && !("id" in d)) localStorage.removeItem(key);
      setText(typeof d.text === "string" ? d.text : "");
      setPendingImage(null);
      setAiDraft(d.source === "ai");
      setStep(null);
      setMedia(
        typeof d.media === "string" && !d.media.startsWith("blob:")
          ? d.media
          : "",
      );
      setSavedDraftId(
        selected ? draftId : typeof d.id === "string" ? d.id : "",
      );
      setAudience(
        d.audience === "close_friends" || d.audience === "only_me"
          ? d.audience
          : profile?.accountVisibility === "private" ||
              d.audience === "followers"
            ? "followers"
            : "everyone",
      );
      setReplyPermission(
        (["everyone", "following", "mentioned", "nobody"] as const).includes(
          d.replyPermission,
        )
          ? d.replyPermission
          : "everyone",
      );
      if (draftId && !selected)
        setError("This saved draft is no longer available.");
    } catch {
      setText("");
      setMedia("");
      setSavedDraftId("");
    }
    setRestoredFor(restoreKey);
  }, [key, restored, restoreKey]);
  useEffect(() => {
    if (!key || !restored || busy) return;
    const t = setTimeout(() => {
      autosaveTimer.current = null;
      try {
        if (text || media)
          localStorage.setItem(
            key,
            JSON.stringify({
              ...(savedDraftId ? { id: savedDraftId } : {}),
              text,
              media: media.startsWith("blob:") ? "" : media,
              audience,
              replyPermission,
              quoteId,
              updatedAt: Date.now(),
              ...(aiDraft ? { source: "ai" } : {}),
            }),
          );
        else localStorage.removeItem(key);
        setSaved(true);
        setTimeout(() => setSaved(false), 900);
      } catch {}
    }, 350);
    autosaveTimer.current = t;
    return () => {
      clearTimeout(t);
      if (autosaveTimer.current === t) autosaveTimer.current = null;
    };
  }, [
    text,
    media,
    audience,
    replyPermission,
    quoteId,
    key,
    restored,
    busy,
    aiDraft,
    savedDraftId,
  ]);
  useEffect(
    () => () => {
      if (media.startsWith("blob:")) URL.revokeObjectURL(media);
    },
    [media],
  );
  async function choose(file?: File) {
    if (!aiDraft || !file || !canPost || busy || uploading || media) return;
    if (audience !== "everyone" || profile?.accountVisibility === "private") {
      setError("Public image hosting is only available for public posts.");
      return;
    }
    setError("");
    if (input.current) input.current.value = "";
    if (choiceInput.current) choiceInput.current.value = "";
    if (
      !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
        file.type,
      ) ||
      file.size < 12 ||
      file.size > 8388608
    ) {
      setError("Choose a JPG, PNG, WebP or GIF image up to 8 MB.");
      return;
    }
    setPendingImage(file);
    setMedia(URL.createObjectURL(file));
    if (step === "image") setStep("review");
  }
  function drop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (aiDraft) void choose(e.dataTransfer.files?.[0]);
  }
  function paste(e: ClipboardEvent<HTMLTextAreaElement>) {
    if (!aiDraft) return;
    const image = Array.from(e.clipboardData.files || []).find((f) =>
      f.type.startsWith("image/"),
    );
    if (image && !media) {
      e.preventDefault();
      void choose(image);
    }
  }
  const mention = useMemo(() => {
      const m = text.match(/(?:^|\s)@([a-z0-9_]*)$/i);
      return m?.[1]?.toLowerCase() ?? null;
    }, [text]),
    mentionMatches =
      mention === null
        ? []
        : users
            .filter(
              (x) =>
                x.uid !== user?.uid &&
                !x.suspended &&
                (x.username.startsWith(mention) ||
                  x.displayName.toLowerCase().includes(mention)),
            )
            .slice(0, 6);
  function insertMention(p: UserProfile) {
    setText((v) => v.replace(/@([a-z0-9_]*)$/i, `@${p.username} `));
  }
  async function submit(approved = false) {
    if (
      !user ||
      !profile ||
      !canPost ||
      busy ||
      uploading ||
      publishing.current
    )
      return;
    if (
      media &&
      (audience !== "everyone" || profile.accountVisibility === "private")
    ) {
      setError(
        "Remove the public image before posting to a restricted audience.",
      );
      return;
    }
    if (!text.trim()) {
      setError("Add some text to your post.");
      return;
    }
    if (left < 0) return;
    if (!navigator.onLine) {
      setError("You’re offline. Reconnect before posting.");
      return;
    }
    if (
      !canPublishAiDraft(
        aiDraft ? "ai" : undefined,
        approved && step === "review",
      )
    ) {
      setError("");
      setStep(media || !publicImage ? "review" : "image");
      return;
    }
    publishing.current = true;
    setStep(null);
    setBusy(true);
    setError("");
    try {
      let approvedMedia = media;
      if (aiDraft && media.startsWith("blob:")) {
        if (!pendingImage) throw Error("Reattach the image before publishing.");
        setUploading(true);
        approvedMedia = await uploadPostImage(user, pendingImage);
        setUploading(false);
        setMedia(approvedMedia);
        setPendingImage(null);
      }
      const id = await publishProductPost(
        {
          authorId: user.uid,
          authorName: profile.displayName,
          username: profile.username,
          text: text.trim(),
          media: approvedMedia ? [approvedMedia] : [],
          replyTo: null,
          quotePostId: quoteId || null,
        },
        {
          audience:
            profile.accountVisibility === "private" && audience === "everyone"
              ? "followers"
              : audience,
          replyPermission,
          quotePostId: quoteId || null,
        },
      );
      if (key) localStorage.removeItem(key);
      if (savedDraftId) {
        try {
          const k = `vayrox-drafts:${user.uid}`,
            rows = JSON.parse(localStorage.getItem(k) || "[]");
          if (Array.isArray(rows))
            localStorage.setItem(
              k,
              JSON.stringify(rows.filter((row) => row?.id !== savedDraftId)),
            );
        } catch {}
      }
      router.replace(
        id
          ? `/vx/${encodeURIComponent(profile.username)}/status/${id}`
          : "/home",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not publish your post.");
      publishing.current = false;
      setUploading(false);
      setBusy(false);
    }
  }
  function saveDraft() {
    if (!user || (!text.trim() && !media)) return;
    try {
      const k = `vayrox-drafts:${user.uid}`,
        raw = JSON.parse(localStorage.getItem(k) || "[]"),
        id = savedDraftId || crypto.randomUUID(),
        items = (Array.isArray(raw) ? raw : []).filter((row) => row?.id !== id);
      items.unshift({
        id,
        text,
        media: media.startsWith("blob:") ? "" : media,
        audience,
        replyPermission,
        quoteId,
        updatedAt: Date.now(),
        ...(aiDraft ? { source: "ai" } : {}),
      });
      localStorage.setItem(k, JSON.stringify(items.slice(0, 50)));
      setSavedDraftId(id);
      setSaved(true);
      if (aiDraft && media.startsWith("blob:"))
        setError(
          "Text saved. Reattach this local image if you reopen the draft.",
        );
    } catch {}
  }
  function clear() {
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    setAiDraft(false);
    setSavedDraftId("");
    setStep(null);
    setText("");
    setPendingImage(null);
    setMedia("");
    setError("");
    if (key) localStorage.removeItem(key);
    setClearOpen(false);
  }
  function goBack() {
    if (text.trim() || media) setDiscardOpen(true);
    else router.back();
  }
  return (
    <main className="vx-compose-post mx-auto min-h-[100dvh] max-w-2xl">
      <header className="vn-floating-header vx-compose-header sticky top-0 z-30 flex h-16 items-center gap-3 px-4 backdrop-blur-3xl">
        <button
          onClick={goBack}
          aria-label="Back"
          className="vx-compose-back rounded-full p-2 hover:bg-secondary"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h1 className="text-xl font-black">
            {quote ? "Quote post" : aiDraft ? "AI post draft" : "Create post"}
          </h1>
          <AnimatePresence mode="wait">
            {saved ? (
              <motion.p
                key="saved"
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-1 text-[10px] text-muted-foreground"
              >
                <Check className="size-3" />
                Draft saved
              </motion.p>
            ) : (
              <p className="text-[10px] text-muted-foreground">
                {audienceOptions.find((x) => x[0] === audience)?.[1]}
              </p>
            )}
          </AnimatePresence>
        </div>
        <button
          onClick={() => void submit()}
          disabled={!canPost || busy || uploading || !text.trim() || left < 0}
          className="vx-compose-publish ml-auto rounded-full px-5 py-2 text-sm font-black disabled:opacity-40"
        >
          {busy ? "Posting…" : aiDraft ? "Review post" : "Post"}
        </button>
      </header>
      <section
        onDragEnter={(e) => {
          e.preventDefault();
          if (aiDraft) setDragging(true);
        }}
        onDragOver={(e) => {
          if (aiDraft) e.preventDefault();
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className="vx-compose-card relative"
      >
        <AnimatePresence>
          {aiDraft && dragging && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-3 z-20 grid place-items-center rounded-[30px] border-2 border-dashed bg-background/92 backdrop-blur-xl"
            >
              <div className="text-center">
                <ImagePlus className="mx-auto size-8" />
                <b className="mt-3 block">Drop image to attach</b>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="vx-compose-identity">
          <span className="vx-compose-avatar grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary font-black ring-1 ring-border">
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              (profile?.displayName || "?").slice(0, 2).toUpperCase()
            )}
          </span>
          <div className="min-w-0 flex-1">
            <b className="block truncate text-sm">
              {profile?.displayName || "Your post"}
            </b>
            {profile?.username && (
              <small className="block truncate text-xs text-muted-foreground">
                @{profile.username}
              </small>
            )}
          </div>
          <div className="vx-compose-tag">
            {aiDraft ? "AI draft" : quote ? "Quote" : "Post"}
          </div>
        </div>
        <div className="vx-compose-content">
          <div className="vx-compose-permissions flex flex-wrap items-center gap-2">
            <button
              onClick={() => setAudienceOpen(true)}
              className="flex items-center gap-1 rounded-full border px-3 py-2 text-xs font-bold"
            >
              <Lock className="size-3" />
              {audienceOptions.find((x) => x[0] === audience)?.[1]}
              <ChevronDown className="size-3" />
            </button>
            <button
              onClick={() => setReplyOpen(true)}
              className="flex items-center gap-1 rounded-full border px-3 py-2 text-xs font-bold"
            >
              <MessageCircle className="size-3" />
              {replyOptions.find((x) => x[0] === replyPermission)?.[1]}
              <ChevronDown className="size-3" />
            </button>
          </div>
          {aiDraft && (
            <div className="mb-3 rounded-2xl border border-violet-500/20 bg-violet-500/[0.06] p-3 text-xs text-muted-foreground">
              Edit your AI draft before you approve it.{" "}
              {publicImage
                ? "Images stay on this device until you publish. Reattach them when reopening a draft."
                : "Images are available only on public posts."}
            </div>
          )}
          <textarea
            dir="auto"
            disabled={busy}
            aria-label="Post text"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={paste}
            maxLength={320}
            placeholder={quote ? "Add a comment…" : "What’s happening?"}
            className="vx-compose-text w-full resize-none bg-transparent outline-none placeholder:text-muted-foreground"
          />
          {mentionMatches.length > 0 && (
            <div className="mb-3 overflow-hidden rounded-2xl border bg-background shadow-xl">
              {mentionMatches.map((p) => (
                <button
                  key={p.uid}
                  onClick={() => insertMention(p)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-secondary"
                >
                  <span className="grid size-8 place-items-center rounded-full bg-secondary text-[10px] font-black">
                    {p.displayName.slice(0, 2).toUpperCase()}
                  </span>
                  <span>
                    <b className="block text-sm">{p.displayName}</b>
                    <small className="text-muted-foreground">
                      @{p.username}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="vx-compose-meter">
            <span className="text-xs text-muted-foreground">
              {replyOptions.find((x) => x[0] === replyPermission)?.[1]}
            </span>
            <div
              className={`vx-compose-count ${left < 0 ? "is-over" : left < 20 ? "is-near" : ""}`}
            >
              <svg
                width="30"
                height="30"
                viewBox="0 0 30 30"
                aria-hidden="true"
              >
                <circle cx="15" cy="15" r="12" className="meter-track" />
                <circle
                  cx="15"
                  cy="15"
                  r="12"
                  className="meter-fill"
                  pathLength="100"
                  strokeDasharray={`${Math.min(100, (text.length / 280) * 100)} 100`}
                  transform="rotate(-90 15 15)"
                />
              </svg>
              <span aria-label={`${left} characters remaining`}>{left}</span>
            </div>
          </div>
          {media && (
            <motion.div
              initial={{ opacity: 0, scale: 0.99 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative mt-4 overflow-hidden rounded-[24px] border bg-secondary"
            >
              <img
                src={media}
                alt="Post upload preview"
                className="max-h-[520px] w-full object-contain"
              />
              <button
                onClick={() => {
                  setMedia("");
                  setPendingImage(null);
                }}
                className="absolute right-3 top-3 rounded-full bg-black/70 p-2 text-white"
              >
                <X className="size-4" />
              </button>
            </motion.div>
          )}
          {uploading && (
            <div className="mt-4 flex h-48 items-center justify-center rounded-[24px] border bg-secondary/50 text-sm text-muted-foreground">
              <LoaderCircle className="mr-2 size-5 animate-spin" />
              Uploading image…
            </div>
          )}
          {quote && (
            <div className="mt-4 rounded-2xl border p-4">
              <div className="flex items-center gap-2 text-sm">
                <Quote className="size-4" />
                <b>{currentQuote.name}</b>
                <span className="text-muted-foreground">
                  @{currentQuote.username}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
                {quote.text}
              </p>
            </div>
          )}
          {error && (
            <motion.p
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 rounded-2xl bg-red-500/10 p-3 text-sm text-red-600"
            >
              {error}
            </motion.p>
          )}
          <div className="vx-compose-tools">
            {aiDraft && (
              <>
                <input
                  ref={input}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => void choose(e.target.files?.[0])}
                />
                <button
                  onClick={() => input.current?.click()}
                  disabled={!publicImage || uploading || busy || !!media}
                  className="flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold hover:bg-secondary disabled:opacity-40"
                >
                  <ImagePlus className="size-4" />
                  {media ? "Image attached" : "Add image"}
                </button>
              </>
            )}
            <button
              onClick={saveDraft}
              disabled={!text && !media}
              className="vx-compose-tool"
            >
              <Save className="size-4" />
              Save draft
            </button>
            {(text || media) && (
              <button
                onClick={() => setClearOpen(true)}
                className="vx-compose-tool text-muted-foreground"
              >
                Clear
              </button>
            )}
            <Link href="/drafts" className="vx-compose-drafts">
              Drafts
            </Link>
          </div>
        </div>
      </section>
      <ChoiceSheet
        open={audienceOpen}
        title="Who can see this post?"
        value={audience}
        onClose={() => setAudienceOpen(false)}
        onChange={setAudience}
        options={audienceOptions
          .filter(
            (x) =>
              x[0] === "followers" ||
              (x[0] === "everyone" && profile?.accountVisibility !== "private"),
          )
          .map(([value, label, description]) => ({
            value,
            label,
            description,
          }))}
      />
      <ChoiceSheet
        open={replyOpen}
        title="Who can reply?"
        value={replyPermission}
        onClose={() => setReplyOpen(false)}
        onChange={setReplyPermission}
        options={replyOptions.map(([value, label, description]) => ({
          value,
          label,
          description,
        }))}
      />
      <ConfirmDialog
        open={discardOpen}
        title="Discard this draft?"
        description="Your current text and attachment will be removed from the composer."
        confirmLabel="Discard"
        danger
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => {
          if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
          if (key) localStorage.removeItem(key);
          setDiscardOpen(false);
          router.back();
        }}
      />
      <ConfirmDialog
        open={clearOpen}
        title="Clear this post?"
        description="This removes the current text and attachment but keeps you on the composer."
        confirmLabel="Clear"
        danger
        onCancel={() => setClearOpen(false)}
        onConfirm={clear}
      />
      <dialog
        ref={reviewDialog}
        className="vx-post-review"
        aria-labelledby="vx-check-title"
        onCancel={() => setStep(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setStep(null);
        }}
      >
        {step && aiDraft && canPost && (
          <section key={step}>
            <h2 tabIndex={-1} id="vx-check-title">
              {step === "image" ? "Add an image?" : "Review your post"}
            </h2>
            {step === "image" ? (
              <>
                <p>
                  Choose a photo for your public post or keep it text only.
                  You’ll review everything before it goes live.
                </p>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  hidden
                  ref={choiceInput}
                  onChange={(event) => void choose(event.target.files?.[0])}
                />
                <button
                  type="button"
                  className="vx-review-image"
                  onClick={() => choiceInput.current?.click()}
                >
                  <ImagePlus size={27} />
                  Choose an image
                  <small>JPG, PNG, WebP or GIF · up to 8 MB</small>
                </button>
                <button
                  type="button"
                  className="vx-review-primary"
                  onClick={() => {
                    setError("");
                    setStep("review");
                  }}
                >
                  Continue without image
                </button>
              </>
            ) : (
              <>
                <p>
                  Check the account, audience and text.{" "}
                  {media
                    ? "Approving uploads your image and publishes this post."
                    : "Only this text will be published."}
                </p>
                <div className="mt-4 rounded-2xl border p-4">
                  <b className="text-sm">{profile?.displayName}</b>
                  <p className="text-xs text-muted-foreground">
                    @{profile?.username} ·{" "}
                    {audienceOptions.find((x) => x[0] === audience)?.[1]}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Replies ·{" "}
                    {replyOptions.find((x) => x[0] === replyPermission)?.[1]}
                  </p>
                  <p
                    dir="auto"
                    className="mt-3 whitespace-pre-wrap break-words text-sm"
                  >
                    {text.trim()}
                  </p>
                  {media && (
                    <img
                      src={media}
                      alt="Image attached to this draft"
                      className="mt-3 max-h-[34dvh] w-full rounded-xl border object-contain"
                    />
                  )}
                </div>

                <button
                  type="button"
                  className="vx-review-primary"
                  disabled={
                    !canPost ||
                    busy ||
                    uploading ||
                    !text.trim() ||
                    left < 0 ||
                    (!!media && !publicImage)
                  }
                  onClick={() => void submit(true)}
                >
                  Approve &amp; publish
                </button>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button
              type="button"
              className="vx-review-edit"
              onClick={() => {
                setError("");
                setStep(null);
              }}
            >
              Back to edit
            </button>
          </section>
        )}
      </dialog>
    </main>
  );
}
