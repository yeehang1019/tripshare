'use client';
import type {Workspace} from './experience';
import {CopyAudience,CopyError} from './copy-feedback';
import MotionLayer from './motion-layer';
import {completeThemes,monthBounds} from './workspace-design';
import {successFeedback} from '@/lib/ui-interactions';
import PocketSyncStatus from './pocket-sync-status';
import {Plus,Receipt} from 'lucide-react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import ExpenseEditor from './expense-editor';
import {TemplateShelf,PayoutDetails} from './experience';
import {MoneyMore,MoneyBottomNav} from './money-navigation';
import {FocusSections,DetailWorkbench} from './focus-workspace';
import {Field,Pick} from './trip-controls';
import {categories,calculate,Event as TripEvent,Expense} from '@/lib/ledger';
import SettlementCalculation from './settlement-calculation';
import {SettlementExport,ChangeHistory} from './collaboration';
import {TripBottomNav} from './trip-navigation';
import {RecordT,MotionMode} from './trip-types';
import {Space} from './space-navigation';
import {JSX,RefObject,Dispatch,SetStateAction} from 'react';

// Extracted from TripApp unchanged: the values this view used to close over are passed in ctx.
export type PersonalMoneyContext={
  rec:RecordT;
  start:string;
  end:string;
  cat:string;
  statusFilter:string;
  merchant:string;
  payerFilter:string;
  activityFilter:string;
  e:TripEvent;
  space:Space;
  railOpen:boolean;
  chrome:JSX.Element;
  appearance:JSX.Element;
  quickNavigator:JSX.Element;
  moneyReviews:JSX.Element;
  confirmationDialog:JSX.Element;
  shared:boolean;
  editing:RefObject<boolean>;
  load:(force?: boolean, groupOverride?: string | undefined) => Promise<any>;
  motionMode:MotionMode;
  workspace:{ data: Workspace; save: (body: object) => Promise<Workspace | null>; ready: boolean; busy: boolean; error: string; };
  shellHeader:JSX.Element;
  switcher:JSX.Element;
  notice:string;
  undoExpense:Expense | null;
  busy:boolean;
  send:(action: string, extra?: any, refresh?: boolean) => Promise<any>;
  setUndoExpense:Dispatch<SetStateAction<Expense | null>>;
  setNotice:Dispatch<SetStateAction<string>>;
  syncStatusUI:JSX.Element | null;
  loaded:boolean;
  authenticatedSession:string;
  recoveryUI:JSX.Element | null;
  invitationFlow:JSX.Element;
  error:string;
  can:(p: "addExpense" | "editOwn" | "editAll" | "settle" | "plan" | "members" | "export" | "viewAll") => boolean;
  bill:Expense | null;
  requestAdd:() => void;
  requestCloseBill:() => void;
  billDirty:RefObject<boolean>;
  localScope:string | undefined;
  draftRevision:number;
  editorEpoch:number;
  openPreparedExpense:(entity: Expense) => void;
  templateSource:Expense | null;
  setTemplateDirty:Dispatch<SetStateAction<boolean>>;
  setTemplateSource:Dispatch<SetStateAction<Expense | null>>;
  saveExpense:(entity: Expense) => Promise<boolean>;
  tab:string;
  destinations:string[];
  navigate:(next: string, direction?: "all" | "owe" | "owed") => void;
  templateDirty:boolean;
  jumpEpoch:number;
  focusExpense:string;
  spendingOverview:() => JSX.Element | null;
  choose:(id: string) => void;
  records:RecordT[];
  fmt:(n: number) => string;
  setStart:Dispatch<SetStateAction<string>>;
  setEnd:Dispatch<SetStateAction<string>>;
  setMerchant:Dispatch<SetStateAction<string>>;
  setCat:Dispatch<SetStateAction<string>>;
  setStatusFilter:Dispatch<SetStateAction<string>>;
  setPayerFilter:Dispatch<SetStateAction<string>>;
  id:string;
  setFocusExpense:Dispatch<SetStateAction<string>>;
  openSupplierPayment:(expense: Expense) => void;
  setConfirm:Dispatch<SetStateAction<{ title: string; description: string; run: () => void; } | null>>;
  clearUnsavedInput:() => void;
  edit:(b: Expense) => void;
  user:string;
};

export function renderPersonalMoney(ctx:PersonalMoneyContext){
  const {rec,start,end,cat,statusFilter,merchant,payerFilter,activityFilter,e,space,railOpen,chrome,appearance,quickNavigator,moneyReviews,confirmationDialog,shared,editing,load,motionMode,workspace,shellHeader,switcher,notice,undoExpense,busy,send,setUndoExpense,setNotice,syncStatusUI,loaded,authenticatedSession,recoveryUI,invitationFlow,error,can,bill,requestAdd,requestCloseBill,billDirty,localScope,draftRevision,editorEpoch,openPreparedExpense,templateSource,setTemplateDirty,setTemplateSource,saveExpense,tab,destinations,navigate,templateDirty,jumpEpoch,focusExpense,spendingOverview,choose,records,fmt,setStart,setEnd,setMerchant,setCat,setStatusFilter,setPayerFilter,id,setFocusExpense,openSupplierPayment,setConfirm,clearUnsavedInput,edit,user}=ctx;
    const view=rec.personal!;
    const monthExpenses=view.expenses.filter(b=>(!start||b.date>=start)&&(!end||b.date<=end)&&(cat==='All'||b.category===cat)&&(statusFilter==='All'||(b.paymentStatus||'paid')===statusFilter)&&(!merchant||b.title.toLowerCase().includes(merchant.toLowerCase()))&&(!payerFilter||b.paid>0)&&(!activityFilter||b.activity===activityFilter));
    const payoutEvent={...e!,people:[...e!.people,...Array.from(new Map(view.transfers.flatMap(t=>[{id:t.from,name:t.fromName,active:true},{id:t.to,name:t.toName,active:true}]).filter(p=>p.id!==rec.person).map(p=>[p.id,p])).values())]};
    const owe=view.transfers.filter(t=>t.from===rec.person).reduce((n,t)=>n+t.amount,0);
    const receive=view.transfers.filter(t=>t.to===rec.person).reduce((n,t)=>n+t.amount,0);
    return <CopyAudience owner={!!rec?.owner}><div data-space={space} className={"app member-view workspace-app money-nav-shell"+(railOpen?" rail-open":"")}>{chrome}{appearance}{quickNavigator}{moneyReviews}{confirmationDialog}<MotionLayer onRefresh={!shared?()=>editing.current?Promise.resolve(false):load(true):undefined} scene={rec.id} mode={motionMode} style={workspace.data.style} palette={completeThemes.find(t=>t.style===workspace.data.style)!.palette}/>{shellHeader}
      <main><div className="mobile-space-switch">{switcher}</div>{notice&&<p role="status">{notice}{undoExpense&&<button className="text-button" disabled={busy} onClick={async()=>{if(await send("deleteExpense",{entity:undoExpense.id})){setUndoExpense(null);setNotice("Expense undone.");successFeedback("Expense undone.","undo")}}}>Undo</button>}</p>}{syncStatusUI}{!shared&&loaded&&rec?.owner&&<PocketSyncStatus session={authenticatedSession}/>}{rec?.owner&&!rec.person&&<p role="alert" className="message">Incomplete total. Confirm your own member in Profile → Viewing. Previewing a member does not link your account.</p>}{recoveryUI}{invitationFlow}{error&&<p className="message error" role="alert"><CopyError value={error} owner={!!rec?.owner}/></p>}{can("addExpense")&&!bill&&<button className="primary desktop-add-expense" onClick={requestAdd}><Plus size={18}/> Add expense</button>}{bill&&<Dialog open onOpenChange={v=>{if(!v)requestCloseBill()}}><DialogContent className="workspace-editor-sheet" showCloseButton={false} onCloseAutoFocus={event=>{event.preventDefault();requestAnimationFrame(()=>{const control=[...document.querySelectorAll<HTMLButtonElement>('.mobile-quick-add,.desktop-add-expense')].find(node=>node.getClientRects().length>0);control?.focus()})}} onEscapeKeyDown={event=>{event.preventDefault();requestCloseBill()}} onOpenAutoFocus={event=>{event.preventDefault();requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.expense-editor [data-primary-amount]')?.focus())}} onInteractOutside={v=>v.preventDefault()}><DialogTitle className="sr-only">My expense editor</DialogTitle><DialogDescription className="sr-only">Edit your submitted bill.</DialogDescription>{error&&<p role="alert" className="message error"><CopyError value={error} owner={!!rec?.owner}/></p>}<ExpenseEditor selfPerson={rec.person} onDirty={dirty=>{billDirty.current=dirty}} stickyActions draftScope={localScope} draftRevision={draftRevision} key={bill.id+editorEpoch} event={{...(rec.entryContext||rec.planning||e!),expenses:rec.ownEntries||[]}} initial={bill} onPreset={openPreparedExpense} quickPicks={<TemplateShelf compact workspace={workspace} event={rec.entryContext||e!} group={rec.id} canAdd busy={busy} source={templateSource} onDirty={setTemplateDirty} onSaved={()=>setTemplateSource(null)} onRecord={async entity=>{openPreparedExpense(entity);return true}}/>} busy={busy} onCancel={requestCloseBill} onSave={saveExpense}/></DialogContent></Dialog>}{["More","Tools"].includes(tab)?<MoneyMore allowed={destinations} onNavigate={navigate}/>:<FocusSections locked={templateDirty} key={rec.id+jumpEpoch} initial={focusExpense?'expenses':undefined} label="My Money sections" sections={[{id:'overview',label:'My overview',render:()=>spendingOverview()},{id:'expenses',label:'My expenses',render:()=> <><section className="panel"><h1>{e?.name}</h1><p>Your own spending and outstanding payments</p>
        <select aria-label="Choose a Money space" value={rec.id} onChange={x=>choose(x.target.value)}>{records.map(x=><option value={x.id} key={x.id}>{x.data.name}</option>)}</select>
        <div className="stats personal-stats"><div className="stat featured"><span>Consumed · selected dates</span><strong>{fmt(monthExpenses.reduce((n,b)=>n+b.consumed,0))}</strong></div><div className="stat"><span>Paid · selected dates</span><strong>{fmt(monthExpenses.reduce((n,b)=>n+b.paid,0))}</strong></div><div className="stat"><span>Need to pay · all time</span><strong>{fmt(owe)}</strong></div><div className="stat"><span>Need to receive · all time</span><strong>{fmt(receive)}</strong></div></div>
      </section><section className="panel"><h2>My expenses</h2><div className="checks"><Field label="From"><input type="date" value={start} onChange={x=>setStart(x.target.value)}/></Field><Field label="Until"><input type="date" value={end} onChange={x=>setEnd(x.target.value)}/></Field><Field label="Description"><input value={merchant} onChange={x=>setMerchant(x.target.value)}/></Field><Pick label="Category" value={cat} options={['All',...categories]} onChange={setCat}/><Pick label="Payment timing" value={statusFilter} options={['All','paid','prepaid','postpaid']} onChange={setStatusFilter}/><Pick label="Cash payer" value={payerFilter} options={[{id:'',name:'Any payer'},{id:rec.person||'mine',name:'I paid'}]} onChange={setPayerFilter}/>
<button className="secondary" aria-pressed={start===monthBounds()[0]&&end===monthBounds()[1]} onClick={()=>{const [a,b]=monthBounds();setStart(a);setEnd(b)}}>This month</button><button className="secondary" onClick={()=>{setStart("");setEnd("")}}>All time</button></div><DetailWorkbench key={rec.id+jumpEpoch} revealSelected={!!focusExpense} selected={focusExpense||undefined} onSelect={id=>{if(focusExpense)setFocusExpense(id)}} label="My expenses" rows={monthExpenses.map(b=>({id:b.id,title:b.title,subtitle:b.date+' · '+b.category+' · '+(b.paymentStatus||'paid'),meta:fmt(b.consumed),icon:<Receipt size={17}/>}))} renderDetail={id=>{const b=monthExpenses.find(b=>b.id===id)!;return <><h3>{b.title}</h3><p className="muted">{b.date} · {b.category}</p><div className="plan-money"><span>My consumption <b>{fmt(b.consumed)}</b></span><span>I paid <b>{fmt(b.paid)}</b></span></div><h3>My items</h3>{b.items.map((item,i)=><p className="split-row" key={i}><span>{item.name}</span><b>{fmt(item.amount)}</b></p>)}</>}}/></section>
      </>},{id:'settlement',label:'My settlement',render:()=> <><section className="panel"><h2>My settlement</h2>{view.transfers.map(t=><div key={t.from+':'+t.to} className="expense-row"><strong>{t.fromName} → {t.toName}: {fmt(t.amount)}</strong><SettlementCalculation calculation={view.calculations?.find(c=>c.from===t.from&&c.to===t.to||c.from===t.to&&c.to===t.from)} currency={e.settlement}/>{t.to!==rec.person&&<PayoutDetails group={rec.id} person={t.to} event={payoutEvent} session={authenticatedSession} editable={false}/>}</div>)}{!view.transfers.length&&<p>{view.calculations?.some(c=>c.unappliedForward||c.unappliedReverse)?"Review recorded repayments below.":"You're all settled."}</p>}{view.calculations?.filter(c=>c.unappliedForward||c.unappliedReverse).map(c=><SettlementCalculation key={JSON.stringify([c.from,c.to])} calculation={c} currency={e.settlement}/>)}<PayoutDetails group={rec.id} person={rec.person} event={payoutEvent} session={authenticatedSession} editable/><h3>Repayment history</h3>{view.payments.map(p=><p key={p.id}>{p.date} · {p.fromName} → {p.toName} · {fmt(p.amount)}</p>)}</section><SettlementExport event={payoutEvent} transfers={view.transfers} personal={view}/></>},...(rec.ownEntries?.length?[{id:'submitted',label:'My submitted bills',render:()=> <>{!!rec.ownEntries?.length&&<section className="panel"><h2>My submitted bills</h2><p>You can edit bills you created. This does not reveal other people’s full ledger.</p>{rec.ownEntries.filter(b=>!b.deleted).map(b=><div className="split-row" key={b.id}><span>{b.merchant}<small>{b.date} · {b.currency}</small></span><span className="checks">{calculate(b,rec.data.settlement).effectivePaymentStatus==='postpaid'&&<button className="primary" disabled={busy} onClick={()=>openSupplierPayment(b)}>Record business payment</button>}<button className="secondary" onClick={()=>{if(editing.current)setConfirm({title:"Replace your unsaved changes?",description:"Your unsaved changes will be discarded.",run:()=>{clearUnsavedInput();edit(b)}});else edit(b)}}>Edit my bill</button></span></div>)}</section>}</>}]:[]),{id:'history',label:'History',render:()=> <><ChangeHistory key={rec.id} record={rec} onAction={send} user={user}/></>} ]}/>}</main>{space==='trip'?<TripBottomNav loading={!loaded||!rec||!!rec.directoryOnly} tab={tab} allowed={destinations} onNavigate={navigate}/>:<MoneyBottomNav loading={!loaded||!rec||!!rec.directoryOnly} tab={tab} allowed={destinations} onNavigate={navigate} pending={view.transfers.length}/>}{can('addExpense')&&!bill&&<button className="mobile-quick-add primary" onClick={requestAdd} aria-label="Add expense"><Plus size={23}/></button>}</div></CopyAudience>;
  }
