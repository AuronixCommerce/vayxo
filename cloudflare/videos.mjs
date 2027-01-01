// Bind VIDEOS to the separate private vayrox-videos R2 bucket. VERIFY_KEY is a public SPKI key.
const origins = new Set(["https://www.vayrox.online", "https://vayrox.online"]);
const decode = (text) => Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));
// Parse normal non-fragmented ISO BMFF video timelines, including sample durations.
// Reject unknown/truncated/fragmented files rather than trusting user-declared duration.
export function mp4Duration(bytes){
 try{
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u=(n)=>v.getUint32(n),u64=n=>{const x=v.getBigUint64(n);if(x>BigInt(Number.MAX_SAFE_INTEGER))throw Error();return Number(x)},type=n=>String.fromCharCode(...bytes.subarray(n,n+4));
  function boxes(start,end){const result=[];let cursor=start;while(cursor<end){if(end-cursor<8||result.length>20000)throw Error();let size=u(cursor),header=8;const name=type(cursor+4);if(size===1){if(end-cursor<16)throw Error();size=u64(cursor+8);header=16;}else if(size===0)size=end-cursor;if(size<header||cursor+size>end||!Number.isSafeInteger(size))throw Error();result.push({name,start:cursor+header,end:cursor+size});cursor+=size;}return result;}
  const children=b=>boxes(b.start,b.end),find=(list,name)=>{const b=list.find(x=>x.name===name);if(!b)throw Error();return b};
  function timeline(b){const p=b.start,version=bytes[p];if(version===0&&b.end-p>=20){const scale=u(p+12),ticks=u(p+16);if(!scale||ticks===0xffffffff)throw Error();return {scale,ticks};}if(version===1&&b.end-p>=32){const scale=u(p+20),ticks=u64(p+24);if(!scale)throw Error();return {scale,ticks};}throw Error();}
  const root=boxes(0,bytes.length);if(!root.some(b=>b.name==='ftyp')||!root.some(b=>b.name==='mdat')||root.some(b=>b.name==='moof'))return null;
  const moov=children(find(root,'moov'));if(moov.some(b=>b.name==='mvex'))return null;const movie=timeline(find(moov,'mvhd'));let max=movie.ticks/movie.scale,hasVideo=false;
  for(const t of moov.filter(b=>b.name==='trak')){const trak=children(t),mdia=children(find(trak,'mdia')),media=timeline(find(mdia,'mdhd')),hdlr=find(mdia,'hdlr');if(hdlr.end-hdlr.start<12)throw Error();const kind=type(hdlr.start+8);if(kind==='vide')hasVideo=true;if(kind!=='vide'&&kind!=='soun')continue;const stbl=children(find(children(find(mdia,'minf')),'stbl')),stts=find(stbl,'stts');if(stts.end-stts.start<8)throw Error();const count=u(stts.start+4);if(count<1||count>1000000||stts.start+8+count*8>stts.end)throw Error();let ticks=0,samples=0;for(let i=0;i<count;i++){const p=stts.start+8+i*8,n=u(p),delta=u(p+4);ticks+=n*delta;samples+=n;if(!Number.isSafeInteger(ticks)||!Number.isSafeInteger(samples))throw Error();}if(!samples||!ticks)throw Error();max=Math.max(max,media.ticks/media.scale,ticks/media.scale);}
  return hasVideo&&Number.isFinite(max)&&max>0?max:null;
 }catch{return null;}
}

// Single-range streaming lets mobile browsers seek without buffering the whole clip.
export function parseVideoRange(value,size){
 const m=/^bytes=(\d*)-(\d*)$/i.exec(value||'');if(!m||(!m[1]&&!m[2])||!Number.isSafeInteger(size)||size<1)return null;
 let start,end;if(!m[1]){const suffix=Number(m[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return null;start=Math.max(0,size-suffix);end=size-1;}else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end)return null;}
 return {offset:start,length:end-start+1};
}
async function verifiedSignature(env,signature,data){try{const key=await crypto.subtle.importKey('spki',decode(env.VERIFY_KEY),'Ed25519',false,['verify']);return await crypto.subtle.verify('Ed25519',key,decode(signature||''),new TextEncoder().encode(data));}catch{return false}}
export default {
  async fetch(req, env) {
    const url = new URL(req.url),
      key = url.pathname.slice(1);
    const origin = req.headers.get("Origin"),
      method = req.method;
    const cors = { Vary: "Origin", "X-Content-Type-Options": "nosniff" };
    if (origins.has(origin)) cors["Access-Control-Allow-Origin"] = origin;
    const reply = (status) => new Response(null, { status, headers: cors });
    if(!/^videos\/[-A-Za-z0-9_]{1,128}\/[a-f0-9-]{36}\.mp4$/.test(key))return reply(404);
    const mime='video/mp4',video=true,bucket=env.VIDEOS;
    if(!bucket)return reply(503);
    if (method === "OPTIONS" && origin && origins.has(origin)) return new Response(null,{status:204,headers:{...cors,"Access-Control-Allow-Methods":"PUT, GET, HEAD","Access-Control-Allow-Headers":"Content-Type, Range","Access-Control-Max-Age":"600"}});
    if (method === "GET" || method === "HEAD") {
      const rangeHeader=video&&method==='GET' ? req.headers.get('Range') : null;
      let range=null,fullSize=0;
      if(rangeHeader){const head=await bucket.head(key);if(!head)return reply(404);fullSize=head.size;range=parseVideoRange(rangeHeader,fullSize);if(!range)return new Response(null,{status:416,headers:{...cors,'Accept-Ranges':'bytes','Content-Range':`bytes */${fullSize}`}});}
      const obj = method === "HEAD" ? await bucket.head(key) : await bucket.get(key,range?{range}:undefined);
      if (!obj) return reply(404);
      const headers = {
        ...cors,
        "Content-Type": mime,
        "Content-Length": String(range?range.length:obj.size),
        "Cache-Control": video?"public, max-age=300":"public, max-age=86400, immutable",
        ...(video?{"Accept-Ranges":"bytes","Access-Control-Expose-Headers":"Content-Length, Content-Range, Accept-Ranges, X-Vayrox-Video-Duration","X-Vayrox-Video-Duration":obj.customMetadata?.duration||""}:{}),
        ...(range?{"Content-Range":`bytes ${range.offset}-${range.offset+range.length-1}/${fullSize}`}:{}) ,
        ETag: obj.httpEtag,
        "Content-Security-Policy": "default-src 'none'; sandbox",
      };
      return new Response(method === "GET" ? obj.body : null, { headers,status:range?206:200 });
    }
    if (origin && !origins.has(origin)) return reply(403);
    if (method === "OPTIONS")
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          "Access-Control-Allow-Methods": "PUT, GET, HEAD",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "600",
        },
      });
    if(method==='DELETE'&&video){const exp=Number(url.searchParams.get('exp')),now=Math.floor(Date.now()/1000);if(!Number.isSafeInteger(exp)||exp<now||exp>now+90||!await verifiedSignature(env,url.searchParams.get('sig'),['DELETE',key,exp].join('\n')))return reply(403);await bucket.delete(key);return reply(204);}
    if (method !== "PUT") return reply(405);
    const exp = Number(url.searchParams.get("exp")),
      now = Math.floor(Date.now() / 1000);
    const size = Number(req.headers.get("Content-Length"));
    if (!Number.isSafeInteger(size) || size < 12 || size > (video ? 20*1024*1024 : 8388608))
      return reply(413);
    if (req.headers.get("Content-Type") !== mime) return reply(415);
    if (!Number.isSafeInteger(exp) || exp < now || exp > now + 330)
      return reply(403);
    if(!await verifiedSignature(env,url.searchParams.get('sig'),[key,mime,size,exp].join('\n')))return reply(403);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if(bytes.length!==size)return reply(415);
    let duration; if(video){duration=mp4Duration(bytes);if(duration===null||duration<=0||duration>35)return reply(422);}
    const saved = await bucket.put(key, bytes, {
      httpMetadata: { contentType: mime },
      ...(video?{customMetadata:{duration:String(duration)}}:{}),
      onlyIf: { etagDoesNotMatch: "*" },
    });
    return reply(saved ? 201 : 412);
  },
};
