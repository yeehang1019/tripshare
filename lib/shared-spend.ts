// My own share of bills in shared spaces, as read-only rows for monthly totals and budgets.
// Uses the canonical bill calculation, counted on the bill date. Nothing is written to any ledger,
// and repayments never count. Different settlement currencies stay separate.
import {calculate,type Event,type Expense} from './ledger';
import type {SummaryRow} from './personal-ledger';

export type SharedSpendRecord={person:string;data:Event;id?:string;personal?:{expenses?:{date:string;category:string;consumed:number}[]}};
export type SharedRow=SummaryRow&{shared:true};

const CATEGORY:Record<string,string>={Food:'餐饮',Grocery:'餐饮',Transport:'交通',Activity:'娱乐',Shopping:'购物',Accommodation:'居住'};

type Share={date:string;category:string;consumed:number;id?:string;merchant?:string};
function myShares(record:SharedSpendRecord):Share[]{
  const me=record.person,currency=record.data.settlement;
  if(!me)return [];
  const bills:Share[]=record.personal?.expenses
    ||record.data.expenses.filter((b:Expense)=>!b.deleted).map(b=>({id:b.id,merchant:b.merchant,date:b.date,category:b.category,consumed:calculate(b,currency).consumed[me]||0}));
  return bills.filter(b=>b.consumed>0);
}
export function sharedRows(records:SharedSpendRecord[]):SharedRow[]{
  return records.flatMap(record=>myShares(record).map(b=>({kind:'expense',amount:b.consumed,currency:record.data.settlement,category:CATEGORY[b.category]||'其他',date:b.date,shared:true as const})));
}
/** The same shares one bill at a time, for the personal record list. Edited only inside their space. */
export type SharedEntry={id:string;owner:string;title:string;amount:number;currency:string;kind:string;category:string;date:string;note:string;rule_id:null;occurrence:null;deleted:number;created_at:string;space:string;spaceId:string};
export function sharedEntries(records:SharedSpendRecord[]):SharedEntry[]{
  return records.flatMap(record=>myShares(record).map((b,i)=>({id:'shared:'+record.id+':'+(b.id||i),owner:'',title:b.merchant?.trim()||record.data.name,amount:b.consumed,currency:record.data.settlement,
    kind:'expense',category:CATEGORY[b.category]||'其他',date:b.date,note:'',rule_id:null,occurrence:null,deleted:0,created_at:'',space:record.data.name,spaceId:record.id||''})));
}
