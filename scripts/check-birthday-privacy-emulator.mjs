import assert from 'node:assert/strict';
import {buildPrivateBirthdayChanges,validBirthday} from '../lib/firebase/private-birthday.ts';
const ns='demo-vayrox-qa-default-rtdb';
async function request(path,token,method='GET',body){
 const url=new URL('http://127.0.0.1:9000/'+path+'.json');url.searchParams.set('ns',ns);if(token&&token!=='owner')url.searchParams.set('auth',token);
 const r=await fetch(url,{method,headers:{'Content-Type':'application/json',...(token==='owner'?{Authorization:'Bearer owner'}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('HTTP '+r.status+': '+await r.text());return r.json();
}
async function account(label){
 const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:label+'@example.test',password:'Synthetic123!',returnSecureToken:true}),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Local auth emulator failed');const a=await r.json();const p={uid:a.localId,username:label,displayName:label};await request('users/'+p.uid,a.idToken,'PUT',p);return {p,token:a.idToken};
}
let checks=0;function pass(label){checks++;console.log('PASS',label)}
const deny=async(label,p)=>{await assert.rejects(p,/permission.denied|PERMISSION_DENIED/i);pass(label)};
const a=await account('birthowner'), b=await account('birthvisitor');
const own='vayroxPrivateProfiles/'+a.p.uid+'/birthday', profile='users/'+a.p.uid;
await deny('cannot add new birthday to public profile',request(profile+'/birthday',a.token,'PUT','1990-04-10'));
await deny('cannot write someone else private birthday',request(own,b.token,'PUT','1990-04-10'));
await deny('malformed private birthday rejected',request(own,a.token,'PUT','invalid'));
assert.equal(validBirthday('2024-02-29'),true);assert.equal(validBirthday('2023-02-29'),false);assert.equal(validBirthday('9999-12-31'),false);pass('strict calendar validation');
await request('',a.token,'PATCH',buildPrivateBirthdayChanges(a.p.uid,a.p,'1990-04-10'));
assert.equal(await request(own,a.token),'1990-04-10');pass('owner reads private birthday');
await deny('visitor cannot read birthday',request(own,b.token));await deny('unauthenticated cannot read birthday',request(own,null));await deny('visitor cannot enumerate private directory',request('vayroxPrivateProfiles',b.token));
const pub=await request('users',b.token);assert.equal(pub[a.p.uid].birthday,undefined);pass('public directory excludes private birthday');
// Seed a synthetic legacy record only via emulator admin token (not production).
await request(profile,'owner','PUT',{...a.p,birthday:'1991-05-11'});
assert.equal((await request(profile,b.token)).birthday,'1991-05-11');pass('known legacy exposure reproduced in fixture');
await deny('legacy public birthday cannot be changed',request(profile+'/birthday',a.token,'PUT','1992-06-12'));
await request(profile,a.token,'PATCH',{displayName:'Updated'});pass('unrelated profile settings remain compatible pre-migration');
const old=await request(profile,a.token);await request('',a.token,'PATCH',buildPrivateBirthdayChanges(a.p.uid,old,'1991-05-11'));
assert.equal((await request(profile,b.token)).birthday,undefined);assert.equal(await request(own,a.token),'1991-05-11');pass('legacy migration atomically removes public value');
await request('',a.token,'PATCH',buildPrivateBirthdayChanges(a.p.uid,a.p,''));assert.equal(await request(own,a.token),null);pass('owner can clear private optional birthday');
console.log(checks+' privacy emulator assertions passed.');
