import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advanceDeletion,validateDeletionTarget,removeNextAuthoredPost,keys,assertSafeDeletionPatch} from '../lib/firebase/account-deletion.ts';
const db={
 users:{target:{uid:'target',username:'target'},peer:{uid:'peer',username:'peer'},owner:{uid:'owner',username:'owner'}},
 usernames:{target:'target',oldtarget:'target',peer:'peer',owner:'owner'},
 posts:{one:{authorId:'target',videoKey:'videos/target/12345678-1234-1234-1234-123456789abc.mp4'},two:{authorId:'peer'}},
 postIndex:{one:{authorId:'target',private:false},two:{authorId:'peer',private:false},reply:{authorId:'target',private:true,storageOwnerId:'peer'}},
 privatePosts:{peer:{reply:{authorId:'target',isPrivate:true,privacyOwnerId:'peer'},keep:{authorId:'peer',isPrivate:true,privacyOwnerId:'peer'}},target:{otherreply:{authorId:'peer',isPrivate:true,privacyOwnerId:'target'}}},
 likes:{two:{target:true,peer:true}},likesByUser:{target:{two:true},peer:{two:true}},
 following:{target:{peer:true},peer:{target:true}},followers:{target:{peer:true},peer:{target:true}},
 followRequests:{peer:{target:{createdAt:1}}},communityNotes:{one:{authorId:'target'},two:{authorId:'peer'}},
 conversations:{room:{members:{target:true,peer:true},memberProfiles:{target:{username:'target'},peer:{username:'peer'}},lastSenderId:'target',lastMessage:'Target message'}},
 messages:{room:{mine:{senderId:'target'},other:{senderId:'peer'}}},messageReactions:{room:{other:{heart:{target:true,peer:true}}}},
 groupConversations:{room:{members:{target:true,peer:true},ownerId:'target'}},groupMessages:{room:{mine:{senderId:'target'},other:{senderId:'peer'}}},
 notifications:{peer:{a:{actorId:'target'},b:{actorId:'peer'}}},listMembers:{peer:{list1:{target:true,peer:true}}},
 aiThreads:{target:{one:{title:'test'}},peer:{one:{title:'test'}}},reports:{old:{targetUid:'target',reporterId:'peer'}},
};
const clone=x=>JSON.parse(JSON.stringify(x));
function get(path){return path.split('/').filter(Boolean).reduce((a,k)=>a?.[k],db)??null;}
function set(path,value){const parts=path.split('/'),last=parts.pop();let node=db;for(const p of parts){if(!node[p]){if(value===null)return;node[p]={};}node=node[p];}if(value===null)delete node[last];else node[last]=value;}
const read=async(path,query)=>{
 const v=get(path);if(!query)return clone(v);if(query==='?shallow=true')return Object.fromEntries(Object.keys(v||{}).map(k=>[k,true]));
 const p=new URLSearchParams(query),field=JSON.parse(p.get('orderBy')),match=JSON.parse(p.get('equalTo')),limit=Number(p.get('limitToFirst'));return clone(Object.fromEntries(Object.entries(v||{}).filter(([,row])=>(field==='$value'?row:row[field])===match).slice(0,limit)));
};
let disabled=false,deleted=false,authCalls=[],videoCalls=0;
const deps={read,removeVideo:async(k,u)=>{assert.equal(u,'target');assert.ok(k.startsWith('videos/target/'));videoCalls++;},authMutation:async(uid,action)=>{assert.equal(uid,'target');authCalls.push(action);if(action==='update')disabled=true;else{assert.equal(disabled,true);assert.equal(get('posts/one'),null);assert.equal(get('usernames/target'),'target');deleted=true;}},releaseHandle:async(uid,h)=>{assert.equal(deleted,true);if(get('usernames/'+h)===uid)set('usernames/'+h,null);},auditId:()=> 'synthetic-audit'};
assert.doesNotThrow(()=>validateDeletionTarget('owner','target','target','Synthetic deletion test','owner'));
for(const args of [['owner','owner','owner','test owner','owner'],['actor','owner','owner','test owner','owner'],['owner','target','peer','wrong confirmation','owner'],['owner','../target','../target','invalid path','owner'],['owner','target','target','x','owner']])assert.throws(()=>validateDeletionTarget(...args));
await assert.rejects(removeNextAuthoredPost('target',null,read,async()=>{throw Error('storage unavailable');}));
assert.ok(get('posts/one'));
let job={phase:'disable',cursor:'',scan:0,actor:'owner',reason:'Synthetic deletion test',createdAt:1},count=0;
while(job.phase!=='complete'&&count++<100){const result=await advanceDeletion('target',job,deps);for(const [path,value] of Object.entries(result.changes))set(path,value);job=result.job;}
assert.equal(job.phase,'complete');assert.deepEqual(authCalls,['update','delete']);assert.equal(videoCalls,1);
for(const path of ['users/target','usernames/target','usernames/oldtarget','posts/one','privatePosts/peer/reply','communityNotes/one','messages/room/mine','groupMessages/room/mine','likes/two/target','likesByUser/target','following/peer/target','followers/peer/target','followRequests/peer/target','notifications/peer/a','listMembers/peer/list1/target','aiThreads/target','messageReactions/room/other/heart/target','conversations/room/members/target','groupConversations/room/members/target'])assert.equal(get(path),null,path);
for(const path of ['users/owner','users/peer','usernames/owner','usernames/peer','posts/two','privatePosts/peer/keep','privatePosts/target/otherreply','communityNotes/two','messages/room/other','groupMessages/room/other','likes/two/peer','notifications/peer/b','listMembers/peer/list1/peer','aiThreads/peer','messageReactions/room/other/heart/peer','conversations/room/members/peer','groupConversations/room/members/peer','reports/old','moderationV2/audit/synthetic-audit'])assert.notEqual(get(path),null,path);
assert.equal(get('groupConversations/room/ownerId'),'peer');assert.equal(get('conversationBlocks/room/target'),true);
assert.equal((await advanceDeletion('target',job,deps)).job.phase,'complete');assert.deepEqual(authCalls,['update','delete']);
const rules=JSON.parse(readFileSync(new URL('../database.rules.json',import.meta.url),'utf8')).rules;let countRules=0;function check(x){for(const[k,v]of Object.entries(x)){if(k==='.write'&&typeof v==='string'&&v!=='false'){assert.match(v,/!root\.child\('accountDeletion'\)\.child\(auth\.uid\)\.exists\(\)/);countRules++;}else if(v&&typeof v==='object'&&!Array.isArray(v))check(v)}}check(rules);assert.deepEqual(rules.accountDeletion,{'.read':false,'.write':false});
assert.ok(rules.messages.$id['.indexOn'].includes('senderId'));assert.ok(rules.groupMessages.$id['.indexOn'].includes('senderId'));assert.ok(rules.usernames['.indexOn'].includes('.value'));
console.log('Account deletion local staged synthetic test passed:',count,'steps,',countRules,'write-rule fences; owner/peer retained, Auth before handle release, failure safe.');

assert.throws(()=>keys({'bad/key':true}),{status:409});
assert.throws(()=>keys(Object.fromEntries(Array.from({length:5001},(_,i)=>['id'+i,true]))),{status:413});
assert.throws(()=>assertSafeDeletionPatch({data:'x'.repeat(1024*1024)}),{status:413});
import {evaluateDeletionReadiness,identityPermissions,rulesMatchKnownNamespaces} from '../lib/firebase/account-deletion-readiness.ts';
const serverTickets={'.indexOn':['email','sellerUid','uid'],'.read':false,'.write':false};assert.deepEqual(rules.tickets,serverTickets);
const expected={'.read':false,'.write':false,users:{'.read':'auth != null'},tickets:serverTickets}, project='erprise-app', dbUrl='https://erprise-app-default-rtdb.firebaseio.com';
let probeCalls=0;
const rulesProbe=async()=>{probeCalls++; return expected}, iamProbe=async()=>{probeCalls++; return [...identityPermissions]};
assert.deepEqual(await evaluateDeletionReadiness(false,project,dbUrl,expected,rulesProbe,iamProbe),{ready:false,reason:'disabled'});assert.equal(probeCalls,0);
assert.deepEqual(await evaluateDeletionReadiness(true,'other',dbUrl,expected,rulesProbe,iamProbe),{ready:false,reason:'project-mismatch'});assert.equal(probeCalls,0);
assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,async()=>({...expected,'.read':true}),iamProbe),{ready:false,reason:'rules-mismatch'});assert.equal(probeCalls,0);
assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,rulesProbe,async()=>[identityPermissions[0]]),{ready:false,reason:'iam-missing'});
assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,rulesProbe,async()=>{throw Error('fake private provider detail')}),{ready:false,reason:'unavailable'});
assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,rulesProbe,iamProbe),{ready:true,reason:'ready'});
console.log('Readiness mock checks passed (disabled, wrong project, rule mismatch, missing IAM, blocked probe, ready); scan and patch bounds fail closed.');
const legacyTickets={'.indexOn':['email'],'.read':true,'.write':true};assert.equal(rulesMatchKnownNamespaces({...expected,tickets:legacyTickets},expected),false);assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,async()=>({...expected,tickets:legacyTickets}),iamProbe),{ready:false,reason:'legacy-shared-tickets'});assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,async()=>({...expected,tickets:{'.read':false,'.write':false}}),iamProbe),{ready:false,reason:'rules-mismatch'});assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,async()=>({...expected,tickets:{'.indexOn':['email'],'.read':false,'.write':false}}),iamProbe),{ready:false,reason:'rules-mismatch'});const {tickets:removedTickets,...missingTickets}=expected;assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,async()=>missingTickets,iamProbe),{ready:false,reason:'rules-mismatch'});assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,missingTickets,async()=>missingTickets,iamProbe),{ready:false,reason:'rules-mismatch'});
assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,async()=>({...expected,tickets:{'$uid':{'.write':'auth != null'}}}),iamProbe),{ready:false,reason:'rules-mismatch'});
assert.deepEqual(await evaluateDeletionReadiness(true,project,dbUrl,expected,async()=>({...expected,unexpected:{'.read':false,'.write':false}}),iamProbe),{ready:false,reason:'rules-mismatch'});
console.log('Server-only tickets must match exactly; legacy public, missing and unexpected rules fail closed.');
