'use client';
import {useMemo,useState,type ReactNode} from 'react';
import {featuredTrip,balanceTotals,unconfirmedSpaces,type BalanceRecord,type SpaceBalance} from '@/lib/space-balances';
import {EXPENSE_CATEGORIES,budgetStatus,nextDue,today as localToday,monthSummary,primaryCurrency,spentSameDays,type OccurrenceRow,type RuleRow,type TransactionRow} from '@/lib/personal-ledger';
import {SalaryPlan} from './plan';
import {sharedRows,type SharedEntry} from '@/lib/shared-spend';
import type {MessageKey} from '@/lib/i18n';
import type {MeData} from './api';
import {Money,MoneyLines} from './ui';
import {dayText} from '@/lib/day-format';
import {usableRate} from '@/lib/amount-expression';
import {decimals} from '@/lib/personal-ledger';
import {useT} from './i18n';

export type SpaceRow={id:string;data:{name:string;kind:string;people:{id:string}[]}};
type SpacesState={canCreate?:boolean;records:(BalanceRecord&SpaceRow)[];balances:SpaceBalance[]};
const spaceHref=(id:string,tab='home')=>`/?group=${encodeURIComponent(id)}&tab=${tab}`;

function Stat({label,onOpen,children}:{label:string;onOpen?:()=>void;children:ReactNode}){
  const body=<><small>{label}{onOpen?' ›':''}</small>{children}</>;
  return onOpen?<button type="button" className="nx-card nx-stat nx-stat-link" onClick={onOpen}>{body}</button>:<div className="nx-card nx-stat">{body}</div>;
}
type ConfirmMe=(space:string,person:string)=>Promise<void>;
// An unconfirmed space contributes nothing to the totals, so let the owner fix that right here.
function WhoAmI({record,onConfirm}:{record:BalanceRecord;onConfirm:ConfirmMe}){
  const {t}=useT(),[person,setPerson]=useState(''),[busy,setBusy]=useState(false);
  return <div className="nx-who"><a href={spaceHref(record.id,'settle')}>{record.data.name} ›</a>
    <select aria-label={t('home.whoAmI',{name:record.data.name})} value={person} onChange={e=>setPerson(e.target.value)}><option value="">{t('home.pickMe')}</option>{record.data.people.filter(p=>p.active!==false).map(p=><option key={p.id} value={p.id} data-no-translate>{p.name}</option>)}</select>
    <button type="button" className="nx-btn" disabled={!person||busy} onClick={async()=>{setBusy(true);await onConfirm(record.id,person);setBusy(false)}}>{t('common.confirm')}</button></div>;
}
function Balances({balances,records,onOpen,onConfirm}:{balances:SpaceBalance[];records:BalanceRecord[];onOpen?:()=>void;onConfirm?:ConfirmMe}){
  const {t}=useT(),totals=balanceTotals(balances),missing=unconfirmedSpaces(records,balances);
  return <>
    <div className="nx-pair">
      <Stat label={t('home.youOwe')} onOpen={onOpen}><MoneyLines tone="bad" items={totals.map(x=>({currency:x.currency,amount:x.pay}))}/></Stat>
      <Stat label={t('home.owedToYou')} onOpen={onOpen}><MoneyLines tone="good" items={totals.map(x=>({currency:x.currency,amount:x.receive}))}/></Stat>
    </div>
    {missing.length>0&&<details className="nx-note nx-unconfirmed"><summary>{t('home.unconfirmed',{n:missing.length})}</summary><div className="nx-chips nx-missing">{missing.map(r=>onConfirm&&(r as BalanceRecord&{owner?:boolean}).owner?<WhoAmI key={r.id} record={r} onConfirm={onConfirm}/>:<a key={r.id} className="nx-chip" href={spaceHref(r.id,'settle')}>{r.data.name} ›</a>)}</div></details>}
  </>;
}

function DueRows({due,onOpen,onSkip,limit}:{due:OccurrenceRow[];onOpen:(o:OccurrenceRow)=>void;onSkip?:(o:OccurrenceRow)=>void;limit?:number}){
  const {t,lang}=useT();
  return <div className="nx-card nx-list">{due.slice(0,limit).map(o=><div key={o.id} className="nx-due">
    <button className="nx-due-main" onClick={()=>onOpen(o)}><span className="nx-ic">{o.kind==='income'?'+':'−'}</span><span className="nx-t"><b>{o.title}</b><small>{dayText(o.due,lang==='zh')} · {t(o.kind==='income'?'due.receive':'due.pay')}</small></span></button>
    {o.amount>0?<Money amount={o.amount} currency={o.currency} className={'nx-due-amt'+(o.kind==='income'?' nx-good':'')}/>:<span className="nx-due-amt nx-muted">{t('due.enterAmount')}</span>}
    {onSkip&&<button className="nx-btn nx-due-skip" onClick={()=>onSkip(o)} aria-label={t('due.skip',{title:o.title})}>{t('due.skipShort')}</button>}</div>)}</div>;
}

type Rates=Record<string,number>;
/** Latest rates the user saved in their MYR spaces, for an "about RM" hint only. */
export function savedRates(records:BalanceRecord[]):Rates{
  const rates:Rates={};
  for(const r of records){if(r.data.settlement!=='MYR')continue;for(const [c,v] of Object.entries(r.data.rates||{})){const rate=usableRate(v);if(c!=='MYR'&&rate&&!rates[c])rates[c]=rate}}
  return rates;
}
/** Fixed amounts that are already due can be confirmed together; variable ones still need a figure. */
export const readyToConfirm=(due:OccurrenceRow[],today:string)=>due.filter(o=>o.amount>0&&o.due<=today);
function ConfirmAll({due,today,onConfirmAll}:{due:OccurrenceRow[];today:string;onConfirmAll?:(rows:OccurrenceRow[])=>void}){
  const {t}=useT(),ready=readyToConfirm(due,today);
  return onConfirmAll&&ready.length>1?<button type="button" className="nx-btn" onClick={()=>onConfirmAll(ready)}>{t('due.confirmAll',{n:ready.length})}</button>:null;
}
/** Records split by month; each heading totals every matching row of that month, not only the rows shown. */
function MonthRecords({rows,shown,onOpen,rates}:{rows:TransactionRow[];shown:number;onOpen:(r:TransactionRow)=>void;rates?:Rates}){
  const {t,lang}=useT(),page=rows.slice(0,shown);
  const months=[...new Set(page.map(r=>r.date.slice(0,7)))];
  const label=(m:string)=>new Intl.DateTimeFormat(lang==='zh'?'zh-CN':'en-GB',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));
  return <>{months.map(m=>{
    const all=rows.filter(r=>r.date.startsWith(m));
    const totals=[...new Set(all.map(r=>r.currency))].map(currency=>({currency,spent:monthSummary(all,m,currency).spent})).filter(x=>x.spent!==0);
    return <section key={m} className="nx-month-group"><h3 className="nx-sec"><span>{label(m)}</span>{totals.length>0&&<span className="nx-muted">{t('records.spent')} {totals.map(x=><Money key={x.currency} amount={x.spent} currency={x.currency}/>)}</span>}</h3>
      <TxRows rows={page.filter(r=>r.date.startsWith(m))} onOpen={onOpen} rates={rates}/></section>;
  })}</>;
}
function TxRows({rows,onOpen,rates={}}:{rows:TransactionRow[];onOpen?:(r:TransactionRow)=>void;rates?:Rates}){
  const {t,lang}=useT();
  const approx=(r:TransactionRow)=>r.currency!=='MYR'&&rates[r.currency]?Math.round(r.amount/10**decimals(r.currency)*rates[r.currency]*100):0;
  return <div className="nx-card nx-list">{rows.map(r=>{
    const body=<><span className="nx-ic">{t(('cat.'+r.category) as MessageKey).slice(0,1)}</span><span className="nx-t"><b>{r.title}</b><small>{dayText(r.date,lang==='zh')} · {t(('cat.'+r.category) as MessageKey)}{r.rule_id?' · '+t('tx.recurring'):''}</small></span><span className="nx-amt"><Money amount={r.kind==='expense'?-r.amount:r.amount} currency={r.currency} className={r.kind==='expense'?'':'nx-good'}/>{approx(r)>0&&<small className="nx-muted">≈ <Money amount={approx(r)} currency="MYR"/></small>}</span></>;
    const shared=r as Partial<SharedEntry>;
    if(shared.spaceId)return <a key={r.id} className="nx-row" style={{textDecoration:'none',color:'inherit'}} href={spaceHref(shared.spaceId,'expenses')}><span className="nx-ic">{t(('cat.'+r.category) as MessageKey).slice(0,1)}</span><span className="nx-t"><b>{r.title}</b><small>{dayText(r.date,lang==='zh')} · {t(('cat.'+r.category) as MessageKey)}{r.title!==shared.space?' · '+shared.space:''}</small></span><span className="nx-amt"><Money amount={-r.amount} currency={r.currency}/>{approx(r)>0&&<small className="nx-muted">≈ <Money amount={approx(r)} currency="MYR"/></small>}</span></a>;
    return onOpen?<button key={r.id} className="nx-row" onClick={()=>onOpen(r)}>{body}</button>:<div className="nx-row" key={r.id}>{body}</div>;
  })}</div>;
}

export function HomePage({onConfirm,spaces,me,onSettle,onOpenDue,onEdit,go}:{onConfirm?:ConfirmMe;spaces:SpacesState|null;me:MeData|null;onSettle:()=>void;onOpenDue:(o:OccurrenceRow)=>void;onEdit:(r:TransactionRow)=>void;go:(s:string)=>void}){
  const {t}=useT(),today=me?.today||'';
  const shared=useMemo(()=>spaces?sharedRows(spaces.records):[],[spaces]);
  const rows=me?[...me.transactions,...shared]:[];
  const currency=me?primaryCurrency(rows,today.slice(0,7)):'MYR';
  const spent=me&&spaces?spentSameDays(rows,today,currency):null;
  const mineShared=monthSummary(shared,today.slice(0,7),currency).spent;
  const delta=spent&&spent.previous>0?Math.round((spent.current-spent.previous)/spent.previous*100):null;
  const trip=spaces?featuredTrip(spaces.records,today||localToday()):null;
  return <div className="nx-stack">
    {trip&&<div className="nx-card nx-pad nx-trip"><a href={spaceHref(trip.record.id)}><small className="nx-muted">{t(('trip.'+trip.state) as MessageKey,{n:trip.days})}</small><b>{trip.record.data.name}</b></a>
      <div><a className="nx-btn pri" href={spaceHref(trip.record.id,'itinerary')}>{t('trip.plan')}</a><a className="nx-btn" href={spaceHref(trip.record.id,'expenses')}>{t('trip.money')}</a><a className="nx-btn" href={spaceHref(trip.record.id,'settle')}>{t('nav.settle')}</a></div></div>}
    {spaces?<Balances balances={spaces.balances} records={spaces.records} onOpen={onSettle} onConfirm={onConfirm}/>:<div className="nx-skel"/>}
    {spent?<div className="nx-card nx-pad"><small className="nx-muted">{t('home.monthSpend')} · {currency}</small>
      <div style={{fontSize:26,fontWeight:650,letterSpacing:-.5,fontVariantNumeric:'tabular-nums'}}><Money amount={spent.current} currency={currency}/></div>
      {mineShared>0&&<small className="nx-muted nx-incl">{t('spend.includes')} <Money amount={mineShared} currency={currency}/></small>}
      <small className="nx-muted">{delta===null?t('home.noCompare'):t(delta>=0?'home.vsUp':'home.vsDown',{n:Math.abs(delta)})}</small></div>:<div className="nx-skel"/>}
    {me&&me.due.length>0&&<><div className="nx-sec">{t('home.due')}<button onClick={()=>go('me')}>{t('common.all')} ›</button></div><DueRows due={me.due} onOpen={onOpenDue} limit={3}/></>}
    {me&&<><div className="nx-sec">{t('home.recent')}<button onClick={()=>go('me')}>{t('common.all')} ›</button></div>
      {me.transactions.length?<TxRows rows={me.transactions.slice(0,5)} onOpen={onEdit}/>:<div className="nx-card nx-empty">{t('home.noEntries')}</div>}</>}
  </div>;
}

const fullView=(r:{owner?:boolean;permissions?:string[]})=>!!(r.owner||r.permissions?.includes('viewAll')||r.permissions?.includes('editAll'));

export function SpacesPage({spaces,go}:{spaces:SpacesState|null;go:(s:string)=>void}){
  const {t}=useT(),[q,setQ]=useState('');
  if(!spaces)return <div className="nx-stack"><div className="nx-skel"/><div className="nx-skel"/></div>;
  const rows=spaces.records.filter(r=>r.data.name.toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="nx-stack">
    {spaces.records.length>5&&<input className="nx-search" aria-label={t('spaces.search')} placeholder={t('spaces.search')} value={q} onChange={e=>setQ(e.target.value)}/>}
    {rows.length?<div className="nx-card nx-list">{rows.map(r=>{const b=spaces.balances.find(x=>x.id===r.id);return <a key={r.id} className="nx-row" href={spaceHref(r.id)}>
      <span className="nx-ic">{r.data.kind==='trip'?'✈':'¥'}</span><span className="nx-t"><b>{r.data.name}</b><small>{t(r.data.kind==='trip'?'spaces.trip':'spaces.group')}{fullView(r)?' · '+t('spaces.people',{n:r.data.people.length}):''}</small></span>
      {b?(b.pay>0?<Money amount={-b.pay} currency={b.currency} className="nx-bad"/>:b.receive>0?<Money amount={b.receive} currency={b.currency} className="nx-good"/>:<span className="nx-muted">{t('spaces.settled')}</span>):<span className="nx-muted">{t('spaces.confirmMe')}</span>}</a>})}</div>
      :<div className="nx-card nx-empty">{t('spaces.none')}</div>}
    {spaces.canCreate&&<div className="nx-pair"><a className="nx-btn" href="/?new=trip">{t('spaces.newTrip')}</a><a className="nx-btn" href="/?new=group">{t('spaces.newGroup')}</a></div>}
  </div>;
}

export function SettlePage({spaces,onConfirm}:{onConfirm?:ConfirmMe;spaces:SpacesState|null}){
  const {t}=useT();
  if(!spaces)return <div className="nx-stack"><div className="nx-skel"/><div className="nx-skel"/></div>;
  const open=spaces.balances.filter(b=>b.pay>0||b.receive>0);
  return <div className="nx-stack">
    <Balances balances={spaces.balances} records={spaces.records} onConfirm={onConfirm}/>
    {open.length?open.map(b=><div className="nx-card nx-list" key={b.id}>
      <a className="nx-row" href={spaceHref(b.id,'settle')}><span className="nx-t"><b>{b.name}</b><small>{b.currency}</small></span><span className="nx-link">{t('settle.open')} ›</span></a>
      {b.owe.map(x=><div className="nx-row" key={'o'+x.name}><span className="nx-t"><b>{t('settle.youPay',{name:x.name})}</b></span><Money amount={-x.amount} currency={b.currency} className="nx-bad"/></div>)}
      {b.owed.map(x=><div className="nx-row" key={'r'+x.name}><span className="nx-t"><b>{t('settle.paysYou',{name:x.name})}</b></span><Money amount={x.amount} currency={b.currency} className="nx-good"/></div>)}
    </div>):<div className="nx-card nx-empty">{t('settle.allClear')}</div>}
    <p className="nx-note">{t('settle.help')}</p>
  </div>;
}

const colours=['var(--c1)','var(--c2)','var(--c3)','var(--c4)','var(--c5)'];
function Donut({items,currency}:{items:{label:string;value:number}[];currency:string}){
  const total=items.reduce((n,i)=>n+Math.max(i.value,0),0);
  let at=0;const stops=items.map((i,n)=>{const from=at;at+=total?Math.max(i.value,0)/total*100:0;return `${colours[n%5]} ${from}% ${at}%`});
  return <div className="nx-donut-row"><div className="nx-donut" role="img" aria-label={items.map(i=>`${i.label} ${total?Math.round(i.value/total*100):0}%`).join(', ')} style={{background:total?`conic-gradient(${stops.join(',')})`:'var(--nx-line)'}}/>
    <div className="nx-legend">{items.map((i,n)=><span key={i.label}><span><i style={{background:colours[n%5]}}/>{i.label}</span><Money amount={i.value} currency={currency}/></span>)}</div></div>;
}

const NO_SHARED:ReturnType<typeof sharedRows>=[],NO_ENTRIES:SharedEntry[]=[];
type MeTab='plan'|'overview'|'records'|'recurring';
export function MePage({shared=NO_SHARED,entries=NO_ENTRIES,me,session='',theme='',onSaved=()=>{},initialTab='plan',onEdit,onOpenDue,onRule,onNewRule,onBudget,onSkip,onRestore,onRuleStatus,csvHref,rates,onConfirmAll}:{shared?:ReturnType<typeof sharedRows>|null;entries?:SharedEntry[];rates?:Rates;onConfirmAll?:(rows:OccurrenceRow[])=>void;session?:string;theme?:string;onSaved?:(message:MessageKey)=>void;initialTab?:MeTab;me:MeData|null;onEdit:(r:TransactionRow)=>void;onOpenDue:(o:OccurrenceRow)=>void;onRule:(r:RuleRow)=>void;onNewRule:()=>void;onBudget:(category:string,currency:string)=>void;onSkip:(o:OccurrenceRow)=>void;onRestore:(o:OccurrenceRow)=>void;onRuleStatus:(r:RuleRow,s:'active'|'paused'|'ended')=>void;csvHref:string}){
  const {t,lang}=useT(),[tab,setTab]=useState<MeTab>(initialTab),[q,setQ]=useState('');
  const month=me?.today.slice(0,7)||'',[currencyPick,setCurrency]=useState('');
  const rows=useMemo(()=>me?[...me.transactions,...(shared||[])]:[],[me,shared]);
  const currencies=useMemo(()=>[...new Set(rows.filter(r=>r.date.startsWith(month)).map(r=>r.currency))],[rows,month]);
  const currency=currencyPick||(me?primaryCurrency(rows,month):'MYR');
  const summary=useMemo(()=>me?monthSummary(rows,month,currency,Number.MAX_SAFE_INTEGER):null,[me,rows,month,currency]);
  const listed=useMemo(()=>me?[...me.transactions,...entries].sort((a,b)=>b.date.localeCompare(a.date)):[],[me,entries]);
  const visible=useMemo(()=>{const needle=q.trim().toLowerCase();return needle?listed.filter(r=>[r.title,(r as Partial<SharedEntry>).space||'',r.note,r.date,r.category,t(('cat.'+r.category) as MessageKey),String(r.amount/100)].some(x=>x.toLowerCase().includes(needle))):listed},[listed,q,t]);
  const [limit,setLimit]=useState(20);
  if(!me||!shared)return <div className="nx-stack"><div className="nx-skel"/><div className="nx-skel"/></div>;
  const skipped=me.occurrences.filter(o=>o.status==='skipped');
  return <div className="nx-stack">
    <div className="nx-tabs" role="tablist" aria-label={t('nav.me')}>{(['plan','overview','records','recurring'] as MeTab[]).map(x=><button key={x} role="tab" aria-selected={tab===x} onClick={()=>setTab(x)}>{t(('me.'+x) as MessageKey)}</button>)}</div>
    {tab==='plan'&&<SalaryPlan shared={shared} me={me} session={session} theme={theme} currency={currency} onCurrency={setCurrency} onSaved={onSaved}/>}
    {tab==='overview'&&summary&&<>
      {currencies.length>1&&<div className="nx-chips" role="group" aria-label={t('form.currency')}>{currencies.map(c=><button key={c} className="nx-chip" aria-pressed={c===currency} onClick={()=>setCurrency(c)}>{c}</button>)}</div>}
      <div className="nx-pair"><div className="nx-card nx-stat"><small>{t('me.spent')}</small><b><Money amount={summary.spent} currency={currency}/></b></div><div className="nx-card nx-stat"><small>{t('me.income')}</small><b className="nx-good"><Money amount={summary.income} currency={currency}/></b></div></div>
      {summary.spent>0?<><div className="nx-sec">{t('me.byCategory')}</div><div className="nx-card"><Donut currency={currency} items={summary.categories.map(c=>({label:t(('cat.'+c.category) as MessageKey),value:c.value}))}/></div>
        <div className="nx-sec">{t('me.bySource')}</div><div className="nx-card"><Donut currency={currency} items={[{label:t('src.manual'),value:summary.sources.manual},{label:t('src.recurring'),value:summary.sources.recurring},{label:t('src.shared'),value:summary.sources.shared}].filter(x=>x.value>0)}/></div></>
        :<div className="nx-card nx-empty">{t('me.noSpend')}</div>}
      <div className="nx-sec">{t('budget.title')}</div>
      <div className="nx-card nx-list">{['all',...EXPENSE_CATEGORIES].map(c=>{
        const budget=me.budgets.find(b=>b.month===month&&b.currency===currency&&b.category===c)?.amount||0;
        const spent=c==='all'?summary.spent:summary.categories.find(x=>x.category===c)?.value||0;
        const status=budgetStatus(spent,budget);
        return <button key={c} className="nx-budget" onClick={()=>onBudget(c,currency)} aria-label={`${c==='all'?t('budget.all'):t(('cat.'+c) as MessageKey)}: ${budget?t('budget.set'):t('budget.add')}`}>
          <div><b>{c==='all'?t('budget.all'):t(('cat.'+c) as MessageKey)}</b>{budget?<span className={status.over?'nx-bad':'nx-muted'}><Money amount={spent} currency={currency}/> / <Money amount={budget} currency={currency}/></span>:<span className="nx-muted">{t('budget.add')}</span>}</div>
          {budget>0&&<div className={'nx-bar'+(status.over?' over':'')} role="progressbar" aria-label={c==='all'?t('budget.all'):t(('cat.'+c) as MessageKey)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Math.round(status.ratio*100))}><i style={{width:Math.min(100,status.ratio*100)+'%'}}/></div>}
        </button>})}</div>
    </>}
    {tab==='records'&&<>
      {shared.length>0&&<p className="nx-note">{t('spend.recordsNote')}</p>}
      <input className="nx-search" type="search" aria-label={t('me.search')} placeholder={t('me.search')} value={q} onChange={e=>{setQ(e.target.value);setLimit(20)}}/>
      {visible.length?<><MonthRecords rows={visible} shown={limit} onOpen={onEdit} rates={rates}/>{visible.length>limit&&<button className="nx-btn" onClick={()=>setLimit(l=>l+20)}>{t('common.more',{n:visible.length-limit})}</button>}</>:<div className="nx-card nx-empty">{t('me.noRecords')}</div>}
      {me.truncated&&<p className="nx-note" role="note">{t('me.truncated')}</p>}
      <a className="nx-btn" href={csvHref} download="my-ledger.csv">{t('me.export')}</a>
    </>}
    {tab==='recurring'&&<>
      {me.due.length>0&&<><div className="nx-sec">{t('home.due')}</div><ConfirmAll due={me.due} today={me.today} onConfirmAll={onConfirmAll}/><DueRows due={me.due} onOpen={onOpenDue} onSkip={onSkip}/></>}
      <div className="nx-sec">{t('rule.list')}<button onClick={onNewRule}>+ {t('rule.add')}</button></div>
      {me.rules.length?<div className="nx-card nx-list">{me.rules.map(r=>{const next=r.status==='active'?nextDue(r,me.today):'';return <div className="nx-rule" key={r.id}>
        <button className="nx-rule-main" onClick={()=>onRule(r)} disabled={r.status==='ended'}>
          <span className="nx-t"><b>{r.title}</b><small>{t(('freq.'+r.frequency) as MessageKey)}{next?' · '+t('rule.next',{date:dayText(next,lang==='zh')}):r.status!=='active'?' · '+t(('rule.status.'+r.status) as MessageKey):''}</small></span>
          {r.mode==='fixed'?<Money amount={r.kind==='income'?r.amount:-r.amount} currency={r.currency} className={r.kind==='income'?'nx-good':''}/>:<span className="nx-muted">{t('rule.variable')}</span>}
        </button>
        {r.status!=='ended'&&<div className="nx-rule-acts">{r.status==='active'?<button className="nx-btn" onClick={()=>onRuleStatus(r,'paused')}>{t('rule.pause')}</button>:<button className="nx-btn" onClick={()=>onRuleStatus(r,'active')}>{t('rule.resume')}</button>}<button className="nx-btn danger" onClick={()=>onRuleStatus(r,'ended')}>{t('rule.end')}</button></div>}
      </div>})}</div>:<div className="nx-card nx-empty">{t('rule.none')}</div>}
      {skipped.length>0&&<><div className="nx-sec">{t('due.skipped')}</div><div className="nx-card nx-list">{skipped.slice(0,10).map(o=><div className="nx-row" key={o.id}><span className="nx-t"><b>{o.title}</b><small>{dayText(o.due,lang==='zh')}</small></span><button className="nx-btn" onClick={()=>onRestore(o)}>{t('due.restore')}</button></div>)}</div></>}
    </>}
  </div>;
}
