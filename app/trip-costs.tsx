'use client';
import {useMemo, useState} from 'react';
import {trNow as tr} from './space-lang';
import {ArrowUpRight, Wallet, Search, Plus, ReceiptText} from 'lucide-react';
import {money, calculate, type Event, type Expense, type Activity} from '@/lib/ledger';
import {tripFinance, type TripCost} from '@/lib/trip-finance';
import {sortPlan, dateLabel} from '@/lib/trip-plan';
import {DetailWorkbench,FocusSections} from './focus-workspace';
import {Field, Pick} from './trip-controls';

type Props = {
  event: Event;
  canAdd: boolean;
  canEdit: boolean;
  busy: boolean;
  onAdd: (activity?: Activity, status?: Expense['paymentStatus']) => void;
  onEdit: (expense: Expense) => void;
  onMarkPaid?: (expense: Expense) => void;
  onOpenMoney: (activity?: string) => void;
};
export function TripCostSummary({event, compact=false}: {event: Event; compact?: boolean}) {
  const summary = useMemo(() => tripFinance(event), [event]);
  const fmt = (n: number) => money(n, event.settlement);
  return <div className={'trip-cost-summary '+(compact?'compact':'')}>
    <div><span>{tr('Plan estimate')}</span><strong>{fmt(summary.planned)}</strong><small>{tr('Planning only')}</small></div>
    <div><span>{tr('Recorded spending')}</span><strong>{fmt(summary.total.consumed)}</strong><small>{tr('Includes unpaid bills')}</small></div>
    <div><span>{tr('Unpaid business bills')}</span><strong>{fmt(summary.total.unpaid)}</strong><small>{tr('Already in spending')}</small></div>
    {!compact&&<div><span>{tr('Prepaid / deposits')}</span><strong>{fmt(summary.total.prepaid)}</strong><small>{tr('Not consumed yet')}</small></div>}
  </div>;
}
export default function TripCosts({event:e, canAdd, canEdit, busy, onAdd, onEdit, onMarkPaid, onOpenMoney}: Props) {
  const summary = useMemo(() => tripFinance(e), [e]);
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('All plans'),[limit,setLimit]=useState(30);
  const fmt = (n: number) => money(n, e.settlement);
  const visible = sortPlan(e.activities).filter(a => {
    const cost=summary.costFor(a.id);
    return (!query||[a.name,a.location,a.reference].join(' ').toLowerCase().includes(query.toLowerCase())) &&
      (filter==='All plans'||filter==='Unpaid bills'&&cost.unpaid>0||filter==='With deposits'&&cost.prepaid>0||filter==='No bills yet'&&!cost.bills.length&&a.status!=='Cancelled'||filter==='Cancelled'&&a.status==='Cancelled');
  });
  function billList(cost:TripCost){return cost.bills.slice(0,50).map(b=><div className="trip-linked-bill" key={b.id}>
    <span><b>{b.merchant}</b><small>{dateLabel(b.date)} · {money(calculate(b,e.settlement).cashTotal,b.currency)} · {b.cancellation?'Cancelled · fee / refund recorded':calculate(b,e.settlement).effectivePaymentStatus==='postpaid'?"Unpaid business bill":calculate(b,e.settlement).effectivePaymentStatus==='prepaid'?'Prepaid / deposit':'Paid expense'}</small></span>
    {canEdit&&calculate(b,e.settlement).effectivePaymentStatus==='postpaid'&&onMarkPaid&&<button className="primary compact" disabled={busy} onClick={()=>onMarkPaid(b)}>{tr('Record business payment')}</button>}
    {canEdit&&<button className="secondary compact" disabled={busy} onClick={()=>onEdit(b)}>{calculate(b,e.settlement).effectivePaymentStatus==='postpaid'?'Edit bill':calculate(b,e.settlement).effectivePaymentStatus==='prepaid'?'Review deposit':'Edit bill'}</button>}
  </div>)}
  return <div className="trip-costs"><section className="panel">
    <div className="section-title"><div><p className="eyebrow">TRIP COSTS · {e.settlement}</p><h2>{tr('Know where the money stands')}</h2><p className="muted">{tr('The same bills as Money. Every expense is counted once.')}</p></div>{canAdd&&<button className="primary" disabled={busy} onClick={()=>onAdd()}><Plus size={17}/> {tr('Record expense')}</button>}</div>
    <TripCostSummary event={e}/>
  </section>
<FocusSections label="Trip cost sections" sections={[{id:'plans',label:'Costs by plan',render:()=> (<section className="panel"><div className="section-title"><div><h2>{tr('Costs by plan')}</h2><p className="muted">{tr('Estimated, recorded and unpaid in one place.')}</p></div><ReceiptText size={20}/></div>
    <div className="planner-filters"><Field label="Find a plan"><span className="planner-search"><Search size={16}/><input value={query} onChange={x=>{setQuery(x.target.value);setLimit(30)}} placeholder={tr('Hotel, flight, place…')}/></span></Field><Field label="Cost status"><Pick label="Cost status" value={filter} options={['All plans','Unpaid bills','With deposits','No bills yet','Cancelled']} onChange={v=>{setFilter(v);setLimit(30)}}/></Field></div>
    <DetailWorkbench label="Costs by plan" rows={visible.map(a=>({id:a.id,title:a.name,subtitle:`${dateLabel(a.date)} · ${a.type||'Activity'} · ${a.status||'Planning'}`,meta:summary.costFor(a.id).unpaid?'Unpaid '+fmt(summary.costFor(a.id).unpaid):summary.costFor(a.id).bills.length+' bills'}))} renderDetail={id=>{const a=visible.find(a=>a.id===id)!,cost=summary.costFor(id);return <><h3>{a.name}</h3><p className="muted">{dateLabel(a.date)} · {a.status||'Planning'}</p><div className="plan-money"><span>{tr('Estimate')} <b>{fmt(a.budget)}</b></span><span>{tr('Recorded')} <b>{fmt(cost.consumed)}</b></span><span>{tr('Unpaid')} <b>{fmt(cost.unpaid)}</b></span></div>{cost.prepaid>0&&<p className="muted">Prepaid / deposits: {fmt(cost.prepaid)}</p>}{billList(cost)}{cost.bills.length>50&&<p className="muted">{tr('Showing 50 bills. Open Money for every linked record.')}</p>}{!cost.bills.length&&<p className="muted">{tr('No bills recorded. An estimate does not create an expense.')}</p>}<div className="plan-actions">{canAdd&&a.status!=='Cancelled'&&<><button className="secondary" disabled={busy} onClick={()=>onAdd(a,'paid')}>+ Paid expense</button><button className="secondary" disabled={busy} onClick={()=>onAdd(a,'postpaid')}>+ Unpaid bill</button><button className="text-button" disabled={busy} onClick={()=>onAdd(a,'prepaid')}>+ Deposit</button></>}<button className="text-button" onClick={()=>onOpenMoney(a.id)}>{tr('View in Money')} <ArrowUpRight size={14}/></button></div></>}}/>
  </section>)},{id:'funding',label:'Funding & help',render:()=> <section className="panel">    <div className="trip-cash-note"><Wallet size={19}/><div><span>{tr('Estimated cash still needed')}</span><b>{fmt(summary.remainingCash)}</b><small>{tr('Remaining plan estimates and recorded business bills, after recorded payments. This is a planning figure, not debt to friends.')}</small></div></div>
    <details className="trip-money-help"><summary>{tr('How these numbers work')}</summary><p>{tr('Paid and postpaid bills count as spending. Prepaid deposits count when consumed. Estimates and repayments never add spending.')}</p><p>{tr('To settle an unpaid bill, update that existing bill to Paid. To recognize a deposit, update its existing record when the cost is incurred. For deposit and balance tracking, keep the full booking amount on one bill and add its actual business payments there. Mark it consumed once incurred; do not create another bill for the same balance.')}</p><p>{tr('Business payments and repayments between friends are different. Friend balances and settlements stay in Money.')}</p></details>
    <button className="text-button" onClick={()=>onOpenMoney()}>Open balances & settlements in Money <ArrowUpRight size={15}/></button>
</section>},...(summary.unlinked.bills.length?[{id:'other',label:'Other expenses',render:()=> (<section className="panel"><h2>{tr('Other trip expenses')}</h2><p className="muted">{summary.unlinked.bills.length} bills without a current plan · {fmt(summary.unlinked.consumed)} recorded spending. Already included in the trip totals.</p>{billList(summary.unlinked)}<button className="text-button" onClick={()=>onOpenMoney()}>{tr('View all in Money')}</button></section>)}]:[])]}/>
  </div>;
}
