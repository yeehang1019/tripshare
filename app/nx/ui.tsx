'use client';
import {useEffect,useId,type ReactNode} from 'react';
import {Dialog as D} from 'radix-ui';
import {formatMoney} from '@/lib/personal-ledger';
import {ApiError} from './api';
import {useT} from './i18n';

export const Money=({amount,currency,className=''}:{amount:number;currency:string;className?:string})=>{const {lang}=useT();return <span className={'nx-amt '+className}>{formatMoney(amount,currency,lang==='zh'?'zh-CN':'en')}</span>};

/** Totals by currency, one line each; never adds different currencies together. */
export function MoneyLines({items,tone}:{items:{currency:string;amount:number}[];tone?:'good'|'bad'}){
  const shown=items.filter(i=>i.amount>0);
  if(!shown.length)return <b className="nx-muted">—</b>;
  return <b className={'nx-lines '+(tone==='good'?'nx-good':tone==='bad'?'nx-bad':'')}>{shown.map(i=><span key={i.currency}><Money amount={i.amount} currency={i.currency}/></span>)}</b>;
}

/** Bottom sheet on phones, centred dialog on desktop. Focus trap, Escape and scroll lock come from Radix. */
export function Sheet({open,onClose,title,children,theme}:{open:boolean;onClose:()=>void;title:string;children:ReactNode;theme:string}){
  return <D.Root open={open} onOpenChange={v=>{if(!v)onClose()}}>
    <D.Portal>
      <div className="nx-root nx-portal" data-mode={theme}>
        <D.Overlay className="nx-overlay"/>
        <D.Content className="nx-sheet" aria-describedby={undefined}>
          <D.Title asChild><h2>{title}</h2></D.Title>
          {children}
        </D.Content>
      </div>
    </D.Portal>
  </D.Root>;
}

export function Field({label,error,children}:{label:string;error?:string;children:(id:string,describedBy?:string)=>ReactNode}){
  const id=useId(),errId=id+'-e';
  return <div className="nx-field"><label htmlFor={id}>{label}</label>{children(id,error?errId:undefined)}<span className="nx-err" id={errId} aria-live="polite">{error||''}</span></div>;
}

export function useErrorText(){
  const {t}=useT();
  return (e:unknown)=>{
    const code=e instanceof ApiError?e.code:'generic';
    const key=('err.'+code) as Parameters<typeof t>[0];
    const text=t(key);
    return text===key?t('err.generic'):text;
  };
}

export function Toast({message,onDone}:{message:string;onDone:()=>void}){
  useEffect(()=>{if(!message)return;const timer=setTimeout(onDone,5000);return()=>clearTimeout(timer)},[message,onDone]);
  return message?<div className="nx-toast" role="status">{message}</div>:null;
}

export const initials=(email:string)=>(email.split('@')[0]||'?').slice(0,2).toUpperCase();
