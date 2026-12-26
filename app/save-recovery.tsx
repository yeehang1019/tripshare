'use client';
import {useEffect,useState} from 'react';
import {trNow as tr,trNow} from './space-lang';
import {FinancialSnapshot} from './money-actions';
export function SaveStatus({state,last,retry,reference=""}:{state:string;last:string;retry:()=>void;reference?:string}){
 const [online,setOnline]=useState(true);useEffect(()=>{const update=()=>setOnline(navigator.onLine);update();window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}},[]);
 // Routine "data loaded" is not news: stay silent (but keep the live region) until something changes.
 return <div className={"save-status save-status-compact"+(online&&state==='loaded'?" save-status-idle":"")} data-attention={!online||state==='failed'?'true':'false'} role="status" aria-live="polite"><span className={'status-dot '+(!online||state==='failed'?'warning':'')}/><span>{!online?trNow('Offline · input kept, save when connected'):state==='saving'?trNow('Saving…'):state==='refreshing'?trNow('Checking…'):state==='failed'?trNow('We couldn\'t confirm your changes were saved. Your draft is still here.'):state==='saved'?trNow('Saved to TripShare'):''}{last&&!(online&&state==='loaded')&&<small title={tr('Last checked')}> · {new Date(last).toLocaleTimeString('en-MY',{timeZone:'Asia/Kuala_Lumpur',hour:'2-digit',minute:'2-digit'})}</small>}</span>{state==='failed'&&<button className="text-button" onClick={retry}>{tr('Check saved changes')}</button>}{reference&&state==='failed'&&<button className="text-button" onClick={async()=>{try{await navigator.clipboard.writeText(reference)}catch{}}}>{tr('Copy problem reference')}</button>}</div>;
}
