// Run only in an approved maintenance window, after the new rules are published
// and before deploying the new profile editor. Never discover or dump user data.
// Supply a reviewed list of VAYROX account UIDs, not every account in the shared DB.
import {readData,changeData,cleanId} from '../lib/firebase/server.ts';
import {validBirthday} from '../lib/firebase/private-birthday.ts';
const args=process.argv.slice(2),apply=args[0]==='--apply',dry=args[0]==='--dry-run';
if((!apply&&!dry)||args.length<2)throw Error('Usage: node --experimental-strip-types scripts/migrate-vayrox-birthdays.mjs --dry-run|--apply <approved UID> [...]');
if(process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL?.replace(/\/$/,'')!=='https://erprise-app-default-rtdb.firebaseio.com')throw Error('Unexpected VAYROX database target.');
const ids=[...new Set(args.slice(1).map(cleanId))];
const result={noLegacy:0,ready:0,migrated:0,conflicts:0,invalid:0,notVayroxProfile:0};
for(const uid of ids){
 const actual=await readData('users/'+uid+'/uid');
 if(actual!==uid){result.notVayroxProfile++;continue;}
 const from='users/'+uid+'/birthday',to='vayroxPrivateProfiles/'+uid+'/birthday';
 const legacy=await readData(from);if(legacy==null||legacy===''){result.noLegacy++;continue;}
 if(typeof legacy!=='string'||!validBirthday(legacy)){result.invalid++;continue;}
 const current=await readData(to);if(current!==null&&current!==legacy){result.conflicts++;continue;}
 result.ready++;
 if(apply){await changeData({[from]:null,...(current===null?{[to]:legacy}:{})});result.migrated++;}
}
// Aggregate counts only; never log UIDs, birthdays, or profile content.
console.log(JSON.stringify({mode:apply?'apply':'dry-run',...result}));
if(result.conflicts||result.invalid||result.notVayroxProfile)process.exitCode=2;
