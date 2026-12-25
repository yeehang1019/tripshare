import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import * as P from '../lib/personal-ledger.ts';

function harness(){
 const sqlite=new DatabaseSync(':memory:');
 for(const f of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8').replace(/--> statement-breakpoint/g,''));
 const wrap=sql=>{let args=[];const s={bind(...v){args=v;return s},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}},sync(){return sqlite.prepare(sql).run(...args)}};return s};
 const db={prepare:wrap,async batch(list){const out=[];sqlite.exec('BEGIN');try{for(const s of list){const r=s.sync();out.push({meta:{changes:Number(r.changes)}})}sqlite.exec('COMMIT')}catch(e){sqlite.exec('ROLLBACK');throw e}return out}};
 return {db,sqlite};
}
const entry=(o={})=>({action:'add',id:'tx-'+Math.random().toString(36).slice(2,12),title:'Lunch',amount:'12.50',currency:'MYR',kind:'expense',category:'餐饮',date:'2026-12-20',note:'',...o});
const code=async p=>{try{await p;return null}catch(e){return e.code||String(e)}};

test('Amounts: minor units, decimal commas and zero-decimal currencies',()=>{
 assert.equal(P.toMinor('12.5','MYR'),1250);assert.equal(P.toMinor('0.05','MYR'),5);assert.equal(P.toMinor('1200','JPY'),1200);
 for(const bad of ['12,5','1.234','-1','0','','abc','1e3','12.'])assert.throws(()=>P.toMinor(bad,'MYR'),/amount/);
 assert.throws(()=>P.toMinor('12.5','JPY'),/amount_whole_only/);assert.equal(P.fromMinor(1250,'MYR'),'12.50');assert.equal(P.formatMoney(-849,'MYR'),'−RM 8.49');
});
test('Recurring dates clamp to month end and honour every frequency',()=>{
 assert.deepEqual(P.dueDates('2026-01-31','monthly','2026-04-30'),['2026-01-31','2026-02-28','2026-03-31','2026-04-30']);
 assert.deepEqual(P.dueDates('2026-12-01','weekly','2026-12-15'),['2026-12-01','2026-12-08','2026-12-15']);
 assert.deepEqual(P.dueDates('2026-12-01','fortnightly','2026-12-29'),['2026-12-01','2026-12-15','2026-12-29']);
 assert.deepEqual(P.dueDates('2026-01-15','yearly','2028-01-14'),['2026-01-15','2027-01-15']);
 assert.deepEqual(P.dueDates('2026-02-01','semimonthly','2026-03-16','15,31'),['2026-02-15','2026-02-28','2026-03-15']);
 assert.throws(()=>P.dueDates('2026-01-01','semimonthly','2026-02-01','5,5'),/semimonthly/);
});
test('Dates are strict calendar dates',()=>{assert.ok(P.validDate('2026-02-28'));for(const d of ['2026-02-30','2026-13-01','26-01-01','1999-12-31','',null])assert.equal(P.validDate(d),false)});
test('Add is idempotent for the same payload and rejects a different payload under the same id',async()=>{
 const {db}=harness(),e=entry();await P.perform(db,'a@x.com',e,'2026-12-26');await P.perform(db,'a@x.com',e,'2026-12-26');
 assert.equal((await P.loadAll(db,'a@x.com','2026-12-26')).transactions.length,1);
 assert.equal(await code(P.perform(db,'a@x.com',{...e,amount:'99'},'2026-12-26')),'id_conflict');
});
test('Validation: future date, kind/category mismatch, currency, long note',async()=>{
 const {db}=harness(),run=o=>code(P.perform(db,'a@x.com',entry(o),'2026-12-26'));
 assert.equal(await run({date:'2026-12-27'}),'date_future');assert.equal(await run({kind:'income',category:'餐饮'}),'category_invalid');assert.equal(await run({category:'工资'}),'category_invalid');
 assert.equal(await run({currency:'XXX'}),'currency_invalid');assert.equal(await run({note:'x'.repeat(501)}),'note_long');assert.equal(await run({id:'short'}),'id_invalid');assert.equal(await run({amount:'1,5'}),'amount_invalid');
});
test('Owners never see or change each other\'s rows',async()=>{
 const {db}=harness(),e=entry();await P.perform(db,'a@x.com',e,'2026-12-26');
 assert.equal((await P.loadAll(db,'b@x.com','2026-12-26')).transactions.length,0);
 const row=(await P.loadAll(db,'a@x.com','2026-12-26')).transactions[0];
 assert.equal(await code(P.perform(db,'b@x.com',{action:'delete',id:e.id,edit_version:P.transactionVersion(row)},'2026-12-26')),'not_found');
 assert.equal(await code(P.perform(db,'b@x.com',{...entry({id:e.id}),action:'edit',edit_version:P.transactionVersion(row)},'2026-12-26')),'not_found');
 await P.perform(db,'b@x.com',{action:'budget',month:'2026-12',currency:'MYR',category:'all',amount:'500'});
 assert.equal((await P.loadAll(db,'a@x.com','2026-12-26')).budgets.length,0);
});
test('Edit and delete use optimistic versions across devices',async()=>{
 const {db}=harness(),e=entry();await P.perform(db,'a@x.com',e,'2026-12-26');
 const row=(await P.loadAll(db,'a@x.com','2026-12-26')).transactions[0],v=P.transactionVersion(row);
 await P.perform(db,'a@x.com',{...e,action:'edit',title:'Dinner',amount:'20',edit_version:v},'2026-12-26');
 assert.equal(await code(P.perform(db,'a@x.com',{...e,action:'edit',title:'Late',edit_version:v},'2026-12-26')),'stale');
 assert.equal(await code(P.perform(db,'a@x.com',{action:'delete',id:e.id,edit_version:v},'2026-12-26')),'stale');
 const fresh=(await P.loadAll(db,'a@x.com','2026-12-26')).transactions[0];
 await P.perform(db,'a@x.com',{action:'delete',id:e.id,edit_version:P.transactionVersion(fresh)},'2026-12-26');
 assert.equal((await P.loadAll(db,'a@x.com','2026-12-26')).transactions.length,0);
 assert.deepEqual(await P.perform(db,'a@x.com',{action:'delete',id:e.id,edit_version:'anything'},'2026-12-26'),{ok:true});
});
const rule=(o={})=>({action:'rule',id:'rule-'+Math.random().toString(36).slice(2,12),title:'Rent',amount:'1200',currency:'MYR',kind:'expense',category:'居住',date:'2026-10-01',frequency:'monthly',mode:'fixed',...o});
test('Recurring: periods appear as due, confirm creates one transaction, skip/restore are reversible',async()=>{
 const {db}=harness(),r=rule();await P.perform(db,'a@x.com',r,'2026-12-26');
 let s=await P.loadAll(db,'a@x.com','2026-12-26');assert.deepEqual(s.due.map(o=>o.due),['2026-10-01','2026-11-01','2026-12-01']);assert.equal(s.transactions.length,0);
 const id=r.id+':2026-10-01';
 await P.perform(db,'a@x.com',{action:'settle',id,date:'2026-10-03',amount:'1250'},'2026-12-26');
 assert.equal(await code(P.perform(db,'a@x.com',{action:'settle',id,date:'2026-10-03'},'2026-12-26')),'already_handled');
 await P.perform(db,'a@x.com',{action:'skip',id:r.id+':2026-11-01'},'2026-12-26');
 s=await P.loadAll(db,'a@x.com','2026-12-26');assert.deepEqual(s.due.map(o=>o.due),['2026-12-01']);assert.equal(s.transactions.length,1);assert.equal(s.transactions[0].amount,125000);assert.equal(s.transactions[0].date,'2026-10-03');
 await P.perform(db,'a@x.com',{action:'restore',id:r.id+':2026-11-01'},'2026-12-26');
 assert.equal((await P.loadAll(db,'a@x.com','2026-12-26')).due.length,2);
 assert.equal(await code(P.perform(db,'a@x.com',{action:'settle',id:r.id+':2026-12-01',date:'2026-12-30'},'2026-12-26')),'date_future');
});
test('Deleting a confirmed recurring payment reopens that period; reconcile never duplicates',async()=>{
 const {db}=harness(),r=rule();await P.perform(db,'a@x.com',r,'2026-12-26');
 await P.perform(db,'a@x.com',{action:'settle',id:r.id+':2026-12-01',date:'2026-12-01'},'2026-12-26');
 await P.loadAll(db,'a@x.com','2026-12-27');await P.loadAll(db,'a@x.com','2026-12-27');
 let s=await P.loadAll(db,'a@x.com','2026-12-27');assert.equal(s.occurrences.filter(o=>o.due==='2026-12-01').length,1);
 await P.perform(db,'a@x.com',{action:'delete',id:r.id+':2026-12-01',edit_version:P.transactionVersion(s.transactions[0])},'2026-12-27');
 s=await P.loadAll(db,'a@x.com','2026-12-27');assert.ok(s.due.some(o=>o.due==='2026-12-01'));assert.equal(s.transactions.length,0);
});
test('Variable rules need an amount when confirmed; income rules work the same way',async()=>{
 const {db}=harness(),r=rule({mode:'variable',title:'Electricity',category:'账单',date:'2026-12-01'}),i=rule({kind:'income',category:'工资',title:'Salary',amount:'5000',date:'2026-12-25'});
 await P.perform(db,'a@x.com',r,'2026-12-26');await P.perform(db,'a@x.com',i,'2026-12-26');
 assert.equal(await code(P.perform(db,'a@x.com',{action:'settle',id:r.id+':2026-12-01',date:'2026-12-05'},'2026-12-26')),'amount_required');
 await P.perform(db,'a@x.com',{action:'settle',id:r.id+':2026-12-01',date:'2026-12-05',amount:'88.40'},'2026-12-26');
 await P.perform(db,'a@x.com',{action:'settle',id:i.id+':2026-12-25',date:'2026-12-25'},'2026-12-26');
 const s=await P.loadAll(db,'a@x.com','2026-12-26');assert.deepEqual(s.transactions.map(t=>[t.title,t.amount,t.kind]).sort(),[['Electricity',8840,'expense'],['Salary',500000,'income']]);
});
test('Editing a rule bumps its revision and rejects stale edits; pausing does not backfill',async()=>{
 const {db}=harness(),r=rule();await P.perform(db,'a@x.com',r,'2026-12-26');
 let rows=(await P.loadAll(db,'a@x.com','2026-12-26')).rules;assert.equal(rows[0].revision,0);
 await P.perform(db,'a@x.com',{...r,action:'rule_edit',amount:'1300',revision:0},'2026-12-26');
 assert.equal(await code(P.perform(db,'a@x.com',{...r,action:'rule_edit',amount:'1400',revision:0},'2026-12-26')),'stale');
 rows=(await P.loadAll(db,'a@x.com','2026-12-26')).rules;assert.equal(rows[0].revision,1);assert.equal(rows[0].amount,130000);
 await P.perform(db,'a@x.com',{action:'rule_status',id:r.id,status:'paused',revision:1},'2026-12-26');
 const later=await P.loadAll(db,'a@x.com','2027-03-01');assert.equal(later.due.filter(o=>o.due>'2026-12-26').length,0);
 await P.perform(db,'a@x.com',{action:'rule_status',id:r.id,status:'ended',revision:2},'2026-12-26');
 assert.equal(await code(P.perform(db,'a@x.com',{...r,action:'rule_edit',revision:3},'2026-12-26')),'rule_ended');
});
test('Active rule limit is enforced',async()=>{const {db}=harness();for(let n=0;n<P.MAX_ACTIVE_RULES;n++)await P.perform(db,'a@x.com',rule({id:'rule-limit-'+n,date:'2026-12-26'}),'2026-12-26');assert.equal(await code(P.perform(db,'a@x.com',rule({date:'2026-12-26'}),'2026-12-26')),'rule_limit')});
test('Budgets: set, replace, clear and validate',async()=>{
 const {db}=harness(),b=o=>({action:'budget',month:'2026-12',currency:'MYR',category:'餐饮',amount:'800',...o});
 await P.perform(db,'a@x.com',b());await P.perform(db,'a@x.com',b({amount:'900'}));
 assert.deepEqual((await P.loadAll(db,'a@x.com','2026-12-26')).budgets.map(x=>x.amount),[90000]);
 await P.perform(db,'a@x.com',b({amount:''}));assert.equal((await P.loadAll(db,'a@x.com','2026-12-26')).budgets.length,0);
 for(const bad of [{month:'2026-13'},{currency:'ZZZ'},{category:'工资'}])assert.equal(await code(P.perform(db,'a@x.com',b(bad))),'budget_invalid');
 assert.deepEqual(P.budgetStatus(95000,90000),{budget:90000,spent:95000,remaining:-5000,ratio:95000/90000,over:true});
});
test('Month summary: refunds reduce spending, income excluded, top categories fold into Other',()=>{
 const rows=[['expense',1000,'餐饮'],['refund',200,'餐饮'],['income',9000,'工资'],['expense',500,'购物'],['expense',400,'交通'],['expense',300,'居住'],['expense',200,'账单'],['expense',100,'娱乐']].map(([kind,amount,category])=>({kind,amount,category,currency:'MYR',date:'2026-12-10'}));
 rows.push({kind:'expense',amount:777,category:'餐饮',currency:'THB',date:'2026-12-10'},{kind:'expense',amount:555,category:'餐饮',currency:'MYR',date:'2026-11-30'});
 const s=P.monthSummary(rows,'2026-12','MYR');assert.equal(s.spent,2300);assert.equal(s.income,9000);assert.equal(s.categories.reduce((n,c)=>n+c.value,0),s.spent);assert.equal(s.categories.length,5);assert.equal(s.categories.at(-1).category,'其他');
 assert.equal(P.previousMonth('2026-01'),'2025-12');
});
test('CSV export escapes quotes, commas and spreadsheet formulas',()=>{
 const csv=P.transactionsCsv([{date:'2026-12-01',kind:'expense',title:'=HYPERLINK("x")',category:'餐饮',amount:1250,currency:'MYR',note:'a,"b"\nc'}]);
 assert.ok(csv.startsWith('\ufeffdate,type'));assert.match(csv,/'=HYPERLINK\(""x""\)/);assert.match(csv,/12\.50,MYR/);assert.match(csv,/"a,""b""\nc"/);
});
test('Same-days comparison only counts last month up to today\'s day number; primary currency follows spending',()=>{
 const row=(date,amount,currency='MYR')=>({kind:'expense',amount,currency,category:'餐饮',date});
 const rows=[row('2026-12-03',100),row('2026-12-20',50),row('2026-11-05',200),row('2026-11-19',300),row('2026-11-28',9000),row('2026-12-10',999,'THB')];
 assert.deepEqual(P.spentSameDays(rows,'2026-12-20','MYR'),{current:150,previous:500});
 assert.equal(P.primaryCurrency(rows,'2026-12'),'THB');assert.equal(P.primaryCurrency([],'2026-12'),'MYR');
});
