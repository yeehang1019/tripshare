'use client';
import {useEffect,useState} from 'react';
import {type LocalDraft,listDrafts,storeDraft,removeDraft} from '@/lib/local-drafts';
import {type Activity,type Expense,type Event as TripEvent,money} from '@/lib/ledger';
import {FinancialSnapshot} from './money-actions';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
export function SaveStatus({state,last,retry,reference=""}:{state:string;last:string;retry:()=>void;reference?:string}){
 const [online,setOnline]=useState(true);useEffect(()=>{const update=()=>setOnline(navigator.onLine);update();window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}},[]);
 // Routine "data loaded" is not news: stay silent (but keep the live region) until something changes.
 return <div className={"save-status save-status-compact"+(online&&state==='loaded'?" save-status-idle":"")} data-attention={!online||state==='failed'?'true':'false'} role="status" aria-live="polite"><span className={'status-dot '+(!online||state==='failed'?'warning':'')}/><span>{!online?'Offline · input kept, save when connected':state==='saving'?'Saving…':state==='refreshing'?"Checking…":state==='failed'?"We couldn't confirm your changes were saved. Your draft is still here.":state==='saved'?'Saved to TripShare':''}{last&&!(online&&state==='loaded')&&<small title="Last checked"> · {new Date(last).toLocaleTimeString('en-MY',{timeZone:'Asia/Kuala_Lumpur',hour:'2-digit',minute:'2-digit'})}</small>}</span>{state==='failed'&&<button className="text-button" onClick={retry}>Check saved changes</button>}{reference&&state==='failed'&&<button className="text-button" onClick={async()=>{try{await navigator.clipboard.writeText(reference)}catch{}}}>Copy problem reference</button>}</div>;
}
