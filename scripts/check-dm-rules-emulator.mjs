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
const runId=Date.now().toString(36);
const a=await make('dmA'+runId,'public'), b=await make('dmB'+runId,'public'), s=await make('dmC'+runId,'public');
const canonical=[a.uid,b.uid].sort().join('_'),alt='alternate-'+runId;
const record={initiatorId:a.uid,recipientId:b.uid,members:{[a.uid]:true,[b.uid]:true},memberProfiles:{[a.uid]:{displayName:'A',username:'dmaa'},[b.uid]:{displayName:'B',username:'dmbb'}}};
const msg=(uid,text)=>({senderId:uid,text,createdAt:123,seen:false});
await ok('canonical conversation create',set(ref(a.db,'conversations/'+canonical),record));
await denied('alternate conversation create',set(ref(a.db,'conversations/'+alt),record));
await denied('reverse order id create',set(ref(a.db,'conversations/'+[a.uid,b.uid].sort().reverse().join('_')),record));
await ok('unblocked canonical message',set(ref(a.db,'messages/'+canonical+'/one'),msg(a.uid,'first')));
await ok('unblocked canonical reply',set(ref(b.db,'messages/'+canonical+'/two'),msg(b.uid,'second')));
await denied('nonmember send',set(ref(s.db,'messages/'+canonical+'/third'),msg(s.uid,'bad')));
await denied('nonmember read',get(ref(s.db,'messages/'+canonical)));
// Emulate old arbitrary ID before patch using emulator-only owner auth.
await set(ref({token:'owner'},'conversations/'+alt),record);
await ok('legacy alternate unblocked DM',set(ref(a.db,'messages/'+alt+'/one'),msg(a.uid,'old chat')));
await ok('block canonical in existing UI flow',update(ref(b.db),{['blocks/'+b.uid+'/'+a.uid]:true,['mutes/'+b.uid+'/'+a.uid]:true,['conversationBlocks/'+canonical+'/'+b.uid]:true}));
for(const id of [canonical,alt]) {
 await denied('blocked sender '+id,set(ref(a.db,'messages/'+id+'/blocked'),msg(a.uid,'blocked')));
 await denied('blocker also cannot send '+id,set(ref(b.db,'messages/'+id+'/blocked2'),msg(b.uid,'blocked')));
 await denied('blocked chat preview '+id,update(ref(a.db,'conversations/'+id),{lastMessage:'fake preview',lastMessageAt:123,lastSenderId:a.uid}));
 await denied('blocked typing '+id,set(ref(a.db,'typing/'+id+'/'+a.uid),123));
 await denied('blocked reaction '+id,set(ref(a.db,'messageReactions/'+id+'/one/heart/'+a.uid),true));
 await denied('blocked read receipt '+id,set(ref(a.db,'conversationReadsByUser/'+a.uid+'/'+id),123));
}
await ok('blocked chat history still visible to participant',get(ref(a.db,'messages/'+alt)));
await ok('unblock UI flow',update(ref(b.db),{['blocks/'+b.uid+'/'+a.uid]:null,['conversationBlocks/'+canonical+'/'+b.uid]:null}));
await ok('canonical send after unblock',set(ref(a.db,'messages/'+canonical+'/after'),msg(a.uid,'restored')));
await ok('old alternate send after unblock',set(ref(a.db,'messages/'+alt+'/after'),msg(a.uid,'restored')));
await ok('opposite direction direct block without cached marker',set(ref(a.db,'blocks/'+a.uid+'/'+b.uid),true));
await denied('cached marker not needed',set(ref(b.db,'messages/'+alt+'/blocked3'),msg(b.uid,'blocked')));
console.log(checks,'DM rules emulator assertions passed.');
