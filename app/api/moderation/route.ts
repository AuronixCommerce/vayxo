import {isVayroxProfile,memberDirectoryCandidateIds,memberDirectoryState} from '@/lib/firebase/account-deletion-eligibility';
import {accountDeletionReadiness,runAccountDeletion} from '@/lib/firebase/admin-account-deletion';
import {removeVideoObject} from '@/lib/video-server';
import { randomUUID, createHash } from "node:crypto";
import { buildOwnedPostDeletion, DeletePostError } from "@/lib/firebase/delete-owned-post";
import {
  verifiedUser,
  cleanId,
  readData,
  databaseRequest,
  changeData,
  ServiceError,
} from "@/lib/firebase/server";
export const runtime = "nodejs";
export const maxDuration = 60;
const reply = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Authorization" },
  });
const fail = (message: string, status = 400): never => {
  throw new ServiceError(status, message);
};
const str = (s: unknown, max = 180) =>
  typeof s === "string" ? s.slice(0, max) : "";
const n = (x: unknown) => (Number.isFinite(Number(x)) ? Number(x) : 0);
type Row = Record<string, unknown>;
function entries(value: unknown): [string, Row][] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).filter(
    ([k, v]) => /^[-a-zA-Z0-9_]{1,280}$/.test(k) && v && typeof v === "object",
  );
}
const cap = "?orderBy=%22%24key%22&limitToLast=500";
const root = "moderationV2";
const makeId = () => Date.now() + "-" + randomUUID();
function owner(u: { email: string; uid: string }) {
  const id = process.env.VAYROX_ADMIN_UID?.trim();
  const email = process.env.VAYROX_ADMIN_EMAIL?.trim().toLowerCase();
  return id ? u.uid === id : !!email && u.email === email;
}
function requiredNote(value: unknown) {
  const reason = str(value, 300).trim();
  if (reason.length < 5)
    fail("Enter a specific reason of at least five characters.");
  return reason;
}
function audit(
  actor: string,
  action: string,
  subject: string,
  reason: string,
  extra: Row = {},
) {
  return {
    [`${root}/audit/${makeId()}`]: {
      actor,
      action,
      subject,
      reason,
      at: Date.now(),
      ...extra,
    },
  };
}
const types = ["direct", "group"];
function room(input: Row) {
  const kind = str(input.kind);
  if (!types.includes(kind)) fail("Invalid chat type.");
  const id = cleanId(input.chat);
  return {
    id,
    kind,
    index: (kind === "direct" ? "conversations/" : "groupConversations/") + id,
    path: (kind === "direct" ? "messages/" : "groupMessages/") + id,
  };
}
async function restore(uid: string) {
  if(await readData("accountDeletion/"+uid))return {active:false,deletionPending:true};
  const path = "users/" + uid;
  const response = await databaseRequest(path, "GET", undefined, {
    "X-Firebase-ETag": "true",
  });
  const person = await response.json(),
    tag = response.headers.get("etag");
  if (!isVayroxProfile(uid,person) || await readData("usernames/"+person.username)!==uid) return {active:false};
  if (!person.suspended) return { active: true };
  const until = n(person.suspendedUntil);
  if (until < 1 || until > Date.now())
    return { active: false, until, remaining: until ? until - Date.now() : 0 };
  if (!tag) fail("Please retry.", 409);
  await databaseRequest(
    path,
    "PUT",
    { ...person, suspended: false, suspendedUntil: null },
    { "If-Match": tag! },
  );
  return { active: true };
}
const byDate = (a: { at: number }, b: { at: number }) => b.at - a.at;
const summaries = async () => {
  const [usernames, reports, requests, flags, tickets, deletions] = await Promise.all(
    [
      "usernames",
      "reports",
      "verificationRequests",
      root + "/flags",
      "supportTickets",
      "accountDeletion",
    ].map((k) => readData(k)),
  );
  const deletionReadiness=await accountDeletionReadiness();
  // Shared Firebase project: never enumerate the users root for members.
  const ids=memberDirectoryCandidateIds(usernames,deletions);
  if(ids.length>5000)fail("Member directory requires pagination.",503);
  const users=[];
  for(let start=0;start<ids.length;start+=20){
    const batch=await Promise.all(ids.slice(start,start+20).map(async id=>{
      const p=await readData("users/"+id);if(!isVayroxProfile(id,p))return null;
      const claim=usernames?.[p.username],job=deletions?.[id],marker=await readData("vayroxOnlyAccounts/"+id);
      const classification=memberDirectoryState(id,p,claim,marker,job);
      if(!classification.visible)return null;
      return {id,name:str(p.displayName,60),handle:str(p.username,30),at:n(p.createdAt),banned:p.suspended===true||Boolean(job),deletionStage:str(job?.phase,30),deletionEligible:classification.deletionEligible,until:n(p.suspendedUntil),verified:p.verificationBadge==="issued-v2"&&p.verified===true};
    }));
    users.push(...batch.flatMap(p=>p?[p]:[]));
  }
  return {
    deletionEnabled:deletionReadiness.ready,
    deletionReadiness:deletionReadiness.reason,
    users:users.sort(byDate),
    reports: entries(reports)
      .map(([id, r]) => ({
        id,
        uid: str(r.targetUid),
        type: str(r.type),
        reason: str(r.reason, 300),
        post: str(r.postId),
        status: str(r.status),
        at: n(r.createdAt),
      }))
      .sort(byDate),
    flags: entries(flags)
      .map(([id, r]) => ({
        id,
        uid: str(r.uid),
        type: "message",
        reason: str(r.reason, 300),
        chat: str(r.chat),
        kind: str(r.kind),
        mid: str(r.mid),
        status: str(r.status),
        at: n(r.at),
      }))
      .sort(byDate),
    requests: entries(requests)
      .map(([uid, r]) => ({
        uid,
        type: str(r.type),
        note: str(r.note, 500),
        status: str(r.status),
        at: n(r.createdAt),
      }))
      .sort(byDate),
    tickets: entries(tickets)
      .flatMap(([uid, ts]) =>
        entries(ts).map(([id, t]) => ({
          id,
          uid,
          title: str(t.subject),
          text: str(t.message, 4000),
          status: str(t.status),
          at: n(t.updatedAt),
        })),
      )
      .sort(byDate),
  };
};
async function handle(input: Row, user: { uid: string; email: string }) {
  const actor = cleanId(user.uid),
    op = str(input.op);
  if (op === "status") return { owner: owner(user) };
  if (op === "expiry") return restore(actor);
  if (op === "reportMessage") {
    const chat = cleanId(input.chat),
      mid = cleanId(input.mid),
      reason = requiredNote(input.reason);
    const [person, member, deletion] = await Promise.all([
      readData("users/" + actor),
      readData("conversations/" + chat + "/members/" + actor),
      readData("accountDeletion/"+actor),
    ]);
    if (!person || person.suspended || deletion || member !== true)
      fail("Only participants can report this message.", 403);
    const msg = await readData("messages/" + chat + "/" + mid);
    if (!msg || !msg.senderId || msg.senderId === actor)
      fail("Choose another member’s message.");
    const uid = cleanId(msg.senderId);
    const key =
      root +
      "/flags/" +
      createHash("sha256")
        .update(JSON.stringify([actor, chat, mid]))
        .digest("hex");
    const exists = await readData(key);
    if (!exists)
      await changeData({
        [key]: {
          chat,
          mid,
          reason,
          uid,
          kind: "direct",
          reporter: actor,
          at: Date.now(),
          status: "open",
        },
      });
    return { ok: true };
  }
  if (!owner(user))
    fail("Only the configured VAYROX owner can use this page.", 403);
  const account = await readData("users/" + actor);
  if (account?.uid !== actor || account.suspended || await readData("accountDeletion/"+actor)) fail("Access denied.", 403);
  if (op === "summary") return summaries();
  if (op === "audit")
    return entries(await readData(root + "/audit", cap))
      .map(([id, r]) => ({
        id,
        actor: str(r.actor),
        subject: str(r.subject),
        action: str(r.action),
        reason: str(r.reason, 300),
        at: n(r.at),
        until: n(r.until),
      }))
      .sort(byDate);
  if (op === "rooms") {
    const rows = await Promise.all(
      ["conversations", "groupConversations"].map(async (path, i) =>
        entries(await readData(path)).map(([id, r]) => ({
          id,
          kind: types[i],
          name: i ? str(r.name, 60) : "",
          members: Object.keys(r.members || {}).filter((k) =>
            /^[a-zA-Z0-9_-]+$/.test(k),
          ),
          at: n(r.lastMessageAt) || n(r.createdAt),
        })),
      ),
    );
    return rows.flat().sort(byDate);
  }
  if (op === "posts") {
    const posts = await readData(
      "posts",
      "?orderBy=%22createdAt%22&limitToLast=300",
    );
    return entries(posts)
      .map(([id, p]) => ({
        id,
        uid: str(p.authorId),
        text: str(p.text, 300),
        at: n(p.createdAt),
      }))
      .sort(byDate);
  }
  const reason = requiredNote(input.reason);
  if(op==="deleteAccount")return runAccountDeletion(actor,cleanId(input.uid),input.confirmUid,reason);
  if (op === "review" || op === "flag" || op === "removeMessage") {
    const r = room(input),
      conversation = await readData(r.index);
    if (!conversation?.members) fail("Chat unavailable.", 404);
    if (op === "review") {
      const focus = input.mid ? cleanId(input.mid) : null;
      const before = input.before ? cleanId(input.before) : null;
      await changeData(audit(actor, op, r.index, reason, { before, focus }));
      const limit = before ? 101 : 100;
      const data = await readData(
        r.path,
        "?orderBy=%22%24key%22&limitToLast=" +
          limit +
          (before
            ? "&endAt=" + encodeURIComponent(JSON.stringify(before))
            : ""),
      );
      const list = entries(data)
        .filter(([id]) => id !== before)
        .sort(([a], [b]) => (a < b ? -1 : 1));
      const earlier = list.length >= 100 ? list[0][0] : "";
      if (focus && !list.some(([id]) => id === focus)) {
        const msg = await readData(r.path + "/" + focus);
        if (msg) list.unshift([focus, msg]);
      }
      return {
        earlier,
        messages: list
          .map(([id, m]) => ({
            id,
            uid: str(m.senderId),
            text: str(m.text, 2000),
            at: n(m.createdAt),
            edited: !!m.editedAt,
            attachment: !!m.mediaUrl,
          }))
          .sort((a, b) => a.at - b.at),
      };
    }
    const mid = cleanId(input.mid),
      path = r.path + "/" + mid,
      m = await readData(path);
    if (!m?.senderId || m.senderId !== input.uid)
      fail("Message changed or removed. Refresh this review.", 409);
    const writes: Row = audit(actor, op, path, reason, { uid: m.senderId });
    if (op === "flag") {
      writes[root + "/flags/" + makeId()] = {
        uid: m.senderId,
        chat: r.id,
        kind: r.kind,
        mid,
        reason,
        at: Date.now(),
        status: "open",
      };
    } else {
      writes[path] = null;
      if (r.kind === "direct")
        writes["messageReactions/" + r.id + "/" + mid] = null;
      const last = entries(
        await readData(r.path, "?orderBy=%22%24key%22&limitToLast=1"),
      )[0];
      if (last?.[0] === mid || conversation.lastMessage === m.text)
        writes[r.index + "/lastMessage"] = "Message removed";
    }
    await changeData(writes);
    return { ok: true };
  }
  const uid = cleanId(input.uid),
    target = await readData("users/" + uid);
  const changes: Row = {};
  let subject = uid;
  if (["ban", "unban", "verify", "revoke", "reject"].includes(op)) {
    if(await readData("accountDeletion/"+uid))fail("Account deletion is in progress.",409);
    if (!isVayroxProfile(uid,target)||await readData("usernames/"+target.username)!==uid) fail("VAYROX member unavailable.",404);
    if ((op === "ban" || op === "unban") && uid === actor)
      fail("You cannot restrict your own account.");
    if (op === "ban" || op === "unban") {
      const hours = input.hours;
      if (op === "ban" && ![1, 24, 72, 168, 720, 0].includes(Number(hours)))
        fail("Pick a valid duration.");
      if (op === "ban" && typeof hours !== "number") fail("Select a duration.");
      const until =
        op === "ban" && Number(hours) > 0
          ? Date.now() + Number(hours) * 3600000
          : null;
      changes["users/" + uid + "/suspended"] = op === "ban";
      changes["users/" + uid + "/suspendedUntil"] = until;
      Object.assign(changes, audit(actor, op, uid, reason, { until }));
    } else {
      if (op !== "reject") {
        if (op === "verify" && target.suspended)
          fail("Restore this account before issuing a badge.");
        changes["users/" + uid + "/verified"] = op === "verify";
        changes["users/" + uid + "/verificationBadge"] =
          op === "verify" ? "issued-v2" : null;
        changes["users/" + uid + "/verificationType"] =
          op === "verify" &&
          ["person", "business", "organization"].includes(str(input.category))
            ? input.category
            : null;
      }
      const pending = await readData("verificationRequests/" + uid);
      if (pending)
        changes["verificationRequests/" + uid + "/status"] =
          op === "verify" ? "approved" : "rejected";
      Object.assign(changes, audit(actor, op, uid, reason));
    }
  } else {
    const id = cleanId(input.id);
    if (
      op === "resolve" ||
      op === "reviewed" ||
      op === "closeFlag" ||
      op === "ticket"
    ) {
      const path =
        op === "ticket"
          ? "supportTickets/" + uid + "/" + id
          : op === "closeFlag"
            ? root + "/flags/" + id
            : "reports/" + id;
      const item = await readData(path);
      if (!item || (op !== "ticket" && (item.targetUid || item.uid) !== uid))
        fail("Case unavailable.", 404);
      const status =
        op === "ticket"
          ? str(input.status)
          : op === "reviewed"
            ? "reviewed"
            : "resolved";
      if (
        op === "ticket" &&
        !["open", "in-progress", "resolved"].includes(status)
      )
        fail("Choose a ticket status.");
      changes[path + "/status"] = status;
      changes[path + "/updatedAt"] = Date.now();
      subject = path;
    } else if (op === "removePost") {
      Object.assign(changes, await buildOwnedPostDeletion(uid,id,readData,true));
      const videoPost=await readData("posts/"+id);if(videoPost?.videoKey){if(videoPost.authorId!==uid)throw new DeletePostError(404,"Post unavailable.");await removeVideoObject(videoPost.videoKey,uid);}
      subject = "posts/" + id;
    } else fail("Unknown operation.");
    Object.assign(changes, audit(actor, op, subject, reason, { uid }));
  }
  await changeData(changes);
  return { ok: true };
}
export async function POST(req: Request) {
  try {
    if (req.headers.get("sec-fetch-site") === "cross-site")
      return reply({ error: "Invalid origin." }, 403);
    const session = await verifiedUser(req);
    if (!session)
      return reply({ error: "Sign in with a verified account." }, 401);
    const data = await req.json().catch(() => null);
    if (!data || typeof data.op !== "string")
      return reply({ error: "Choose an action." }, 400);
    return reply(await handle(data, session));
  } catch (e) {
    return (e instanceof ServiceError || e instanceof DeletePostError)
      ? reply({ error: e.message }, e.status)
      : reply(
          {
            error: "The request could not be completed. Refresh and try again.",
          },
          503,
        );
  }
}
