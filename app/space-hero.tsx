'use client';
import {ArrowRight} from 'lucide-react';
import type {Tr} from '@/lib/space-i18n';

/** What you need to know on opening a space: what you owe, what you are owed, and this month. */
export default function SpaceHero({tr,fmt,transfers,person,month,share,onSettle}:{tr:Tr;fmt:(n:number)=>string;transfers:{from:string;to:string;amount:number}[];person?:string;month:number;share?:number;onSettle:()=>void}){
 const total=(side:'from'|'to')=>transfers.filter(t=>t[side]===person).reduce((n,t)=>n+t.amount,0);
 const owe=person?total('from'):0,owed=person?total('to'):0;
 return <section className="space-hero expense-month-summary" aria-label={tr("This month spending")}>
  <h2>{tr('Expenses')}</h2>
  {person?<div className="space-hero-balance">
   {owe>0&&<p className="is-owe"><small>{tr('To pay')}</small><strong>{fmt(owe)}</strong></p>}
   {owed>0&&<p className="is-lent"><small>{tr('To receive')}</small><strong>{fmt(owed)}</strong></p>}
   {!owe&&!owed&&<p><small>{tr('Your balance')}</small><strong>{tr('All settled')}</strong></p>}
   {(owe>0||owed>0)&&<button type="button" className="primary" onClick={onSettle}>{tr('Settle up')}<ArrowRight size={16} aria-hidden="true"/></button>}
  </div>:<p className="space-hero-note">{tr('Confirm your member')}</p>}
  <div className="space-hero-month">
   <span>{tr('This month')} <b>{fmt(month)}</b></span>
   {share!==undefined&&<span>{tr('My share')} <b>{fmt(share)}</b></span>}
  </div>
 </section>;
}
