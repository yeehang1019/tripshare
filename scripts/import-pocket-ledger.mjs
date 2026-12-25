// One-off import of an exported Pocket Ledger into the personal ledger tables.
// Usage: node scripts/import-pocket-ledger.mjs <pocket-ledger.json> <pocket-life-bills.json> <owner-email> [out.sql]
// Without out.sql this is a read-only PREVIEW. Nothing is applied to any database here:
// the SQL file is reviewed by the owner first and then run once with `wrangler d1 execute`.
import {readFileSync,writeFileSync} from 'node:fs';
import * as P from '../lib/personal-ledger.ts';

const [ledgerPath,billsPath,email,out]=process.argv.slice(2);
if(!ledgerPath||!billsPath||!/^[^@\s]+@[^@\s]+$/.test(email||'')){console.error('Usage: node scripts/import-pocket-ledger.mjs <pocket-ledger.json> <pocket-life-bills.json> <owner-email> [out.sql]');process.exit(2)}
const owner=email.toLowerCase(),ledger=JSON.parse(readFileSync(ledgerPath,'utf8')),bills=JSON.parse(readFileSync(billsPath,'utf8'));
if(ledger.truncated)throw new Error('Export is truncated (10,000 transaction cap); refusing to import a partial ledger.');
const problems=[],q=v=>v===null||v===undefined?'NULL':typeof v==='number'?String(v):"'"+String(v).replace(/'/g,"''")+"'";

const transactions=[];
for(const t of ledger.transactions||[]){
 if(t.deleted)continue;
 const why=!P.validDate(t.date)?'date':!P.CURRENCIES.includes(t.currency)?'currency':!P.KINDS.includes(t.kind)?'kind':!Number.isSafeInteger(t.amount)||t.amount<=0?'amount':null;
 // Old fixed categories included 工资 for expenses; keep the record, but file it under the nearest valid category.
 let category=t.category;if(!P.categoryFits(category,t.kind)){problems.push(`${t.id}: category ${category} (${t.kind}) → ${t.kind==='income'?'其他':'其他'}`);category='其他'}
 if(why){problems.push(`${t.id}: invalid ${why}, skipped`);continue}
 transactions.push({...t,category,note:t.note||''});
}
const txIds=new Set(transactions.map(t=>t.id));
const rules=(ledger.rules||[]).filter(r=>{const bad=!P.FREQUENCIES.includes(r.frequency)||!P.validDate(r.start)||!P.CURRENCIES.includes(r.currency);if(bad)problems.push(`rule ${r.id}: invalid, skipped`);return!bad}).map(r=>({...r,category:P.categoryFits(r.category,r.kind)?r.category:'其他'}));
const ruleIds=new Set(rules.map(r=>r.id));
const ignored=new Set((bills.commitments||[]).filter(c=>c.kind==='confirmation'&&c.status==='ignored').map(c=>c.id));
const occurrences=(ledger.occurrences||[]).filter(o=>ruleIds.has(o.rule_id)).map(o=>{
 const status=txIds.has(o.id)?'recorded':ignored.has('rule:'+o.rule_id+':'+o.due)||o.status==='skipped'?'skipped':o.status==='recorded'?'recorded':'due';
 if(o.status==='recorded'&&!txIds.has(o.id))problems.push(`occurrence ${o.id}: recorded without a transaction → due`);
 return {...o,status:o.status==='recorded'&&!txIds.has(o.id)?(ignored.has('rule:'+o.rule_id+':'+o.due)?'skipped':'due'):status,category:P.categoryFits(o.category,o.kind)?o.category:'其他'};
});
const budgets=ledger.budgets||[];

const count=(a,k)=>a.reduce((m,x)=>(m[x[k]]=(m[x[k]]||0)+1,m),{});
console.log(JSON.stringify({owner:owner.replace(/^(.).*(@.*)$/,'$1***$2'),transactions:transactions.length,byCurrency:count(transactions,'currency'),byKind:count(transactions,'kind'),dateRange:[transactions.map(t=>t.date).sort()[0],transactions.map(t=>t.date).sort().at(-1)],rules:rules.length,occurrences:count(occurrences,'status'),budgets:budgets.length,ignoredPeriods:ignored.size,notImported:{tripEntries:(ledger.trip_entries||[]).length+' (live from spaces instead)',lifeBillTemplatesEtc:'cut features'},problems},null,2));
if(out){
 const lines=['-- Personal ledger import (generated). Review, then run once: wrangler d1 execute <db> --remote --file <this file>','BEGIN TRANSACTION;'];
 for(const t of transactions)lines.push(`INSERT OR IGNORE INTO me_transactions (id,owner,title,amount,currency,kind,category,date,note,rule_id,occurrence,deleted,created_at) VALUES (${[t.id,owner,t.title,t.amount,t.currency,t.kind,t.category,t.date,t.note,t.rule_id||null,t.occurrence||null,0,t.created_at||new Date().toISOString()].map(q).join(',')});`);
 for(const r of rules)lines.push(`INSERT OR IGNORE INTO me_rules (id,owner,title,amount,currency,kind,category,start,frequency,month_days,revision,mode,status,processed_through,created_at) VALUES (${[r.id,owner,r.title,r.amount,r.currency,r.kind,r.category,r.start,r.frequency,r.month_days||'',r.revision||0,r.mode,r.status,r.processed_through||'',r.created_at||new Date().toISOString()].map(q).join(',')});`);
 for(const o of occurrences)lines.push(`INSERT OR IGNORE INTO me_occurrences (id,owner,rule_id,due,status,title,amount,currency,kind,category) VALUES (${[o.id,owner,o.rule_id,o.due,o.status,o.title,o.amount,o.currency,o.kind,o.category].map(q).join(',')});`);
 for(const b of budgets)lines.push(`INSERT OR IGNORE INTO me_budgets (owner,month,currency,category,amount) VALUES (${[owner,b.month,b.currency,b.category,b.amount].map(q).join(',')});`);
 lines.push('COMMIT;');writeFileSync(out,lines.join('\n')+'\n');console.log('Wrote',out,'(contains personal data: keep it out of git)');
}
