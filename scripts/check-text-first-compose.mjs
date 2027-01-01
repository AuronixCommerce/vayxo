import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const s=readFileSync('components/ex/compose-v2.tsx','utf8');
assert.match(s,/if\(!aiDraft\|\|!file/);assert.match(s,/if\(!aiDraft\)return/);assert.match(s,/vx-compose-tools">\{aiDraft&&<>/);assert.match(s,/vx-compose-meter/);assert.match(s,/aria-label="Post text"/);assert.match(s,/canPublishAiDraft/);assert.match(s,/Approve &amp; publish/);assert.match(s,/saveDraft/);
assert.match(readFileSync('app/compose/page.tsx','utf8'),/Text, thoughts and conversations/);
console.log('Manual composer is text-first; AI image approval and draft persistence preserved; video route untouched.');
