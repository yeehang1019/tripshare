'use client';
import {useTr} from './space-lang';
import SettlementCalculation from './settlement-calculation';
import SettlementPayments from './settlement-payments';
import {Bell,Wallet} from 'lucide-react';
import {SettlementExport} from './collaboration';
import {money,Expense,Event as TripEvent,PairCalculation,DebtClaim,Payment} from '@/lib/ledger';
import {finalDueLines} from '@/lib/settlement-display';
import {Dispatch,SetStateAction,RefObject} from 'react';
import {RecordT} from './trip-types';
import type {Tr} from '@/lib/space-i18n';

// Extracted from TripApp unchanged: the values the markup used to close over are passed in ctx.
export type SettlementContext={
  tr?:Tr;
  setSettlementScope:Dispatch<SetStateAction<"mine" | "everyone">>;
  settlementScope:"mine" | "everyone";
  settlementCount:number;
  settlementBillFilter:string;
  settlementReviews:PairCalculation[];
  settlementDirection:"all" | "owe" | "owed";
  name:(p: string) => string;
  me:string;
  selectedSettlementBill:Expense | undefined;
  setSettlementBillFilter:Dispatch<SetStateAction<string>>;
  visibleTransfers:{ from: string; to: string; amount: number; }[];
  isMember:boolean;
  navigate:(next: string, direction?: "all" | "owe" | "owed") => void;
  sum:{ people: { [k: string]: { consumed: number; paid: number; responsible: number; contribution: number; balance: number; unpaid: number; prepaid: number; }; }; total: number; transfers: { from: string; to: string; amount: number; }[]; calculations: PairCalculation[]; claims: DebtClaim[]; } | null;
  e:TripEvent;
  rec:RecordT;
  authenticatedSession:string;
  whatsapp:(text: string) => void;
  shareText:() => string;
  can:(p: "addExpense" | "editOwn" | "editAll" | "settle" | "plan" | "members" | "export" | "viewAll") => boolean;
  shared:boolean;
  allGroupsLoaded:boolean;
  loadAcrossGroups:() => Promise<void>;
  crossGroupBalances:{ id: string; name: string; kind: "trip" | "daily"; currency: string; member: string; consumed: number; paid: number; unpaid: number; prepaid: number; pay: number; receive: number; }[];
  allGroupsBusy:boolean;
  crossGroupTotals:[string, { pay: number; receive: number; }][];
  choose:(id: string) => void;
  unselectedOwnerGroups:number;
  records:RecordT[];
  setSelectedSettlement:Dispatch<SetStateAction<string>>;
  busy:boolean;
  fmt:(n: number) => string;
  load:(force?: boolean, groupOverride?: string | undefined) => Promise<any>;
  groupMemory:RefObject<Map<string, { record: RecordT; etag: string; }>>;
  visiblePayments:Payment[];
  ask:(title: string, description: string, action: string, entityId: string) => void;
};

export function renderSettlement(ctx:SettlementContext){
  const {setSettlementScope,settlementScope,settlementCount,settlementBillFilter,settlementReviews,settlementDirection,name,me,selectedSettlementBill,setSettlementBillFilter,visibleTransfers,isMember,navigate,sum,e,rec,authenticatedSession,whatsapp,shareText,can,shared,allGroupsLoaded,loadAcrossGroups,crossGroupBalances,allGroupsBusy,crossGroupTotals,choose,unselectedOwnerGroups,records,setSelectedSettlement,busy,fmt,load,groupMemory,visiblePayments,ask}=ctx;
  const tr:Tr=ctx.tr||((text,vars)=>vars?text.replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??'')):text);
  const canChooseScope=!isMember&&!shared&&!!rec.person&&e.people.some(p=>p.id===rec.person);
  const others=sum!.transfers.filter(t=>t.from!==me&&t.to!==me);
  return (
                  <section className="settlement-page settle-v2">
                    <div className="settlement-hero">
                      <div>
                        <p className="eyebrow">{settlementScope === "mine" ? tr("MY SETTLEMENT") : tr("Payments to settle")}</p>
                        <h2>{settlementCount ? tr("Settle up") : settlementBillFilter ? tr("No payments for this bill") : settlementReviews.length ? tr("Check recorded payments") : settlementScope === "mine" ? settlementDirection==='owe'?tr("You have no payments to make."):settlementDirection==='owed'?tr("No one owes you a payment."):tr("{name} has nothing left to settle.",{name:name(me)}) : tr("Everyone is settled.")}</h2>
                        <div className="settlement-bill-scope">
                          <span role="status">{settlementBillFilter?tr("Bill: {name}",{name:selectedSettlementBill?.merchant||tr("Selected bill")}):""}</span>
                          {settlementBillFilter&&<button type="button" className="text-button" onClick={()=>setSettlementBillFilter("")}>{tr("Clear bill filter")}</button>}
                        </div>
                        <p className={visibleTransfers.length?"settlement-summary-note":""}>{!visibleTransfers.length&&settlementReviews.length ? tr("Check the recorded payments below before paying again.") : ""}</p>
                      </div>

                    </div>
                    {canChooseScope&&<div className="settle-scope" role="group" aria-label={tr("Settlement view")}><button type="button" aria-pressed={settlementScope==="mine"} onClick={()=>{setSettlementScope("mine");setSettlementBillFilter("")}}>{tr("Mine")}</button><button type="button" aria-pressed={settlementScope==="everyone"} onClick={()=>setSettlementScope("everyone")}>{tr("Everyone")}</button></div>}
                    {sum!.calculations.some(c=>(settlementScope==='everyone'||c.from===me||c.to===me)&&(c.unappliedForward||c.unappliedReverse))&&<section className="panel"><h3>{tr('Payments to check')}</h3><p>{tr("A recorded payment no longer matches its original bill. It hasn't reduced a newer bill. Check it before paying again.")}</p>{sum!.calculations.filter(c=>(settlementScope==='everyone'||c.from===me||c.to===me)&&(c.unappliedForward||c.unappliedReverse)).map(c=><SettlementCalculation key={JSON.stringify([c.from,c.to])} calculation={c} currency={e.settlement}/>)}</section>}
<div className="settlement-layout">
                    <div className="settlement-current">
                      <SettlementPayments billFilter={settlementBillFilter} onBillFilter={setSettlementBillFilter} selfPerson={rec.person} tools={<>                      <button className="secondary" aria-label={tr("Prepare WhatsApp summary")} onClick={() => whatsapp(shareText())}><Bell size={17}/><span className="settlement-share-desktop">{tr("Prepare WhatsApp summary")}</span><span className="settlement-share-mobile">{tr("Share")}</span></button>
                    
                    {(rec.owner||can('export'))&&<SettlementExport billId={settlementBillFilter} event={e} transfers={visibleTransfers} reviewPairs={sum!.calculations} person={settlementScope==="mine"?me:undefined}/>}
                    {!shared && <details className="panel cross-group-summary cross-group-compact" aria-label={tr("Payments across Trip and Money")} onToggle={event=>{if(event.currentTarget.open&&!allGroupsLoaded)loadAcrossGroups()}}>
                      <summary><Wallet size={18}/><b>{tr('Across all spaces')}</b>{!allGroupsLoaded&&<span>{tr('Open to load totals')}</span>}{allGroupsLoaded&&<small>{tr('{n} spaces',{n:crossGroupBalances.length})}</small>}</summary><div className="cross-space-body">
                      {!allGroupsLoaded?<p><button className="secondary" disabled={allGroupsBusy} onClick={loadAcrossGroups}>{allGroupsBusy?tr('Loading totals…'):tr('Load totals')}</button></p>:crossGroupTotals.length ? <>
                        <div className="cross-space-currencies">{crossGroupTotals.map(([currency,total])=><div className="cross-space-currency" key={currency}><b>{currency}</b><dl><div><dt>{tr('Pay')}</dt><dd>{money(total.pay,currency)}</dd></div><div><dt>{tr('Receive')}</dt><dd>{money(total.receive,currency)}</dd></div></dl></div>)}</div>
                        <div className="cross-space-rows">{crossGroupBalances.map(group=><button className="cross-space-row" key={group.id} onClick={()=>{if(group.id!==rec.id)choose(group.id);else document.querySelector('.settlement-current')?.scrollIntoView({behavior:'smooth'})}}><span><b>{group.name}</b><small>{group.kind==='daily'?tr('Money'):tr('Trip')} · {group.member}</small></span><span><small>{tr('Pay')} <b>{money(group.pay,group.currency)}</b></small><small>{tr('Receive')} <b>{money(group.receive,group.currency)}</b></small></span></button>)}</div>
                      </> : <p className="muted">{tr("Choose your name in each Trip or Money space to see your totals.")}</p>}
                      {allGroupsLoaded&&unselectedOwnerGroups>0&&<details className="cross-space-warning"><summary>{tr('Incomplete total · {n} spaces excluded',{n:unselectedOwnerGroups})}</summary><p>{tr('Confirm your own member in Profile for:')} {records.filter(r=>!r.person).map(r=>r.data.name).join(', ')}.</p></details>}</div>
                    </details>}
                    </>} person={settlementScope==='mine'?me:undefined} others={settlementScope==='mine'&&!settlementBillFilter?{count:others.length,amount:others.reduce((n,t)=>n+t.amount,0)}:undefined} onScope={canChooseScope?()=>setSettlementScope('everyone'):undefined} onSelect={t=>setSelectedSettlement(JSON.stringify([t.from,t.to]))} owner={rec.owner} key={rec.id+settlementScope+settlementDirection} event={e} group={rec.id} revision={rec.revision} session={authenticatedSession} transfers={visibleTransfers} claims={sum!.claims} calculations={sum!.calculations} canRecord={can('settle')} disabled={busy} onRemind={(t,b)=>whatsapp(`${e.name}${b?' · '+b.title:''}\n${finalDueLines([t],name,fmt)}\nPlease check the shared event for the current balance.`)} onRefresh={async()=>{const ok=await load(true);return ok?groupMemory.current.get(rec.id)?.record||false:false}}/>

                    </div>
                    <div className="panel settlement-side">
                      <details className="settlement-net-balances" open={settlementScope === "everyone"}>
                      <summary><Wallet size={18} aria-hidden="true"/>{settlementScope === "mine" ? tr("Your net balance in this space") : tr("Space net balances")}</summary>
                      {Object.entries(sum!.people).filter(([p])=>settlementScope === "everyone" || p === me).map(([p, v], _i, shown) => (
                        <div className="balance-row" key={p}>
                          <span className="avatar">{name(p).slice(0,2)}</span>
                          <span>{name(p)}</span>
                          <b className={v.balance < 0 ? "owes" : v.balance > 0 ? "receives" : "zero"}>
                            {v.balance < 0 ? tr("Pays")+" " : v.balance > 0 ? tr("Receives")+" " : tr("Settled")+" "}
                            {fmt(Math.abs(v.balance))}
                          </b>
                          <i className={"balance-bar "+(v.balance < 0 ? "owes" : v.balance > 0 ? "receives" : "zero")} aria-hidden="true"><i style={{width:(100*Math.abs(v.balance)/Math.max(1,...shown.map(([,x])=>Math.abs(x.balance))))+"%"}}/></i>
                        </div>
                      ))}
                      </details>
                      <details className="payment-history">
                        <summary>{tr('Past payments')} · {visiblePayments.length}</summary>
                      {visiblePayments
                        .slice()
                        .reverse()
                        .map((p) => (
                          <div className="split-row" key={p.id}>
                            <span>
                              {name(p.from)} → {name(p.to)}
                              <small>
                                {p.date} ·{" "}
                                {p.deleted
                                  ? tr("Reversed")
                                  : p.allocations?.length && p.allocations.every((a) => e.expenses.find((b) => b.id === a.expense)?.deleted)
                                    ? tr("Linked expense removed")
                                  : p.note || tr("Recorded payment")}
                                {p.createdBy ? " · " + p.createdBy : ""}
                              </small>
                            </span>
                            <b>{fmt(p.amount)}</b>
                            {!p.deleted && can("settle") && (
                              <button
                                className="text-button"
                                onClick={() =>
                                  ask(
                                    tr("Undo this recorded payment?"),
                                    tr("This record will stay in history, but it will stop reducing what's owed. Undoing it doesn't send money back."),
                                    "undoPayment",
                                    p.id,
                                  )
                                }
                              >
                                {tr('Undo')}
                              </button>
                            )}
                          </div>
                        ))}
                      {!visiblePayments.length && (
                        <p className="muted">{tr("No payments recorded yet.")}</p>
                      )}
                      </details>
                    </div>
                    </div>

                  </section>
                );
}
