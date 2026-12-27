// My own share of bills in shared spaces, as read-only rows for monthly totals and budgets.
// Uses the canonical bill calculation, counted on the bill date. Nothing is written to any ledger,
// and repayments never count. Different settlement currencies stay separate.
import {calculate,type Event,type Expense} from './ledger';
import type {SummaryRow} from './personal-ledger';

export type SharedSpendRecord={person:string;data:Event;personal?:{expenses?:{date:string;category:string;consumed:number}[]}};
export type SharedRow=SummaryRow&{shared:true};

const CATEGORY:Record<string,string>={Food:'餐饮',Grocery:'餐饮',Transport:'交通',Activity:'娱乐',Shopping:'购物',Accommodation:'居住'};

export function sharedRows(records:SharedSpendRecord[]):SharedRow[]{
  return records.flatMap(record=>{
    const me=record.person,currency=record.data.settlement;
    if(!me)return [];
    const bills=record.personal?.expenses
      ||record.data.expenses.filter((b:Expense)=>!b.deleted).map(b=>({date:b.date,category:b.category,consumed:calculate(b,currency).consumed[me]||0}));
    return bills.filter(b=>b.consumed>0).map(b=>({kind:'expense',amount:b.consumed,currency,category:CATEGORY[b.category]||'其他',date:b.date,shared:true as const}));
  });
}
