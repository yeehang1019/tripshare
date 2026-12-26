'use client';
import {billStatus} from '@/lib/ui-copy';
import {Fragment,useId,useState} from 'react';
import {ChevronDown,Info} from 'lucide-react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {money,type PairCalculation} from '@/lib/ledger';
import {useTr} from './space-lang';
import {offsetMatches,pairSettlement,type BillSettlement} from '@/lib/settlement-display';

export default function SettlementCalculation({calculation:c,currency,compact=false,showNet=true,initialOpen=false,billId=''}:{calculation?:PairCalculation;currency:string;compact?:boolean;showNet?:boolean;initialOpen?:boolean;billId?:string}){
 const {tr}=useTr();
 const [limit,setLimit]=useState(30),[info,setInfo]=useState(false),[openOffsets,setOpenOffsets]=useState<string[]>([]);
 const instance=useId();
 const toggleOffset=(key:string)=>setOpenOffsets(keys=>keys.includes(key)?keys.filter(k=>k!==key):[...keys,key]);
 if(!c)return null;
 const model=pairSettlement(c);
 const visibleRows=billId?model.rows.filter(row=>row.id===billId):model.rows;
 const open=visibleRows.filter(r=>r.finalDue>0);
 const openOffset=open.reduce((total,row)=>total+row.offset,0);
 const matches=offsetMatches(model.rows,c.from);
 const fmt=(n:number)=>money(n,currency),day=(s:string)=>s?s.split('-').reverse().join('/'):tr('Date unavailable');
 const from=c.remainingForward?c.fromName:c.toName,to=c.remainingForward?c.toName:c.fromName;
 function table(rows:BillSettlement[]){return <table className="bill-settlement-table"><thead><tr><th>{tr('Bill')}</th><th>{tr('Paid toward bill')}</th><th>{tr('Left after payments')}</th><th>{tr('Cancelled out')}</th><th>{tr('Still to pay')}</th></tr></thead><tbody>{rows.map(r=>{const sourcesOpen=r.offset>0&&openOffsets.includes(r.key),sourcesId=`offset-sources-${instance}-${encodeURIComponent(r.key)}`;return <Fragment key={r.key}><tr className="settlement-bill-row">
  <th scope="row"><b>{r.title}</b><small>{day(r.date)} · {r.from===c!.from?c!.fromName:c!.toName} → {r.to===c!.to?c!.toName:c!.fromName}</small><span className={'bill-status '+(r.status==='Paid'?'status-paid':r.status==='Unpaid'?'status-unpaid':r.status==='Settled by offset'?'status-offset':'status-partial')}>{tr(billStatus(r.status))}</span>{r.offset>0&&r.applied>0&&<small>{tr('Payment')}: {tr(billStatus(r.paymentStatus))}</small>}</th>
  <td><span>{tr('Paid toward bill')}</span><b>{fmt(r.applied)}</b></td><td><span>{tr('Left after payments')}</span><b>{fmt(r.afterPayment)}</b></td><td><span>{tr('Cancelled out')}</span>{r.offset>0?<button type="button" className="bill-offset-toggle" aria-expanded={sourcesOpen} aria-controls={sourcesId} aria-label={tr(sourcesOpen?'Hide offset sources for {title}, {amount}':'Show offset sources for {title}, {amount}',{title:r.title,amount:fmt(r.offset)})} onClick={()=>toggleOffset(r.key)}><b>{fmt(r.offset)}</b><ChevronDown size={14} aria-hidden="true"/></button>:<b>{fmt(0)}</b>}</td><td className="bill-final-due"><span>{tr('Still to pay')}</span><b>{fmt(r.finalDue)}</b></td>
 </tr>{r.offset>0&&<tr className="bill-offset-sources" id={sourcesId} hidden={!sourcesOpen}><td colSpan={5}><span>{tr('Cancelled out by')}</span><ul>{matches.get(r.key)?.map(({bill,amount})=><li key={bill.key}><span>{bill.title} · {day(bill.date)}</span><b>{fmt(amount)}</b></li>)}</ul></td></tr>}</Fragment>})}</tbody></table>}
 return <details open={initialOpen||undefined} className="settlement-breakdown pair-calculation" data-pair={JSON.stringify([c.from,c.to].sort())}>
  <summary aria-label={tr('View Calculation')+' · '+c.fromName+' ↔ '+c.toName}>{compact?tr('Details'):<>{tr('View Calculation')} · {c.fromName} ↔ {c.toName}</>}</summary>
  {showNet&&<div className="pair-net-summary"><span>{tr('Still to pay between you two')}{c.remainingForward||c.remainingReverse?' · '+from+' → '+to:' · '+tr('All settled')}</span><b>{fmt(c.remainingForward||c.remainingReverse)}</b></div>}
  {openOffset>0&&<div className="pair-offset-rule"><span>{tr('Offset on bills still due')} · {fmt(openOffset)}</span><button type="button" className="icon-button" aria-label={tr("How amounts cancel out")} onClick={()=>setInfo(true)}><Info size={18}/></button><Dialog open={info} onOpenChange={setInfo}><DialogContent className="settlement-info-sheet"><DialogTitle>{tr('How amounts cancel out')}</DialogTitle><DialogDescription>{tr('What you owe each other cancels out, oldest bills first. Bills with the same date follow a fixed order. Changes to bills or payments can change which amounts cancel out. Left after payments minus Cancelled out equals Still to pay. Reminders and summaries include only Still to pay.')}</DialogDescription></DialogContent></Dialog></div>}
  {!model.reconciled?<p role="alert">{tr('Bill details could not be reconciled. Refresh before paying; the two-person net above is unchanged.')}</p>:<>
   {open.length>0&&table(open.slice(0,limit))}
   {open.length>limit&&<button type="button" className="secondary" onClick={()=>setLimit(n=>n+30)}>{tr('Show more bills')}</button>}
   {!open.length&&<p>{tr('You have nothing left to pay for these bills.')}</p>}
  </>}
  {!!(c.unappliedForward+c.unappliedReverse)&&<p className="message">{tr('Needs review: {amount} from recorded payments no longer matches its original bill. It is preserved in history and is not applied to newer bills.',{amount:fmt(c.unappliedForward+c.unappliedReverse)})}</p>}
 </details>;
}
