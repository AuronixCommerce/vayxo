import assert from 'node:assert/strict';
import {buildCommentRemoval,commentPermissionPatch,planCommentPermission} from '../lib/firebase/comment-moderation.ts';
const db={
 'postIndex/p':{authorId:'parent',private:false,storageOwnerId:'parent'},
 'posts/p':{authorId:'parent',text:'Parent'},
 'postIndex/c':{authorId:'commenter',private:false,storageOwnerId:'commenter',replyTo:'p'},
 'posts/c':{authorId:'commenter',replyTo:'p',text:'Comment'},
 'postIndex/s':{authorId:'sibling',private:false,storageOwnerId:'sibling',replyTo:'p'},
 'posts/s':{authorId:'sibling',replyTo:'p',text:'Sibling'},
 'replyIndex/p':{c:{authorId:'commenter',private:false,storageOwnerId:'commenter'},s:{authorId:'sibling',private:false,storageOwnerId:'sibling'}},
 'replyIndex/p/c':{authorId:'commenter',private:false,storageOwnerId:'commenter'},
 'postMeta/p':{audience:'everyone',replyPermission:'following',editedAt:123},
 'postIndex/private':{authorId:'parent',private:true,storageOwnerId:'parent'},
 'privatePosts/parent/private':{authorId:'parent',isPrivate:true,privacyOwnerId:'parent',text:'Private parent'},
 'postIndex/privateReply':{authorId:'commenter',private:true,storageOwnerId:'parent',replyTo:'private'},
 'privatePosts/parent/privateReply':{authorId:'commenter',isPrivate:true,privacyOwnerId:'parent',replyTo:'private'},
 'replyIndex/private':{privateReply:{authorId:'commenter',private:true,storageOwnerId:'parent'}},
 'replyIndex/private/privateReply':{authorId:'commenter',private:true,storageOwnerId:'parent'}
};
const read=async p=>db[p]??null;
assert.deepEqual(await planCommentPermission('parent','p',false,read),{replyPermission:'nobody',previousReplyPermission:'following'});
assert.deepEqual(commentPermissionPatch({replyPermission:'nobody',previousReplyPermission:'mentioned'},false),{replyPermission:'nobody',previousReplyPermission:'mentioned'});
assert.deepEqual(commentPermissionPatch({replyPermission:'nobody',previousReplyPermission:'mentioned'},true),{replyPermission:'mentioned',previousReplyPermission:null});
assert.deepEqual(commentPermissionPatch({replyPermission:'nobody'},true),{replyPermission:'everyone',previousReplyPermission:null});
assert.deepEqual(commentPermissionPatch({replyPermission:'following'},true),{replyPermission:'following',previousReplyPermission:null});
assert.equal(db['postMeta/p'].editedAt,123);assert.equal(db['replyIndex/p'].s.authorId,'sibling');
await assert.rejects(planCommentPermission('commenter','p',false,read),{status:404});
await assert.rejects(planCommentPermission('parent','p','yes',read),{status:400});
let patch=await buildCommentRemoval('parent','p','c',read);
assert.equal(patch['posts/c'],null);assert.equal(patch['postIndex/c'],null);assert.equal(patch['replyIndex/p/c'],null);assert.equal(patch['replyCounts/p'],1);assert.equal(patch['replyIndex/p/s'],undefined);assert.equal(patch['posts/p'],undefined);assert.equal(patch['posts/s'],undefined);
await assert.rejects(buildCommentRemoval('commenter','p','s',read),{status:404});
await assert.rejects(buildCommentRemoval('parent','p','p',read),{status:400});
await assert.rejects(buildCommentRemoval('parent','../p','c',read),{status:400});
await assert.rejects(buildCommentRemoval('parent','private','c',read),{status:404});
patch=await buildCommentRemoval('parent','private','privateReply',read);assert.equal(patch['privatePosts/parent/privateReply'],null);assert.equal(patch['privatePosts/parent/private'],undefined);
db['replyIndex/p/c'].authorId='forged';await assert.rejects(buildCommentRemoval('parent','p','c',read),{status:404});db['replyIndex/p/c'].authorId='commenter';
db['postIndex/c'].replyTo='unrelated';await assert.rejects(buildCommentRemoval('parent','p','c',read),{status:404});db['postIndex/c'].replyTo='p';
db['posts/c'].videoKey='videos/other/forged.mp4';await assert.rejects(buildCommentRemoval('parent','p','c',read),{status:404});
console.log('Comment moderation tests passed: owner only, exact direct reply/reciprocal index, public/private scope, no parent/sibling deletion, no unsafe media removal, close and restore previous settings.');
