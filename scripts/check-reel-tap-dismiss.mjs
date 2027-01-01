import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
const p=readFileSync('components/ex/reel-player.tsx','utf8'),f=readFileSync('components/ex/video-feed-card.tsx','utf8'),v=readFileSync('components/ex/video-preview.tsx','utf8');
assert.match(p,/if\(onDismissComments\)\{tapRef.current\?\.cancel\(\);dismissedAt.current=performance.now\(\);onDismissComments\(\);return;/);
assert.match(p,/performance.now\(\)-dismissedAt.current<320/);
assert.equal((f.match(/onDismissComments=\{comments\?\(\)=>setComments\(false\):undefined\}/g)||[]).length,2);
assert.match(v,/if\(onDismissComments\)\{e.preventDefault\(\);onDismissComments\(\)\}/);
assert.doesNotMatch(f,/overlayPaused=\{comments\}/);
console.log('Video tap when comments open closes sheet, cancels pause/like gesture, prevents preview navigation and retains playback.');
