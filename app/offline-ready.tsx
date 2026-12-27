'use client';
import {useEffect} from 'react';

/** Registers the service worker and asks it to save this account's screens for offline reading. */
export default function OfflineReady({account}:{account:string}){
  useEffect(()=>{
    if(!('serviceWorker' in navigator))return;
    let timer:ReturnType<typeof setTimeout>|undefined,done=false;
    navigator.serviceWorker.register('/sw.js',{scope:'/'}).then(()=>navigator.serviceWorker.ready).then(registration=>{
      if(done)return;
      // Wait for this screen's own requests so they can be saved too.
      timer=setTimeout(()=>{
        const urls=performance.getEntriesByType('resource').map(entry=>entry.name).filter(name=>name.startsWith(location.origin+'/api/')&&/\/api\/(trips|me|preferences|workspace)(\?|$)/.test(name));
        registration.active?.postMessage({type:'prepare',account,urls:[...new Set([location.href,...urls])]});
      },4000);
    }).catch(()=>{});
    return()=>{done=true;clearTimeout(timer)};
  },[account]);
  return null;
}
