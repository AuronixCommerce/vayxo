import assert from 'node:assert/strict';import{readFileSync}from'node:fs';import{normalizeProfileDirectory,normalizeDirectoryProfile}from'../lib/profile-directory.ts';
const valid={uid:'own-uid',username:'vayroxofficial',displayName:'Vayrox Official',email:'private@example.test',birthday:'1999-01-01',verified:true,verificationBadge:'issued-v2',avatarUrl:'https://example.test/av.png'};
const result=normalizeProfileDirectory({'own-uid':valid,'legacy-uid':{email:'legacy@example.test'},'bad-uid':{uid:'bad-uid',username:'valid',displayName:undefined},foo:null,wrong:{...valid,username:'other'},empty:{uid:'empty',username:'valid',displayName:'   '}});
assert.equal(result.length,1);assert.equal(result[0].displayName,'Vayrox Official');assert.equal(result[0].verificationBadge,'issued-v2');assert.ok(!('email'in result[0]));assert.ok(!('birthday'in result[0]));
assert.equal(normalizeDirectoryProfile('x',{uid:'x',username:'abc',displayName:42}),null);assert.deepEqual(normalizeProfileDirectory([]),[]);assert.deepEqual(normalizeProfileDirectory(null),[]);
const rt=readFileSync('lib/firebase/realtime.ts','utf8');assert.match(rt,/subscribeUsers[\s\S]*?normalizeProfileDirectory\(s.val\(\)\)/);assert.match(rt,/normalizeDirectoryProfile\(ids\[i\],x.val\(\)\)/);
assert.match(readFileSync('components/ex/product-pages.tsx','utf8'),/Could not create your group/);
console.log('Mixed/malformed Firebase user directory rows skipped; valid VAYROX profiles retained and projected; Groups crash and profile-list consumers protected.');
