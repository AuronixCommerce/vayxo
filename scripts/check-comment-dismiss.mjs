import assert from 'node:assert/strict';
import{readFileSync}from'node:fs';
import{shouldDismissComments as d}from'../lib/comment-dismiss.ts';
assert.equal(d(4,96,800,true),true);assert.equal(d(4,52,180,true),true);assert.equal(d(0,51,500,true),false);assert.equal(d(100,70,100,true),false);assert.equal(d(2,-110,150,true),false);assert.equal(d(2,150,180,false),false);assert.equal(d(0,15,200,true),false);
const s=readFileSync('components/ex/comment-sheet.tsx','utf8');assert.match(s,/setPointerCapture/);assert.match(s,/el.scrollTop>2/);assert.match(s,/touchmove',move,\{passive:false\}/);assert.match(s,/closeRef.current\(\)/);
assert.doesNotMatch(readFileSync('components/ex/video-feed-card.tsx','utf8'),/overlayPaused=\{comments\}/);
console.log('Comment dismissal: fast pull, slow pull, horizontal and upward guards, list-at-top guard, scroll handling, and continuous playback checks passed.');
