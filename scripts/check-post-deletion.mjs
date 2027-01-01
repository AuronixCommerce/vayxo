import assert from 'node:assert/strict';
import {buildOwnedPostDeletion, deleteOwnedPost} from '../lib/firebase/delete-owned-post.ts';
const owner='owner', other='other', id='test', parent='parent';
const fixtures={
 ["postIndex/"+id]:{authorId:owner,private:false,storageOwnerId:owner,replyTo:parent},
 ["posts/"+id]:{authorId:owner,text:'Test content',replyTo:parent},
 ["likes/"+id]:{[other]:true}, ["reposts/"+id]:{[other]:true}, ["bookmarks/"+id]:{[other]:true},
 ["replyIndex/"+parent]:{[id]:{authorId:owner}, second:{authorId:other}},
 ["pinnedPost/"+owner]:id,
};
let patch; let reads=[];
const read=async path=>{reads.push(path);return fixtures[path]??null;};
const deps={read,allowed:async()=>true,change:async p=>{patch=p}};
await deleteOwnedPost(owner,id,deps);
assert.equal(patch['posts/'+id],null);
for(const kind of ['likes','reposts','bookmarks']){
 assert.equal(patch[kind+'/'+id],null);
 assert.equal(patch[kind+'ByUser/'+other+'/'+id],null);
}
assert.equal(patch['replyCounts/'+parent],1);
assert.equal(patch['replyIndex/'+parent+'/'+id],null);
assert.equal(patch['pinnedPost/'+owner],null);
await assert.rejects(deleteOwnedPost(other,id,deps),{status:404});
await assert.rejects(deleteOwnedPost(owner,id,{...deps,allowed:async()=>false}),{status:403});
await assert.rejects(deleteOwnedPost(owner,'../test',deps),{status:400});
fixtures['postIndex/'+id]={authorId:owner,private:true,storageOwnerId:other,replyTo:parent};
fixtures['privatePosts/'+other+'/'+id]={authorId:owner,isPrivate:true,privacyOwnerId:other,replyTo:parent};
const privatePatch=await buildOwnedPostDeletion(owner,id,read);
assert.equal(privatePatch['privatePosts/'+other+'/'+id],null);
assert.equal(privatePatch['posts/'+id],undefined);
await assert.rejects(buildOwnedPostDeletion(owner,id,read,true),{status:404});
fixtures['privatePosts/'+other+'/'+id].authorId=other;
await assert.rejects(buildOwnedPostDeletion(owner,id,read),{status:404});
console.log('Post deletion tests passed: ownership, privacy, suspended user, indexes and admin public scope.');
// For a public video, storage cleanup must succeed before removing the post.
fixtures['postIndex/'+id]={authorId:owner,private:false,storageOwnerId:owner};fixtures['posts/'+id]={authorId:owner,videoKey:'videos/owner/12345678-1234-1234-1234-123456789abc.mp4'};
let removed=false,changed=false;const videoDeps={...deps,removeVideo:async(key,uid)=>{assert.equal(uid,owner);assert.equal(key,fixtures['posts/'+id].videoKey);removed=true;},change:async()=>{assert.equal(removed,true);changed=true;}};
await assert.rejects(deleteOwnedPost(other,id,videoDeps),{status:404});assert.equal(removed,false);await assert.rejects(deleteOwnedPost(owner,id,{...videoDeps,removeVideo:async()=>{throw Error('storage unavailable')}}));assert.equal(changed,false);await deleteOwnedPost(owner,id,videoDeps);assert.equal(changed,true);console.log('Video deletion cleanup tests passed.');
