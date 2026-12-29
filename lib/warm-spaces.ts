import {groupCache} from '@/lib/group-cache';

/** Saves each space ahead of time (same store the space screen reads), so the first opening is immediate too. */
export async function warmSpaces(account:string,email:string,session:string,ids:string[],stop:AbortSignal){
  try{
    const cache=groupCache(localStorage,account+':'+email.toLowerCase());
    const present=(value:unknown):value is object=>!!value;
    for(const id of ids.slice(0,8)){
      if(stop.aborted)return;
      if(cache.read(id,present))continue;
      const response=await fetch('/api/trips?group='+encodeURIComponent(id),{signal:stop,headers:session?{'X-TripShare-Session':session}:{}});
      if(!response.ok)return;
      const data=await response.json() as {trips?:{id:string}[]},record=data.trips?.find(r=>r.id===id);
      if(record)cache.write(id,record,response.headers.get('ETag')||'');
    }
  }catch{/* Only a head start: the space screen loads normally without it. */}
}
