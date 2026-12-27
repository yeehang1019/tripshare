'use client';
import {useMemo,useState} from 'react';
import {CURRENCIES,EXPENSE_CATEGORIES,INCOME_CATEGORIES,FREQUENCIES,PersonalError,fromMinor,toMinor,transactionVersion,validDate,type OccurrenceRow,type RuleRow,type TransactionRow} from '@/lib/personal-ledger';
import {call,newId} from './api';
import {Field,Sheet,useErrorText} from './ui';
import {useT} from './i18n';
import type {MessageKey} from '@/lib/i18n';

type Common={open:boolean;onClose:()=>void;theme:string;session:string;today:string;onSaved:(message:MessageKey)=>void};
const codeOf=(e:unknown)=>e instanceof PersonalError?e.code:'generic';

function useSubmit(session:string,onSaved:(m:MessageKey)=>void,onClose:()=>void,done:MessageKey){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),errorText=useErrorText(),{t}=useT();
  return {busy,error,setError,async run(body:unknown){
    if(busy)return;setBusy(true);setError('');
    try{await call('/api/me',session,body);onSaved(done);onClose()}
    catch(e){setError(errorText(e))}finally{setBusy(false)}
  },localError(e:unknown){const key=('err.'+codeOf(e)) as MessageKey;const text=t(key);setError(text===key?t('err.generic'):text)}};
}

function Cats({kind,value,onChange}:{kind:string;value:string;onChange:(v:string)=>void}){
  const {t}=useT(),list=kind==='income'?INCOME_CATEGORIES:EXPENSE_CATEGORIES;
  return <div className="nx-cats" role="group" aria-label={t('form.category')}>{list.map(c=><button type="button" className="nx-chip" key={c} aria-pressed={value===c} onClick={()=>onChange(c)}>{t(('cat.'+c) as MessageKey)}</button>)}</div>;
}

/** Add or edit one personal transaction. The id is created once per open so a retry can never double-post. */
export function EntrySheet({open,onClose,theme,session,today,onSaved,initial,defaultCurrency='MYR'}:Common&{initial?:TransactionRow;defaultCurrency?:string}){
  const {t}=useT();
  return <Sheet open={open} onClose={onClose} theme={theme} title={t(initial?'entry.edit':'entry.add')}>{open&&<EntryForm key={initial?.id||'new'} {...{onClose,session,today,onSaved,initial,defaultCurrency}}/>}</Sheet>;
}
function EntryForm({onClose,session,today,onSaved,initial,defaultCurrency}:Omit<Common,'open'|'theme'>&{initial?:TransactionRow;defaultCurrency:string}){
  const {t}=useT(),id=useMemo(()=>initial?.id||newId(),[initial]);
  const [kind,setKind]=useState(initial?.kind||'expense'),[amount,setAmount]=useState(initial?fromMinor(initial.amount,initial.currency):''),[currency,setCurrency]=useState(initial?.currency||defaultCurrency);
  const [title,setTitle]=useState(initial?.title||''),[category,setCategory]=useState(initial?.category||'餐饮'),[date,setDate]=useState(initial?.date||today),[note,setNote]=useState(initial?.note||'');
  const [amountError,setAmountError]=useState(''),[dateError,setDateError]=useState('');
  const fallbackTitle=t(('cat.'+category) as MessageKey);
  const s=useSubmit(session,onSaved,onClose,'done.saved');
  const pickKind=(k:string)=>{setKind(k);if(k==='income'&&!INCOME_CATEGORIES.includes(category as never))setCategory('工资');if(k!=='income'&&!EXPENSE_CATEGORIES.includes(category as never))setCategory('其他')};
  function submit(){
    let ok=true;setAmountError('');setDateError('');
    try{toMinor(amount,currency)}catch(e){setAmountError(t(('err.'+codeOf(e)) as MessageKey));ok=false}
    if(!validDate(date)||(!initial&&date>today)){setDateError(t('err.date_future'));ok=false}
    if(!ok)return;
    void s.run({action:initial?'edit':'add',id,title:title.trim()||fallbackTitle,amount,currency,kind,category,date,note,...(initial?{edit_version:transactionVersion(initial)}:{})});
  }
  return <form onSubmit={e=>{e.preventDefault();submit()}} noValidate>
    <div className="nx-seg" role="group" aria-label={t('form.type')}>{['expense','income','refund'].map(k=><button type="button" key={k} aria-pressed={kind===k} onClick={()=>pickKind(k)}>{t(('kind.'+k) as MessageKey)}</button>)}</div>
    <div className="nx-two">
      <Field label={t('form.amount')} error={amountError}>{(id,d)=><input id={id} aria-describedby={d} aria-invalid={!!amountError} inputMode="decimal" autoComplete="off" autoFocus value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/>}</Field>
      <Field label={t('form.currency')}>{id=><select id={id} value={currency} onChange={e=>setCurrency(e.target.value)}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select>}</Field>
    </div>
    <Field label={t('form.title')}>{id=><input id={id} value={title} maxLength={100} placeholder={fallbackTitle} onChange={e=>setTitle(e.target.value)}/>}</Field>
    <Cats kind={kind} value={category} onChange={setCategory}/>
    <Field label={t('form.date')} error={dateError}>{(id,d)=><input id={id} aria-describedby={d} type="date" max={initial?undefined:today} value={date} onChange={e=>setDate(e.target.value)}/>}</Field>
    <Field label={t('form.note')}>{id=><textarea id={id} value={note} maxLength={500} onChange={e=>setNote(e.target.value)}/>}</Field>
    {s.error&&<p className="nx-note nx-bad" role="alert">{s.error}</p>}
    <div className="nx-sheet-foot"><button type="button" className="nx-btn" onClick={onClose}>{t('common.cancel')}</button><button type="submit" className="nx-btn pri" disabled={s.busy}>{t('common.save')}</button></div>
  </form>;
}

/** Recurring item: rent, subscriptions, salary. */
export function RuleSheet({open,onClose,theme,session,today,onSaved,initial}:Common&{initial?:RuleRow}){
  const {t}=useT();
  return <Sheet open={open} onClose={onClose} theme={theme} title={t(initial?'rule.edit':'rule.add')}>{open&&<RuleForm key={initial?.id||'new'} {...{onClose,session,today,onSaved,initial}}/>}</Sheet>;
}
function RuleForm({onClose,session,today,onSaved,initial}:Omit<Common,'open'|'theme'>&{initial?:RuleRow}){
  const {t}=useT(),id=useMemo(()=>initial?.id||newId(),[initial]);
  const [kind,setKind]=useState(initial?.kind||'expense'),[mode,setMode]=useState(initial?.mode||'fixed'),[frequency,setFrequency]=useState(initial?.frequency||'monthly');
  const [amount,setAmount]=useState(initial&&initial.mode==='fixed'?fromMinor(initial.amount,initial.currency):''),[currency,setCurrency]=useState(initial?.currency||'MYR');
  const [title,setTitle]=useState(initial?.title||''),[category,setCategory]=useState(initial?.category||'账单'),[date,setDate]=useState(initial?.start||today);
  const [days,setDays]=useState((initial?.month_days||'1,15').split(',')),[amountError,setAmountError]=useState(''),[titleError,setTitleError]=useState('');
  const s=useSubmit(session,onSaved,onClose,'done.saved');
  const pickKind=(k:string)=>{setKind(k);setCategory(k==='income'?'工资':'账单')};
  function submit(){
    let ok=true;setAmountError('');setTitleError('');
    if(mode==='fixed')try{toMinor(amount,currency)}catch(e){setAmountError(t(('err.'+codeOf(e)) as MessageKey));ok=false}
    if(!title.trim()){setTitleError(t('err.title_invalid'));ok=false}
    if(!validDate(date))ok=false;
    if(!ok)return;
    void s.run({action:initial?'rule_edit':'rule',id,title,amount:mode==='fixed'?amount:'',currency,kind,category,date,frequency,mode,month_days:frequency==='semimonthly'?days.join(','):'',...(initial?{revision:initial.revision}:{})});
  }
  return <form onSubmit={e=>{e.preventDefault();submit()}} noValidate>
    <div className="nx-seg" role="group" aria-label={t('form.type')}>{['expense','income'].map(k=><button type="button" key={k} aria-pressed={kind===k} onClick={()=>pickKind(k)}>{t(('kind.'+k) as MessageKey)}</button>)}</div>
    <Field label={t('form.title')} error={titleError}>{(id,d)=><input id={id} aria-describedby={d} aria-invalid={!!titleError} autoFocus value={title} maxLength={100} onChange={e=>setTitle(e.target.value)}/>}</Field>
    <div className="nx-seg" role="group" aria-label={t('rule.amountMode')}>{['fixed','variable'].map(m=><button type="button" key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{t(('rule.'+m) as MessageKey)}</button>)}</div>
    <div className="nx-two">
      {mode==='fixed'?<Field label={t('form.amount')} error={amountError}>{(id,d)=><input id={id} aria-describedby={d} aria-invalid={!!amountError} inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/>}</Field>:<p className="nx-note">{t('rule.variableHelp')}</p>}
      <Field label={t('form.currency')}>{id=><select id={id} value={currency} onChange={e=>setCurrency(e.target.value)}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select>}</Field>
    </div>
    <Cats kind={kind} value={category} onChange={setCategory}/>
    <div className="nx-two">
      <Field label={t('rule.frequency')}>{id=><select id={id} value={frequency} onChange={e=>setFrequency(e.target.value)}>{FREQUENCIES.map(f=><option key={f} value={f}>{t(('freq.'+f) as MessageKey)}</option>)}</select>}</Field>
      <Field label={t('rule.start')}>{id=><input id={id} type="date" value={date} onChange={e=>setDate(e.target.value)}/>}</Field>
    </div>
    {frequency==='semimonthly'&&<div className="nx-two">{[0,1].map(i=><Field key={i} label={t('rule.day',{n:i+1})}>{id=><input id={id} type="number" min={1} max={31} value={days[i]} onChange={e=>setDays(d=>d.map((v,j)=>j===i?e.target.value:v))}/>}</Field>)}</div>}
    {s.error&&<p className="nx-note nx-bad" role="alert">{s.error}</p>}
    <div className="nx-sheet-foot"><button type="button" className="nx-btn" onClick={onClose}>{t('common.cancel')}</button><button type="submit" className="nx-btn pri" disabled={s.busy}>{t('common.save')}</button></div>
  </form>;
}

/** Confirm that a due recurring item really happened (date + amount actually paid or received). */
export function SettleSheet({open,onClose,theme,session,today,onSaved,occurrence,last=0}:Common&{occurrence:OccurrenceRow|null;last?:number}){
  const {t}=useT();
  return <Sheet open={open&&!!occurrence} onClose={onClose} theme={theme} title={t(occurrence?.kind==='income'?'due.receive':'due.pay')}>{open&&occurrence&&<SettleForm key={occurrence.id} {...{onClose,session,today,onSaved,occurrence,last}}/>}</Sheet>;
}
function SettleForm({onClose,session,today,onSaved,occurrence,last}:Omit<Common,'open'|'theme'>&{occurrence:OccurrenceRow;last:number}){
  const prefill=occurrence.amount||last;
  const {t}=useT(),[date,setDate]=useState(occurrence.due<=today?occurrence.due:today),[amount,setAmount]=useState(prefill?fromMinor(prefill,occurrence.currency):'');
  const [amountError,setAmountError]=useState(''),s=useSubmit(session,onSaved,onClose,'done.confirmed');
  function submit(){setAmountError('');try{toMinor(amount,occurrence.currency)}catch(e){setAmountError(t(('err.'+codeOf(e)) as MessageKey));return}void s.run({action:'settle',id:occurrence.id,date,amount})}
  return <form onSubmit={e=>{e.preventDefault();submit()}} noValidate>
    <p className="nx-note"><b>{occurrence.title}</b> · {occurrence.due}</p>
    <Field label={t('form.amount')+' ('+occurrence.currency+')'} error={amountError}>{(id,d)=><input id={id} aria-describedby={d} aria-invalid={!!amountError} inputMode="decimal" autoFocus value={amount} onChange={e=>setAmount(e.target.value)}/>}</Field>
    {!occurrence.amount&&last>0&&<p className="nx-note">{t('due.lastAmount')}</p>}
    <Field label={t(occurrence.kind==='income'?'due.receivedOn':'due.paidOn')}>{id=><input id={id} type="date" max={today} value={date} onChange={e=>setDate(e.target.value)}/>}</Field>
    {s.error&&<p className="nx-note nx-bad" role="alert">{s.error}</p>}
    <div className="nx-sheet-foot"><button type="button" className="nx-btn" onClick={onClose}>{t('common.cancel')}</button><button type="submit" className="nx-btn pri" disabled={s.busy}>{t('common.confirm')}</button></div>
  </form>;
}

/** Monthly budget for one category (or everything). Empty amount removes it. */
export function BudgetSheet({open,onClose,theme,session,onSaved,month,currency,category,current}:Omit<Common,'today'>&{month:string;currency:string;category:string;current:number}){
  const {t}=useT();
  return <Sheet open={open} onClose={onClose} theme={theme} title={t('budget.title')}>{open&&<BudgetForm key={month+currency+category} {...{onClose,session,onSaved,month,currency,category,current}}/>}</Sheet>;
}
function BudgetForm({onClose,session,onSaved,month,currency,category,current}:Omit<Common,'open'|'theme'|'today'>&{month:string;currency:string;category:string;current:number}){
  const {t}=useT(),[amount,setAmount]=useState(current?fromMinor(current,currency):''),[error,setError]=useState(''),s=useSubmit(session,onSaved,onClose,'done.saved');
  function submit(){setError('');if(amount.trim()!==''){try{toMinor(amount,currency)}catch(e){setError(t(('err.'+codeOf(e)) as MessageKey));return}}void s.run({action:'budget',month,currency,category,amount:amount.trim()})}
  return <form onSubmit={e=>{e.preventDefault();submit()}} noValidate>
    <p className="nx-note">{month} · {category==='all'?t('budget.all'):t(('cat.'+category) as MessageKey)} · {currency}</p>
    <Field label={t('budget.amount')} error={error}>{(id,d)=><input id={id} aria-describedby={d} aria-invalid={!!error} inputMode="decimal" autoFocus value={amount} onChange={e=>setAmount(e.target.value)} placeholder={t('budget.clearHint')}/>}</Field>
    {s.error&&<p className="nx-note nx-bad" role="alert">{s.error}</p>}
    <div className="nx-sheet-foot"><button type="button" className="nx-btn" onClick={onClose}>{t('common.cancel')}</button><button type="submit" className="nx-btn pri" disabled={s.busy}>{t('common.save')}</button></div>
  </form>;
}
