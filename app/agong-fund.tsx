'use client';

import {useMemo,useRef,useState} from 'react';
import {trNow as tr,trNow} from './space-lang';
import {agongBalance,currencies,money,today,unit,type AgongMovement,type Event} from '@/lib/ledger';
import {agongActivity,agongBatches} from '@/lib/agong-activity';
import {evaluateAmount,toMinorUnits} from '@/lib/amount-expression';
import {Field,Pick} from './trip-controls';
import {AlertDialog,AlertDialogContent,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel} from '@/components/ui/alert-dialog';

type Fund = NonNullable<Event['agong']>;

export default function AgongFund({event,canRecord,busy,onRecord,onChangeContribution,onChangeBatch,onMovement,onUndoMovement}:{
  event:Event;
  canRecord:boolean;
  busy:boolean;
  onRecord:(fund:Fund)=>Promise<boolean>;
  onChangeContribution:(id:string,amount:number|null)=>Promise<boolean>;
  onChangeBatch:(id:string,amount:number|null)=>Promise<boolean>;
  onMovement:(entry:AgongMovement)=>Promise<boolean>;
  onUndoMovement:(id:string)=>Promise<boolean>;
}){
  const summary=useMemo(()=>agongBalance(event),[event]);
  const [currency,setCurrency]=useState(event.agong?.currency||event.currency);
  const [mode,setMode]=useState('equal');
  const [equal,setEqual]=useState('');
  const [input,setInput]=useState<Record<string,string>>({});
  const [excluded,setExcluded]=useState<string[]>([]);
  const [edit,setEdit]=useState<{id:string;text:string}|null>(null);
  const [removeId,setRemoveId]=useState<string|null>(null);
  const [batchEdit,setBatchEdit]=useState<{id:string;text:string}|null>(null);
  const [removeBatch,setRemoveBatch]=useState<string|null>(null);
  const [undoId,setUndoId]=useState<string|null>(null);
  const [movement,setMovement]=useState<{person:string;kind:AgongMovement['kind'];text:string;date:string}|null>(null);
  const movementRetry=useRef<AgongMovement|null>(null);
  const [message,setMessage]=useState('');
  const retry=useRef<{key:string;fund:Fund}|null>(null);
  const fundCurrency=summary?.currency||currency;
  const people=event.people.filter(person=>person.active);
  const amounts=people.flatMap(person=>{
    const value=mode==='equal'?(excluded.includes(person.id)?'':equal):input[person.id]||'';
    if(!value.trim())return [];
    const amount=evaluateAmount(value);
    return [{person:person.id,amount:amount===null?NaN:toMinorUnits(amount,unit(fundCurrency))}];
  });
  const valid=amounts.length>0&&amounts.every(entry=>Number.isSafeInteger(entry.amount)&&entry.amount>0&&entry.amount<=1e11);
  const contributions=event.agong?.contributions||[];
  const batches=useMemo(()=>[...agongBatches(event)].filter(([,entries])=>entries.length>1).reverse(),[event]);
  const activity=useMemo(()=>agongActivity(event),[event]);
  const [activityLimit,setActivityLimit]=useState(20);
  const [batchLimit,setBatchLimit]=useState(10);
  const [contributionLimit,setContributionLimit]=useState(20);
  const undoEntry=event.agong?.movements?.find(entry=>entry.id===undoId&&!entry.voided);
  const batchToRemove=batches.find(([id])=>id===removeBatch)?.[1];
  const fmt=(amount:number)=>money(amount,fundCurrency);
  const parseMinor=(value:string)=>{
    const parsed=evaluateAmount(value);
    return parsed===null?0:toMinorUnits(parsed,unit(fundCurrency));
  };
  const batchAmount=parseMinor(batchEdit?.text||'');
  const currentMember=summary?.people.find(row=>row.person===movement?.person);
  const movementLimit=currentMember&&summary?movement?.kind==='refund'?Math.max(0,Math.min(currentMember.net,summary.balance)):-currentMember.net:0;
  const movementAmount=parseMinor(movement?.text||'');
  const validAmount=(amount:number)=>Number.isSafeInteger(amount)&&amount>0&&amount<=1e11;
  const rawEdit=edit?evaluateAmount(edit.text):null;
  const editAmount=rawEdit===null?0:toMinorUnits(rawEdit,unit(fundCurrency));
  const validEdit=Number.isSafeInteger(editAmount)&&editAmount>0&&editAmount<=1e11;
  const entryToRemove=contributions.find(entry=>entry.id===removeId);
  const memberName=(id:string)=>event.people.find(person=>person.id===id)?.name||id;
  function resetDraft(){
    retry.current=null;
    setCurrency(event.agong?.currency||event.currency);
    setMode('equal');
    setEqual('');
    setInput({});
    setExcluded([]);
  }
  async function changeContribution(id:string,amount:number|null){
    setMessage('');
    if(await onChangeContribution(id,amount)){
      setEdit(null);
      setRemoveId(null);
      setMessage(amount===null?'Contribution deleted.':'Contribution updated.');
    }else{
      setMessage('Could not change the contribution. Check the available fund balance and any space update.');
    }
  }
  async function applyBatch(id:string,amount:number|null){
    setMessage('');
    if(await onChangeBatch(id,amount)){
      setBatchEdit(null);
      setRemoveBatch(null);
      setMessage(amount===null?'Batch removed.':'Batch updated.');
    }else setMessage('Batch could not be changed. Check the fund balance and latest records.');
  }
  async function recordMovement(){
    if(!movement||!validAmount(movementAmount)||movementAmount>movementLimit||!movement.date||busy)return;
    const previous=movementRetry.current;
    const same=previous&&previous.person===movement.person&&previous.kind===movement.kind&&previous.amount===movementAmount&&previous.date===movement.date;
    const entry:AgongMovement=same?previous:{id:crypto.randomUUID(),person:movement.person,kind:movement.kind,amount:movementAmount,date:movement.date};
    movementRetry.current=entry;
    setMessage('');
    if(await onMovement(entry)){
      movementRetry.current=null;
      setMovement(null);
      setMessage(entry.kind==='refund'?'Refund recorded.':'Top-up recorded.');
    }else setMessage('Payment could not be recorded. Refresh and check the remaining amount.');
  }
  const netRows=summary?.people.filter(person=>person.contributed||person.share||person.refunded||person.toppedUp)||[];
  async function submit(){
    if(busy||!valid)return;
    const key=JSON.stringify([fundCurrency,amounts]);
    if(retry.current?.key!==key)retry.current={key,fund:{currency:fundCurrency,contributions:amounts.map(entry=>({...entry,id:crypto.randomUUID(),date:today()}))}};
    if(await onRecord(retry.current.fund)){
      resetDraft();
    }
  }

  if(!summary&&!canRecord)return null;
  return <details className="agong-fund">
    <summary><strong>{trNow('Agong（阿公钱）')}</strong><span>{summary?money(summary.balance,fundCurrency):trNow('Set up fund')}</span></summary>
    {summary&&<>
      <p className="muted">{trNow('Contributed')}{' '}{fmt(summary.contributed)}{' '}{trNow('· Spent')}{' '}{fmt(summary.spent)}{summary.refunded>0&&' · '+trNow('Refunded {v1}',{v1:fmt(summary.refunded)})}{summary.toppedUp>0&&' · '+trNow('Top-ups {v1}',{v1:fmt(summary.toppedUp)})}</p>
      <ul aria-label={tr('Agong settlement by member')}>
        {netRows.map(row=><li className="agong-history-row" key={row.person}>
          <span><strong>{memberName(row.person)}</strong><small>{trNow('Contributed')}{' '}{fmt(row.contributed)}{' '}{trNow('· Share')}{' '}{fmt(row.share)}</small>
            {(row.refunded>0||row.toppedUp>0)&&<small>{trNow('Refunded')}{' '}{fmt(row.refunded)}{' '}{trNow('· Topped up')}{' '}{fmt(row.toppedUp)}</small>}</span>
          <span>{row.net>0?trNow('Refund due'):row.net<0?trNow('Top-up due'):trNow('Settled')} <strong>{fmt(Math.abs(row.net))}</strong></span>
          {canRecord&&row.net!==0&&<button className="text-button" type="button" disabled={busy||row.net>0&&summary.balance===0} onClick={()=>{
            setMessage('');
            const max=row.net>0?Math.min(row.net,summary.balance):-row.net;
            setMovement({person:row.person,kind:row.net>0?'refund':'topUp',text:String(max/unit(fundCurrency)),date:today()});
          }}>{row.net>0?trNow('Record refund'):trNow('Record top-up')}</button>}
        </li>)}
      </ul>
      {movement&&<form className="agong-movement-form" aria-label={tr('Record Agong settlement')} onSubmit={event=>{event.preventDefault();void recordMovement()}}>
        <strong>{movement.kind==='refund'?trNow('Refund to'):trNow('Top-up from')} {memberName(movement.person)}</strong>
        <div className="checks">
          <Field label={trNow('Amount · {v1}',{v1:fundCurrency})}><input inputMode="decimal" value={movement.text} onChange={event=>setMovement({...movement,text:event.target.value})}/></Field>
          <Field label={trNow('Payment date')}><input type="date" value={movement.date} onChange={event=>setMovement({...movement,date:event.target.value})}/></Field>
        </div>
        <p className="muted">{trNow('Maximum')}{' '}{fmt(Math.max(0,movementLimit))}</p>
        <div className="checks"><button type="submit" className="primary" disabled={busy||!movement.date||!validAmount(movementAmount)||movementAmount>movementLimit}>{tr('Save record')}</button><button type="button" className="text-button" disabled={busy} onClick={()=>setMovement(null)}>{tr('Cancel')}</button></div>
      </form>}
      <details className="agong-contributions">
        <summary>{trNow('Fund activity ·')}{' '}{activity.length}</summary>
        <p className="muted">{tr('Same-day activity is ordered by entry type. Balances reflect the current records.')}</p>
        <ul aria-label={tr('Agong fund activity')}>
          {activity.slice(0,activityLimit).map(row=><li className="agong-history-row" key={row.id}>
            <span><strong>{row.kind}{row.title?' · '+row.title:row.person?' · '+memberName(row.person):''}</strong><small>{row.date}{row.voided?' '+trNow('· Reversed'):''}</small></span>
            <span><strong>{(row.change>0?'+':'')+fmt(row.change)}</strong><small>{trNow('Balance')}{' '}{fmt(row.balance)}</small></span>
            {canRecord&&!row.voided&&row.id.startsWith('movement:')&&<button type="button" className="text-button" disabled={busy} onClick={()=>{setMessage('');setUndoId(row.id.slice('movement:'.length))}}>{tr('Reverse record')}</button>}
          </li>)}
        </ul>
        {activity.length>activityLimit&&<button type="button" className="text-button" onClick={()=>setActivityLimit(limit=>limit+20)}>{tr('Show more activity')}</button>}
      </details>
    </>}
    {canRecord&&batches.length>0&&<details className="agong-contributions">
      <summary>{trNow('Contribution batches ·')}{' '}{batches.length}</summary>
      <ul aria-label={tr('Agong contribution batches')}>
        {batches.slice(0,batchLimit).map(([id,entries])=><li className="agong-history-row" key={id}>
          <span><strong>{entries[0].date} · {entries.length}{' '}{trNow('contributions')}</strong><small>{entries.map(entry=>memberName(entry.person)).join(', ')}</small><small>{trNow('Total')}{' '}{fmt(entries.reduce((total,entry)=>total+entry.amount,0))}</small></span>
          {batchEdit?.id===id?<form className="checks" onSubmit={event=>{event.preventDefault();if(!busy&&validAmount(batchAmount))void applyBatch(id,batchAmount)}}>
            <Field label={trNow('New amount per entry · {v1}',{v1:fundCurrency})}><input inputMode="decimal" value={batchEdit.text} onChange={event=>setBatchEdit({id,text:event.target.value})}/></Field>
            <button className="primary" type="submit" disabled={busy||!validAmount(batchAmount)}>{tr('Save batch')}</button>
            <button className="text-button" type="button" disabled={busy} onClick={()=>setBatchEdit(null)}>{tr('Cancel')}</button>
          </form>:<div className="checks">
            <button className="text-button" type="button" disabled={busy} onClick={()=>{setMessage('');setBatchEdit({id,text:entries.every(entry=>entry.amount===entries[0].amount)?String(entries[0].amount/unit(fundCurrency)):''})}}>{tr('Edit batch')}</button>
            <button className="text-button danger-text" type="button" disabled={busy} onClick={()=>{setMessage('');setRemoveBatch(id)}}>{tr('Remove batch')}</button>
          </div>}
        </li>)}
      </ul>
      {batches.length>batchLimit&&<button type="button" className="text-button" onClick={()=>setBatchLimit(limit=>limit+10)}>{tr('Show more batches')}</button>}
    </details>}
    {canRecord&&contributions.length>0&&<details className="agong-contributions">
      <summary>{trNow('Contribution history ·')}{' '}{contributions.length}</summary>
      <ul aria-label={tr('Saved Agong contributions')}>
        {contributions.slice().reverse().slice(0,contributionLimit).map(entry=><li className="agong-history-row" key={entry.id}>
          <span><strong>{memberName(entry.person)}</strong><small>{entry.date} · {money(entry.amount,fundCurrency)}</small></span>
          {edit?.id===entry.id?<form className="checks" onSubmit={event=>{event.preventDefault();if(validEdit&&!busy)void changeContribution(entry.id,editAmount)}}>
            <Field label={trNow('Amount · {v1}',{v1:fundCurrency})}><input inputMode="decimal" value={edit.text} onChange={event=>setEdit({id:entry.id,text:event.target.value})}/></Field>
            <button className="primary" type="submit" disabled={!validEdit||busy}>{tr('Save')}</button>
            <button className="text-button" type="button" disabled={busy} onClick={()=>setEdit(null)}>{tr('Cancel')}</button>
          </form>:<div className="checks">
            <button className="text-button" type="button" disabled={busy} onClick={()=>{setMessage('');setEdit({id:entry.id,text:String(entry.amount/unit(fundCurrency))})}}>{tr('Edit')}</button>
            <button className="text-button danger-text" type="button" disabled={busy} onClick={()=>{setMessage('');setRemoveId(entry.id)}}>{tr('Delete')}</button>
          </div>}
        </li>)}
      </ul>
      {contributions.length>contributionLimit&&<button type="button" className="text-button" onClick={()=>setContributionLimit(limit=>limit+20)}>{tr('Show more contributions')}</button>}
    </details>}
    {message&&<p role="status">{message}</p>}
    <AlertDialog open={!!entryToRemove} onOpenChange={open=>{if(!open&&!busy)setRemoveId(null)}}>
      <AlertDialogContent>
        <AlertDialogTitle>{tr('Delete Agong contribution?')}</AlertDialogTitle>
        <AlertDialogDescription>{entryToRemove&&trNow('{v1} · {v2}. This will update the fund balance.',{v1:memberName(entryToRemove.person),v2:money(entryToRemove.amount,fundCurrency)})}</AlertDialogDescription>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>{tr('Cancel')}</AlertDialogCancel><button type="button" className="secondary danger-text" disabled={busy} onClick={()=>{if(entryToRemove)void changeContribution(entryToRemove.id,null)}}>{tr('Delete contribution')}</button></AlertDialogFooter>
        {message&&<p role="status">{message}</p>}
      </AlertDialogContent>
    </AlertDialog>
    <AlertDialog open={!!batchToRemove||!!undoEntry} onOpenChange={open=>{if(!open&&!busy){setRemoveBatch(null);setUndoId(null)}}}>
      <AlertDialogContent>
        <AlertDialogTitle>{batchToRemove?trNow('Remove contribution batch?'):trNow('Reverse this payment record?')}</AlertDialogTitle>
        <AlertDialogDescription>{batchToRemove
          ?trNow('This removes {v1} contributions and updates the fund balance.',{v1:batchToRemove.length})
          :undoEntry&&trNow('{v1} · {v2}. The record will remain visible as reversed.',{v1:memberName(undoEntry.person),v2:fmt(undoEntry.amount)})}</AlertDialogDescription>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>{tr('Cancel')}</AlertDialogCancel>
          <button type="button" className="secondary danger-text" disabled={busy} onClick={async()=>{
            if(batchToRemove&&removeBatch){await applyBatch(removeBatch,null);return}
            if(!undoEntry)return;
            setMessage('');
            if(await onUndoMovement(undoEntry.id)){setUndoId(null);setMessage('Payment record reversed.')}
            else setMessage('Could not reverse this record. Check the fund balance and try again.');
          }}>{batchToRemove?trNow('Remove batch'):trNow('Reverse record')}</button>
        </AlertDialogFooter>
        {message&&<p role="status">{message}</p>}
      </AlertDialogContent>
    </AlertDialog>
    {canRecord&&<details className="agong-contributions"><summary>{tr('Add contributions')}</summary>
      <form onSubmit={event=>{event.preventDefault();void submit()}}>
        <fieldset disabled={busy}>
          {!summary&&<Field label={trNow('Fund currency')}><Pick label={trNow('Fund currency')} value={currency} options={currencies} onChange={setCurrency}/></Field>}
          <Field label={trNow('Contribution amounts')}><select value={mode} onChange={event=>setMode(event.target.value)}><option value="equal">{tr('Same amount per person')}</option><option value="custom">{tr('Different amounts')}</option></select></Field>
          {mode==='equal'&&<Field label={trNow('Each person · {v1}',{v1:fundCurrency})}><input inputMode="decimal" value={equal} onChange={event=>setEqual(event.target.value)}/></Field>}
          <div className="agong-contribution-rows">
            {people.map(person=>mode==='equal'
              ?<label key={person.id}><input type="checkbox" checked={!excluded.includes(person.id)} onChange={event=>setExcluded(rows=>event.target.checked?rows.filter(id=>id!==person.id):[...rows,person.id])}/>{person.name}</label>
              :<Field key={person.id} label={person.name}><input inputMode="decimal" value={input[person.id]||''} onChange={event=>setInput({...input,[person.id]:event.target.value})}/></Field>)}
          </div>
          <div className="checks"><button className="primary" type="submit" disabled={!valid||busy}>{tr('Record contributions')}</button>
          <button className="text-button" type="button" onClick={resetDraft}>{tr('Clear entry')}</button></div>
        </fieldset>
      </form>
    </details>}
  </details>;
}
