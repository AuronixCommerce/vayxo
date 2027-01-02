import assert from 'node:assert/strict';
const projectId='demo-vayrox-qa';
const ref=(db,path='')=>({db,path});
async function request({db,path},method,body){
 const url=new URL('http://127.0.0.1:9000/'+path+'.json');
 url.searchParams.set('ns',projectId+'-default-rtdb');
 if(db.token!=='owner')url.searchParams.set('auth',db.token);
 const r=await fetch(url,{method,headers:{'Content-Type':'application/json',...(db.token==='owner'?{Authorization:'Bearer owner'}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('HTTP '+r.status+': '+await r.text());return r.json();
}
const set=(ref,value)=>request(ref,'PUT',value),update=(ref,value)=>request(ref,'PATCH',value),get=ref=>request(ref,'GET');
async function make(label,privacy){
 const endpoint='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-key';
 const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:label+'@example.test',password:'Synthetic123!',returnSecureToken:true}),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Local auth emulator error '+r.status+': '+await r.text());
 const credential=await r.json(),uid=credential.localId,db={token:credential.idToken};
 await set(ref(db,'users/'+uid),{uid,displayName:label,username:label,accountVisibility:privacy});
 return {uid,db};
}
let checks=0;
const ok=async(label,p)=>{await p;checks++;console.log('PASS',label)};
const denied=async(label,p)=>{await assert.rejects(p,/permission.denied|PERMISSION_DENIED|permission_denied/i);checks++;console.log('PASS blocked',label)};
const post=(u,text,priv=false,owner=u,replyTo)=>({authorId:u,authorName:'Synthetic',username:'owner',text,createdAt:123,counts:{likes:0,replies:0,reposts:0,views:0},isPrivate:priv,...(priv?{privacyOwnerId:owner}:{}),...(replyTo?{replyTo}:{})});
const index=(u,priv=false,owner=u,replyTo)=>({authorId:u,private:priv,storageOwnerId:owner,...(replyTo?{replyTo}:{})});
const write=async(u,id,priv=false,owner=u.uid,replyTo)=>update(ref(u.db),{
 [priv?'privatePosts/'+owner+'/'+id:'posts/'+id]:post(u.uid,'test',priv,owner,replyTo),
 ['postIndex/'+id]:index(u.uid,priv,owner,replyTo),
 ...(replyTo?{['replyIndex/'+replyTo+'/'+id]:index(u.uid,priv,owner)}:{})
});
try{
 const a=await make('alice','public'), b=await make('bob','public'), c=await make('carol','private');
 await ok('public create',write(a,'public-test'));
 const videoFields={videoKey:'videos/'+a.uid+'/12345678-1234-1234-1234-123456789abc.mp4',videoUrl:'https://media.example.test/videos/'+a.uid+'/12345678-1234-1234-1234-123456789abc.mp4',videoType:'video/mp4',videoSize:1234,videoDuration:35};
 await denied('client cannot forge video fields on text post',update(ref(a.db,'posts/public-test'),videoFields));
 await denied('client cannot publish fake video',update(ref(a.db),{'posts/fake-video':{...post(a.uid,'video'),...videoFields},'postIndex/fake-video':index(a.uid)}));
 await ok('server-only synthetic video creation',update(ref({token:'owner'}),{'posts/real-video':{...post(a.uid,'video'),...videoFields},'postIndex/real-video':index(a.uid)}));
 await ok('signed-in user reads published video',get(ref(b.db,'posts/real-video')).then(x=>assert.equal(x.videoDuration,35)));
 await ok('owner edits video caption',update(ref(a.db,'posts/real-video'),{text:'video caption edited'}));
 await denied('owner cannot change video asset',update(ref(a.db,'posts/real-video'),{videoUrl:'https://example.test/other.mp4'}));
 await denied('client cannot directly delete video object record',set(ref(a.db,'posts/real-video'),null));
 await denied('private video cannot be created by client',update(ref(c.db),{['privatePosts/'+c.uid+'/private-video']:{...post(c.uid,'private video',true,c.uid),...videoFields},'postIndex/private-video':index(c.uid,true,c.uid)}));

 await ok('public edit own',update(ref(a.db,'posts/public-test'),{text:'updated'}));
 await denied('existing post takeover',set(ref(b.db,'posts/public-test'),post(b.uid,'forbidden')));
 await denied('author change',update(ref(a.db,'posts/public-test'),{authorId:b.uid}));
 await denied('wrong or missing index',set(ref(a.db,'posts/unindexed'),post(a.uid,'unindexed')));
 await denied('private account cannot post publicly',write(c,'private-bypass'));
 await ok('private create',write(c,'private-test',true,c.uid));
 await denied('nonfollower private read',get(ref(b.db,'privatePosts/'+c.uid+'/private-test')));
 await denied('nonfollower private write',write(b,'nonfollower',true,c.uid,'private-test'));
 // Private owner can approve a follower via the existing follower mechanic.
 await ok('private follow request',set(ref(b.db,'followRequests/'+c.uid+'/'+b.uid),{createdAt:123}));
 await ok('owner follower approval',set(ref(c.db,'followers/'+c.uid+'/'+b.uid),true));
 await ok('follower private reply',write(b,'private-reply',true,c.uid,'private-test'));
 await denied('follower cannot seize private post',set(ref(b.db,'privatePosts/'+c.uid+'/private-test'),post(b.uid,'forbidden',true,c.uid,'private-test')));
 await ok('atomic public reply',write(b,'public-reply',false,b.uid,'public-test'));
 // New replies are checked by the atomic database write, not only the UI.
 await ok('owner closes public comments',set(ref(a.db,'postMeta/public-test'),{audience:'everyone',replyPermission:'nobody'}));
 await denied('non-owner cannot reopen comments',set(ref(b.db,'postMeta/public-test'),{audience:'everyone',replyPermission:'everyone'}));
 await denied('closed public thread rejects peer reply',write(b,'closed-public-peer',false,b.uid,'public-test'));
 await denied('closed public thread rejects owner reply',write(a,'closed-public-owner',false,a.uid,'public-test'));
 await ok('existing public comments still readable',get(ref(b.db,'posts/public-reply')));
 await ok('existing public comment still editable',update(ref(b.db,'posts/public-reply'),{text:'Edited while closed'}));
 await denied('atomic reopen cannot smuggle a new reply',update(ref(a.db),{'postMeta/public-test':{audience:'everyone',replyPermission:'everyone'},'posts/atomic-reopen':post(a.uid,'test',false,a.uid,'public-test'),'postIndex/atomic-reopen':index(a.uid,false,a.uid,'public-test'),'replyIndex/public-test/atomic-reopen':index(a.uid,false,a.uid)}));
 await ok('owner reopens public comments',set(ref(a.db,'postMeta/public-test'),{audience:'everyone',replyPermission:'everyone'}));
 await denied('atomic close cannot smuggle a new reply',update(ref(a.db),{'postMeta/public-test':{audience:'everyone',replyPermission:'nobody'},'posts/atomic-close':post(a.uid,'test',false,a.uid,'public-test'),'postIndex/atomic-close':index(a.uid,false,a.uid,'public-test'),'replyIndex/public-test/atomic-close':index(a.uid,false,a.uid)}));
 await ok('owner closes private comments',set(ref(c.db,'postMeta/private-test'),{audience:'followers',replyPermission:'nobody'}));
 await denied('closed private thread rejects follower reply',write(b,'closed-private-peer',true,c.uid,'private-test'));
 await denied('closed private thread rejects owner reply',write(c,'closed-private-owner',true,c.uid,'private-test'));
 await ok('existing private comments still readable',get(ref(b.db,'privatePosts/'+c.uid+'/private-reply')));
 await ok('owner reopens private comments',set(ref(c.db,'postMeta/private-test'),{audience:'followers',replyPermission:'everyone'}));
 await ok('reopened private thread allows follower reply',write(b,'reopen-private-peer',true,c.uid,'private-test'));
 await ok('reopened public thread allows owner reply',write(a,'reopen-public-owner',false,a.uid,'public-test'));

 await denied('forge reply index',update(ref(b.db),{'replyIndex/public-test/forged':index(b.uid,false,b.uid)}));
 await denied('change index owner',update(ref(a.db,'postIndex/public-test'),{authorId:b.uid}));
 await denied('change index visibility',update(ref(a.db,'postIndex/public-test'),{private:true}));
 await denied('media on new private post',update(ref(c.db),{['privatePosts/'+c.uid+'/media-test']:{...post(c.uid,'private',true,c.uid),media:['https://example.test/media']},'postIndex/media-test':index(c.uid,true,c.uid)}));
 await ok('reaction atomically create',update(ref(b.db),{['likes/public-test/'+b.uid]:true,['likesByUser/'+b.uid+'/public-test']:true}));
 await denied('reaction fake post',update(ref(b.db),{['likes/missing/'+b.uid]:true,['likesByUser/'+b.uid+'/missing']:true}));
 await ok('reaction remove',update(ref(b.db),{['likes/public-test/'+b.uid]:null,['likesByUser/'+b.uid+'/public-test']:null}));
 await denied('profile view opt-out',set(ref(b.db,'profileViews/'+a.uid+'/'+b.uid),{lastViewedAt:123}));
 await ok('profile view opt-in',set(ref(a.db,'profilePrefs/'+a.uid),{showProfileViews:true}));
 await ok('allowed profile view',set(ref(b.db,'profileViews/'+a.uid+'/'+b.uid),{lastViewedAt:123}));
 const gone=await make('deletinguser','public'),live=await make('freshuser','public');
 const tomb=new URL('http://127.0.0.1:9000/accountDeletion/'+gone.uid+'.json');tomb.searchParams.set('ns',projectId+'-default-rtdb');
 const adminWrite=await fetch(tomb,{method:'PUT',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({phase:'disable',actor:'synthetic-owner'})});assert.ok(adminWrite.ok,'Emulator admin seed failed');
 await denied('deleted uid cannot update profile',set(ref(gone.db,'users/'+gone.uid),{uid:gone.uid,username:'deleteduser',displayName:'Deleted'}));
 await denied('deleted uid cannot claim name',set(ref(gone.db,'usernames/deleteduser'),gone.uid));
 await denied('deleted uid cannot publish',write(gone,'deleted-post'));
 await denied('deleted uid cannot write AI thread',set(ref(gone.db,'aiThreads/'+gone.uid+'/test'),{title:'Synthetic'}));
 await denied('deleted uid cannot create support ticket',set(ref(gone.db,'supportTickets/'+gone.uid+'/test'),{status:'open',subject:'Test',message:'Test'}));
 await denied('deleted uid cannot read users',get(ref(gone.db,'users/'+live.uid)));
 await denied('live cannot read tombstone',get(ref(live.db,'accountDeletion/'+gone.uid)));
 await denied('live cannot clear tombstone',set(ref(live.db,'accountDeletion/'+gone.uid),null));
 await denied('live cannot notify deleted uid',set(ref(live.db,'notifications/'+gone.uid+'/test'),{actorId:live.uid,actorName:'Fresh',type:'like',postId:'test',createdAt:123}));
 await denied('live cannot create follow request to deleted uid',set(ref(live.db,'followRequests/'+gone.uid+'/'+live.uid),{createdAt:123}));
 await denied('live cannot create group with deleted uid',set(ref(live.db,'groupConversations/deleted-member-group'),{ownerId:live.uid,name:'Synthetic',members:{[live.uid]:true,[gone.uid]:true},createdAt:123}));
 await denied('live cannot create direct conversation with deleted uid',set(ref(live.db,'conversations/deleted-member-direct'),{initiatorId:live.uid,recipientId:gone.uid,members:{[live.uid]:true,[gone.uid]:true},createdAt:123}));
 await ok('fresh unrelated user can publish',write(live,'fresh-post'));
 // Exclusive-enrollment marker is unlisted in client rules (root deny), server only.
 const markerUrl=new URL('http://127.0.0.1:9000/vayroxOnlyAccounts/'+live.uid+'.json');markerUrl.searchParams.set('ns',projectId+'-default-rtdb');
 const syntheticMarker={uid:live.uid,app:'vayrox',exclusive:true,version:1,source:'manual-verified-vayrox-exclusive',verifiedAt:1700000000001,identityFingerprint:'a'.repeat(64)};
 await denied('client cannot create its own exclusive enrollment',set(ref(live.db,'vayroxOnlyAccounts/'+live.uid),syntheticMarker));
 const markerSeed=await fetch(markerUrl,{method:'PUT',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify(syntheticMarker)});assert.ok(markerSeed.ok);
 await denied('client cannot read exclusive enrollment marker',get(ref(live.db,'vayroxOnlyAccounts/'+live.uid)));
 await denied('client cannot change exclusive enrollment marker',set(ref(live.db,'vayroxOnlyAccounts/'+live.uid),null));
 const markerAdminGet=await fetch(markerUrl,{headers:{Authorization:'Bearer owner'}});assert.ok(markerAdminGet.ok);assert.equal((await markerAdminGet.json()).uid,live.uid);checks++;console.log('PASS only server can verify synthetic exclusive enrollment');

 // Shared support-ticket namespace: server-only, including query reads by email.
 const ticketUrl=new URL('http://127.0.0.1:9000/tickets/local-fixture.json');ticketUrl.searchParams.set('ns',projectId+'-default-rtdb');
 const seedTicket=await fetch(ticketUrl,{method:'PUT',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({email:'synthetic@example.test',sellerUid:'synthetic-seller',uid:'synthetic-customer',subject:'Local fixture'})});assert.ok(seedTicket.ok);
 await denied('authenticated client cannot read shared support ticket',get(ref(live.db,'tickets/local-fixture')));
 await denied('authenticated client cannot create shared support ticket',set(ref(live.db,'tickets/new-fixture'),{email:'synthetic@example.test'}));
 await denied('authenticated client cannot delete shared support ticket',set(ref(live.db,'tickets/local-fixture'),null));
 for(const method of ['GET','PUT']){const r=await fetch(ticketUrl,{method,...(method==='PUT'?{headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'anonymous@example.test'})}:{})});assert.ok(!r.ok,'Anonymous shared ticket '+method+' denied');checks++;console.log('PASS blocked anonymous shared ticket '+method);}
 for(const [field,value] of [['email','synthetic@example.test'],['sellerUid','synthetic-seller'],['uid','synthetic-customer']]){
  const ticketQuery=new URL('http://127.0.0.1:9000/tickets.json');ticketQuery.searchParams.set('ns',projectId+'-default-rtdb');ticketQuery.searchParams.set('orderBy',JSON.stringify(field));ticketQuery.searchParams.set('equalTo',JSON.stringify(value));
  const forbiddenQuery=new URL(ticketQuery);forbiddenQuery.searchParams.set('auth',live.db.token);const forbidden=await fetch(forbiddenQuery);assert.ok(!forbidden.ok);checks++;console.log('PASS blocked authenticated support query by '+field);
  const anonQuery=await fetch(ticketQuery);assert.ok(!anonQuery.ok);checks++;console.log('PASS blocked anonymous support query by '+field);
  const adminQuery=await fetch(ticketQuery,{headers:{Authorization:'Bearer owner'}});assert.ok(adminQuery.ok);assert.equal((await adminQuery.json())['local-fixture'][field],value);checks++;console.log('PASS server support query by indexed '+field);
 }

 // Auth emulator only: delete the synthetic identity, remove its fixture profile,
 // and verify the same email registers a NEW uid while the old uid stays fenced.
 const authBase='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
 const erase=await fetch(authBase+'/accounts:delete?key=fake-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:gone.db.token})});
 assert.ok(erase.ok,'Synthetic Auth deletion failed: '+erase.status);
 const oldUser=new URL('http://127.0.0.1:9000/users/'+gone.uid+'.json');oldUser.searchParams.set('ns',projectId+'-default-rtdb');
 const removed=await fetch(oldUser,{method:'DELETE',headers:{Authorization:'Bearer owner'}});assert.ok(removed.ok);
 const recreated=await make('deletinguser','public');assert.notEqual(recreated.uid,gone.uid);
 await ok('same email receives a new uid and can claim handle',set(ref(recreated.db,'usernames/deletinguser'),recreated.uid));
 await ok('recreated account can publish',write(recreated,'recreated-post'));
 await denied('old uid cannot reclaim handle',set(ref(gone.db,'usernames/deletinguser'),gone.uid));

 console.log(checks,'emulator assertions passed.');
}finally{}
