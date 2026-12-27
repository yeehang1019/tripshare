'use client';
import {useState} from 'react';
import {ChevronLeft,ChevronRight,Plus} from 'lucide-react';
import {CURRENCIES,PLAN_PREFIX,SALARY,PersonalError,fromMinor,isPlanName,planAmount,previousMonth,salaryPlan,monthSummary,toMinor,type SummaryRow} from '@/lib/personal-ledger';
import type {MeData} from './api';
import {call} from './api';
import {Field,Money,Sheet,useErrorText} from './ui';
import {useT} from './i18n';
import type {MessageKey} from '@/lib/i18n';

type Line={month:string;currency:string;category:string;amount:number;salary:number};
type Props={shared?:SummaryRow[];me:MeData;session:string;theme:string;currency:string;onCurrency:(c:string)=>void;onSaved:(message:MessageKey)=>void};
const nextMonth=(month:string)=>{const [y,m]=month.split('-').map(Number);return new Date(Date.UTC(y,m,1)).toISOString().slice(0,7)};

/** Share out one month's salary: every amount lives in me_budgets for the signed-in owner only. */
export function SalaryPlan({shared=[],me,session,theme,currency,onCurrency,onSaved}:Props){
  const {t}=useT(),errorText=useErrorText();
  const [month,setMonth]=useState(me.today.slice(0,7)),[line,setLine]=useState<Line|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const rows=[...me.transactions,...shared];
  const plan=salaryPlan(me.budgets,rows,month,currency);
  const previous=salaryPlan(me.budgets,rows,previousMonth(month),currency);
  const fromShared=monthSummary(shared,month,currency).spent;
  const empty=!plan.salary&&!plan.assigned,canCopy=empty&&(previous.salary>0||previous.assigned>0);
  const label=(category:string)=>category===SALARY?t('plan.salary'):category.startsWith(PLAN_PREFIX)?category.slice(PLAN_PREFIX.length):t(('cat.'+category) as MessageKey);
  const open=(category:string,amount:number)=>setLine({month,currency,category,amount,salary:plan.salary});
  async function run(body:unknown){
    if(busy)return;setBusy(true);setError('');
    try{await call('/api/me',session,body);onSaved('done.saved')}catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  const row=(x:{category:string;amount:number;spent:number|null})=>{
    const over=x.spent!==null&&x.amount>0&&x.spent>x.amount;
    return <button key={x.category} type="button" className="nx-budget" onClick={()=>open(x.category,x.amount)}>
      <div><b>{label(x.category)}</b><span className={x.amount?'':'nx-muted'}>{x.amount?<Money amount={x.amount} currency={currency}/>:t('plan.unset')}</span></div>
      {x.spent!==null&&(x.amount>0||x.spent>0)&&<div><small className="nx-muted">{t('plan.spent')} <Money amount={x.spent} currency={currency}/></small>{x.amount>0&&<small className={over?'nx-bad':'nx-muted'}>{t(over?'plan.over':'plan.remaining')} <Money amount={Math.abs(x.amount-x.spent)} currency={currency}/></small>}</div>}
      {x.spent!==null&&x.amount>0&&<div className={'nx-bar'+(over?' over':'')} aria-hidden="true"><i style={{width:Math.min(100,Math.max(0,x.spent/x.amount*100))+'%'}}/></div>}
    </button>;
  };
  return <>
    <div className="nx-month"><button type="button" className="nx-btn" aria-label={t('plan.prev')} onClick={()=>setMonth(previousMonth(month))}><ChevronLeft size={20}/></button><b>{month}</b><button type="button" className="nx-btn" aria-label={t('plan.next')} onClick={()=>setMonth(nextMonth(month))}><ChevronRight size={20}/></button>
      <select aria-label={t('form.currency')} value={currency} onChange={e=>onCurrency(e.target.value)}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select></div>
    <button type="button" className="nx-card nx-plan-head" onClick={()=>open(SALARY,plan.salary)}>
      <small>{t('plan.salary')}</small><b>{plan.salary?<Money amount={plan.salary} currency={currency}/>:t('plan.enter')}</b>
      {plan.salary>0&&<span className={plan.left<0?'nx-bad':'nx-muted'}>{t(plan.left<0?'plan.tooMuch':'plan.left')} <Money amount={Math.abs(plan.left)} currency={currency}/></span>}
      {plan.salary>0&&<span className={'nx-actual '+(plan.balance<0?'nx-bad':'nx-good')}>{t(plan.balance<0?'plan.actualOver':'plan.actualLeft')} <Money amount={Math.abs(plan.balance)} currency={currency}/></span>}
      {plan.salary>0&&<small>{t('plan.actualHint')}</small>}
    </button>
    {!plan.salary&&plan.income>0&&<button type="button" className="nx-btn" disabled={busy} onClick={()=>void run({action:'budget',month,currency,category:SALARY,amount:fromMinor(plan.income,currency)})}>{t('plan.useIncome')} <Money amount={plan.income} currency={currency}/></button>}
    {canCopy&&<button type="button" className="nx-btn" disabled={busy} onClick={()=>void run({action:'plan_copy',month,currency})}>{t('plan.copy')}</button>}
    {error&&<p className="nx-note nx-bad" role="alert">{error}</p>}
    <div className="nx-sec">{t('plan.setAside')}</div>
    <div className="nx-card nx-list">{plan.setAside.map(row)}<button type="button" className="nx-budget nx-plan-add" onClick={()=>open(PLAN_PREFIX,0)}><div><b><Plus size={18}/>{t('plan.add')}</b></div></button></div>
    <div className="nx-sec">{t('plan.spending')}</div>
    {fromShared>0&&<p className="nx-note nx-incl">{t('spend.includes')} <Money amount={fromShared} currency={currency}/></p>}
    <div className="nx-card nx-list">{plan.spending.map(row)}</div>
    <Sheet open={!!line} onClose={()=>setLine(null)} theme={theme} title={line?line.category===PLAN_PREFIX?t('plan.add'):label(line.category):''}>{line&&<LineForm key={line.month+line.currency+line.category} line={line} session={session} taken={plan.setAside.map(x=>x.category)} onClose={()=>setLine(null)} onSaved={onSaved}/>}</Sheet>
  </>;
}

function LineForm({line,session,taken,onClose,onSaved}:{line:Line;session:string;taken:string[];onClose:()=>void;onSaved:(m:MessageKey)=>void}){
  const {t}=useT(),errorText=useErrorText(),adding=line.category===PLAN_PREFIX;
  const [name,setName]=useState(''),[amount,setAmount]=useState(line.amount?fromMinor(line.amount,line.currency):''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function send(text:string){
    if(busy)return;setError('');
    const category=adding?PLAN_PREFIX+name.trim():line.category;
    if(adding&&!isPlanName(name.trim()))return setError(t('plan.nameNeeded'));
    if(adding&&taken.includes(category))return setError(t('plan.nameTaken'));
    let value='';
    try{
      if(text.trim()){value=planAmount(text,line.salary,line.currency);toMinor(value,line.currency)}
      else if(adding)throw new PersonalError('amount_invalid');
    }catch(e){return setError(t(('err.'+(e instanceof PersonalError?e.code:'generic')) as MessageKey))}
    setBusy(true);
    try{await call('/api/me',session,{action:'budget',month:line.month,currency:line.currency,category,amount:value});onSaved('done.saved');onClose()}
    catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  return <form onSubmit={e=>{e.preventDefault();void send(amount)}} noValidate>
    <p className="nx-note">{line.month} · {line.currency}</p>
    {adding&&<Field label={t('plan.name')}>{id=><input id={id} autoFocus maxLength={30} value={name} onChange={e=>setName(e.target.value)} placeholder={t('plan.nameHint')}/>}</Field>}
    <Field label={t('form.amount')}>{id=><input id={id} autoFocus={!adding} inputMode="decimal" autoComplete="off" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/>}</Field>
    {line.category!==SALARY&&line.salary>0&&<div className="nx-chips">{[10,20,30,50].map(p=><button type="button" className="nx-chip" key={p} onClick={()=>setAmount(planAmount(p+'%',line.salary,line.currency))}>{p}%</button>)}</div>}
    {error&&<p className="nx-note nx-bad" role="alert">{error}</p>}
    <div className="nx-sheet-foot">{line.amount>0?<button type="button" className="nx-btn" disabled={busy} onClick={()=>void send('')}>{t('plan.remove')}</button>:<button type="button" className="nx-btn" onClick={onClose}>{t('common.cancel')}</button>}<button type="submit" className="nx-btn pri" disabled={busy}>{t('common.save')}</button></div>
  </form>;
}
