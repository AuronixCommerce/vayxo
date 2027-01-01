import assert from 'node:assert/strict';
import {askAuronixIntelligence} from '../lib/auronix-intelligence.ts';
const key='b'.repeat(64),input={prompt:'Hello',context:'VAYROX AI',memory:'Previous message'},signal=new AbortController().signal;
let n=0;const fake=async(url,options)=>{n++;assert.equal(url,'https://www.auronixcommerce.com/api/aio/internal/vayrox');assert.equal(options.method,'POST');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer '+key);assert.deepEqual(JSON.parse(options.body),{...input,experience:"video-drafts"});return new Response(JSON.stringify({text:'Hi',engine:'Auronix Intelligence'}),{status:200})};
assert.deepEqual(await askAuronixIntelligence(input,key,signal,fake),{text:'Hi',sources:[]});assert.equal(n,1);
await assert.rejects(askAuronixIntelligence(input,'wrong',signal,fake),e=>e.status===503);assert.equal(n,1);
await assert.rejects(askAuronixIntelligence(input,key,signal,async()=>new Response('{}',{status:429,headers:{'Retry-After':'15'}})),e=>e.status===429&&e.retryAfter==='15');
await assert.rejects(askAuronixIntelligence(input,key,signal,async()=>new Response('{}',{status:401})),e=>e.status===503);
await assert.rejects(askAuronixIntelligence(input,key,signal,async()=>new Response(JSON.stringify({text:'bad',engine:'other'}))),e=>e.status===502);
await assert.rejects(askAuronixIntelligence(input,key,signal,async()=>{throw Error('network')}),e=>e.status===502);
console.log('VAYROX integration tests passed: fixed first-party endpoint, token, input, busy/disabled and invalid response, no fallback.');

const scout=await askAuronixIntelligence({...input,webSearch:true},key,signal,async(_,options)=>{assert.equal(JSON.parse(options.body).webSearch,true);return new Response(JSON.stringify({engine:'Auronix Intelligence',text:'Answer',sources:[{title:'Official',url:'https://example.com'},{title:'Unsafe',url:'javascript:alert(1)'}]}));});assert.deepEqual(scout,{text:'Answer',sources:[{title:'Official',url:'https://example.com/'}]});
