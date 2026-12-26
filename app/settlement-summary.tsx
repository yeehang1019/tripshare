'use client';
import {CopyError} from "./copy-feedback";
import {trNow as tr,trNow} from './space-lang';
import {userError} from '@/lib/ui-copy';
import {useMemo} from 'react';
import {money,type Event,type PairCalculation} from '@/lib/ledger';
import {settlementSheet,combinedSheetValue,type SheetScope,type SheetTransfer,type CombinedSettlementSheet} from '@/lib/settlement-sheet';
import {outstandingSummary,type OutstandingSummary} from '@/lib/settlement-outstanding';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';

export function SettlementSheetTable({sheet}:{sheet:NonNullable<ReturnType<typeof settlementSheet>>}){
 const fmt=(n:number,c=sheet.currency)=>money(n,c);
 return <table className="settlement-sheet"><thead><tr><th scope="col">{tr('Name')}</th>{sheet.columns.map((name,i)=><th scope="col" key={i}>{name}</th>)}<th scope="col">{tr('Total')}</th></tr></thead>
  <tbody>{sheet.rows.map(r=><tr key={r.id}><th scope="row">{r.name}</th>{r.values.map((n,i)=><td key={i}>{fmt(n,sheet.itemCurrency)}</td>)}<td className="sheet-total">{fmt(r.total)}</td></tr>)}</tbody>
  <tfoot><tr><th scope="row">{sheet.personal?trNow('My total'):trNow('Total')}</th>{sheet.totals.map((n,i)=><td key={i}>{fmt(n,sheet.itemCurrency)}</td>)}<td className="sheet-total">{fmt(sheet.total)}</td></tr></tfoot></table>;
}
export function CombinedSettlementTable({model}:{model:CombinedSettlementSheet}){
 return <table className="settlement-sheet combined-sheet"><thead>
  <tr><th scope="col" rowSpan={2}>{tr('Name')}</th>{model.bills.map(b=><th scope="colgroup" colSpan={b.columns.length+1} key={b.id}>{b.title}<small>{b.date.split('-').reverse().join('/')}</small></th>)}<th scope="col" rowSpan={2} className="sheet-grand-total">{tr('Grand total')}</th></tr>
  <tr>{model.columns.map((c,i)=><th scope="col" key={i} className={c.item===null?'sheet-total':''}>{c.label}{c.currency!==model.currency&&<small>{c.currency}</small>}</th>)}</tr>
 </thead><tbody>{model.rows.map(r=><tr key={r.id}><th scope="row">{r.name}</th>{model.columns.map((c,i)=><td key={i} className={c.item===null?'sheet-total':''}>{money(combinedSheetValue(model,r.id,c),c.currency)}</td>)}<td className="sheet-grand-total">{money(r.total,model.currency)}</td></tr>)}</tbody>
 <tfoot><tr><th scope="row">{model.personal?trNow('My total'):trNow('Total')}</th>{model.columns.map((c,i)=><td key={i}>{money(c.total,c.currency)}</td>)}<td className="sheet-grand-total">{money(model.total,model.currency)}</td></tr></tfoot></table>;
}
export function OutstandingSettlementTable({model}:{model:OutstandingSummary}){
 return <table className="settlement-sheet"><thead><tr><th scope="col">{tr('From')}</th><th scope="col">{tr('To')}</th>{model.columns.map(c=><th scope="col" key={c.id}>{c.title}<small className="sheet-bill-date">{c.date.split('-').reverse().join('/')}</small></th>)}{model.hasPaid&&<th scope="col">{tr('Repayment adjustment')}</th>}<th scope="col">{tr('Still to pay')}</th></tr></thead>
  <tbody>{model.rows.map(t=><tr key={JSON.stringify([t.from,t.to])}><th scope="row">{t.fromName}</th><td>{t.toName}</td>{model.columns.map(c=><td key={c.id}>{t.values?(t.values[c.id]?money(t.values[c.id],model.currency):'—'):trNow('Unavailable')}</td>)}{model.hasPaid&&<td>{t.paid===null?trNow('Unavailable'):money(-t.paid,model.currency)}</td>}<td className="sheet-total">{money(t.amount,model.currency)}</td></tr>)}</tbody>
  <tfoot><tr><th scope="row">{tr('Total still to pay')}</th><td/>{model.columns.map(c=><td key={c.id}/>)}{model.hasPaid&&<td/>}<td className="sheet-total">{money(model.total,model.currency)}</td></tr></tfoot></table>;
}
export default function SettlementSummary({event:e,transfers,person,personal,onClose,reviewPairs,billId}:{billId?:string;event:Event;transfers:SheetTransfer[];onClose:()=>void;reviewPairs?:PairCalculation[]}&SheetScope){
 const scope=useMemo(()=>({person,personal,billId}),[person,personal,billId]);
 const model=useMemo(()=>outstandingSummary(e,transfers,scope,reviewPairs),[e,transfers,scope,reviewPairs]);
 const reviewAmount=useMemo(()=>{const id=personal?.person||person;return (reviewPairs||personal?.calculations||[]).filter(p=>!id||p.from===id||p.to===id).reduce((n,p)=>n+p.unappliedForward+p.unappliedReverse,0)},[reviewPairs,personal,person]);
 return <Dialog open onOpenChange={v=>{if(!v)onClose()}}><DialogContent className="settlement-summary-dialog">
  <header><DialogTitle>{tr('Settlement summary')}</DialogTitle><DialogDescription>{billId?trNow('Showing amounts still due for the selected bill.'):trNow('Only bills with a remaining balance are shown.')}</DialogDescription></header>
  {!!reviewAmount&&<p role="alert">{trNow('Recorded repayments need review:')}{' '}{money(reviewAmount,e.settlement)}{trNow('. Check Settlement before paying.')}</p>}
  {model.rows.length?<div className="settlement-sheet-scroll" role="region" aria-label={tr('Remaining settlement table')} tabIndex={0}><OutstandingSettlementTable model={model}/></div>:<p role="status">{reviewAmount?trNow('No remaining transfers. Recorded repayments still need review.'):billId?trNow('No payment is due for the selected bill.'):model.personal?trNow('You\'re all settled.'):trNow('Everyone is settled.')}</p>}
  {model.unavailable&&<p role="alert">{tr('Some bill details are unavailable. Check View Calculation.')}</p>}
  <footer><small>{trNow('Still to pay ·')}{' '}{model.currency}</small></footer>
 </DialogContent></Dialog>;
}
