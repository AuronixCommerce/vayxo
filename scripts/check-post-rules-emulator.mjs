import assert from 'node:assert/strict';
const projectId='demo-vayrox-qa';
const ref=(db,path='')=>({db,path});
async function request({db,path},method,body){
 const url=new URL('http://127.0.0.1:9000/'+path+'.json');
 url.searchParams.set('ns',projectId+'-default-rtdb');
 url.searchParams.set('auth',db.token);
 const r=await fetch(url,{method,headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(8000)});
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
 await denied('old global count read',get(ref(b.db,'replyCounts')));
 await denied('old arbitrary count write',set(ref(b.db,'replyCounts/public-test'),999));
 await denied('old private count read',get(ref(a.db,'replyCounts/private-test')));
 await denied('nonfollower cannot read private reply index',get(ref(a.db,'replyIndex/private-test')));
 await ok('follower can read scoped private reply index',get(ref(b.db,'replyIndex/private-test')).then(x=>assert.equal(Object.keys(x||{}).length,1)));
 await denied('missing parent reply write',write(b,'orphan-reply',false,b.uid,'missing-parent'));
 await denied('public reply missing reciprocal replyIndex',update(ref(b.db),{'posts/no-reply-index':post(b.uid,'test',false,b.uid,'public-test'),'postIndex/no-reply-index':index(b.uid,false,b.uid,'public-test')}));
 await denied('private reply missing reciprocal replyIndex',update(ref(b.db),{['privatePosts/'+c.uid+'/no-private-reply-index']:post(b.uid,'test',true,c.uid,'private-test'),'postIndex/no-private-reply-index':index(b.uid,true,c.uid,'private-test')}));
 await denied('partial post deletion',set(ref(b.db,'posts/public-reply'),null));
 await denied('partial index deletion',set(ref(b.db,'postIndex/public-reply'),null));
 await denied('partial reply index deletion',set(ref(b.db,'replyIndex/public-test/public-reply'),null));
 await ok('concurrent replies',Promise.all([write(a,'reply-second',false,a.uid,'public-test'),write(b,'reply-third',false,b.uid,'public-test')]));
 await ok('scoped reply count matches metadata',get(ref(a.db,'replyIndex/public-test')).then(x=>assert.equal(Object.keys(x||{}).length,3)));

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
 console.log(checks,'emulator assertions passed.');
}finally{}
