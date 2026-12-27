// Who I owe and who owes me, across every space I can open.
// Read-only projection of each space's canonical settlement transfers for the member the user
// confirmed as themselves. It never recomputes settlement and never writes anything.
import {ledger,type Event} from './ledger';

export type BalanceRecord={id:string;person:string;data:Event;personal?:{transfers:{from:string;to:string;amount:number}[];consumed?:number;paid?:number;expenses?:{date:string;category:string;consumed:number}[]};owner?:boolean;permissions?:string[]};
export type Counterparty={name:string;amount:number};
export type SpaceBalance={id:string;name:string;kind:string;currency:string;me:string;pay:number;receive:number;owe:Counterparty[];owed:Counterparty[]};

export function spaceBalances(records:BalanceRecord[]):SpaceBalance[]{
  return records.flatMap(record=>{
    const me=record.person;
    if(!me||!record.data.people.some(p=>p.id===me))return [];
    const transfers=record.personal?.transfers||ledger(record.data).transfers;
    const name=(id:string)=>record.data.people.find(p=>p.id===id)?.name||id;
    const group=(rows:{from:string;to:string;amount:number}[],other:'from'|'to')=>{
      const sums=new Map<string,number>();
      for(const t of rows)sums.set(name(t[other]),(sums.get(name(t[other]))||0)+t.amount);
      return [...sums].map(([n,amount])=>({name:n,amount})).sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name));
    };
    const mine=transfers.filter(t=>t.from===me),theirs=transfers.filter(t=>t.to===me);
    return [{id:record.id,name:record.data.name,kind:record.data.kind,currency:record.data.settlement,me:name(me),
      pay:mine.reduce((n,t)=>n+t.amount,0),receive:theirs.reduce((n,t)=>n+t.amount,0),owe:group(mine,'to'),owed:group(theirs,'from')}];
  });
}

/** Totals per currency. Different currencies are never added together. */
export function balanceTotals(rows:SpaceBalance[]){
  const totals=new Map<string,{currency:string;pay:number;receive:number}>();
  for(const r of rows){const t=totals.get(r.currency)||{currency:r.currency,pay:0,receive:0};t.pay+=r.pay;t.receive+=r.receive;totals.set(r.currency,t)}
  return [...totals.values()].sort((a,b)=>a.currency.localeCompare(b.currency));
}

/** Spaces the user belongs to but has not confirmed an identity in: their balances are unknown, not zero. */
export const unconfirmedSpaces=(records:BalanceRecord[],rows:SpaceBalance[])=>records.filter(r=>!rows.some(x=>x.id===r.id));

/** The trip to open from Home: the one happening now, else the next one, else the last one. */
export function featuredTrip(records:BalanceRecord[],today:string){
  const day=(a:string,b:string)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
  const trips=records.filter(r=>r.data.kind==='trip'&&r.data.start&&r.data.end);
  const now=trips.filter(r=>r.data.start<=today&&today<=r.data.end).sort((a,b)=>b.data.start.localeCompare(a.data.start))[0];
  if(now)return {record:now,state:'now' as const,days:day(now.data.start,today)+1};
  const next=trips.filter(r=>r.data.start>today).sort((a,b)=>a.data.start.localeCompare(b.data.start))[0];
  if(next)return {record:next,state:'next' as const,days:day(today,next.data.start)};
  const last=trips.sort((a,b)=>b.data.end.localeCompare(a.data.end))[0];
  return last?{record:last,state:'past' as const,days:day(last.data.end,today)}:null;
}
