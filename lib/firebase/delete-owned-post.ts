export class DeletePostError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
type Read = (path: string) => Promise<any>;
type Changes = Record<string, unknown>;
const key = (x: unknown): x is string => typeof x === 'string' && /^[-A-Za-z0-9_]{1,280}$/.test(x) && !['__proto__','constructor','prototype'].includes(x);
const objectKeys = (x: unknown) => x && typeof x === 'object' ? Object.keys(x).filter(key) : [];
// A caller must first authenticate and authorize the operation. This planner
// independently verifies immutable authorship against the stored post.
export async function buildOwnedPostDeletion(uid: string, postId: string, read: Read, publicOnly = false): Promise<Changes> {
  if (!key(uid) || !key(postId)) throw new DeletePostError(400, 'Invalid post.');
  const index = await read('postIndex/' + postId);
  if (index && index.authorId !== uid) throw new DeletePostError(404, 'Post unavailable.');
  let path = 'posts/' + postId;
  if (index?.private === true) {
    if (publicOnly || !key(index.storageOwnerId)) throw new DeletePostError(404, 'Post unavailable.');
    path = 'privatePosts/' + index.storageOwnerId + '/' + postId;
  }
  const post = await read(path);
  if (!post || post.authorId !== uid ||
      (index?.private === true && (post.isPrivate !== true || post.privacyOwnerId !== index.storageOwnerId)) ||
      (path.startsWith('posts/') && post.isPrivate === true))
    throw new DeletePostError(404, 'Post unavailable.');
  const changes: Changes = {[path]:null,['postIndex/'+postId]:null,['postMeta/'+postId]:null,['replyIndex/'+postId]:null,['replyCounts/'+postId]:null};
  // Reverse engagement references are staff-only cleanup, never arbitrary user writes.
  for (const type of ['likes','reposts','bookmarks']) {
    const path = type+'/'+postId;
    const reactions = await read(path);
    changes[path] = null;
    for (const member of objectKeys(reactions)) changes[type+'ByUser/'+member+'/'+postId] = null;
  }
  const parent = post.replyTo;
  if (key(parent) && parent !== postId) {
    const refs = await read('replyIndex/'+parent);
    if (refs?.[postId]?.authorId === uid) {
      changes['replyIndex/'+parent+'/'+postId] = null;
      changes['replyCounts/'+parent] = objectKeys(refs).filter(id=>id!==postId).length;
    }
  }
  if (await read('pinnedPost/'+uid) === postId) changes['pinnedPost/'+uid] = null;
  return changes;
}
export async function deleteOwnedPost(uid: string, postId: string, deps: {read: Read, change: (changes: Changes)=>Promise<void>, allowed:(uid:string)=>Promise<boolean>;removeVideo?:(key:string,uid:string)=>Promise<void>}) {
  if (!key(uid) || !key(postId)) throw new DeletePostError(400, 'Invalid post.');
  if (!(await deps.allowed(uid))) throw new DeletePostError(403, 'Account access denied.');
  const changes=await buildOwnedPostDeletion(uid,postId,deps.read);
  if(changes['posts/'+postId]===null){const post=await deps.read('posts/'+postId);if(post?.videoKey){if(post.authorId!==uid||!deps.removeVideo)throw new DeletePostError(503,'Video cleanup unavailable.');await deps.removeVideo(post.videoKey,uid);}}
  await deps.change(changes);
}
