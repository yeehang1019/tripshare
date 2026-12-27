'use client';
import {useEffect,useState} from 'react';
import {loginExpired} from '@/lib/login-check';

export default function LoginGuard(){
  const [expired,setExpired]=useState(false);
  useEffect(()=>{
    const real=window.fetch.bind(window);let busy=false,signedIn=false;
    // Only warn someone who had a working session on this page: signed-out visitors also get 401.
    const check=async()=>{if(busy)return;busy=true;const gone=await loginExpired(real);busy=false;if(!gone)signedIn=true;else if(signedIn)setExpired(true)};
    const wrapped:typeof fetch=(...args)=>real(...args).then(r=>{if(r.status===401)void check();return r},error=>{void check();throw error});
    window.fetch=wrapped;void check();
    const resume=()=>{if(document.visibilityState==='visible')void check()};
    document.addEventListener('visibilitychange',resume);
    return()=>{document.removeEventListener('visibilitychange',resume);if(window.fetch===wrapped)window.fetch=real};
  },[]);
  if(!expired)return null;
  const zh=localStorage.getItem('tripshare_lang')!=='en';
  return <div role="alert" className="login-expired"><span>{zh?'登录过期了，重新登录后就能继续。':'Your sign-in has expired.'}</span><button type="button" onClick={()=>window.location.reload()}>{zh?'重新登录':'Sign in again'}</button></div>;
}
