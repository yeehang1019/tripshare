// One-off import of exported TripShare spaces into a new deployment.
// Usage: node scripts/import-tripshare.mjs <tripshare-trips.json> <tripshare-workspace.json> <owner-email> [out.sql] [--include-qa]
// Without out.sql this is a read-only PREVIEW with per-space totals to compare against the old app.
import {readFileSync,writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const args=process.argv.slice(2),flags=args.filter(a=>a.startsWith('--')),[tripsPath,workspacePath,email,out]=args.filter(a=>!a.startsWith('--'));
if(!tripsPath||!workspacePath||!/^[^@\s]+@[^@\s]+$/.test(email||'')){console.error('Usage: node scripts/import-tripshare.mjs <tripshare-trips.json> <tripshare-workspace.json> <owner-email> [out.sql] [--include-qa]');process.exit(2)}
const owner=email.toLowerCase(),includeQa=flags.includes('--include-qa');
const root=fileURLToPath(new URL('..',import.meta.url)),vite=await createServer({appType:'custom',configFile:false,logLevel:'silent',root,server:{middlewareMode:true,hmr:false,watch:null}});
const {ledger,normalize}=await vite.ssrLoadModule('/lib/ledger.ts');
const exported=JSON.parse(readFileSync(tripsPath,'utf8')),workspace=JSON.parse(readFileSync(workspacePath,'utf8')),q=v=>v===null||v===undefined?'NULL':typeof v==='number'?String(v):"'"+String(v).replace(/'/g,"''")+"'";
const rows=[],skipped=[],problems=[];
for(const t of exported.trips||[]){
 if(!t.owner){skipped.push(`${t.data?.name}: you are not the owner (shared with you), not imported`);continue}
 if(!includeQa&&/^QA Test/i.test(t.data?.name||'')){skipped.push(`${t.data.name}: disposable QA space (use --include-qa to import)`);continue}
 let summary;
 try{const data=normalize(structuredClone(t.data)),l=ledger(data);
  summary={id:t.id,name:t.data.name,kind:t.data.kind,currency:t.data.settlement,people:t.data.people.length,expenses:t.data.expenses.filter(e=>!e.deleted).length,payments:t.data.payments.length,
   total:l.total,transfers:l.transfers.length,transferTotal:l.transfers.reduce((n,x)=>n+x.amount,0)}}
 catch(e){problems.push(`${t.data?.name}: ledger does not compute (${e.message}); skipped`);continue}
 rows.push({t,summary});
}
const selfMembers=Object.fromEntries(Object.entries(workspace.data?.selfMembers||{}).filter(([g])=>rows.some(r=>r.t.id===g)));
console.log(JSON.stringify({owner:owner.replace(/^(.).*(@.*)$/,'$1***$2'),spaces:rows.map(r=>r.summary),confirmedIdentities:Object.keys(selfMembers).length,skipped,problems,note:'Friends must be invited again after import; their account links are not part of the export.'},null,2));
if(out){
 const lines=['-- TripShare import (generated). Review, then run once with wrangler d1 execute.','BEGIN TRANSACTION;'];
 // D1 limits one statement to ~100KB: insert an empty row, then append the JSON in guarded chunks (a rerun appends nothing).
 for(const {t} of rows){
  lines.push(`INSERT OR IGNORE INTO trips (id,owner,owner_email,data,revision,invite,mutation_id) VALUES (${[t.id,owner,owner,'',t.revision,randomBytes(16).toString('hex'),null].map(q).join(',')});`);
  const chars=Array.from(JSON.stringify(t.data));
  for(let at=0;at<chars.length;at+=40000)lines.push(`UPDATE trips SET data=data||${q(chars.slice(at,at+40000).join(''))} WHERE id=${q(t.id)} AND length(data)=${at};`);
 }
 const data=JSON.stringify({style:workspace.data?.style||'arcade',sound:!!workspace.data?.sound,haptics:!!workspace.data?.haptics,templates:[],fx:workspace.data?.fx||{MYR:1},selfMembers});
 lines.push(`INSERT OR IGNORE INTO personal_workspace (email,data,revision) VALUES (${q(owner)},${q(data)},0);`);
 lines.push(`INSERT OR IGNORE INTO app_owner (id,user,email) VALUES ('primary',${q(owner)},${q(owner)});`,'COMMIT;');
 writeFileSync(out,lines.join('\n')+'\n');console.log('Wrote',out,'(contains personal data: keep it out of git)');
}
await vite.close();
