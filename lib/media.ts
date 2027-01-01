import type { User } from "firebase/auth";
import { firebaseApp } from "./firebase/client";
const formats: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
export async function uploadPostImage(user: User, file: File) {
  if (!user.emailVerified) throw Error("Verify your email to upload an image.");
  const ext = formats[file.type];
  if (!ext || file.size <= 0 || file.size > 8388608)
    throw Error("Choose a JPG, PNG, WebP or GIF image up to 8 MB.");
  const token = await user.getIdToken();
  try {
    const ticket = await fetch("/api/media/presign", {
      method: "POST",
      signal: AbortSignal.timeout(18000),
      headers: {
        "content-type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({
        name: "photo." + ext,
        type: file.type,
        size: file.size,
      }),
    });
    const data = await ticket.json();
    if (
      ticket.status === 503 &&
      data.fallback === "firebase" &&
      firebaseApp?.options.storageBucket
    ) {
      const { getStorage, ref, uploadBytes, getDownloadURL } =
        await import("firebase/storage");
      const storage = getStorage(firebaseApp);
      storage.maxUploadRetryTime = 25000;
      storage.maxOperationRetryTime = 15000;
      const dest = ref(
        storage,
        "posts/" + user.uid + "/" + crypto.randomUUID() + "." + ext,
      );
      await uploadBytes(dest, file, { contentType: file.type });
      return await getDownloadURL(dest);
    }
    if (!ticket.ok) throw Error();
    const result = await fetch(data.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
      signal: AbortSignal.timeout(45000),
    });
    if (!result.ok || !data.publicUrl) throw Error();
    return String(data.publicUrl);
  } catch {
    throw Error(
      "This image could not be uploaded. Try again or continue with a text post.",
    );
  }
}
