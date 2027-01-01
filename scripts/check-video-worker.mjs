import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import worker,{mp4Duration,parseVideoRange} from '../cloudflare/videos.mjs';
import imageWorker from '../cloudflare/media.mjs';
import {validVideoUpload,validVideoKey,isVideoPost,MAX_VIDEO_SECONDS} from '../lib/video-policy.ts';
const {publicKey,privateKey}=generateKeyPairSync('ed25519'),origin='https://www.vayrox.online',host='https://media.example.test';
function bucket(){const data=new Map();return {data,async head(k){const x=data.get(k);return x?{size:x.bytes.length,httpEtag:'"test"',customMetadata:x.metadata}:null},async get(k,o){const x=data.get(k);if(!x)return null;const p=o?.range;return {size:x.bytes.length,httpEtag:'"test"',customMetadata:x.metadata,body:p?x.bytes.slice(p.offset,p.offset+p.length):x.bytes}},async put(k,bytes,o){if(data.has(k))return null;data.set(k,{bytes:new Uint8Array(bytes),metadata:o.customMetadata});return{}},async delete(k){data.delete(k)}}}
const env={MEDIA:bucket(),VIDEOS:bucket(),VERIFY_KEY:publicKey.export({type:'spki',format:'der'}).toString('base64')};
const makeBox=(name,body)=>{const b=Buffer.alloc(8);b.writeUInt32BE(8+body.length);b.write(name,4,'ascii');return Buffer.concat([b,body]);};
const uints=(...values)=>{const b=Buffer.alloc(values.length*4);values.forEach((n,i)=>b.writeUInt32BE(n,i*4));return b};
function mp4Fixture(seconds){const header=uints(0,0,0,1000,seconds*1000),handler=Buffer.concat([uints(0,0),Buffer.from('vide')]),stts=uints(0,1,seconds*10,100);return Buffer.concat([makeBox('ftyp',Buffer.from('isom0000')),makeBox('mdat',Buffer.alloc(12)),makeBox('moov',Buffer.concat([makeBox('mvhd',header),makeBox('trak',makeBox('mdia',Buffer.concat([makeBox('mdhd',header),makeBox('hdlr',handler),makeBox('minf',makeBox('stbl',makeBox('stts',stts)))])))]))]);}
const short=process.argv[2]?readFileSync(process.argv[2]):mp4Fixture(3),edge=process.argv[3]?readFileSync(process.argv[3]):mp4Fixture(35),long=process.argv[4]?readFileSync(process.argv[4]):mp4Fixture(36);
assert.equal(mp4Duration(short),3);assert.equal(mp4Duration(edge),35);assert.equal(mp4Duration(long),36);assert.equal(mp4Duration(Buffer.from('not video')),null);
assert.equal(MAX_VIDEO_SECONDS,35);assert.ok(validVideoUpload({type:'video/mp4',duration:35,size:100}));assert.ok(!validVideoUpload({type:'video/mp4',duration:35.01,size:100}));assert.ok(!validVideoUpload({type:'video/mp4',duration:1,size:21*1024*1024}));
assert.deepEqual(parseVideoRange('bytes=0-9',100),{offset:0,length:10});assert.deepEqual(parseVideoRange('bytes=-10',100),{offset:90,length:10});assert.deepEqual(parseVideoRange('bytes=80-',100),{offset:80,length:20});assert.equal(parseVideoRange('bytes=100-110',100),null);assert.equal(parseVideoRange('bytes=1-2,3-4',100),null);
const key='videos/demo-owner/'+randomUUID()+'.mp4';assert.ok(validVideoKey(key,'demo-owner'));assert.ok(!validVideoKey(key,'other-owner'));assert.ok(isVideoPost({videoUrl:host+'/'+key}));assert.ok(!isVideoPost({videoUrl:host+'/'+key,isPrivate:true}));
function signed(k,type,size,method='PUT'){const exp=Math.floor(Date.now()/1000)+60;const payload=method==='DELETE'?['DELETE',k,exp]:[k,type,size,exp];const sig=sign(null,Buffer.from(payload.join('\n')),privateKey).toString('base64');return host+'/'+k+'?'+new URLSearchParams({exp:String(exp),sig});}
const upload=(k,content,type='video/mp4')=>worker.fetch(new Request(signed(k,type,content.length),{method:'PUT',headers:{origin,'content-type':type,'content-length':String(content.length)},body:content}),env);
assert.equal((await upload(key,short)).status,201);assert.equal(env.MEDIA.data.size,0);assert.equal(env.VIDEOS.data.size,1);assert.equal((await upload(key,short)).status,412);
const edgeKey='videos/demo-owner/'+randomUUID()+'.mp4';assert.equal((await upload(edgeKey,edge)).status,201);
const longKey='videos/demo-owner/'+randomUUID()+'.mp4';assert.equal((await upload(longKey,long)).status,422);assert.ok(!env.VIDEOS.data.has(longKey));
const head=await worker.fetch(new Request(host+'/'+key,{method:'HEAD'}),env);assert.equal(head.headers.get('content-length'),String(short.length));assert.equal(head.headers.get('x-vayrox-video-duration'),'3');
const range=await worker.fetch(new Request(host+'/'+key,{headers:{Range:'bytes=0-9'}}),env);assert.equal(range.status,206);assert.equal(range.headers.get('Content-Range'),`bytes 0-9/${short.length}`);assert.equal((await range.arrayBuffer()).byteLength,10);
assert.equal((await worker.fetch(new Request(host+'/'+key,{headers:{Range:`bytes=${short.length}-`}}),env)).status,416);
assert.equal((await worker.fetch(new Request(host+'/'+key,{method:'DELETE'}),env)).status,403);
assert.equal((await worker.fetch(new Request(signed(key,'',0,'DELETE'),{method:'DELETE'}),env)).status,204);assert.equal((await worker.fetch(new Request(host+'/'+key),env)).status,404);
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(12)]),imageKey='posts/'+randomUUID()+'.png';assert.equal((await imageWorker.fetch(new Request(signed(imageKey,'image/png',png.length),{method:'PUT',headers:{origin,'content-type':'image/png','content-length':String(png.length)},body:png}),env)).status,201);assert.ok(env.MEDIA.data.has(imageKey));assert.ok(!env.VIDEOS.data.has(imageKey));
console.log('Video worker checks passed: actual 35s cap, ownership paths, signed uploads, separate bucket, range playback, deletion, and unchanged image uploads.');
