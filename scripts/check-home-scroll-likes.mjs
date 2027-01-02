import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {nextFilterScroll} from '../lib/home-filter-scroll.ts';
let state={position:0,direction:0,distance:0},hidden=false;
for(const y of [4,10,19,29])({state,hidden}=nextFilterScroll(state,y,hidden));assert.equal(hidden,true);
({state,hidden}=nextFilterScroll(state,25,hidden));assert.equal(hidden,true);({state,hidden}=nextFilterScroll(state,15,hidden));assert.equal(hidden,false);
({state,hidden}=nextFilterScroll(state,0,true));assert.equal(hidden,false);
const s=readFileSync('components/ex/home-v2.tsx','utf8'),card=readFileSync('components/ex/social-post-card.tsx','utf8');
assert.doesNotMatch(s,/setPulse/);assert.match(s,/setPosts\(rows=>rows.filter/);assert.match(s,/vx-home-filter-wrap/);assert.match(s,/videoPane/);assert.match(s,/inert=\{filtersHidden\}/);
const react=card.slice(card.indexOf('async function react'),card.indexOf('async function share'));assert.doesNotMatch(react,/onChanged/);assert.match(react,/reactionPending.current/);assert.match(card,/onDeleted=\{onChanged\}/);
console.log('Scroll hysteresis, top reveal, nested video gesture, and stable like updates without feed resubscription passed.');
