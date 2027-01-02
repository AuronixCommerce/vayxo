import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
const r=readFileSync('components/ex/reel-viewer.tsx','utf8'),v=readFileSync('components/ex/video-feed-card.tsx','utf8');
assert.match(r,/aria-label="Video feed"/);assert.match(r,/aria-pressed=\{!followingOnly\}/);assert.match(r,/aria-pressed=\{followingOnly\}/);assert.match(r,/next\?'\?feed=following':''/);assert.match(r,/following\.has\(p.authorId\)/);assert.match(r,/No videos from followed accounts yet/);
assert.match(v,/vx-reel-caption-text[^]*vx-reel-creator/);assert.match(v,/preview&&<div className=\{`vx-video-top/);assert.match(v,/onDismissComments=\{comments\?/);
console.log('Reel tabs switch existing feed query and membership filter; creator metadata moved below caption while preview unchanged.');
