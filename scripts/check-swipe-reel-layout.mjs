import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {swipeDestination,swipeDirection,SWIPE_TABS} from '../lib/swipe-navigation.ts';
for(let i=0;i<SWIPE_TABS.length;i++){
 assert.equal(swipeDestination(SWIPE_TABS[i],-100,4,220),SWIPE_TABS[i+1]??null);
 assert.equal(swipeDestination(SWIPE_TABS[i],100,4,220),SWIPE_TABS[i-1]??null);
 assert.equal(swipeDestination(SWIPE_TABS[i],-60,4,220),null);
 assert.equal(swipeDestination(SWIPE_TABS[i],-100,90,220),null);
 assert.equal(swipeDestination(SWIPE_TABS[i],-100,4,1100),null);
}
assert.equal(swipeDestination('/compose/post',-100,4,220),null);
assert.equal(swipeDirection('/home','/explore'),1);assert.equal(swipeDirection('/more','/messages'),-1);
const nav=readFileSync('components/ex/app-navigation.tsx','utf8');
assert.match(nav,/onTouchStart=\{start\}/);assert.match(nav,/onTouchCancel/);assert.match(nav,/router.push\(target\)/);assert.match(nav,/href="\/more"/);assert.match(nav,/path.startsWith\("\/compose\/"\)/);assert.match(nav,/scrollWidth>node.clientWidth/);
const reel=readFileSync('components/ex/video-feed-card.tsx','utf8');
assert.match(reel,/height:comments\?"42%":"100%"/);assert.match(reel,/height:"58%"/);assert.match(reel,/<CommentSheet inline/);assert.doesNotMatch(reel,/overlayPaused=\{comments\}/);assert.match(reel,/likeTargetRef=\{likeTarget\}/);assert.match(reel,/ReelActionGlyph/);
const sheet=readFileSync('components/ex/comment-sheet.tsx','utf8');
assert.match(sheet,/return inline\?/);assert.match(sheet,/node.showModal\(\)/);
console.log('Swipe route/gesture guards and reel comment layout checks passed.');
const shell=readFileSync('components/ex/route-shell.tsx','utf8'),css=readFileSync('components/ex/app-navigation.css','utf8');
assert.match(shell,/document.addEventListener\("contextmenu"/);assert.match(shell,/input,textarea,\[contenteditable=true\]/);assert.match(css,/-webkit-touch-callout:none/);assert.match(css,/user-select:text/);
console.log('Mobile long-press menu suppression with editable-field exceptions checked.');
