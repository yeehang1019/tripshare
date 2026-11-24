import {calculate,type AgongContribution,type Event} from './ledger.ts';

export function agongBatches(event:Event){
  const legacy=new Map<string,string>();
  for(const entry of event.audit){
    if(entry.action!=='agongContribution'||!Array.isArray(entry.after)||entry.after.length<2)continue;
    for(const contribution of entry.after){
      if(typeof contribution?.id==='string')legacy.set(contribution.id,'audit:'+entry.id);
    }
  }
  const batches=new Map<string,AgongContribution[]>();
  for(const entry of event.agong?.contributions||[]){
    const id=entry.batchId?'batch:'+entry.batchId:legacy.get(entry.id)||'single:'+entry.id;
    const batch=batches.get(id);
    if(batch)batch.push(entry);
    else batches.set(id,[entry]);
  }
  return batches;
}

export function agongActivity(event:Event){
  const rows=[
    ...(event.agong?.contributions||[]).map(entry=>({id:'in:'+entry.id,date:entry.date,kind:'Contribution',person:entry.person,title:'',change:entry.amount,voided:false})),
    ...event.expenses.filter(expense=>expense.agong&&!expense.deleted).map(expense=>({id:'expense:'+expense.id,date:expense.date,kind:'Expense',person:'',title:expense.merchant,change:-calculate(expense,event.settlement).cashTotal,voided:false})),
    ...(event.agong?.movements||[]).map(entry=>({id:'movement:'+entry.id,date:entry.date,kind:entry.kind==='refund'?'Refund':'Top-up',person:entry.person,title:'',change:entry.kind==='refund'?-entry.amount:entry.amount,voided:!!entry.voided})),
  ].sort((a,b)=>a.date.localeCompare(b.date));
  let balance=0;
  return rows.map(row=>({...row,balance:balance+=row.voided?0:row.change})).reverse();
}
