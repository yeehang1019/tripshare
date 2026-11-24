'use client';

import {useRef,useState} from 'react';
import {agongBalance,currencies,money,today,unit,type Event} from '@/lib/ledger';
import {evaluateAmount,toMinorUnits} from '@/lib/amount-expression';
import {Field,Pick} from './trip-controls';
import {AlertDialog,AlertDialogContent,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel} from '@/components/ui/alert-dialog';

type Fund = NonNullable<Event['agong']>;

export default function AgongFund({event,canRecord,busy,onRecord,onChangeContribution}:{
  event:Event;
  canRecord:boolean;
  busy:boolean;
  onRecord:(fund:Fund)=>Promise<boolean>;
  onChangeContribution:(id:string,amount:number|null)=>Promise<boolean>;
}){
  const summary=agongBalance(event);
  const [currency,setCurrency]=useState(event.agong?.currency||event.currency);
  const [mode,setMode]=useState('equal');
  const [equal,setEqual]=useState('');
  const [input,setInput]=useState<Record<string,string>>({});
  const [excluded,setExcluded]=useState<string[]>([]);
  const [edit,setEdit]=useState<{id:string;text:string}|null>(null);
  const [removeId,setRemoveId]=useState<string|null>(null);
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
  const netRows=summary?.people.filter(person=>person.contributed||person.share)||[];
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
    <summary><strong>Agong（阿公钱）</strong><span>{summary?money(summary.balance,fundCurrency):'Set up fund'}</span></summary>
    {summary&&<>
      <p className="muted">Contributed {money(summary.contributed,fundCurrency)} · Spent {money(summary.spent,fundCurrency)}</p>
      <ul aria-label="Agong settlement by member">
        {netRows.map(row=>{
          const balance=row.contributed-row.share;
          const name=event.people.find(person=>person.id===row.person)?.name;
          return <li key={row.person}>
            <span><strong>{name}</strong><small>Contributed {money(row.contributed,fundCurrency)} · Share {money(row.share,fundCurrency)}</small></span>
            <span>{balance>0?'Refund':balance<0?'Top up':'Even'} <strong>{money(Math.abs(balance),fundCurrency)}</strong></span>
          </li>;
        })}
      </ul>
    </>}
    {canRecord&&contributions.length>0&&<details className="agong-contributions">
      <summary>Contribution history · {contributions.length}</summary>
      <ul aria-label="Saved Agong contributions">
        {contributions.slice().reverse().map(entry=><li className="agong-history-row" key={entry.id}>
          <span><strong>{memberName(entry.person)}</strong><small>{entry.date} · {money(entry.amount,fundCurrency)}</small></span>
          {edit?.id===entry.id?<form className="checks" onSubmit={event=>{event.preventDefault();if(validEdit&&!busy)void changeContribution(entry.id,editAmount)}}>
            <Field label={`Amount · ${fundCurrency}`}><input inputMode="decimal" value={edit.text} onChange={event=>setEdit({id:entry.id,text:event.target.value})}/></Field>
            <button className="primary" type="submit" disabled={!validEdit||busy}>Save</button>
            <button className="text-button" type="button" disabled={busy} onClick={()=>setEdit(null)}>Cancel</button>
          </form>:<div className="checks">
            <button className="text-button" type="button" disabled={busy} onClick={()=>{setMessage('');setEdit({id:entry.id,text:String(entry.amount/unit(fundCurrency))})}}>Edit</button>
            <button className="text-button danger-text" type="button" disabled={busy} onClick={()=>{setMessage('');setRemoveId(entry.id)}}>Delete</button>
          </div>}
        </li>)}
      </ul>
    </details>}
    {message&&<p role="status">{message}</p>}
    <AlertDialog open={!!entryToRemove} onOpenChange={open=>{if(!open&&!busy)setRemoveId(null)}}>
      <AlertDialogContent>
        <AlertDialogTitle>Delete Agong contribution?</AlertDialogTitle>
        <AlertDialogDescription>{entryToRemove&&`${memberName(entryToRemove.person)} · ${money(entryToRemove.amount,fundCurrency)}. This will update the fund balance.`}</AlertDialogDescription>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><button type="button" className="secondary danger-text" disabled={busy} onClick={()=>{if(entryToRemove)void changeContribution(entryToRemove.id,null)}}>Delete contribution</button></AlertDialogFooter>
        {message&&<p role="status">{message}</p>}
      </AlertDialogContent>
    </AlertDialog>
    {canRecord&&<details className="agong-contributions"><summary>Add contributions</summary>
      <form onSubmit={event=>{event.preventDefault();void submit()}}>
        <fieldset disabled={busy}>
          {!summary&&<Field label="Fund currency"><Pick label="Fund currency" value={currency} options={currencies} onChange={setCurrency}/></Field>}
          <Field label="Contribution amounts"><select value={mode} onChange={event=>setMode(event.target.value)}><option value="equal">Same amount per person</option><option value="custom">Different amounts</option></select></Field>
          {mode==='equal'&&<Field label={`Each person · ${fundCurrency}`}><input inputMode="decimal" value={equal} onChange={event=>setEqual(event.target.value)}/></Field>}
          <div className="agong-contribution-rows">
            {people.map(person=>mode==='equal'
              ?<label key={person.id}><input type="checkbox" checked={!excluded.includes(person.id)} onChange={event=>setExcluded(rows=>event.target.checked?rows.filter(id=>id!==person.id):[...rows,person.id])}/>{person.name}</label>
              :<Field key={person.id} label={person.name}><input inputMode="decimal" value={input[person.id]||''} onChange={event=>setInput({...input,[person.id]:event.target.value})}/></Field>)}
          </div>
          <div className="checks"><button className="primary" type="submit" disabled={!valid||busy}>Record contributions</button>
          <button className="text-button" type="button" onClick={resetDraft}>Clear entry</button></div>
        </fieldset>
      </form>
    </details>}
  </details>;
}
