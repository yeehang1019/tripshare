// Spaces the big "+" can record a shared bill into: the trip happening now first.
import {featuredTrip,type BalanceRecord} from './space-balances';
type Target=BalanceRecord&{owner?:boolean;permissions?:string[]};
export function addTargets<T extends Target>(records:T[],today:string){
  const now=featuredTrip(records,today),current=now?.state==='now'?now.record.id:'';
  const rows=records.filter(r=>r.owner||r.permissions?.includes('addExpense'));
  return {current,rows:[...rows].sort((a,b)=>Number(b.id===current)-Number(a.id===current))};
}
