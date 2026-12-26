'use client';
import {useTr,trNow} from './space-lang';
import {trNow as tr} from './space-lang';
import type {Tr} from '@/lib/space-i18n';
import type {Dispatch,SetStateAction} from 'react';
import {ArrowRight,Check as CheckIcon,Copy,MapPinned,Receipt,SlidersHorizontal,Users} from 'lucide-react';
import {allowed,categories,money,type calculate,type Event as TripEvent,type Expense,type Permission} from '@/lib/ledger';
import {formatRate} from '@/lib/amount-expression';
import type {BillSettlement} from '@/lib/settlement-display';
import ExpenseSettlementHint from './expense-settlement-hint';
import {Field,Pick} from './trip-controls';
import type {Space} from './space-navigation';
import type {RecordT} from './trip-types';

type Setter<T>=Dispatch<SetStateAction<T>>;

// Expense list rows and the filter panel, moved out of TripApp unchanged. Everything they used to
// close over is passed in explicitly.

export type ExpenseRowsContext={
  tr?:Tr;
  billCalc:(bill:Expense)=>ReturnType<typeof calculate>;e:TripEvent|undefined;
  setConfirm:Setter<{title:string;description:string;run:()=>void}|null>;edit:(bill:Expense)=>void;me:string;shared:boolean;
  rec:RecordT;user:string;busy:boolean;openSupplierPayment:(bill:Expense)=>void;removeExpenseFromList:(bill:Expense)=>void;
  can:(permission:Permission)=>boolean;duplicateExpense:(bill:Expense)=>void;setTemplateSource:Setter<Expense|null>;
  name:(person:string)=>string;fmt:(amount:number)=>string;settlementRowsByBill:Map<string,BillSettlement[]>;canViewGroup:boolean;
  switchSpace:(next:Space,activity?:string)=>void;
};

export function renderExpenseRows(ctx:ExpenseRowsContext,list:Expense[],personalOnly=false,expanded=false,closePreview?:()=>void){
  const tr:Tr=ctx.tr||((text,vars)=>vars?text.replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??'')):text);
  const {billCalc,e,setConfirm,edit,me,shared,rec,user,busy,openSupplierPayment,removeExpenseFromList,can,duplicateExpense,setTemplateSource,name,fmt,settlementRowsByBill,canViewGroup,switchSpace}=ctx;
    return list.map((b) => {
      const c = billCalc(b);
      const linkedPayment = e!.payments
        .filter((p) => !p.deleted)
        .flatMap((p) => p.allocations || [])
        .filter((a) => a.expense === b.id)
        .reduce((sum, a) => sum + a.amount, 0);
      const requestEdit=()=>linkedPayment?setConfirm({title:"Reopen this settled expense?",description:"You can edit it safely. Its recorded repayment stays linked to this expense and will never reduce newer expenses.",run:()=>edit(b)}):edit(b);
      const consumers = Array.from(new Set(b.items.flatMap((item) => item.people)));
      const shownAmount = personalOnly ? c.consumed[me] || 0 : c.cashTotal;
      const actions = (<div className="checks expense-record-actions">
            {!shared&&billCalc(b).effectivePaymentStatus==='postpaid'&&allowed(rec.permissions,"expense",user,b)&&<button className="primary" disabled={busy} onClick={()=>{closePreview?.();openSupplierPayment(b)}}>{tr('Record business payment')}</button>}
            {b.paidOn&&<small>{trNow('Business paid ·')}{' '}{b.paidOn}</small>}
            {!shared && allowed(rec.permissions, "expense", user, b) && (
              <button className="secondary" onClick={()=>{closePreview?.();requestEdit()}}>
                {linkedPayment ? trNow('Reopen to edit') : c.effectivePaymentStatus==='prepaid' ? trNow('Edit business timing') : trNow('Edit')}
              </button>
            )}
            {!shared && allowed(rec.permissions, "deleteExpense", user, b) && (
              <button
                className="text-button danger-text"
                onClick={() => {
                  closePreview?.();
                  removeExpenseFromList(b);
                }}
              >
                {tr('Delete')}
              </button>
            )}
            {!shared && can("addExpense") && (
              <><button className="text-button" onClick={() => {closePreview?.();duplicateExpense(b)}}><Copy size={15}/> {tr('Duplicate')}</button><button className="text-button" onClick={()=>{closePreview?.();setTemplateSource(b);edit(b)}}>{tr('Save to Quick Picks')}</button></>
            )}
          </div>);
      return (
        <details open={expanded||undefined} className="bill-detail expense-card" key={b.id}>
          <summary onClick={event=>{if(expanded)event.preventDefault()}}>
            <span className="expense-summary-main">
              <span className="expense-icon" data-category={b.category}><Receipt size={18} /></span>
              <span className="expense-card-copy">
                <b>{b.merchant}</b>
                <span className="expense-meta">
                  <span className="category-chip">{tr(b.category)}</span>
                  <span>{b.cancellation?trNow('Cancelled · refund pending {v1}',{v1:money(c.refundDue,b.currency)}):c.effectivePaymentStatus === "postpaid" ? trNow('Supplier balance {v1}',{v1:money(c.supplierRemaining,b.currency)}) : c.effectivePaymentStatus === "prepaid" ? trNow('Paid in advance · not used yet') : b.agong ? trNow('Paid by Agong') : b.treat ? trNow('Treat by {v1}',{v1:name(b.treat)}) : trNow('Paid by {v1}',{v1:[...new Set((b.supplierPayments||b.payers).map((p) => name(p.person)))].join(", ")})}</span>
                  <span><Users size={14} /> {consumers.length} {consumers.length === 1 ? trNow('person') : trNow('people')}</span>
                </span>
              </span>
            </span>
            <span className="expense-amount">
              <b>{personalOnly ? fmt(shownAmount) : money(shownAmount, b.currency)}</b>
              {personalOnly && <small className="my-share-label">{tr('My share')}</small>}
              {!personalOnly && linkedPayment > 0 && <small className="settled-label"><CheckIcon size={13} /> {tr('Repayment linked')}</small>}
              {!personalOnly && !linkedPayment && <small>{tr('View details')}</small>}
            </span>
          </summary>
          <div className="expense-detail-body">
          {closePreview&&actions}
          <ExpenseSettlementHint bill={b} result={c} rows={settlementRowsByBill.get(b.id)||[]} onReview={!shared&&allowed(rec.permissions,"expense",user,b)?()=>{closePreview?.();requestEdit()}:undefined}/>
          {b.activity&&canViewGroup&&e!.activities.some(a=>a.id===b.activity)&&<button className="linked-activity-button" onClick={()=>{closePreview?.();switchSpace('trip',b.activity)}}><MapPinned size={16}/>{' '}{trNow('View linked plan ·')}{' '}{e!.activities.find(a=>a.id===b.activity)?.name}<ArrowRight size={15}/></button>}
          <p>{personalOnly ? trNow('My final consumption') : trNow('Settlement value')} <b>{fmt(personalOnly ? c.consumed[me] || 0 : c.total)}</b></p>
          {b.currency !== e!.settlement && (
            <p className="muted">{trNow('Saved rate: 1')}{' '}{b.currency} = {formatRate(b.rate)} {e!.settlement}
              {b.actual !== null ? ' '+trNow('· Actual card charge used') : ""}
            </p>
          )}
          <h3>{personalOnly ? trNow('My items') : trNow('Items')}</h3>
          {b.items.map((it, i) => ({it,i})).filter(({it})=>!personalOnly || it.people.includes(me)).map(({it,i}) => (
            <p key={it.id}>
              <span>
                {it.name || b.merchant}
                <small>{personalOnly ? trNow('My item share') : it.people.map(name).join(", ")}</small>
              </span>
              <b>{money(personalOnly ? c.lines[i].values[it.people.indexOf(me)] || 0 : c.lines[i].total, b.currency)}</b>
            </p>
          ))}
          {!personalOnly && <><h3>{tr('Final consumption after charges & voucher')}</h3>
          {Object.entries(c.consumed).map(([p, v]) => (
            <p key={p}>
              <span>{name(p)}</span>
              <b>{fmt(v)}</b>
            </p>
          ))}</>}
          {!personalOnly && <><h3>{tr('Cash paid')}</h3>
          {Object.entries(c.paid).map(([p, v]) => (
            <p key={p}>
              <span>{name(p)}</span>
              <b>{fmt(v)}</b>
            </p>
          ))}</>}
          {!personalOnly && c.contribution > 0 && (
            <p>{trNow('Voucher contributed by')}{' '}{name(b.voucherOwner)}{" "}
              <b>{fmt(c.contribution)}</b>
            </p>
          )}
          {!closePreview&&actions}

          </div>
        </details>
      );
    });
}

export type ExpenseFiltersProps={
  e:TripEvent;showSearch:boolean;start:string;setStart:Setter<string>;end:string;setEnd:Setter<string>;cat:string;setCat:Setter<string>;
  payerFilter:string;setPayerFilter:Setter<string>;statusFilter:string;setStatusFilter:Setter<string>;activityFilter:string;setActivityFilter:Setter<string>;
  merchant:string;setMerchant:Setter<string>;setExpenseMine:Setter<boolean>;setPlannerSelection:Setter<{day:string;type:string;mode?:'day'|'bookings'}>;
};

export function ExpenseFilters({e,showSearch,start,setStart,end,setEnd,cat,setCat,payerFilter,setPayerFilter,statusFilter,setStatusFilter,activityFilter,setActivityFilter,merchant,setMerchant,setExpenseMine,setPlannerSelection}:ExpenseFiltersProps){
  const {tr}=useTr();
  return (<section className="filters expense-filters">
                      <span className="filter-label"><SlidersHorizontal size={17} /> {tr('Filter')}</span>
                      <Field label={tr("From")}>
                        <input
                          type="date"
                          value={start}
                          onChange={(v) => setStart(v.target.value)}
                        />
                      </Field>
                      <Field label={tr("To")}>
                        <input
                          type="date"
                          value={end}
                          onChange={(v) => setEnd(v.target.value)}
                        />
                      </Field>
                      <Field label={tr("Category")}>
                        <Pick
                          label={tr("Category")}
                          value={cat}
                          options={["All", ...categories]}
                          onChange={setCat}
                        />
                      </Field>
                      <Field label={tr("Paid by")}><Pick label={tr("Paid by")} value={payerFilter} options={[{id:'',name:'Anyone'},...e.people]} onChange={setPayerFilter}/></Field><Field label={tr("Payment timing")}><Pick label={tr("Payment timing")} value={statusFilter} options={[{id:'All',name:'All statuses'},{id:'paid',name:'Paid'},{id:'postpaid',name:"Business unpaid"},{id:'prepaid',name:"Business paid in advance"}]} onChange={setStatusFilter}/></Field>
                      {e.kind==='trip'&&<Field label={tr("Trip activity")}><Pick label={tr("Trip activity")} value={activityFilter} options={[{id:'',name:'All activities'},...e.activities.map(a=>({id:a.id,name:a.name}))]} onChange={setActivityFilter}/></Field>}
                      {showSearch&&<Field label={tr("Merchant")}><input value={merchant} onChange={event=>setMerchant(event.target.value)} placeholder={tr("Search merchants")}/></Field>}
                      <button
                        className="text-button"
                        onClick={() => {
                          setExpenseMine(false);setPayerFilter("");setStatusFilter("All");setPlannerSelection({day:"",type:"All"});setActivityFilter("");
                          setStart("");
                          setEnd("");
                          setCat("All");
                          setMerchant("");
                        }}
                      >
                        {tr('Reset')}
                      </button>
                    </section>);
}
