'use client';
import {useEffect,useState} from 'react';
import {loginExpired} from '@/lib/login-check';

export default function LoginGuard(){
  const [expired,setExpired]=useState(false),[saved,setSaved]=useState<string|boolean|0>(0);
  useEffect(()=>{
    const real=window.fetch.bind(window);let busy=false,signedIn=false;
    // Only warn someone who had a working session on this page: signed-out visitors also get 401.
    const check=async()=>{if(busy)return;busy=true;const gone=await loginExpired(real);busy=false;if(!gone)signedIn=true;else if(signedIn)setExpired(true)};
    const wrapped:typeof fetch=(...args)=>real(...args).then(r=>{if(r.status===401)void check();return r},error=>{void check();throw error});
    window.fetch=wrapped;void check();
    const resume=()=>{if(document.visibilityState==='visible')void check()};
    document.addEventListener('visibilitychange',resume);
    // A saved copy while the device is online can also mean the sign-in ran out.
    const offline=()=>{const at=(window as {__tripshareOffline?:string|boolean|0}).__tripshareOffline||0;setSaved(at);if(at&&navigator.onLine)void check()};
    addEventListener('tripshare-offline',offline);offline();
    return()=>{removeEventListener('tripshare-offline',offline);document.removeEventListener('visibilitychange',resume);if(window.fetch===wrapped)window.fetch=real};
  },[]);
  if(!expired&&!saved)return null;
  const zh=localStorage.getItem('tripshare_lang')!=='en';
  if(!expired){const at=typeof saved==='string'?new Date(saved).toLocaleString(zh?'zh-CN':'en-GB',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';return <div role="status" className="offline-copy">{zh?`连不上网络，显示的是${at?' '+at+' ':'之前'}保存的资料；现在无法记账。`:`Offline. Showing data saved ${at||'earlier'}; nothing can be recorded now.`}</div>}
  return <div role="alert" className="login-expired"><span>{zh?'登录过期了，重新登录后就能继续。':'Your sign-in has expired.'}</span><button type="button" onClick={()=>window.location.reload()}>{zh?'重新登录':'Sign in again'}</button></div>;
}
