# VAYROX.online

VAYROX.online is a realtime social web app inspired by the best parts of X-style conversation and Instagram-style social discovery, without a reels/video-feed product. It is built with Next.js 16 App Router, React 19, TypeScript, Tailwind CSS, Firebase Authentication + Realtime Database, Framer Motion, Cloudflare R2-compatible image uploads, and Groq-powered VAYROX AI.

## Core product

- Email/password and Google sign-in with verified-email gating.
- Live home feed with For You and Following tabs.
- Text posts up to 280 characters, threaded replies/comments, likes, reposts, bookmarks, sharing, and live engagement totals.
- Full `/compose/post` experience with direct image upload to R2/S3-compatible storage, preview/removal, file validation, and public media delivery.
- User profiles with Posts, Replies, Reposts, and private Likes tabs.
- Followers/following counts plus dedicated follower and following list pages.
- Protected follow mode with follow requests and approve/reject controls.
- Realtime notifications for likes, replies, reposts, follows, follow requests, and sign-ins.
- Realtime direct messages and conversation history.
- Explore search across people and posts plus live hashtag trends.
- Profile editing, appearance controls, support tickets, moderation admin console, legal center, and VAYROX AI.
- Suspended-account enforcement and hardened Realtime Database role rules.

## Setup

1. Copy `.env.example` to `.env.local` and fill in the values.
2. In Firebase Console, enable Email/Password and optionally Google under Authentication → Sign-in method.
3. Create a Realtime Database, then deploy `database.rules.json` with `firebase deploy --only database` or paste the rules in Firebase Console.
4. Add `localhost` and the deployed VAYROX domain to Firebase Authentication authorized domains.
5. Configure `VAYROX_AIO_SERVICE_TOKEN` on the VAYROX and Auronix Commerce servers. VAYROX uses the first-party Auronix Intelligence service, not a separate model-provider key. AI requests require a verified Firebase session; the service token is server-only.
6. Configure R2/S3-compatible storage values (`S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_PUBLIC_URL`) if you want image posting.
7. Run `npm install` and `npm run dev`, then open `http://localhost:3000`.

## Realtime data model

Primary paths include `users`, `usernames`, `posts`, `likes`, `reposts`, `bookmarks`, `following`, `followers`, `followRequests`, `conversations`, `messages`, `notifications`, `aiThreads`, `aiMessages`, and `supportTickets`. Fan-out indexes such as `likesByUser`, `repostsByUser`, `bookmarksByUser`, and `conversationsByUser` keep common reads fast.

Post engagement totals shown in the UI are derived from live reaction/reply data rather than trusting arbitrary client-written counters. At large scale, move those aggregates to trusted server/Cloud Function counters to avoid reading full reaction trees.

## Admin and security

Open `/admin` with a verified Firebase account. Set the server-only production variable `VAYROX_ADMIN_UID` to the confirmed owner UID, or set `VAYROX_ADMIN_EMAIL` to the verified owner sign-in address. UID takes precedence. With neither value set, staff routes deny access. Never use a client-writable profile or a public environment variable to grant access.

The production build compares live Firebase rules against `database.rules.json` without uploading changes. Preserve unrelated namespaces when updating rules. Chat reviews and moderation changes record reasons in the private activity log. Temporary bans are lifted on the server when the account reconnects or its on-screen timer expires. Member reports reference the conversation and message IDs. New direct messages are text-only while storage is public.

## R2 image uploads

`/api/media/presign` validates a verified Firebase session, image MIME type, and an 8 MB size limit, then creates a short-lived SigV4 `PUT` URL. The browser uploads directly to R2, so secret access credentials never reach the client.

Your R2 bucket must have browser CORS configured for your local and production VAYROX origins. Allow `PUT` and the `Content-Type` request header. `S3_PUBLIC_URL` should point to the bucket's public/custom delivery domain so post images can be displayed after upload.

## Deployment

For Vercel, import this repository with root directory `/`, use the **Next.js** framework preset, leave the output directory at the Next.js default, add all required environment values, and deploy. Node 22+ is required.

## Main routes

`/home`, `/explore`, `/notifications`, `/messages`, `/i/bookmarks`, `/compose/post`, `/[username]`, `/[username]/followers`, `/[username]/following`, `/[username]/status/[postId]`, `/post/[postId]`, `/settings`, `/settings/profile`, `/ai`, `/help`, `/login`, `/signup`, `/admin`, and `/legal`.

### Branded Google sign-in

1. In the existing `erprise-app` Firebase project, keep `www.vayrox.online` and `vayrox.online` authorized.
2. In Google Auth Platform, update the existing Firebase-created Web OAuth client: add `https://www.vayrox.online` as a JavaScript origin and `https://www.vayrox.online/__/auth/handler` as an authorized redirect URI. Keep the original Firebase origin and callback.
3. Deploy the same-origin helpers and confirm the `/__/auth/handler`, `/__/auth/iframe`, and `/__/auth/handler.js` paths serve Firebase helper content rather than the application shell.
4. Set the production-only Vercel environment variable `NEXT_PUBLIC_VAYROX_BRANDED_AUTH=true` and redeploy **after** the OAuth callback is confirmed. The Firebase project, app ID, API key, and database remain unchanged. All preview and local hosts continue using the original Firebase auth domain.
5. Test the popup from the canonical `www.vayrox.online` host. If necessary, set the flag back to `false` and redeploy to restore the original flow.
