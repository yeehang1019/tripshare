import type {Dispatch,MutableRefObject,SetStateAction} from 'react';
import {allowed,type Expense} from '@/lib/ledger';
import {groupCache} from '@/lib/group-cache';
import {primeGroupRequest} from '@/lib/group-request';
import {directoryEvent} from '@/lib/group-directory';
import {userError} from '@/lib/ui-copy';
import {repaymentReview} from '@/lib/money-operations';
import {removeDraft,type draftScope as makeDraftScope} from '@/lib/local-drafts';
import type {Space} from './space-navigation';
import type {RecordT} from './trip-types';

type Setter<T>=Dispatch<SetStateAction<T>>;
type Ref<T>=MutableRefObject<T>;

// Data loading and saving for TripApp. These functions were moved out of the component unchanged:
// everything they used to close over is passed in explicitly through the context objects below.

export type LoadContext={
  requestEpoch:Ref<number>;id:string;shared:boolean;diskCache:Ref<ReturnType<typeof groupCache>|null>;
  authenticatedAccount:string;authenticatedEmail:string;authenticatedSession:string;
  groupMemory:Ref<Map<string,{record:RecordT;etag:string}>>;cachePending:Ref<boolean>;
  setRecords:Setter<RecordT[]>;setLoaded:Setter<boolean>;setLastSync:Setter<string>;setSyncState:Setter<string>;
  transport:<T>(work:Promise<T>)=>Promise<T>;groupDirectory:Ref<RecordT[]>;revokedAt:Ref<Map<string,number>>;
  setCanCreateEvents:Setter<boolean>;token:Ref<string>;pinRef:Ref<string>;setError:Setter<string>;setProblemId:Setter<string>;
  setNeedsPin:Setter<boolean>;responseCache:Ref<{etag:string;snapshot:any;session:string}|null>;
  setAllGroupsLoaded:Setter<boolean>;setUser:Setter<string>;
};
export type SendContext={
  cachePending:Ref<boolean>;setError:Setter<string>;sending:Ref<boolean>;setBusy:Setter<boolean>;
  diskCache:Ref<ReturnType<typeof groupCache>|null>;setSyncState:Setter<string>;setAllGroupsLoaded:Setter<boolean>;
  authenticatedSession:string;rec:RecordT;setProblemId:Setter<string>;space:Space;setTab:(next:string)=>void;user:string;
  baselineBill:Ref<Expense|null>;setExpenseConflict:Setter<{base:Expense|null;mine:Expense;latest?:Expense;record:RecordT}|null>;
  setPaymentConflict:Setter<{payment:any;before:number;record:RecordT}|null>;setId:Setter<string>;
  groupDirectory:Ref<RecordT[]>;load:(force?:boolean,group?:string)=>Promise<any>;setNotice:Setter<string>;
  setLastSync:Setter<string>;localScope:ReturnType<typeof makeDraftScope>|undefined;
};

export async function loadTripData(ctx:LoadContext,groupOverride?:string){
  const {requestEpoch,id,shared,diskCache,authenticatedAccount,authenticatedEmail,groupMemory,cachePending,setRecords,setLoaded,setLastSync,setSyncState,transport,authenticatedSession,groupDirectory,revokedAt,setCanCreateEvents,token,pinRef,setError,setProblemId,setNeedsPin,responseCache,setAllGroupsLoaded,setUser}=ctx;
    const epoch=++requestEpoch.current;
    try {
      let r,selectedGroup=groupOverride||id||(typeof window!=='undefined'?new URLSearchParams(window.location.search).get('group')||'':'');
      if(!shared&&!diskCache.current&&authenticatedAccount){try{diskCache.current=groupCache(localStorage,authenticatedAccount+':'+authenticatedEmail.toLowerCase())}catch{}}
      if(!shared&&selectedGroup&&!groupMemory.current.has(selectedGroup)){
        const saved=diskCache.current?.read<RecordT>(selectedGroup,(x:unknown):x is RecordT=>{const v=x as RecordT;return !!v&&v.id===selectedGroup&&Number.isInteger(v.revision)&&typeof v.owner==='boolean'&&Array.isArray(v.permissions)&&!v.directoryOnly&&v.data?.schema===2&&['people','expenses','payments','groups','activities','audit'].every(k=>Array.isArray((v.data as any)[k]))});
        if(saved){groupMemory.current.set(selectedGroup,saved);cachePending.current=true;setRecords([saved.record]);setLoaded(true);setLastSync(new Date(saved.savedAt).toISOString());setSyncState('refreshing')}
      }
      const initialGroup=selectedGroup;
      const readGroup=(group:string)=>{const saved=groupMemory.current.get(group);return transport(fetch('/api/trips?group='+encodeURIComponent(group),{signal:AbortSignal.timeout(20000),headers:{...(authenticatedSession?{'X-TripShare-Session':authenticatedSession}:{}),...(saved?.etag?{'If-None-Match':saved.etag}:{})}}))};
      const primed=!shared&&!groupDirectory.current.length?primeGroupRequest(selectedGroup,readGroup):null;
      if(!shared&&!groupDirectory.current.length){const d=await transport(fetch('/api/trips?directory=1',{signal:AbortSignal.timeout(20000),headers:authenticatedSession?{'X-TripShare-Session':authenticatedSession}:{}}));if(d.status===401||d.status===403){diskCache.current?.clear();groupMemory.current.clear();setRecords([])}const j:any=await transport(d.json());if(!d.ok){if(d.status===401||d.status===403){diskCache.current?.clear();groupMemory.current.clear();setRecords([])}throw Error(j.error||'Could not load groups')}groupDirectory.current=j.groups.map((g:any)=>({id:g.id,revision:g.revision,owner:g.owner,permissions:g.permissions,person:g.person,directoryOnly:true,data:directoryEvent(g.name,g.kind),...(g.kind==='trip'&&!g.owner?{planning:directoryEvent(g.name,'trip')}:{})}));if(!selectedGroup||!groupDirectory.current.some(g=>g.id===selectedGroup)){const requested=new URLSearchParams(window.location.search).get('space');selectedGroup=(requested==='trip'?groupDirectory.current.find(g=>g.data.kind==='trip'):groupDirectory.current[0])?.id||''}for(const key of [...groupMemory.current.keys()])if(!groupDirectory.current.some(g=>g.id===key)){revokedAt.current.set(key,epoch);groupMemory.current.delete(key);diskCache.current?.remove(key);setRecords(old=>old.filter(g=>g.id!==key))}setCanCreateEvents(Boolean(j.canCreate));if(!selectedGroup){cachePending.current=false;setRecords([]);setLoaded(true);return {trips:[],user:j.user,canCreate:j.canCreate}}}
      const cached=groupMemory.current.get(selectedGroup);
      if (shared) {
        token.current =
          new URLSearchParams(window.location.hash.slice(1)).get("key") || "";
        r = await fetch("/api/view", {
          signal:AbortSignal.timeout(20000),
          method: "POST",
          headers: { "Content-Type": "application/json",...(authenticatedSession ? {"X-TripShare-Session":authenticatedSession} : {}) },
          body: JSON.stringify({ token: token.current, pin: pinRef.current }),
        });
      } else if(primed&&initialGroup===selectedGroup){const result=await primed;if(result.error)throw result.error;r=result.response!}else r=await readGroup(selectedGroup);
      if(r.status===304&&cached){cachePending.current=false;diskCache.current?.write(selectedGroup,cached.record,cached.etag);setRecords(groupDirectory.current.map(d=>groupMemory.current.get(d.id)?.record||d));setLoaded(true);setLastSync(new Date().toISOString());setSyncState("loaded");setError("");return {trips:[cached.record]}}
      if(!shared&&(r.status===401||r.status===403||r.status===404)){diskCache.current?.remove(selectedGroup);groupMemory.current.delete(selectedGroup);revokedAt.current.set(selectedGroup,epoch);cachePending.current=false}
      const j:any = await transport(r.json());
      if(!r.ok&&j.requestId)setProblemId(j.requestId);
      if (j.needsPin) {
        setNeedsPin(true);
        if (j.error) setError(j.error);
        return;
      }
      if (r.status === 401 && !shared) {
        diskCache.current?.clear();groupMemory.current.clear();setRecords([]);
        window.location.assign("/signin-with-chatgpt?return_to=%2F");
        return;
      }
      if(!shared&&(r.status===403||r.status===404)){diskCache.current?.remove(selectedGroup);groupMemory.current.delete(selectedGroup);setRecords([])}
      if (!r.ok) throw Error((j.error || "Could not load")+(j.requestId?" · Reference "+j.requestId:""));
      cachePending.current=false;
      setNeedsPin(false);
      if(!shared)responseCache.current={etag:r.headers.get("ETag")||"",snapshot:j,session:authenticatedSession};
      if(shared)setRecords([j.trip]);else{if(!j.trips.length){diskCache.current?.clear();groupMemory.current.clear();groupDirectory.current=[];setRecords([]);throw Error("This space is no longer accessible. Refresh your spaces.")}for(const record of j.trips){if(cached&&cached.record.revision!==record.revision)setAllGroupsLoaded(false);groupMemory.current.set(record.id,{record,etag:r.headers.get('ETag')||''});diskCache.current?.write(record.id,record,r.headers.get('ETag')||'')}setRecords([...groupDirectory.current.map(d=>groupMemory.current.get(d.id)?.record||d)]);}

      if (j.user) setUser(j.user);
      if (!shared) setCanCreateEvents(Boolean(j.canCreate));
      setLoaded(true);
      setLastSync(new Date().toISOString());
      setSyncState("loaded");
      setError("");
      return j;
    } catch (err) {
      // A cached snapshot was shown before access was re-checked. Keep it only while offline
      // (network error or timeout); any other failure means we could not confirm access, so
      // stop showing financial data that may no longer be ours to see.
      const offline=!!(err as any)?.transport||(typeof navigator!=='undefined'&&navigator.onLine===false);
      if(!shared&&cachePending.current&&!offline){const group=groupOverride||id||new URLSearchParams(window.location.search).get('group')||'';cachePending.current=false;if(group){groupMemory.current.delete(group);diskCache.current?.remove(group)}setRecords([])}
      setError((err as Error).message);
      setLoaded(true);
      setSyncState("failed");
      return false;
    }
}

export async function sendTripAction(ctx:SendContext,action:string,extra:any={},refresh=true){
  const {cachePending,setError,sending,setBusy,diskCache,setSyncState,setAllGroupsLoaded,authenticatedSession,rec,setProblemId,space,setTab,user,baselineBill,setExpenseConflict,setPaymentConflict,setId,groupDirectory,load,setNotice,setLastSync,localScope}=ctx;
    if(cachePending.current){setError('Cached data is being checked. Refresh successfully before saving changes.');return null}
    if(sending.current)return null;sending.current=true;
    const changesData=!["history","accessInfo"].includes(action);
    setBusy(true);
    if(changesData){diskCache.current?.clear();setSyncState("saving");setAllGroupsLoaded(false)}
    setError("");
    try {
      const r = await fetch("/api/trips", {
        signal:AbortSignal.timeout(20000),
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authenticatedSession ? { "X-TripShare-Session": authenticatedSession } : {}),
        },
        body: JSON.stringify({
          action,
          id: rec?.id,
          revision: rec?.revision,
          ...extra,
        }),
      });
      const j:any = await r.json();
      if(!r.ok&&j.requestId)setProblemId(j.requestId);
      if(r.status===409)setSyncState('failed');
      if(r.status===409&&action==='expense'&&space==='trip'){setTab(rec.personal?'My spending':'Expenses')}
      if(r.status===409&&(action==='expense'||action==='payment')){
        const fresh=await fetch('/api/trips',{signal:AbortSignal.timeout(20000),headers:authenticatedSession?{'X-TripShare-Session':authenticatedSession}:{}});
        const snapshot:any=await fresh.json();
        if(!fresh.ok)throw Error("Your input is kept. Could not load the newest space; try again.");
        const latest:RecordT|undefined=snapshot.trips?.find((row:RecordT)=>row.id===rec.id);
        if(!latest)throw Error("Your input is kept, but access to this space has changed. Ask the owner to review access.");
        if(action==='expense'){
          const mine:Expense=structuredClone(extra.entity),entries=latest.personal?latest.ownEntries||[]:latest.data.expenses;
          if(!latest.owner&&!allowed(latest.permissions,'expense',user,entries.find(b=>b.id===mine.id)))throw Error('Your input is kept, but permission to edit this bill has changed. Ask the owner to review access.');
          const original=baselineBill.current?.id===mine.id?baselineBill.current:(rec.personal?rec.ownEntries||[]:rec.data.expenses).find(b=>b.id===mine.id)||null;
          setExpenseConflict({base:original?structuredClone(original):null,mine,latest:entries.find(b=>b.id===mine.id),record:latest});
        }else{
          if(!latest.owner&&!latest.permissions.includes('settle'))throw Error('Your input is kept, but settlement access has changed. Ask the owner to review access.');
          setPaymentConflict({payment:structuredClone(extra.entity),before:repaymentReview(rec.data,extra.entity).available,record:latest});
        }
        return null;
      }
      if (!r.ok) throw Error(userError(j.error || "Save failed",!!rec?.owner,r.status<500));
      if (j.id) setId(j.id);
      const confirmedAt=new Date().toISOString();
      if(refresh){if(["create","import","deleteEvent","acceptInvite","grant","revoke"].includes(action))groupDirectory.current=[];const refreshed=await load(true,j.id||rec?.id);if(!refreshed)setNotice('Save confirmed, but latest data could not be loaded. Check latest before another edit.');}
      if(changesData){setLastSync(confirmedAt);setSyncState('saved');setProblemId('');}
      if(localScope&&['expense','activity'].includes(action)&&extra.entity?.id)removeDraft(localScope,action==='expense'?'expense':'plan',extra.entity.id);
      return j;
    } catch (err) {
      setError((err as Error).message);
      setSyncState("failed");
      return null;
    } finally {
      sending.current=false;
      setBusy(false);
    }
}
