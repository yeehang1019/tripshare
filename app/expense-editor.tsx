"use client";
import {useTr,trNow} from './space-lang';
import AnimatedAmount from './animated-amount';
import {MemberAvatar} from './member-avatar';
import {SheetDragHandle} from './swipe-reveal';
import {CopyError} from "./copy-feedback";
import {userError} from '@/lib/ui-copy';
import { useState,useMemo,useEffect,useId,useRef,useCallback } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {Event,Expense,Item,blankItem,calculate,agongBalance,duplicateFingerprint,categories,currencies,money} from "@/lib/ledger";
import {outstandingClaims} from '@/lib/ledger';
import {formatRate,evenPercents,usableRate} from '@/lib/amount-expression';
import { Pick, Field, Amount, Check, People, AmountIssues, RateInput } from "./trip-controls";
import { X, UsersRound, Sparkles, ArrowRight, Utensils, Car, Ticket, ShoppingBag, ShoppingBasket, BedDouble, Receipt } from "lucide-react";
function EditRow({label,summary,defaultOpen,className,children}:{label:string;summary:string;defaultOpen?:boolean;className?:string;children:React.ReactNode}){const [open,setOpen]=useState(!!defaultOpen);return <div className={`edit-row ${className||''}`}><button type="button" className="edit-row-head" aria-expanded={open} onClick={()=>setOpen(o=>!o)}><span>{label}</span><b>{summary}</b><span className="edit-row-chev" aria-hidden="true">{open?'⌃':'›'}</span></button><div className="edit-row-body" hidden={!open}>{children}</div></div>}
export default function ExpenseEditor({
  event: e,
  initial,
  selfPerson,
  busy,
  onSave,
  onCancel,
  stickyActions=false,
  draftScope,
  draftRevision=0,
  onDirty,
  quickPicks,
  onPreset,
}: {
  event: Event;
  initial: Expense;
  selfPerson?:string;
  busy: boolean;
  onSave: (b: Expense) => Promise<boolean>;
  onCancel: () => void;
  stickyActions?:boolean;
  draftScope?:string;
  draftRevision?:number;
  onDirty?:(dirty:boolean)=>void;
  quickPicks?:React.ReactNode;
  onPreset?:(expense:Expense)=>void;
}) {
  const chargeId=useId();
  const {tr}=useTr();
  const [b, set] = useState(initial),
    [confirmed, setConfirmed] = useState(false);
  // Amount fields that still contain text we could not read block saving.
  const [badAmounts, setBadAmounts] = useState<string[]>([]);
  const reportAmount = useCallback((key: string, invalid: boolean) => setBadAmounts(list => invalid ? (list.includes(key) ? list : [...list, key]) : list.filter(x => x !== key)), []);
  // A foreign currency without a saved space rate must not silently use 1:1.
  const savedRate = (currency: string) => currency === e.settlement ? 1 : usableRate(e.rates[currency]);
  const [rateConfirmed, setRateConfirmed] = useState(() => initial.currency === e.settlement || !!savedRate(initial.currency) || initial.actual !== null || (initial.rate > 0 && initial.rate !== 1) || e.expenses.some(x => x.id === initial.id));
  useEffect(()=>{onDirty?.(JSON.stringify(b)!==JSON.stringify(initial));return()=>onDirty?.(false)},[b,initial]);
  const edit = e.expenses.some((x) => x.id === b.id);
  const update = (patch: Partial<Expense>) => {
    const next={...b,...patch};
    if(patch.paymentStatus&&patch.paymentStatus!=='paid')delete next.paidOn;
    if(patch.currency!==undefined&&patch.currency!==b.currency)setRateConfirmed(patch.currency===e.settlement||!!savedRate(patch.currency));
    else if(patch.rate!==undefined||(patch.actual!==undefined&&patch.actual!==null))setRateConfirmed(true);
    else if(patch.actual===null&&b.actual!==null&&next.currency!==e.settlement&&next.rate===1&&!savedRate(next.currency))setRateConfirmed(false);
    onDirty?.(JSON.stringify(next)!==JSON.stringify(initial));
    set(next);
    setConfirmed(false);
  };
  const item = (index: number, patch: Partial<Item>) =>
    update({
      items: b.items.map((x, i) => (i === index ? { ...x, ...patch } : x)),
    });
  const selectPayer=(person:string)=>update({agong:undefined,payers:b.payers.length?b.payers.map((payer,index)=>index===0?{...payer,person}:payer):[{person,amount:-1}]});
  const fund=e.agong?agongBalance(e,b.id):null;
  let c: ReturnType<typeof calculate> | null = null,
    error = "";
  try {
    c = calculate(b, e.settlement);
  } catch (err) {
    error = (err as Error).message;
    if (error === "Calculated total does not match receipt total") {
      try {
        c = calculate({ ...b, receipt: null }, e.settlement);
        error = `Calculated ${money(c.cashTotal,b.currency)} · Receipt ${money(b.receipt!,b.currency)} · Difference ${money(c.cashTotal-b.receipt!,b.currency)}. Check item prices and tax/service selections.`;
      } catch (previewError) {
        error += `. ${(previewError as Error).message}`;
      }
    }
  }
  if(b.agong&&c&&!error){
    if(!fund)error=tr('Set up Agong before using it to pay.');
    else if(b.currency!==fund.currency)error=tr('Set the expense currency to {currency} to pay with Agong.',{currency:fund.currency});
    else if(c.cashTotal>fund.balance)error=tr('Agong has insufficient funds for this expense.');
  }
  // Preview only: the canonical ledger replays this single bill with no payments.
  let billShares: { from: string; to: string; amount: number }[] | null = null;
  if (c && c.settlementReady) {
    try {
      const pairs = new Map<string, { from: string; to: string; amount: number }>();
      for (const claim of outstandingClaims({ ...e, expenses: [b], payments: [] })) {
        const key = claim.from + "\u0000" + claim.to, row = pairs.get(key) || { from: claim.from, to: claim.to, amount: 0 };
        row.amount += claim.amount; pairs.set(key, row);
      }
      billShares = [...pairs.values()].filter(t => t.amount > 0);
    } catch { billShares = null; }
  }
  const duplicateKeys=useMemo(()=>e.expenses.filter(x=>!x.deleted&&x.id!==initial.id).map(x=>{try{return {id:x.id,key:duplicateFingerprint(x,e.settlement)}}catch{return {id:x.id,key:''}}}),[e.expenses,e.settlement,initial.id]);
  const [duplicateApproved,setDuplicateApproved]=useState('');
  let fingerprint='';try{fingerprint=duplicateFingerprint(b,e.settlement)}catch{}
  const duplicates=duplicateKeys.filter(x=>x.key&&x.key===fingerprint);
  const name = (id: string) => e.people.find((p) => p.id === id)?.name || id;
  const setPeople = (i: number, people: string[]) =>
    item(i, { people, weights: people.map(() => 1), split: "equal" });
  const discountItemIds = b.discountItems?.length
    ? b.discountItems
    : b.items.map((x) => x.id);
  const setDiscountItem = (id: string, selected: boolean) => {
    const next = selected
      ? [...new Set([...discountItemIds, id])]
      : discountItemIds.filter((x) => x !== id);
    if (!next.length) return;
    update({
      discountItems:
        next.length === b.items.length ? [] : next,
    });
  };
  useEffect(()=>{if(edit||!initial.merchant||typeof document==='undefined'||matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motionMode==='battery')return;const nodes=[...document.querySelectorAll<HTMLElement>('.expense-editor .hero-amount input,.expense-editor input[data-save-target="name"]')];const animations=nodes.map((node,i)=>node.animate([{filter:'brightness(1)'},{filter:'brightness(1.15)'},{filter:'brightness(1)'}],{duration:360,delay:i*35,easing:'linear(0,.1,.3,.52,.71,.85,.94,.985,1.006,1)'}));return()=>animations.forEach(a=>a.cancel())},[initial.id]);
  const rateNeedsConfirm=b.currency!==e.settlement&&b.actual===null&&!rateConfirmed;
  const saveDisabled=busy ||
            badAmounts.length>0 ||
            rateNeedsConfirm ||
            (duplicates.length>0&&duplicateApproved!==fingerprint) ||
            !c ||
            !!error ||
            !b.merchant.trim() ||
            (b.mode === "itemized" && b.receipt === null) ||
            (edit && !confirmed);
  const editorRoot=useRef<HTMLDivElement>(null);
  const saveIssue=badAmounts.length
    ? {message:tr('Fix the amount that could not be read.'),target:'amount-input',action:tr('Go to amount')}
    : !b.merchant.trim()
    ? {message:tr('Enter an expense name.'),target:'name',action:tr('Go to name')}
    : rateNeedsConfirm
    ? {message:tr('Enter the {a} → {b} exchange rate.',{a:b.currency,b:e.settlement}),target:'rate',action:tr('Go to exchange rate')}
    : b.mode==='itemized'&&b.receipt===null
      ? {message:tr('Enter the receipt total.'),target:'receipt',action:tr('Go to receipt total')}
      : error
        ? {message:tr('Check the calculation before saving.'),target:'calculation',action:tr('Review calculation')}
        : edit&&!confirmed
          ? {message:tr('Confirm that you reviewed the updated split.'),target:'split',action:tr('Go to confirmation')}
          : duplicates.length&&duplicateApproved!==fingerprint
            ? {message:tr('Review the possible duplicate.'),target:'duplicate',action:tr('Go to duplicate')}
            : null;
  function goToSaveIssue(){
    if(!saveIssue)return;
    const destination=editorRoot.current?.querySelector<HTMLElement>(`[data-save-target="${saveIssue.target}"]`);
    const focusTarget=destination?.matches('input,[tabindex]')?destination:destination?.querySelector<HTMLElement>('input,button,[tabindex]');
    destination?.scrollIntoView({block:'center',inline:'nearest'});
    focusTarget?.focus({preventScroll:true});
  }
  return (
    <AmountIssues.Provider value={reportAmount}><div ref={editorRoot} className="entry-grid" onKeyDownCapture={event=>{if(event.key==="Escape"&&!event.defaultPrevented&&!event.nativeEvent.isComposing){event.preventDefault();event.stopPropagation();onCancel()}}}>
      <SheetDragHandle onClose={onCancel}/><div className="editor-content-grid"><section className={`panel expense-editor ${b.mode}`}>
        <div className="editor-form-header"><div className="section-title">
          <h2>{edit ? tr("Edit expense") : tr("Add expense")}</h2>
          <button className="icon-button editor-close" aria-label={tr("Close")} onClick={onCancel}><X size={18}/></button>
        </div>
        <Tabs className="editor-entry-mode"
          value={b.mode}
          onValueChange={(v) => {
            if (v === "itemized" || b.items.length === 1) {
              const mode = v as "simple" | "itemized";
              update({
                mode,
                items: b.items,
              });
            }
          }}
        >
          <TabsList aria-label={tr("Entry type")}>
            <TabsTrigger value="simple" disabled={b.items.length>1} title={b.items.length>1?tr("Keep one item to use Quick entry."):undefined}>{tr('Quick entry')}</TabsTrigger>
            <TabsTrigger value="itemized">{tr('Itemized bill')}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="hero-amount" data-save-target="receipt"><Field label={b.mode==='simple'?tr('Amount ({currency})',{currency:b.currency}):tr('Receipt total ({currency})',{currency:b.currency})}><Amount primary value={b.mode==='simple'?b.items[0].amount:b.receipt} currency={b.currency} onChange={amount=>b.mode==='simple'?item(0,{amount:amount||0}):update({receipt:amount})}/></Field>{b.currency!==e.settlement&&<p className="converted-hint" role="status">{rateNeedsConfirm?<>{tr('Enter the exchange rate under More options to see the {currency} value.',{currency:e.settlement})}</>:c?<>≈ {money(c.total,e.settlement)} · 1 {b.currency} = {formatRate(b.rate)} {e.settlement}</>:null}</p>}</div></div>

        
        <div className="entry-step-heading">
          <span>1</span>
          <div><b>{tr('Expense details')}</b><small>{tr('What was paid, and when?')}</small></div>
        </div>
        <div className="fields expense-details-fields">

          <Field label={tr("What was it for?")} error={!b.merchant.trim()&&JSON.stringify(b)!==JSON.stringify(initial)?tr("Enter an expense name."):undefined}>
            <input
              data-save-target="name"
              value={b.merchant}
              placeholder={tr("Toll, 7-Eleven…")}
              onChange={(v) => {
                const text = v.target.value,
                  previous = e.expenses
                    .slice()
                    .reverse()
                    .find(
                      (x) => x.merchant.toLowerCase() === text.toLowerCase(),
                    );
                update({
                  merchant: text,
                  ...(previous
                    ? {
                        category: previous.category,
                        tax: previous.tax,
                        service: previous.service,
                        taxService: previous.taxService,
                      }
                    : {}),
                });
              }}
            />
          </Field>
          <Field label={tr("Date")} error={!b.date?tr("Choose a valid date."):undefined}>
            <input
              type="date"
              value={b.date}
              onChange={(v) => update({ date: v.target.value })}
            />
          </Field>
          <EditRow className="xr-payer" label={b.supplierPayments?tr("Default payer for new business payments"):b.paymentStatus === 'postpaid' ? tr("Will be paid by") : tr("Paid by")} summary={b.agong?'Agong':b.payers.length>1?tr('{n} people',{n:b.payers.length}):name(b.payers[0]?.person||'')} defaultOpen={!!b.agong||b.payers.length>1||(b.paymentStatus||'paid')!=='paid'||!!b.supplierPayments}>
            <div className="payer-avatar-row" aria-label={tr("Who paid?")}>{e.people.map(p=><button type="button" className="payer-chip secondary" key={p.id} aria-pressed={b.payers[0]?.person===p.id} onClick={()=>selectPayer(p.id)}><MemberAvatar id={p.id} name={p.name}/><span>{p.name}</span></button>)}</div>
            <span className="payer-select-alternative"><Pick
              label={b.paymentStatus === 'postpaid' ? tr("Planned business payer") : tr("Paid by")}
              value={b.payers[0]?.person || ""}
              options={e.people}
              onChange={selectPayer}
            /></span>
            {fund&&<button type="button" className="secondary agong-payer" aria-pressed={!!b.agong} disabled={!b.agong&&((b.paymentStatus||'paid')!=='paid'||!!b.supplierPayments||!!b.payLater||!!b.refunds?.length||!!b.cancellation||b.voucherContribution)} onClick={()=>update({agong:true,payers:[]})}>{trNow('Agong（阿公钱） ·')}{' '}{fund.currency}</button>}
            {b.agong&&fund&&c&&b.currency===fund.currency&&c.cashTotal<=fund.balance&&<small>{tr('Agong balance')} {money(fund.balance,fund.currency)} → {money(fund.balance-c.cashTotal,fund.currency)}</small>}
          </EditRow>
        </div>
        <section className="editor-category-section"><h3>{tr('Category')}</h3><div className="editor-category-chips" role="group" aria-label={tr("Expense category")}>{categories.map(category=>{const Icon=({Food:Utensils,Transport:Car,Activity:Ticket,Shopping:ShoppingBag,Grocery:ShoppingBasket,Accommodation:BedDouble} as Record<string,typeof Receipt>)[category]||Receipt;return <button type="button" className="secondary" key={category} aria-pressed={b.category===category} onClick={()=>update({category})}><Icon size={20}/><span>{tr(category)}</span></button>})}</div></section>
        {b.items.map((it, i) => (
          <div key={it.id} className="item">
            <div className="fields">
              {b.mode === "itemized" && (
                <Field label={tr('Item {n}',{n:i + 1})}>
                  <input
                    value={it.name}
                    placeholder={tr("Item name")}
                    onChange={(v) => item(i, { name: v.target.value })}
                  />
                </Field>
              )}
              {b.mode === "itemized" && <Field label={tr('Price ({currency}) · try 40+10',{currency:b.currency})}>
                <Amount
                  value={it.amount}
                  currency={b.currency}
                  onChange={(v) => item(i, { amount: v || 0 })}
                />
              </Field>}
            </div>
            <EditRow className="xr-split" label={tr("Split with")} summary={tr(it.split==='equal'?'Equally':it.split==='amount'?'By amount':it.split==='shares'?'By shares':'By percentage')+' · '+tr(it.people.length===1?'{n} person':'{n} people',{n:it.people.length})} defaultOpen={b.mode==='itemized'||it.split!=='equal'}>
            <b>{trNow('Split with ·')}{' '}{it.people.length}</b>
            <People
              quickLabels amounts={b.mode==='simple'?c?.consumed:c?Object.fromEntries((c.lines[i]?.people||[]).map((id,j)=>[id,c!.lines[i].values[j]])):undefined} currency={b.mode==='simple'?e.settlement:b.currency}
              people={e.people}
              selected={it.people}
              primaryPerson={selfPerson}
              onChange={(people) => setPeople(i, people)}
            />
            <div className="checks">
              {i > 0 && (
                <button
                  className="text-button"
                  onClick={() => setPeople(i, [...b.items[i - 1].people])}
                >
                  <Sparkles size={15}/> {tr('Same as previous')}
                </button>
              )}
              {e.groups.map((g) => (
                <button
                  className="text-button"
                  key={g.id}
                  onClick={() => setPeople(i, g.people)}
                >
                  <UsersRound size={15}/> {g.name}
                </button>
              ))}
              {b.items.length > 1 && (
                <button
                  className="text-button danger-text"
                  onClick={() =>
                    update({
                      items: b.items.filter((_, j) => j !== i),
                      discountItems: b.discountItems?.filter(
                        (id) => id !== it.id,
                      ),
                    })
                  }
                >
                  {tr('Remove item')}
                </button>
              )}
            </div>
            {b.mode === "itemized" && <div className="checks item-charge-checks">
              <Check
                label={tr("Tax applies to this item")}
                checked={it.tax}
                onChange={(tax) => item(i, { tax })}
              />
              <Check
                label={tr("Service applies to this item")}
                checked={it.service}
                onChange={(service) => item(i, { service })}
              />
            </div>}
            <details>
              <summary>{tr('Adjust split or add item discount')}</summary>
              <div className="fields">
                <Field label={tr("Split")}>
                  <Pick
                    label={tr("Split")}
                    value={it.split}
                    options={[
                      { id: "equal", name: tr("Equal") },
                      { id: "amount", name: tr("By amount") },
                      { id: "shares", name: tr("By shares") },
                      { id: "percent", name: tr("By percentage") },
                    ]}
                    onChange={(split) =>
                      item(i, {
                        split: split as any,
                        weights: split === "percent" ? evenPercents(it.people.length) : it.people.map(() => 1),
                      })
                    }
                  />
                </Field>
                <Field label={tr("Item discount")}>
                  <Amount
                    value={it.discount}
                    currency={b.currency}
                    onChange={(v) => item(i, { discount: v || 0 })}
                  />
                </Field>
              </div>
              {it.split !== "equal" && (
                <div className="fields">
                  {it.people.map((p, k) => (
                    <Field
                      key={p}
                      label={name(p) + (it.split === "percent" ? " %" : "")}
                    >
                      {it.split === "amount" ? (
                        <Amount
                          value={it.weights[k] || 0}
                          currency={b.currency}
                          onChange={(v) =>
                            item(i, {
                              weights: it.weights.map((w, j) =>
                                j === k ? v || 0 : w,
                              ),
                            })
                          }
                        />
                      ) : (
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={it.weights[k] || 0}
                          onChange={(v) =>
                            item(i, {
                              weights: it.weights.map((w, j) =>
                                j === k ? Number(v.target.value) : w,
                              ),
                            })
                          }
                        />
                      )}
                    </Field>
                  ))}
                </div>
              )}
              {(it.split === "percent" || it.split === "amount") && <SplitBalance
                kind={it.split}
                assigned={it.weights.slice(0, it.people.length).reduce((a, v) => a + (v || 0), 0)}
                target={it.split === "percent" ? 100 : it.amount}
                currency={b.currency}
                lastName={name(it.people[it.people.length - 1])}
                lastWeight={it.weights[it.people.length - 1] || 0}
                onFill={(rest) => item(i, { weights: it.weights.map((w, j) => j === it.people.length - 1 ? fillWeight(it.split, it.weights.slice(0, j).reduce((a, v) => a + (v || 0), 0), (w || 0) + rest) : w) })}
              />}
              <p className="muted">
                {tr('Custom amounts allocate the price before discounts and charges.')}{trNow('Shares and percentages distribute all associated charges in the same proportions.')}</p>
            </details>
            </EditRow>
          </div>
        ))}
        {b.mode === "itemized" && (
          <button
            className="secondary"
            onClick={() =>
              update({
                items: [...b.items, blankItem(b.items.at(-1)?.people || [])],
              })
            }
          >
            {tr('+ Add item')}
          </button>
        )}
        <details className="advanced-options" open={(b.paymentStatus || 'paid') !== 'paid' || rateNeedsConfirm || undefined}>
          <summary>{tr('More options')} <small>{tr('Currency and exchange rate')}</small></summary><div className="fields">          <Field label={tr("Currency")}>
            <Pick
              label={tr("Currency")}
              value={b.currency}
              options={currencies}
              onChange={(currency) =>
                update({
                  currency,
                  rate: currency === e.settlement ? 1 : e.rates[currency] || 1,
                  actual: null,
                })
              }
            />
          </Field>
</div>        {b.currency !== e.settlement && (
          <div className="fields">
            <div data-save-target="rate" className="rate-pair">
            <Field label={tr('1 {a} = how many {b}?',{a:b.currency,b:e.settlement})}>
              <RateInput value={b.rate} blank={rateNeedsConfirm} onChange={(rate) => update({ rate })}/>
            </Field>
            <Field label={tr('or: 1 {a} = how many {b}?',{a:e.settlement,b:b.currency})}>
              <RateInput value={b.rate ? 1 / b.rate : 0} blank={rateNeedsConfirm} placeholder={tr("e.g. 7.5")} onChange={(inverse) => update({ rate: 1 / inverse })}/>
            </Field>
            </div>
            {!rateNeedsConfirm && c && <p className="muted rate-check" role="status">{money(c.cashTotal, b.currency)} ≈ <b>{money(c.total, e.settlement)}</b></p>}
            {!rateNeedsConfirm && b.actual === null && savedRate(b.currency) > 0 && (b.rate / savedRate(b.currency) > 3 || savedRate(b.currency) / b.rate > 3) && <p className="message error rate-warning" role="alert">{tr('This rate is far from the space’s saved rate (1 {a} = {rate} {b}). Check it isn’t reversed.',{a:b.currency,rate:formatRate(savedRate(b.currency)),b:e.settlement})}</p>}
            <Field label={tr('Actual card total ({currency}) · optional',{currency:e.settlement})}>
              <Amount
                value={b.actual}
                currency={e.settlement}
                onChange={(actual) => update({ actual })}
              />
            </Field>
          </div>
        )}
        <div className="fields">
          
          
          
          
        </div>

        <details>
          <summary>{tr('Charges, discount & voucher')}</summary>
          <div className="fields">
            <label className="field" htmlFor={chargeId+"-tax"}><span>{tr('Tax (%)')}</span>
              <input id={chargeId+"-tax"}
                type="number"
                value={b.tax || ""}
                placeholder="0"
                min="0"
                max="100"
                onChange={(v) => update({ tax: Number(v.target.value) })}
              />
            </label>
            <label className="field" htmlFor={chargeId+"-service"}><span>{tr('Service charge (%)')}</span>
              <input id={chargeId+"-service"}
                type="number"
                value={b.service || ""}
                placeholder="0"
                min="0"
                max="100"
                onChange={(v) => update({ service: Number(v.target.value) })}
              />
            </label>
            <Field label={tr("Bill discount")}>
              <Amount
                value={b.discount}
                currency={b.currency}
                onChange={(v) => update({ discount: v || 0 })}
              />
            </Field>
            <Field label={tr("Voucher")}>
              <Amount
                value={b.voucher}
                currency={b.currency}
                onChange={(v) => update({ voucher: v || 0 })}
              />
            </Field>
            <Field label={tr("Receipt rounding (±)")}>
              <Amount
                negative
                value={b.rounding}
                currency={b.currency}
                onChange={(v) => update({ rounding: v || 0 })}
              />
            </Field>
          </div>
          {b.discount > 0 && b.mode === "itemized" && b.items.length > 1 && (
            <div className="discount-items">
              <p><b>{tr('Apply bill discount to')}</b></p>
              <div className="checks">
                {b.items.map((it, i) => (
                  <Check
                    key={it.id}
                    label={trNow('Item {n}',{n:i+1})+(it.name?' · '+it.name:'')}
                    checked={discountItemIds.includes(it.id)}
                    onChange={(selected) => setDiscountItem(it.id, selected)}
                  />
                ))}
              </div>
              <button
                className="text-button"
                onClick={() => update({ discountItems: [] })}
              >
                {tr('Apply to all items')}
              </button>
              <p className="muted">
                {tr('The discount is shared between selected items according to their prices.')}
              </p>
            </div>
          )}
          <Check
            label={tr("Tax includes service charge")}
            checked={b.taxService}
            onChange={(taxService) => update({ taxService })}
          />
          <p className="muted">
            {tr('Bill discount is allocated by item price before charges. Voucher is applied afterwards. Receipt rounding is separate from cent allocation.')}
          </p>
          {b.voucher > 0 && (
            <>
              <Field label={tr("Voucher provided by")}>
                <Pick
                  label={tr("Voucher owner")}
                  value={b.voucherOwner}
                  options={[{ id: "", name: "Not specified" }, ...e.people]}
                  onChange={(voucherOwner) => update({ voucherOwner })}
                />
              </Field>
              {!b.agong&&<Check
                label={tr("Treat voucher as a reimbursable contribution")}
                checked={b.voucherContribution}
                onChange={(voucherContribution) =>
                  update({ voucherContribution })
                }
              />}
              {!b.voucherContribution && (
                <>
                  <p>{tr('Choose who gets the voucher discount. Leave this blank to share it with everyone on the bill.')}</p>
                  <People
                    people={e.people}
                    selected={b.voucherPeople}
                    onChange={(voucherPeople) => update({ voucherPeople })}
                  />
                  <button
                    className="text-button"
                    onClick={() => update({ voucherPeople: [] })}
                  >
                    {tr('Share with all consumers')}
                  </button>
                </>
              )}
              <p className="muted">
                {tr('Contribution mode credits the provider; it is not counted as cash paid. Otherwise the voucher reduces selected consumers’ cost.')}
              </p>
            </>
          )}
        </details>
        {!b.agong&&<details>
          <summary>{tr('Paid by more than one person')}</summary>
          <p className="muted">
            {tr('Amounts below are in {currency}. Without installment tracking, one payer automatically pays the receipt total.',{currency:b.currency})}
          </p>
          {b.payers.map((p, i) => (
            <div className="fields" key={i}>
              <Field label={tr('Payer {n}',{n:i + 1})}>
                <Pick
                  label={tr("Payer")}
                  value={p.person}
                  options={e.people}
                  onChange={(person) =>
                    update({
                      payers: b.payers.map((x, j) =>
                        j === i ? { ...x, person } : x,
                      ),
                    })
                  }
                />
              </Field>
              <Field label={tr("Amount")}>
                <Amount
                  value={p.amount === -1 ? c?.cashTotal || 0 : p.amount}
                  currency={b.currency}
                  onChange={(v) =>
                    update({
                      payers: b.payers.map((x, j) =>
                        j === i ? { ...x, amount: v || 0 } : x,
                      ),
                    })
                  }
                />
              </Field>
            </div>
          ))}
          <div className="checks">
            <button
              className="secondary"
              onClick={() => {
                const p = e.people.find(
                  (x) => !b.payers.some((y) => y.person === x.id),
                );
                if (!p) return;
                const total = c?.cashTotal || b.receipt || 0;
                const payers = b.payers.map((x) => ({
                  ...x,
                  amount: x.amount === -1 ? 0 : x.amount,
                }));
                update({
                  payers: [
                    ...payers,
                    {
                      person: p.id,
                      amount: Math.max(
                        0,
                        total - payers.reduce((a, x) => a + x.amount, 0),
                      ),
                    },
                  ],
                });
              }}
            >
              {tr('+ Add payer / assign remaining')}
            </button>
            <button
              className="text-button"
              onClick={() =>
                update({ payers: [{ person: b.payers[0].person, amount: -1 }] })
              }
            >
              {tr('Reset to one payer')}
            </button>
          </div>
        </details>}
        {e.kind === "trip" && (
          <div className="fields advanced-link">
            <Field label={tr("Link to itinerary · optional")}>
              <Pick
                label={tr("Activity")}
                value={b.activity}
                options={[
                  { id: "", name: "None" },
                  ...e.activities.map((a) => ({ id: a.id, name: a.name })),
                ]}
                onChange={(activity) => update({ activity })}
              />
            </Field>
          </div>
        )}
        </details>
        {edit && (
          <div data-save-target="split">
          <Check
            label={tr("I reviewed the new split; existing repayments will stay unchanged.")}
            checked={confirmed}
            onChange={setConfirmed}
          />
          </div>
        )}
        {duplicates.length>0&&<div className="duplicate-warning" data-save-target="duplicate" role="status"><b>{tr(duplicates.length===1?'Possible duplicate · {n} similar bill':'Possible duplicate · {n} similar bills',{n:duplicates.length})}</b><p>{tr('The same description, date, currency and amount already exist in records you can view.')}</p><Check label={tr("This is a separate expense; save it anyway")} checked={duplicateApproved===fingerprint} onChange={v=>setDuplicateApproved(v?fingerprint:'')}/></div>}
      </section>
      <aside className="panel preview">
        <p className="eyebrow">{tr('3 · Review')}</p>
        {b.supplierPayments&&<p className="muted">{tr('Actual business payers are listed in Deposit & balance. Friend settlement uses those payments once fully paid and consumed.')}</p>}
        {(b.cancellation||b.refunds?.length)&&<p className="muted">{tr('Original bill total · net cost and refunds are shown below.')}</p>}
        <h2><AnimatedAmount value={money(c?.cashTotal || 0,b.currency)}/></h2>
        <p className="muted">
          {b.treat ? tr('Treated by {name}',{name:name(b.treat)}) : tr((b.items[0]?.people.length || 0) === 1 ? 'Split between {n} person' : 'Split between {n} people',{n:b.items[0]?.people.length || 0})}
        </p>
        {error && (
          <p className="message error" role="alert" tabIndex={-1} data-save-target="calculation">
            <CopyError value={error}/>
          </p>
        )}
        {c && (
          <>
            <h3 className="preview-title">{tr('Each person')}</h3>
            <div className="split-row settlement-value">
              <span>{tr('Settlement value')}</span>
              <b>{money(c.total, e.settlement)}</b>
            </div>
            {Object.entries(c.consumed).map(([p, v]) => (
              <div key={p} className="xr-split">
                <span>{name(p)}</span>
                <b>{money(v, e.settlement)}</b>
              </div>
            ))}
            {billShares && (
              <div className="live-result">
                <b>{tr('Shares from this expense')}</b>
                {billShares.map(t=><p key={t.from+'>'+t.to}><span>{name(t.from)} → {name(t.to)}</span><b>{money(t.amount,e.settlement)}</b></p>)}
                {!billShares.length && <small>{tr('No friend repayment for this expense.')}</small>}
              </div>
            )}
            <hr />
            {c.service > 0 && <div className="xr-split">
              <span>{tr('Service')}</span>
              <b>{money(c.service, b.currency)}</b>
            </div>}
            {c.tax > 0 && <div className="xr-split">
              <span>{tr('Tax')}</span>
              <b>{money(c.tax, b.currency)}</b>
            </div>}
            {b.receipt !== null && !error && (
              <p className="success-text">✓ {tr("Receipt matched")}</p>
            )}
            <p className="muted">{tr('Shares add up exactly. Cent differences are handled automatically.')}</p>
          </>
        )}
      </aside></div><div className="expense-save-footer">
        {saveIssue&&<div className="save-requirement">
          <span role="status">{saveIssue.message}</span>
          <button className="text-button save-requirement-action" type="button" onClick={goToSaveIssue}>{saveIssue.action}</button>
        </div>}
        <button
          className="primary save"
          disabled={saveDisabled}
          onClick={() => onSave(b)}
        >
          {busy ? tr("Saving…") : edit ? tr("Save changes") : tr("Save expense")} {!busy && <ArrowRight size={18}/>}
        </button>
</div>
    </div></AmountIssues.Provider>
  );
}

// The last person takes exactly what is left: 100 minus the others (percent), or whole minor units (amount).
function fillWeight(kind: string, others: number, value: number) {
  return kind === "percent" ? 100 - others : Math.round(value);
}
/** Live "assigned vs target" line for custom percentage / amount splits. */
function SplitBalance({ kind, assigned, target, currency, lastName, lastWeight, onFill }: { kind: string; assigned: number; target: number; currency: string; lastName: string; lastWeight: number; onFill: (rest: number) => void }) {
  // Same tolerance as the ledger check, so a ✓ here always means the split will save.
  const rest = target - assigned;
  const show = (v: number) => kind === "percent" ? `${Number(v.toFixed(4))}%` : money(v, currency);
  const done = Math.abs(rest) < (kind === "percent" ? 1e-6 : 1);
  return (
    <div className={"split-balance" + (done ? " is-done" : " is-open")} role="status" aria-live="polite">
      <span>{trNow('Assigned')}{' '}{show(assigned)}{' '}{trNow('of')}{' '}{show(target)}{done ? " ✓" : rest > 0 ? ' · '+trNow('{v1} left',{v1:show(rest)}) : ' · '+trNow('{v1} too much',{v1:show(-rest)})}</span>
      {!done && lastWeight + rest >= 0 && <button type="button" className="text-button" onClick={() => onFill(rest)}>{rest > 0 ? trNow('Give rest to {v1}',{v1:lastName}) : trNow('Take from {v1}',{v1:lastName})}</button>}
    </div>
  );
}
