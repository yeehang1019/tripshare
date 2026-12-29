'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import ExpenseApp from './trip-app';
import GlobalApp from './nx/global-app';
import {SpaceLangProvider} from './space-lang';
import {isSpaceAddress,mayLeaveSpace,OPEN_EVENT,pushRoute} from '@/lib/app-route';

const spaceMarks=['palette','visual','motionMode','motionTier','motionVisibility','touchFeedback'];

export default function AppRoot({inSpace,account,email,session}:{inSpace:boolean;account:string;email:string;session:string}){
  const [view,setView]=useState({space:inSpace,visit:0});
  const shown=useRef(view.space);
  // Each arrival in a space starts it fresh from the address, as a page load would.
  const show=useCallback((space:boolean)=>{shown.current=space;setView(v=>({space,visit:space?v.visit+1:v.visit}))},[]);
  const go=useCallback((url:URL)=>{
    const wasSpace=shown.current,space=isSpaceAddress(url.searchParams);
    pushRoute(url);show(space);
    // The overview reads its section from the address when told the address changed.
    if(!space&&!wasSpace)dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
    scrollTo(0,0);
  },[show]);
  const open=useCallback((url:URL)=>{if(!shown.current||mayLeaveSpace(()=>go(url)))go(url)},[go]);

  useEffect(()=>{
    const click=(event:MouseEvent)=>{
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      const link=(event.target as Element).closest?.('a[href]') as HTMLAnchorElement|null;
      if(!link||link.target&&link.target!=='_self'||link.hasAttribute('download'))return;
      const url=new URL(link.href,location.href);
      // Invitation links carry their token after "#" and keep the ordinary page load.
      if(url.origin!==location.origin||url.pathname!=='/'||url.hash)return;
      event.preventDefault();open(url);
    };
    const request=(event:Event)=>open(new URL((event as CustomEvent<string>).detail,location.href));
    const back=()=>{
      const space=isSpaceAddress(new URLSearchParams(location.search));
      if(space===shown.current)return;
      if(shown.current&&!mayLeaveSpace())return; // the space screen puts the address back and asks
      show(space);
    };
    document.addEventListener('click',click);addEventListener(OPEN_EVENT,request);addEventListener('popstate',back);
    return()=>{document.removeEventListener('click',click);removeEventListener(OPEN_EVENT,request);removeEventListener('popstate',back)};
  },[open,show]);

  // A space sets its own look on the document; the overview must not inherit it.
  useEffect(()=>{if(view.space)return;for(const mark of spaceMarks)delete document.documentElement.dataset[mark];dispatchEvent(new Event('storage'))},[view.space]);

  return view.space
    ?<SpaceLangProvider key={view.visit}><ExpenseApp authenticatedEmail={email} authenticatedAccount={account} authenticatedSession={session}/></SpaceLangProvider>
    :<GlobalApp account={account} email={email} session={session}/>;
}
