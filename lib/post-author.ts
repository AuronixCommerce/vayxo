import type { RealtimePost, UserProfile } from "./firebase/realtime";
const clean = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function resolvePostAuthor(
  post: Pick<RealtimePost, "authorId" | "authorName" | "username"> | null | undefined,
  profile?: UserProfile | null,
) {
  // Only trust the profile that belongs to the immutable author UID.
  const current = post?.authorId && profile?.uid === post.authorId ? profile : null;
  const username = clean(current?.username) || clean(post?.username) || clean(post?.authorId) || "user";
  const name = clean(current?.displayName) || clean(post?.authorName) || username;
  return { username, name, profile: current ?? undefined };
}
