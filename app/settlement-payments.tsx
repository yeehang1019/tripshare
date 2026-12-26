'use client';
import {ListFilter,ChevronDown,ChevronLeft,ChevronRight} from 'lucide-react';
import AnimatedAmount from './animated-amount';
import PaymentSourcePicker from './payment-source-picker';
import {createPortal} from 'react-dom';
import SwipeReveal from './swipe-reveal';
import {confirmedPairsAreSettled} from '@/lib/ui-settlement-feedback';
import {successFeedback} from '@/lib/ui-interactions';
import {MemberAvatar} from './member-avatar';
import {CopyError} from "./copy-feedback";
import {userError} from '@/lib/ui-copy';
import {outstandingSummary,outstandingText} from '@/lib/settlement-outstanding';
import {selectedFinalDue} from '@/lib/settlement-display';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {money,type Event,type DebtClaim,type PairCalculation} from '@/lib/ledger';
import {payableSourceIndex,type PaymentBatch} from '@/lib/settlement-recording';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Amount,Field,AmountIssues} from './trip-controls';
import Calculation from './settlement-calculation';
import {useTr} from './space-lang';

type Transfer={from:string;to:string;amount:number};
type Draft={batch:PaymentBatch;revision:number};
type Receipt={batchId:string;payments:PaymentBatch['payments'];undone:boolean};
const pairKey=(p:Transfer)=>JSON.stringify([p.from,p.to]);
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const paymentId=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
export default function SettlementPayments({event:e,group,revision,session,person,selfPerson,transfers,claims,calculations,canRecord,onRefresh,onRemind,onSelect,others,onScope,disabled=false,owner=false,transport=fetch,tools,billFilter,onBillFilter}:{others?:{count:number;amount:number};onScope?:()=>void;tools?:ReactNode;billFilter?:string;onBillFilter?:(billId:string)=>void;event:Event;group:string;revision:number;session:string;person?:string;selfPerson?:string;transfers:Transfer[];claims:DebtClaim[];calculations:PairCalculation[];canRecord:boolean;disabled?:boolean;onRefresh:()=>Promise<unknown>;onRemind?:(transfer:Transfer,bill?:{title:string})=>void;owner?:boolean;transport?:typeof fetch;onSelect?:(transfer:Transfer)=>void}){
 const {tr}=useTr();
 const [desktop,setDesktop]=useState(false);
 const [toolsTarget,setToolsTarget]=useState<HTMLElement|null>(null);useEffect(()=>{const media=matchMedia('(min-width:1024px)'),wide=matchMedia('(min-width:1280px)'),sync=()=>{setDesktop(media.matches);setToolsTarget(null)};sync();media.addEventListener('change',sync);wide.addEventListener('change',sync);return()=>{media.removeEventListener('change',sync);wide.removeEventListener('change',sync)}},[]);
 const [batchMode,setBatchMode]=useState(false);
 const [activePayment,setActivePayment]=useState('');
 const [expanded,setExpanded]=useState(''),[undoVisible,setUndoVisible]=useState(false),[receiptOpen,setReceiptOpen]=useState(false);useEffect(()=>{if(!undoVisible)return;const timer=setTimeout(()=>setUndoVisible(false),5000);return()=>clearTimeout(timer)},[undoVisible]);
 const [localFilter,setLocalFilter]=useState(''),[selected,setSelected]=useState<string[]>([]),[draft,setDraft]=useState<Draft|null>(null),[receipt,setReceipt]=useState<Receipt|null>(null),[error,setError]=useState(''),[working,setWorking]=useState(false),[uncertain,setUncertain]=useState(false),[needsReview,setNeedsReview]=useState(false),[copyText,setCopyText]=useState('');
 const lock=useRef(false),frozen=useRef<{action:string;entity:any;revision:number}|null>(null),scroll=useRef(0);
 const fmt=(n:number)=>money(n,e.settlement),name=(id:string)=>e.people.find(p=>p.id===id)?.name||id;
 const sources=useMemo(()=>payableSourceIndex(e,claims,calculations),[e,claims,calculations]);
 const bills=useMemo(()=>[...new Map(transfers.flatMap(t=>sources.get(pairKey(t))||[]).map(b=>[b.id,b])).values()],[sources,transfers]);
 const filter=billFilter??localFilter;
 const setFilter=onBillFilter??setLocalFilter;
 const selectionKey=(t:Transfer)=>JSON.stringify([filter,t.from,t.to]);
 const visible=transfers.filter(t=>!filter||sources.get(pairKey(t))?.some(b=>b.id===filter));
 const recipientBills=(to:string)=>new Set(visible.filter(t=>t.to===to).flatMap(t=>(sources.get(pairKey(t))||[]).filter(b=>!filter||b.id===filter).map(b=>b.id))).size;
 const recipients=[...new Set(visible.map(t=>t.to))];
 const choices=(t:Transfer)=>(sources.get(pairKey(t))||[]).filter(b=>!filter||b.id===filter);
 const chosen=visible.filter(t=>selected.includes(selectionKey(t)));
 const total=chosen.reduce((n,t)=>n+choices(t).reduce((s,b)=>s+b.amount,0),0);
 useEffect(()=>{if(draft&&revision!==draft.revision&&!uncertain)setNeedsReview(true)},[revision,draft,uncertain]);
 function toggle(key:string){setSelected(v=>v.includes(key)?v.filter(x=>x!==key):[...v,key])}
 function close(){if(working||uncertain)return;setUndoVisible(false);setDraft(null);setReceipt(null);setError('');frozen.current=null;requestAnimationFrame(()=>window.scrollTo({top:scroll.current,behavior:'instant'}))}
 function open(rows:Transfer[]){
  if(disabled)return;
  if(!rows.length||rows.length>100){setError(tr('Select 1–100 payments.'));return}
  setActivePayment('');scroll.current=window.scrollY;setUndoVisible(false);setError('');setNeedsReview(false);setReceipt(null);setUncertain(false);frozen.current=null;
  setDraft({revision,batch:{id:paymentId(),payments:rows.map(t=>{const options=choices(t);return {id:paymentId(),from:t.from,to:t.to,amount:options.reduce((n,b)=>n+b.amount,0),expenseIds:options.map(b=>b.id),date:today(),note:''}})}});
 }
 function update(id:string,patch:Partial<PaymentBatch['payments'][number]>){if(uncertain||working)return;setDraft(d=>d?{...d,batch:{...d.batch,payments:d.batch.payments.map(p=>p.id===id?{...p,...patch}:p)}}:d)}
 function review(){
  if(!draft){setNeedsReview(false);setError(tr("Latest space loaded. You can retry Undo."));return}
  setDraft({revision,batch:{...draft.batch,payments:draft.batch.payments.map(p=>{const options=choices(p),ids=p.expenseIds.filter(id=>options.some(b=>b.id===id)),available=options.filter(b=>ids.includes(b.id)).reduce((n,b)=>n+b.amount,0);return {...p,expenseIds:ids,amount:Math.min(p.amount,available)}})}});
  setNeedsReview(false);setError(tr('Latest balances loaded. Check selected bills and amounts before confirming.'));
 }
 async function copy(to:string){const text=[e.name+(filter?' · '+(bills.find(b=>b.id===filter)?.title||'Selected bill'):'')+' · Payments to '+name(to),outstandingText(outstandingSummary(e,visible.filter(t=>t.to===to).map(t=>({...t,fromName:name(t.from),toName:name(t.to)})),{billId:filter},calculations))].join('\n');try{await navigator.clipboard.writeText(text);setCopyText('Copied.')}catch{setCopyText(text)}}
 async function submit(action='paymentBatch'){
  if(lock.current)return;
  let request=frozen.current;
  if(!request){
   if(action==='paymentBatch'&&!draft)return;
   request={action,entity:action==='paymentBatch'?draft!.batch:{id:paymentId(),batchId:receipt!.batchId},revision:action==='paymentBatch'?draft!.revision:revision};frozen.current=request;
  }
  lock.current=true;setWorking(true);setError('');
  try{
   const r=await transport('/api/trips',{method:'POST',signal:AbortSignal.timeout(20000),headers:{'Content-Type':'application/json',...(session?{'X-TripShare-Session':session}:{})},body:JSON.stringify({id:group,...request})});
   const result=await r.json() as {ok?:boolean;error?:string;requestId?:string};
   if(!r.ok){
    if(r.status>=500)throw Error((result.error||tr("We couldn't confirm this payment was saved. Check it before recording it again."))+(result.requestId?' · Reference '+result.requestId:''));
    frozen.current=null;setUncertain(false);
    if(r.status===409){setNeedsReview(true);setError(tr("The balances changed. Nothing was saved. Review the latest amounts before confirming."));try{const fresh=await onRefresh();if(!fresh)setError(tr("We couldn't load your latest balances. Nothing was saved."))}catch{setError(tr("We couldn't save this payment. Nothing was saved."))}return}
    setError((uncertain&&r.status===403?tr('Access changed; the earlier result could not be verified. Ask the owner to check history before recording again.')+' ':'')+userError(result.error||tr("Check the selected payments. Nothing was saved."),owner,true));return;
   }
   if(result.ok!==true)throw Error(tr("We couldn't confirm this payment was saved. Check it before recording it again."));
   frozen.current=null;setUncertain(false);setNeedsReview(false);
   let clearsPair=false;
   if(request.action==='paymentBatch'){setReceipt({batchId:request.entity.id,payments:request.entity.payments,undone:false});setReceiptOpen(false);setDraft(null);setSelected([])}else setReceipt(v=>v?{...v,undone:true}:v);
   try{const loaded=await onRefresh();if(request.action==='paymentBatch')clearsPair=confirmedPairsAreSettled(loaded,request.entity.payments);if(!loaded)setError(tr("We couldn't load your updated balances. Your payment is saved. Refresh before recording another payment."))}catch{setError(tr('Saved. Refresh to load the latest balances.'))}
   if(request.action==='paymentBatch')setUndoVisible(true);
   successFeedback(request.action==='paymentBatch'?tr('Payment recorded.'):tr('Payment undone.'),request.action!=='paymentBatch'?'undo':clearsPair?'settled':'payment');
  }catch(err){setUncertain(true);setError(tr("We couldn't confirm this payment was saved. Check it before recording it again."))}
  finally{lock.current=false;setWorking(false)}
 }
 const [badAmounts,setBadAmounts]=useState<string[]>([]),[reportAmount]=useState(()=>(key:string,bad:boolean)=>setBadAmounts(list=>bad?(list.includes(key)?list:[...list,key]):list.filter(x=>x!==key)));
 const invalid=!!draft&&(!draft.batch.payments.length||draft.batch.payments.some(p=>{const available=(sources.get(pairKey(p))||[]).filter(b=>p.expenseIds.includes(b.id)).reduce((n,b)=>n+b.amount,0);return !p.expenseIds.length||!Number.isSafeInteger(p.amount)||p.amount<=0||p.amount>available||!p.date}));
 const activeIndex=draft?Math.max(0,draft.batch.payments.findIndex(p=>p.id===activePayment)):0;
 const multi=!!draft&&draft.batch.payments.length>1;
 const toolPanel=<details className="settlement-options ios-settlement-options" open={toolsTarget?true:undefined}><summary>{tr('Settlement options')}</summary><div className="settlement-option-rows">{transfers.length>0&&<div className="settlement-option-filter"><ListFilter size={20}/><Field label={tr("Bill filter")}><select value={filter} onChange={v=>{setFilter(v.target.value);setSelected([])}}><option value="">{tr('All unpaid bills')}</option>{filter&&!bills.some(b=>b.id===filter)&&<option value={filter}>{tr('Previously selected bill')}</option>}{bills.map(b=><option key={b.id} value={b.id}>{b.title} · {b.date.split('-').reverse().join('/')}</option>)}</select></Field></div>}{recipients.map(to=><button type="button" className="text-button" key={to} onClick={()=>copy(to)}>{tr('Copy payment list')}{recipients.length>1?" · "+name(to):""}</button>)}{tools}</div></details>;
 // One-person views show what they pay and what they receive separately; never one mixed sum.
 const due=(t:Transfer)=>filter?selectedFinalDue(t,choices(t)):t.amount,payTotal=person?visible.filter(t=>t.from===person).reduce((n,t)=>n+due(t),0):0,receiveTotal=person?visible.filter(t=>t.to===person).reduce((n,t)=>n+due(t),0):0;
 const visibleTotals=person&&payTotal>0&&receiveTotal>0?[{label:person===selfPerson?tr('You pay'):tr('{name} pays',{name:name(person)}),amount:payTotal},{label:person===selfPerson?tr('You receive'):tr('{name} receives',{name:name(person)}),amount:receiveTotal}]:person&&receiveTotal>0&&!payTotal?[{label:tr('Still to receive'),amount:receiveTotal}]:[{label:tr('Still to pay'),amount:visible.reduce((n,t)=>n+due(t),0)}];
const mineOnly=!!person,pays=person?visible.filter(t=>t.from===person):[],gets=person?visible.filter(t=>t.to===person):[],selfView=person===selfPerson;
 const rowFor=(t:Transfer,mode:'pay'|'get'|'from')=>{
  const key=pairKey(t),c=calculations.find(c=>c.from===t.from&&c.to===t.to||c.from===t.to&&c.to===t.from),options=choices(t),amount=selectedFinalDue(t,options),who=mode==='pay'?t.to:t.from;
  const partial=options.some(b=>b.offset>0)?tr('Partly cancelled out'):options.some(b=>b.applied>0)?tr('Partly paid'):'';
  return <SwipeReveal key={key} label={name(who)} onRight={canRecord&&!disabled?()=>open([t]):undefined}><article className="transfer payment-card settle-row" onClick={event=>{onSelect?.(t);if(!(event.target as Element).closest('button,input,a,summary,details'))setExpanded(v=>v===key?'':key)}}>
   <div className="settle-row-main">{canRecord&&batchMode&&<input type="checkbox" aria-label={tr('Select {from} to {to}',{from:name(t.from),to:name(t.to)})} checked={selected.includes(selectionKey(t))} onChange={()=>toggle(selectionKey(t))}/>}
    <button className="payment-person-trigger" aria-expanded={expanded===key} aria-label={tr('{from} pays {to}, {amount}',{from:name(t.from),to:name(t.to),amount:fmt(amount)})} onClick={()=>{setExpanded(v=>v===key?'':key);onSelect?.(t)}}><MemberAvatar id={who} name={name(who)}/><span><b>{name(who)}</b><small>{tr(options.length===1?'{n} bill':'{n} bills',{n:options.length})}{partial?' · '+partial:''}</small></span><strong className={mode==='pay'?'amount-pay':mode==='get'?'amount-receive':'amount-neutral'}><AnimatedAmount value={fmt(amount)}/></strong></button>
    {canRecord&&!batchMode&&<button type="button" className={(mode==='pay'?'primary':'secondary')+' settle-act'} disabled={disabled} onClick={()=>open([t])}>{mode==='pay'?tr('Paid'):mode==='get'?tr('Received'):tr('Record')}</button>}</div>
   {expanded===key&&<div className="checks">{onRemind&&<button className="text-button" onClick={()=>onRemind({...t,amount:filter?amount:t.amount},filter?bills.find(b=>b.id===filter):undefined)}>{tr('Prepare reminder')}</button>}</div>}
   {expanded===key&&<div className="payment-expanded"><Calculation calculation={c} currency={e.settlement} showNet={false} initialOpen billId={filter}/></div>}
  </article></SwipeReveal>};
 const section=(title:string,rows:Transfer[],mode:'pay'|'get')=>rows.length>0&&<section className="settle-section" aria-label={title}><h3><span>{title}</span><strong>{fmt(rows.reduce((n,t)=>n+due(t),0))}</strong></h3>{rows.map(t=>rowFor(t,mode))}</section>;
 return <div className="settlement-compact-list">
  {visible.length>0&&<div className="settle-metrics">{visibleTotals.map(x=><div key={x.label}><span>{x.label}</span><strong>{fmt(x.amount)}</strong></div>)}</div>}
  {visible.length>0&&<details className="settlement-summary-details"><summary><span>{tr('Total settlement')}</span><ChevronDown size={16} aria-hidden="true"/></summary><section className="settlement-totals" aria-label={tr("Total settlement")}><h3>{tr("Total settlement")}</h3><dl>{visible.map(t=><div key={pairKey(t)}><dt>{name(t.from)} → {name(t.to)}</dt><dd>{fmt(filter?selectedFinalDue(t,choices(t)):t.amount)}</dd></div>)}</dl></section></details>}
 {canRecord&&transfers.length>0&&<div className="settlement-selection-toolbar"><button className="secondary" onClick={()=>{setBatchMode(v=>!v);setSelected([])}}>{batchMode?tr('Done selecting'):tr('Select payments')}</button>{batchMode&&<><button className="text-button" onClick={()=>setSelected(visible.map(selectionKey))}>{tr('Select all')}</button><button className="primary" disabled={disabled||!chosen.length||chosen.length>100} onClick={()=>open(chosen)}>{tr('Record selected')} · {chosen.length}{chosen.length?' · '+fmt(total):''}</button></>}</div>}
  {undoVisible&&receipt&&!receipt.undone&&typeof document!=='undefined'&&createPortal(<div className="payment-undo-toast" role="status"><span>{tr('Payment recorded.')}</span><button className="secondary" disabled={working} onClick={()=>{setUndoVisible(false);setReceiptOpen(true);void submit('undoPaymentBatch')}}>{tr('Undo')}</button></div>,document.body)}
  {chosen.length>100&&<p role="alert">{tr("Select at most 100 payments per batch.")}</p>}
  {error&&!draft&&(!receipt||!receiptOpen)&&<p role="alert"><CopyError value={error}/></p>}
  {copyText&&<div role="status" className="settlement-copy-result">{copyText==='Copied.'?tr('Copied.'):<textarea readOnly aria-label={tr("Copy payment list")} value={copyText} onFocus={v=>v.target.select()}/>}</div>}
  {mineOnly?<>{section(selfView?tr('You pay'):tr('{name} pays',{name:name(person!)}),pays,'pay')}{section(selfView?tr('Pays you'):tr('{name} receives',{name:name(person!)}),gets,'get')}{others&&others.count>0&&onScope&&<button type="button" className="settle-others" onClick={onScope}><span>{tr(others.count===1?'Others · {n} payment':'Others · {n} payments',{n:others.count})}</span><strong>{fmt(others.amount)} ›</strong></button>}</>
  :recipients.map(to=>{const rows=visible.filter(t=>t.to===to);return <details open className="settlement-recipient settle-section" key={to}><summary><span>{tr('{name} receives',{name:name(to)})}<small>{tr(rows.length===1?'{n} person':'{n} people',{n:rows.length})} · {tr(recipientBills(to)===1?'{n} bill':'{n} bills',{n:recipientBills(to)})}</small></span><strong>{fmt(rows.reduce((n,t)=>n+due(t),0))}</strong></summary>{rows.map(t=>rowFor(t,'from'))}</details>})}
  {!visible.length&&<p>{tr('You have nothing left to pay for these bills.')}</p>}
  {toolsTarget?createPortal(toolPanel,toolsTarget):toolPanel}
  {(draft||receipt&&receiptOpen)&&<AmountIssues.Provider value={reportAmount}><Dialog open onOpenChange={v=>{if(!v)close()}}><DialogContent className={"settlement-record-dialog payment-refined "+(multi?"payment-batch":"payment-single")} onCloseAutoFocus={v=>v.preventDefault()} onInteractOutside={v=>v.preventDefault()} onEscapeKeyDown={v=>{if(working||uncertain)v.preventDefault()}} showCloseButton={!working&&!uncertain}>
   <header><DialogTitle>{receipt?(receipt.undone?tr("Payments undone."):tr("Payments recorded.")):(multi?tr('Record payments'):tr('Record payment'))}</DialogTitle><DialogDescription className="sr-only">{receipt?tr("Each payment stays in history."):tr("Review selected bills and payment amounts.")}</DialogDescription></header>
   {error&&<p role="alert" className="message error"><CopyError value={error}/></p>}
   {needsReview&&!uncertain&&<p role="alert">{tr('The space changed.')} <button className="secondary" disabled={working} onClick={review}>{tr('Review latest amounts')}</button></p>}
   <div className="settlement-record-body">
   {multi&&draft&&<nav className="payment-group-nav" aria-label={tr("Selected payments")}><div className="payment-group-mobile"><button type="button" aria-label={tr("Previous payment")} disabled={activeIndex===0} onClick={()=>setActivePayment(draft.batch.payments[activeIndex-1].id)}><ChevronLeft size={18}/></button><span>{name(draft.batch.payments[activeIndex].from)} → {name(draft.batch.payments[activeIndex].to)}<small>{tr('{a} of {b}',{a:activeIndex+1,b:draft.batch.payments.length})}</small></span><button type="button" aria-label={tr("Next payment")} disabled={activeIndex===draft.batch.payments.length-1} onClick={()=>setActivePayment(draft.batch.payments[activeIndex+1].id)}><ChevronRight size={18}/></button></div><div className="payment-group-desktop">{draft.batch.payments.map((p,i)=><button type="button" key={p.id} aria-pressed={i===activeIndex} onClick={()=>setActivePayment(p.id)}><span>{name(p.from)} → {name(p.to)}</span><b>{fmt(p.amount)}</b><span>{tr(p.expenseIds.length===1?'{n} bill':'{n} bills',{n:p.expenseIds.length})}</span>{(!p.expenseIds.length||p.amount<=0)&&<small>{tr('Check selection')}</small>}</button>)}</div></nav>}
   <div className="payment-active-review">
   {multi&&draft&&<details className="payment-batch-breakdown"><summary>{tr('Review all payments')}</summary><ul>{draft.batch.payments.map(p=><li key={p.id}><span>{name(p.from)} → {name(p.to)} · {tr(p.expenseIds.length===1?'{n} bill':'{n} bills',{n:p.expenseIds.length})}</span><b>{fmt(p.amount)}</b></li>)}</ul></details>}
   {draft&&draft.batch.payments.filter((_,i)=>i===activeIndex).map(p=>{const options=choices(p),available=options.filter(b=>p.expenseIds.includes(b.id)).reduce((n,b)=>n+b.amount,0);return <fieldset className="payment-review-group" key={p.id} disabled={working||uncertain||needsReview}><legend>{name(p.from)} → {name(p.to)}</legend>
    <div className="payment-review-layout"><div className="payment-review-amount">
<div className="payment-amount-comparison">
<div><span>{tr('Selected bills total')}</span><strong>{fmt(available)}</strong></div>
     <Field label={tr('Payment amount')+' · '+e.settlement} error={p.amount<=0?tr("Enter an amount above 0."):p.amount>available?tr('This is more than you owe {name} ({amount}).',{name:name(p.to),amount:fmt(available)}):undefined}><Amount value={p.amount} currency={e.settlement} onChange={amount=>update(p.id,{amount:amount||0})}/></Field>
</div>
     <Field label={tr("Date")}><input type="date" value={p.date} onChange={v=>update(p.id,{date:v.target.value})}/></Field>
     {p.amount>0&&p.amount<available&&<small>{tr('Your payment covers the selected bills in the order shown.')}</small>}
     <button type="button" className="text-button payment-remove" onClick={()=>setDraft(d=>d?{...d,batch:{...d.batch,payments:d.batch.payments.filter(x=>x.id!==p.id)}}:d)}>{tr('Remove from selection')}</button>
    </div><details className="payment-review-bills" open={desktop||undefined}><summary>{tr(p.expenseIds.length===1?'{n} selected bill':'{n} selected bills',{n:p.expenseIds.length})}<span>{fmt(available)}</span></summary>
    <PaymentSourcePicker options={options} selected={p.expenseIds} currency={e.settlement} direction={name(p.from)+' to '+name(p.to)} onChange={ids=>update(p.id,{expenseIds:ids,amount:options.filter(x=>ids.includes(x.id)).reduce((n,x)=>n+x.amount,0)})}/></details></div>
    {(!p.expenseIds.length||p.amount<=0||p.amount>available||!p.date)&&<p role="alert">{!options.length?tr("These two people have no unpaid bills left. Remove them from the selection."):!p.expenseIds.length?tr('Select at least one unpaid bill.'):!p.date?tr('Choose the payment date.'):p.amount<=0?tr('Enter an amount above 0.'):tr('This is more than you owe {name} ({amount}).',{name:name(p.to),amount:fmt(available)})}</p>}
   </fieldset>})}

   {receipt&&<div role="status"><h3>{tr(receipt.payments.length>1?'{n} payments':'{n} payment',{n:receipt.payments.length})} · {fmt(receipt.payments.reduce((n,p)=>n+p.amount,0))} {receipt.undone?tr('reversed'):tr('recorded')}</h3>{receipt.payments.map(p=><div className="split-row" key={p.id}><span>{name(p.from)} → {name(p.to)}</span><b>{fmt(p.amount)} · {receipt.undone?tr('Reversed'):tr('Saved')}</b></div>)}</div>}
   </div></div>
   <footer>{uncertain?<button className="primary" disabled={working} onClick={()=>submit()}>{working?tr('Checking…'):tr("Check payment")}</button>:draft?<><strong>{tr(draft.batch.payments.length===1?'{n} payment':'{n} payments',{n:draft.batch.payments.length})} · {fmt(draft.batch.payments.reduce((n,p)=>n+p.amount,0))}</strong><button className="primary" disabled={working||invalid||needsReview||badAmounts.length>0} onClick={()=>submit()}>{working?tr('Recording…'):multi?tr('Confirm payments'):tr('Confirm payment')}</button></>:receipt&&!receipt.undone&&<button className="secondary" disabled={working||needsReview} onClick={()=>submit('undoPaymentBatch')}>{working?tr('Reversing…'):tr('Undo these payments')}</button>}<button className="secondary" disabled={working||uncertain} onClick={close}>{receipt?tr('Done'):tr('Cancel')}</button></footer>
  </DialogContent></Dialog></AmountIssues.Provider>}
 </div>;
}
