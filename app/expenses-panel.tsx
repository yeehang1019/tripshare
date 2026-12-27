'use client';
import {useTr,trNow,dayNow} from './space-lang';
import {trNow as tr} from './space-lang';
import type {Tr} from '@/lib/space-i18n';
import {monthBounds} from './workspace-design';
import {validZone} from '@/lib/plan-time';
import {MapPinned,Receipt,Wallet,HandCoins,UserRound,ChartPie,ChartColumn,Store,ReceiptText} from 'lucide-react';
import {Field} from './trip-controls';
import ExpenseFilterBar from './expense-filter-bar';
import {FocusSections,DetailWorkbench} from './focus-workspace';
import ExpenseStream from './expense-stream';
import SpaceHero from './space-hero';
import {allowed,money,Event as TripEvent,Expense,PairCalculation,DebtClaim} from '@/lib/ledger';
import {Space} from './space-navigation';
import {Dispatch,SetStateAction,JSX} from 'react';
import {RecordT} from './trip-types';

// Extracted from TripApp unchanged: the values the markup used to close over are passed in ctx.
export type ExpensesTabContext={
  tr?:Tr;
  tab:"Expenses" | "My spending";
  e:TripEvent;
  fmt:(n: number) => string;
  billCalc:(b: Expense) => { cashTotal: number; cashSettle: number; supplierPaid: number; supplierRemaining: number; supplierGrossPaid: number; refunded: number; refundDue: number; netCashTotal: number; effectivePaymentStatus: "paid" | "postpaid" | "prepaid"; settlementReady: boolean; total: number; unpaid: { [k: string]: number; }; prepaid: { [k: string]: number; }; cost: number; consumed: { [k: string]: number; }; paid: { [k: string]: number; }; funding: { [k: string]: number; }; responsible: { [x: string]: number; }; shares: Record<string, number>; benefits: Record<string, number>; lines: { name: string; total: number; discount: number; people: string[]; values: number[]; }[]; tax: number; service: number; contribution: number; };
  hasPersonalAccess:boolean;
  me:string;
  name:(p: string) => string;
  filtered:Expense[];
  activityFilter:string;
  switchSpace:(next: Space, activityId?: string) => void;
  setActivityFilter:Dispatch<SetStateAction<string>>;
  merchant:string;
  setMerchant:Dispatch<SetStateAction<string>>;
  cat:string;
  start:string;
  end:string;
  expenseMine:boolean;
  payerFilter:string;
  statusFilter:string;
  setCat:Dispatch<SetStateAction<string>>;
  setStart:Dispatch<SetStateAction<string>>;
  setEnd:Dispatch<SetStateAction<string>>;
  setExpenseMine:Dispatch<SetStateAction<boolean>>;
  setPayerFilter:Dispatch<SetStateAction<string>>;
  setStatusFilter:Dispatch<SetStateAction<string>>;
  expenseFilters:(showSearch: boolean) => JSX.Element | null;
  navigate:(next: string, direction?: "all" | "owe" | "owed") => void;
  sum:{ people: { [k: string]: { consumed: number; paid: number; responsible: number; contribution: number; balance: number; unpaid: number; prepaid: number; }; }; total: number; transfers: { from: string; to: string; amount: number; }[]; calculations: PairCalculation[]; claims: DebtClaim[]; } | null;
  donut:(personalOnly?: boolean, source?: Expense[]) => JSX.Element;
  bars:(key: "category" | "merchant" | "date", personal?: boolean, source?: Expense[]) => JSX.Element;
  rec:RecordT;
  focusExpense:string;
  setFocusExpense:Dispatch<SetStateAction<string>>;
  expenseRows:(list: Expense[], personalOnly?: boolean, expanded?: boolean, closePreview?: (() => void) | undefined) => JSX.Element[];
  edit:(b: Expense) => void;
  shared:boolean;
  user:string;
  removeExpenseFromList:(b: Expense) => void;
  jumpEpoch:number;
  busy?:boolean;
  restoreExpense?:(b:Expense)=>void;
};

export function renderExpensesTab(ctx:ExpensesTabContext){
  const tr:Tr=ctx.tr||((text,vars)=>vars?text.replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??'')):text);
  const {tab,e,fmt,billCalc,hasPersonalAccess,me,name,filtered,activityFilter,switchSpace,setActivityFilter,merchant,setMerchant,cat,start,end,expenseMine,payerFilter,statusFilter,setCat,setStart,setEnd,setExpenseMine,setPayerFilter,setStatusFilter,expenseFilters,navigate,sum,donut,bars,rec,focusExpense,setFocusExpense,expenseRows,edit,shared,user,removeExpenseFromList,jumpEpoch}=ctx;
  return (
                  <>
                    {tab==='Expenses'?(()=>{const [from,to]=monthBounds(new Date(),validZone(e.timeZone)?e.timeZone:'Asia/Kuala_Lumpur'),rows=e.expenses.filter(b=>!b.deleted&&b.date>=from&&b.date<=to);return <SpaceHero tr={tr} fmt={fmt} transfers={sum?.transfers||[]} person={hasPersonalAccess?me:undefined} month={rows.reduce((n,b)=>n+billCalc(b).total,0)} share={hasPersonalAccess?rows.reduce((n,b)=>n+(billCalc(b).consumed[me]||0),0):undefined} onSettle={()=>navigate("Settlement")}/>})():<section className="expense-overview"><div><h2>{name(me)}</h2><p>{tr('{count} records',{count:filtered.filter(b=>(billCalc(b).consumed[me]||0)>0).length})} · {fmt(filtered.reduce((n,b)=>n+(billCalc(b).consumed[me]||0),0))}</p></div></section>}
                    {activityFilter&&<div className="space-link-note activity-filter"><MapPinned size={16}/><span>{tr('Linked to {name}',{name:e.activities.find(a=>a.id===activityFilter)?.name||tr('a trip plan')})}</span><button className="text-button" onClick={()=>switchSpace('trip',activityFilter)}>{tr('View plan')}</button><button className="text-button" onClick={()=>setActivityFilter('')}>{tr('Show all expenses')}</button></div>}
                    {tab==='Expenses'?<>                    <div className="expense-search"><Field label={tr("Search expenses")}><input placeholder={tr("Search expenses…")} value={merchant} onChange={event=>setMerchant(event.target.value)}/></Field></div><ExpenseFilterBar all={cat==='All'&&!start&&!end&&!expenseMine&&!payerFilter&&statusFilter==='All'&&!activityFilter} mine={expenseMine} thisMonth={start===monthBounds()[0]&&end===monthBounds()[1]} onAll={()=>{setCat('All');setStart('');setEnd('');setExpenseMine(false);setPayerFilter('');setStatusFilter('All');setActivityFilter('')}} onMine={()=>setExpenseMine(v=>!v)} onThisMonth={()=>{const [a,b]=monthBounds();setStart(a);setEnd(b)}} chips={[...(cat!=='All'?[{id:'category',label:cat,remove:()=>setCat('All')}]:[]),...(start?[{id:'from',label:'From '+dayNow(start),remove:()=>setStart('')}]:[]),...(end?[{id:'until',label:'Until '+dayNow(end),remove:()=>setEnd('')}]:[]),...(payerFilter?[{id:'payer',label:'Paid by '+name(payerFilter),remove:()=>setPayerFilter('')}]:[]),...(statusFilter!=='All'?[{id:'timing',label:statusFilter==='prepaid'?'Business paid in advance':statusFilter==='postpaid'?'Business unpaid':'Paid',remove:()=>setStatusFilter('All')}]:[]),...(activityFilter?[{id:'activity',label:'Trip activity',remove:()=>setActivityFilter('')}]:[])]}>{expenseFilters(false)}</ExpenseFilterBar><div className="expense-results"><span role="status">{tr(filtered.length===1?'{n} expense':'{n} expenses',{n:filtered.length})}</span>{(merchant||expenseMine||cat!=='All'||start||end||payerFilter||statusFilter!=='All'||activityFilter)&&<button type="button" className="text-button" onClick={()=>{setMerchant('');setCat('All');setStart('');setEnd('');setExpenseMine(false);setPayerFilter('');setStatusFilter('All');setActivityFilter('')}}>{tr('Clear filters')}</button>}</div></>:<details className="filter-fold" open={cat!=='All'||!!payerFilter||statusFilter!=='All'||undefined}><summary>{tr('Filter')}</summary>{expenseFilters(true)}</details>}
                    {tab === "My spending" && (
                      <>
                        <p>{trNow('In')}{' '}{e.name}</p><section className="stats personal-stats">
                          <button className="stat featured interactive-stat" onClick={()=>document.querySelector(".personal-activity")?.scrollIntoView({behavior:"smooth"})}><span><Receipt size={17}/> {tr('Total consumed')}</span><strong>{fmt(filtered.reduce((s,b)=>s+(billCalc(b).consumed[me]||0),0))}</strong><small>{trNow('Open personal expense details →')}</small></button>
                          <button className="stat interactive-stat" onClick={()=>document.querySelector(".personal-activity")?.scrollIntoView({behavior:"smooth"})}><span><Wallet size={17}/> {tr('Actually paid')}</span><strong>{fmt(filtered.reduce((s,b)=>s+(billCalc(b).paid[me]||0),0))}</strong><small>{trNow('Review expenses paid upfront →')}</small></button>
                          <button className="stat interactive-stat" onClick={()=>navigate("Settlement","owe")}><span><HandCoins size={17}/> {tr('You owe · this space')}</span><strong>{fmt(sum!.transfers.filter(t=>t.from===me).reduce((s,t)=>s+t.amount,0))}</strong><small>{trNow('Open My Settlement →')}</small></button>
                          <button className="stat interactive-stat" onClick={()=>navigate("Settlement","owed")}><span><UserRound size={17}/> {tr('You\'re owed · this space')}</span><strong>{fmt(sum!.transfers.filter(t=>t.to===me).reduce((s,t)=>s+t.amount,0))}</strong><small>{trNow('Open My Settlement →')}</small></button>
                        </section>
<details className='focus-analytics'><summary>{tr('Spending insights · charts')}</summary><FocusSections label={trNow('Personal spending insights')} sections={[{id:'insight-0',label:'Spending mix',render:()=> <div className='panel'><h2 className='card-title'><ChartPie size={20}/>{tr('My spending mix')}</h2>{donut(true)}</div>},{id:'insight-1',label:'Daily spending',render:()=> <div className='panel'><h2 className='card-title'><ChartColumn size={20}/>{tr('My daily spending')}</h2>{bars("date", true)}</div>},{id:'insight-2',label:'Top merchants',render:()=> <div className='panel'><h2 className='card-title'><Store size={20}/>{tr('My top merchants')}</h2>{bars("merchant", true)}</div>}]}/></details>
                      </>
                    )}
                    {tab==='Expenses'&&ctx.restoreExpense&&(()=>{const removed=e.expenses.filter(b=>b.deleted&&(rec.owner||allowed(rec.permissions,'restoreExpense',user,b)));return removed.length?<details className="panel recently-deleted"><summary>{tr('Recently deleted ({count})',{count:removed.length})}</summary><ul>{removed.slice().reverse().map(b=><li key={b.id}><span><strong>{b.merchant}</strong><small>{b.date} · {fmt(billCalc(b).cashSettle)}</small></span><button type="button" className="secondary" disabled={ctx.busy} onClick={()=>ctx.restoreExpense!(b)}>{tr('Restore')}</button></li>)}</ul></details>:null})()}
                    <section className={`panel ${tab === "My spending" ? "personal-activity" : "expense-list-panel"}`}>
                      <div className="section-title">
                        <h2><ReceiptText size={20}/>{tr('Activity|list')}</h2>
                        
                      </div>
                      {(()=>{const visible=(tab==='My spending'?filtered.filter(b=>(billCalc(b).consumed[me]||0)>0):filtered).slice().sort((a,b)=>b.date.localeCompare(a.date));return tab==='Expenses'?<ExpenseStream key={rec.id} expenses={visible} calculateBill={billCalc} event={e} person={me} selected={focusExpense} onSelect={setFocusExpense} renderDetail={(id,close)=>expenseRows(visible.filter(b=>b.id===id),false,true,close)} onEdit={edit} canEdit={b=>!shared&&allowed(rec.permissions,'expense',user,b)} onDelete={removeExpenseFromList} canDelete={b=>!shared&&allowed(rec.permissions,'deleteExpense',user,b)}/>:<DetailWorkbench key={rec.id+tab+jumpEpoch} revealSelected={!!focusExpense} selected={focusExpense||undefined} onSelect={id=>{if(focusExpense)setFocusExpense(id)}} label={tab==='My spending'?trNow('My expenses'):trNow('Expenses')} rows={visible.map(b=>({id:b.id,title:b.merchant,subtitle:`${b.date} · ${tr(b.category)} · ${tr(b.paymentStatus||'paid')}`,meta:tab==='My spending'?fmt(billCalc(b).consumed[me]||0):money(billCalc(b).cashTotal,b.currency),icon:<Receipt size={17}/>}))} renderDetail={id=>expenseRows(visible.filter(b=>b.id===id),tab==='My spending',true)}/>})()}
                      {tab!=='Expenses'&&!filtered.length && (
                        <p className="muted">{tr('No expenses match your filters.')}</p>
                      )}
                    </section>
                  </>
                );
}
