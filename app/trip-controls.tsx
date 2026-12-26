"use client";
import {useTr,trNow} from './space-lang';
import {trNow as tr} from './space-lang';
import { useEffect, useRef, useState, useId, useContext, createContext, Children, isValidElement, cloneElement } from "react";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { unit, digits, Person, money } from "@/lib/ledger";
import { evaluateAmount, toMinorUnits, amountInputHint, formatRate } from "@/lib/amount-expression";
/** Lets a form know that an amount field still holds text it could not read. */
export const AmountIssues = createContext<((key: string, invalid: boolean) => void) | null>(null);
import AnimatedAmount from './animated-amount';
import {MemberAvatar} from './member-avatar';
import { Users, UserRound, X } from "lucide-react";
export function Pick({
  label,
  value,
  onChange,
  options,
  id,
  errorId,
  invalid,
}: {
  id?:string;
  errorId?:string;
  invalid?:boolean;
  label: string;
  value: string;
  onChange: (s: string) => void;
  options: (string | { id: string; name: string })[];
}) {
  const {tr}=useTr();
  return (
    <Select
      value={value || "__none"}
      onValueChange={(v) => onChange(v === "__none" ? "" : v)}
    >
      <SelectTrigger id={id} aria-describedby={errorId} aria-invalid={invalid} className="pick" aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {options
          .map((o) => (typeof o === "string" ? { id: o, name: o } : o))
          .map((o) => (
            <SelectItem key={o.id} value={o.id || "__none"}>
              {tr(o.name)}
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  );
}
export function Field({
  label,
  children,
  error,
}: {
  label: string;
  children: React.ReactNode;
  error?:string;
}) {
  const id=useId();
  let linked=false;
  const control=Children.map(children,child=>{if(linked||!isValidElement(child))return child;linked=true;const custom=typeof child.type!=='string';return cloneElement(child as React.ReactElement<any>,{id,...(custom?{errorId:error?id+'-error':undefined,invalid:!!error}:{'aria-describedby':error?id+'-error':undefined,'aria-invalid':!!error})})});
  return <label className="field" htmlFor={id}><span>{label}</span>{control}{error&&<small id={id+'-error'} role="alert">{error}</small>}</label>;
}
export function Amount({
  value,
  onChange,
  currency = "MYR",
  negative = false,
  id,
  autoFocus=false,
  primary=false,
  errorId,
  invalid,
}: {
  id?:string;
  errorId?:string;
  invalid?:boolean;
  autoFocus?:boolean;
  primary?:boolean;
  value: number | null;
  onChange: (n: number | null) => void;
  currency?: string;
  negative?: boolean;
}) {const {tr}=useTr();
  const show = (n: number | null) =>
    n === null || n === 0 ? "" : (n / unit(currency)).toFixed(digits(currency));
  const [text, setText] = useState(show(value)),
    [problem, setProblem] = useState(""),
    report = useContext(AmountIssues),
    key = useId(),
    hintId = key + "-hint";
  const editing = useRef(false);
  // Keep the raw input and caret while typing, even as the preview recalculates.
  useEffect(() => {
    if (!editing.current) {
      setText(show(value));
      setProblem("");
    }
  }, [value, currency]);
  useEffect(() => {
    report?.(key, !!problem);
  }, [problem, report, key]);
  useEffect(() => () => report?.(key, false), [report, key]);
  const accept = (n: number | null) => n !== null && (negative || n >= 0);
  return (
    <>
    <input
      id={id} aria-describedby={[errorId, problem ? hintId : ""].filter(Boolean).join(" ") || undefined} aria-invalid={invalid || !!problem || undefined} autoFocus={autoFocus} data-primary-amount={primary||undefined}
      data-save-target={problem ? "amount-input" : undefined}
      aria-label={tr('Amount {currency}',{currency})}
      inputMode="decimal"
      type="text"
      placeholder="0.00"
      value={text}
      onFocus={() => { editing.current = true; }}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        if (!next.trim()) {
          setProblem("");
          return onChange(null);
        }
        const n = evaluateAmount(next);
        if (accept(n)) {
          setProblem("");
          onChange(toMinorUnits(n!, unit(currency)));
        } else setProblem(amountInputHint(next, negative));
      }}
      onBlur={() => {
        editing.current = false;
        if (!text.trim()) {
          setProblem("");
          setText(show(value));
          return;
        }
        const n = evaluateAmount(text);
        if (accept(n)) {
          const amount = toMinorUnits(n!, unit(currency));
          onChange(amount);
          setProblem("");
          setText(show(amount));
        } else setProblem(amountInputHint(text, negative));
      }}
    />
    {problem && <small id={hintId} className="amount-input-hint" role="alert">{problem}</small>}
    </>
  );
}
export function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="check-label">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(!!v)} />
      {label}
    </label>
  );
}
export function People({
  people,
  selected,
  onChange,
  primaryPerson,amounts,currency='MYR',quickLabels=false,
}: {
  people: Person[];
  selected: string[];
  onChange: (s: string[]) => void;
  primaryPerson?: string;amounts?:Record<string,number>;currency?:string;quickLabels?:boolean;
}) {const {tr}=useTr();
  const primary = people.find((p) => p.id === primaryPerson);
  if(quickLabels)return <div className="consumers split-picker"><div className="split-shortcuts"><button type="button" className="text-button" onClick={()=>onChange(people.filter(p=>p.active).map(p=>p.id))}><Users size={15}/>{tr('Everyone')}</button><button type="button" className="text-button" onClick={()=>onChange([])}><X size={15}/>{tr('Clear all')}</button>{primary&&<button type="button" className="text-button" onClick={()=>onChange([primary.id])}><UserRound size={15}/>{tr('Just me')}</button>}</div><div className="people-chip-grid">{people.map(p=>{const checked=selected.includes(p.id);return <button type="button" role="checkbox" aria-checked={checked} aria-label={p.name+(amounts?' · '+money(amounts[p.id]||0,currency):'')} key={p.id} className={'person split-person'+(checked?' selected':'')} onClick={()=>onChange(checked?selected.filter(id=>id!==p.id):[...selected,p.id])}><span className="split-check" aria-hidden="true">{checked?'✓':''}</span><MemberAvatar id={p.id} name={p.name}/><span className="person-copy">{p.name}{amounts&&<small><AnimatedAmount value={money(amounts[p.id]||0,currency)}/></small>}{!p.active&&<small>{tr('Inactive')}</small>}</span></button>})}</div></div>;

  return (
    <div className="consumers">
      <button
        type="button"
        className="text-button"
        onClick={() =>
          onChange(people.filter((p) => p.active).map((p) => p.id))
        }
      >
        <Users size={15}/>{quickLabels?tr('Everyone'):tr('Select all')+' · '+people.filter((p) => p.active).length}
      </button>
      <button
        type="button"
        className="text-button"
        onClick={() => onChange([])}
      >
        <X size={15}/> {tr('Clear all')}
      </button>
      {primary && (
        <button
          type="button"
          className="text-button"
          onClick={() => onChange([primary.id])}
        >
          <UserRound size={15}/>{quickLabels?tr('Just me'):tr('Only {name}',{name:primary.name})}
        </button>
      )}
      {people.map((p) => (
        <label
          key={p.id}
          className={"person " + (selected.includes(p.id) ? "selected" : "")}
        >
          <Checkbox
            checked={selected.includes(p.id)}
            onCheckedChange={(v) =>
              onChange(
                v ? [...selected, p.id] : selected.filter((x) => x !== p.id),
              )
            }
          />
          <MemberAvatar id={p.id} name={p.name}/><span className="person-copy">{p.name}{amounts&&<small><AnimatedAmount value={money(amounts[p.id]||0,currency)}/></small>}</span>
          {!p.active ? ' '+trNow('(inactive)') : ""}
        </label>
      ))}
    </div>
  );
}

/** Exchange-rate text input: blank when unset, no float noise, accepts "0,13" as 0.13. */
export function RateInput({ value, blank, onChange, id, errorId, invalid, placeholder = "e.g. 0.1333" }: { value: number; blank: boolean; placeholder?: string; onChange: (rate: number) => void; id?: string; errorId?: string; invalid?: boolean }) {
  // The typed text is kept only while focused; otherwise the field shows the stored rate.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = blank || !value ? "" : formatRate(value);
  return <input id={id} aria-describedby={errorId} aria-invalid={invalid || undefined} type="text" inputMode="decimal" placeholder={placeholder} value={draft ?? shown}
    onFocus={() => setDraft(shown)}
    onBlur={() => setDraft(null)}
    onChange={(v) => { setDraft(v.target.value); const n = Number(v.target.value.replace(/,/g, ".").trim()); if (v.target.value.trim() && Number.isFinite(n) && n > 0 && n < 1e7) onChange(n); }} />;
}
