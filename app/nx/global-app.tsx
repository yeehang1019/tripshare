'use client';
import {useCallback,useEffect,useMemo,useState,useRef} from 'react';
import {House,LayoutGrid,Plus,ArrowLeftRight,UserRound} from 'lucide-react';
import {spaceBalances} from '@/lib/space-balances';
import {sharedRows} from '@/lib/shared-spend';
import {addTargets} from '@/lib/add-targets';
import {lastPaid,formatMoney,fromMinor} from '@/lib/personal-ledger';
import type {OccurrenceRow,RuleRow,TransactionRow} from '@/lib/personal-ledger';
import {languages,type MessageKey} from '@/lib/i18n';
import {callIfChanged,call,ApiError,type MeData} from './api';
import {LangProvider,useT} from './i18n';
import {BudgetSheet,EntrySheet,RuleSheet,SettleSheet} from './forms';
import {HomePage,MePage,SettlePage,SpacesPage,savedRates} from './pages';
import {Toast,initials,useErrorText} from './ui';
import {Sheet} from './ui';
import './nx.css';
import {trNow} from '../space-lang';
import {inviteLink,inviteToken} from '@/lib/invite-link';
import {protectText} from '@/lib/dom-translate';

type Section='home'|'spaces'|'settle'|'me';
const sections:Section[]=['home','spaces','settle','me'];
const icons={home:House,spaces:LayoutGrid,settle:ArrowLeftRight,me:UserRound};
const MODE_KEY='tripshare_nx_mode';
type Mode='system'|'light'|'dark';

export default function GlobalApp(props:{email:string;session:string}){return <LangProvider><Shell {...props}/></LangProvider>}

function Shell({email,session}:{email:string;session:string}){
  const {t,lang,setLang}=useT(),errorText=useErrorText();
  const [section,setSection]=useState<Section>('home'),[mode,setMode]=useState<Mode>('system');
  const [spaces,setSpaces]=useState<{records:any[];balances:ReturnType<typeof spaceBalances>;canCreate?:boolean}|null>(null),[me,setMe]=useState<MeData|null>(null);
  const [problem,setProblem]=useState(''),[toast,setToast]=useState('');
  const [entry,setEntry]=useState<{open:boolean;row?:TransactionRow}>({open:false}),[rule,setRule]=useState<{open:boolean;row?:RuleRow}>({open:false});
  const [installHelp,setInstallHelp]=useState(false),[exporting,setExporting]=useState(false);
  const exportAll=async()=>{setExporting(true);try{const [spaces,personal]=await Promise.all([call<unknown>('/api/trips',session),call<unknown>('/api/me',session)]);const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),email,spaces,personal},null,1)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='tripshare-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);setToast(t('profile.exported'))}catch(e){setProblem(errorText(e))}finally{setExporting(false)}};
  const [settle,setSettle]=useState<OccurrenceRow|null>(null),[budget,setBudget]=useState<{category:string;currency:string}|null>(null),[menu,setMenu]=useState(false);

  // A "#invite=" link lands on Home because the server never sees the fragment; hand it to the join screen.
  useEffect(()=>{const token=inviteToken('',location.hash);if(token)location.replace(inviteLink('',token))},[]);
  useEffect(()=>{const shared=localStorage.getItem('tripshare-lighting-explicit')==='1'?localStorage.getItem('tripshare-theme'):null,stored=shared==='night'?'dark':shared||localStorage.getItem(MODE_KEY);if(stored==='light'||stored==='dark')setMode(stored);
    const read=()=>{const s=new URLSearchParams(location.search).get('section');setSection(sections.includes(s as Section)?s as Section:'home')};read();
    addEventListener('popstate',read);return()=>removeEventListener('popstate',read)},[]);
  useEffect(()=>{void call<{mode:string;lightingExplicit:boolean}>('/api/preferences',session).then(p=>{if(!p.lightingExplicit)return;setMode(p.mode==='night'?'dark':p.mode as Mode);localStorage.setItem('tripshare-theme',p.mode);localStorage.setItem('tripshare-lighting-explicit','1')}).catch(()=>{})},[session]);
  const saveMode=(m:Mode)=>{void call<{palette:string;motion:string}>('/api/preferences',session).then(p=>call('/api/preferences',session,{palette:p.palette,motion:p.motion,mode:m==='dark'?'night':m,lightingChanged:true})).catch(e=>setToast(errorText(e)))};
  const go=useCallback((next:string)=>{const s=next as Section;setSection(s);const url=new URL(location.href);url.searchParams.set('section',s);history.pushState(null,'',url);window.scrollTo({top:0})},[]);

  const spacesTag=useRef('');
  const loadSpaces=useCallback(async(quiet=false)=>{try{const r=await callIfChanged<{trips:any[];canCreate?:boolean}>('/api/trips?audit=0',session,spacesTag.current);if(!r)return;spacesTag.current=r.etag;protectText(r.data.trips);setSpaces({records:r.data.trips,balances:spaceBalances(r.data.trips),canCreate:r.data.canCreate})}catch(e){if(quiet)return;if(!(e instanceof ApiError&&e.status===401))setProblem(errorText(e));else setProblem(t('err.sign_in'))}},[session]);
  const loadMe=useCallback(async(quiet=false)=>{try{const data=await call<MeData>('/api/me',session);protectText(data);setMe(data)}catch(e){if(!quiet)setProblem(errorText(e))}},[session]);
  useEffect(()=>{void loadSpaces();void loadMe()},[loadSpaces,loadMe]);
  // Keep these screens current: on return to the app, and every minute while it stays in view.
  useEffect(()=>{let last=Date.now();
    const resume=()=>{if(document.visibilityState!=='visible'||Date.now()-last<10000)return;last=Date.now();void loadSpaces(true);void loadMe(true)};
    const timer=setInterval(()=>{if(document.visibilityState==='visible')void loadSpaces(true)},60000);
    document.addEventListener('visibilitychange',resume);addEventListener('focus',resume);addEventListener('online',resume);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',resume);removeEventListener('focus',resume);removeEventListener('online',resume)}},[loadSpaces,loadMe]);

  const saved=useCallback((message:MessageKey)=>{setToast(t(message));void loadMe()},[loadMe,t]);
  const perform=useCallback(async(body:unknown,message:MessageKey)=>{try{await call('/api/me',session,body);saved(message)}catch(e){setToast(errorText(e));void loadMe()}},[session,saved,loadMe]);
  const theme=mode;
  const [chooser,setChooser]=useState(false);
  const confirmMe=useCallback(async(group:string,person:string)=>{try{const w=await call<{revision:number}>('/api/workspace',session);await call('/api/workspace',session,{action:'selfMember',group,person,revision:w.revision});spacesTag.current='';await loadSpaces()}catch(e){setToast(errorText(e))}},[session,loadSpaces]);
  const confirmAll=useCallback(async(rows:OccurrenceRow[])=>{
    const sums=new Map<string,number>();for(const o of rows)if(o.kind!=='income')sums.set(o.currency,(sums.get(o.currency)||0)+o.amount);
    if(!confirm(t('due.confirmAllAsk',{n:rows.length,total:[...sums].map(([c,v])=>formatMoney(v,c)).join(' + ')||'-'})))return;
    try{for(const o of rows)await call('/api/me',session,{action:'settle',id:o.id,date:o.due,amount:fromMinor(o.amount,o.currency)});setToast(t('done.confirmed'))}catch(e){setToast(errorText(e))}
    await loadMe();
  },[session,loadMe,t]);
  const today=me?.today||new Date().toISOString().slice(0,10);
  const common={theme,session,today,onSaved:saved};
  const targets=addTargets<any>(spaces?.records||[],today);
  const startAdd=()=>targets.rows.length?setChooser(true):setEntry({open:true});
  const currencyGuess=useMemo(()=>me?.transactions[0]?.currency||'MYR',[me]);
  const title=t(('nav.'+section) as MessageKey);

  return <div className="nx-root" data-mode={mode}>
    <div className="nx-layout">
      <nav className="nx-side" aria-label={t('nav.label')}><div className="nx-brand">{trNow('TripShare')}</div>
        {sections.map(s=>{const Icon=icons[s];return <button key={s} aria-current={section===s?'page':undefined} onClick={()=>go(s)}><Icon/>{t(('nav.'+s) as MessageKey)}</button>})}
        <button className="nx-add" onClick={startAdd}><Plus/>{t('entry.add')}</button></nav>
      <main className="nx-main" id="main">
        <div className="nx-top" role="banner"><h1>{title}</h1><button className="nx-avatar" onClick={()=>setMenu(true)} aria-label={t('profile.open')}>{initials(email)}</button></div>
        {problem&&<p className="nx-note nx-bad" role="alert">{problem} <button className="nx-link" onClick={()=>{setProblem('');void loadSpaces();void loadMe()}}>{t('common.retry')}</button></p>}
        {section==='home'&&<HomePage onConfirm={confirmMe} spaces={spaces} me={me} go={go} onSettle={()=>go('settle')} onOpenDue={setSettle} onEdit={row=>setEntry({open:true,row})}/>}
        {section==='spaces'&&<SpacesPage spaces={spaces} go={go}/>}
        {section==='settle'&&<SettlePage spaces={spaces} onConfirm={confirmMe}/>}
        {section==='me'&&<MePage shared={spaces?sharedRows(spaces.records):null} rates={spaces?savedRates(spaces.records):{}} onConfirmAll={rows=>void confirmAll(rows)} me={me} session={session} theme={theme} onSaved={saved} csvHref="/api/me?format=csv" onEdit={row=>setEntry({open:true,row})} onOpenDue={setSettle} onRule={row=>setRule({open:true,row})} onNewRule={()=>setRule({open:true})}
          onBudget={(category,currency)=>setBudget({category,currency})} onSkip={o=>void perform({action:'skip',id:o.id},'done.skipped')} onRestore={o=>void perform({action:'restore',id:o.id},'done.restored')}
          onRuleStatus={(r,status)=>{if(status==='ended'&&!confirm(t('rule.endConfirm',{title:r.title})))return;void perform({action:'rule_status',id:r.id,status,revision:r.revision},'done.saved')}}/>}
      </main>
    </div>
    <nav className="nx-bar-nav" aria-label={t('nav.label')}>
      {sections.slice(0,2).map(s=>{const Icon=icons[s];return <button key={s} aria-current={section===s?'page':undefined} onClick={()=>go(s)}><Icon/>{t(('nav.'+s) as MessageKey)}</button>})}
      <button className="nx-plus" aria-label={t('entry.add')} onClick={startAdd}><Plus/></button>
      {sections.slice(2).map(s=>{const Icon=icons[s];return <button key={s} aria-current={section===s?'page':undefined} onClick={()=>go(s)}><Icon/>{t(('nav.'+s) as MessageKey)}</button>})}
    </nav>
    <Sheet open={chooser} onClose={()=>setChooser(false)} theme={theme} title={t('entry.where')}>
      <div className="nx-card nx-list">
        {targets.rows.map(r=><a key={r.id} className="nx-row nx-target" href={'/?group='+encodeURIComponent(r.id)+'&tab=expenses&add=1'}><span className="nx-t"><b data-no-translate>{r.data.name}</b><small>{t(r.id===targets.current?'entry.now':'entry.split')}</small></span><span aria-hidden="true">›</span></a>)}
        <button type="button" className="nx-row nx-target" onClick={()=>{setChooser(false);setEntry({open:true})}}><span className="nx-t"><b>{t('entry.personal')}</b><small>{t('entry.personalHint')}</small></span><span aria-hidden="true">›</span></button>
      </div>
      <div className="nx-sheet-foot"><button className="nx-btn" onClick={()=>setChooser(false)}>{t('common.cancel')}</button></div>
    </Sheet>
    <EntrySheet {...common} open={entry.open} initial={entry.row} defaultCurrency={currencyGuess} onClose={()=>setEntry({open:false})}/>
    <RuleSheet {...common} open={rule.open} initial={rule.row} onClose={()=>setRule({open:false})}/>
    <SettleSheet {...common} open={!!settle} occurrence={settle} last={settle&&me?lastPaid(me.transactions,settle):0} onClose={()=>setSettle(null)}/>
    <BudgetSheet theme={theme} session={session} onSaved={saved} open={!!budget} month={today.slice(0,7)} currency={budget?.currency||'MYR'} category={budget?.category||'all'}
      current={me?.budgets.find(b=>b.month===today.slice(0,7)&&b.currency===budget?.currency&&b.category===budget?.category)?.amount||0} onClose={()=>setBudget(null)}/>
    <Sheet open={menu} onClose={()=>setMenu(false)} theme={theme} title={t('profile.title')}>
      <p className="nx-note">{email}</p>
      <div className="nx-field"><label>{t('profile.language')}</label><div className="nx-seg" role="group">{languages.map(l=><button key={l.id} aria-pressed={lang===l.id} onClick={()=>setLang(l.id)}>{l.label}</button>)}</div></div>
      <div className="nx-field"><label>{t('profile.appearance')}</label><div className="nx-seg" role="group">{(['system','light','dark'] as Mode[]).map(m=><button key={m} aria-pressed={mode===m} onClick={()=>{setMode(m);saveMode(m);localStorage.setItem('tripshare-theme',m==='dark'?'night':m);localStorage.setItem('tripshare-lighting-explicit','1');if(m==='system')localStorage.removeItem(MODE_KEY);else localStorage.setItem(MODE_KEY,m)}}>{t(('profile.'+m) as MessageKey)}</button>)}</div></div>
      <div className="nx-field"><button className="nx-btn" onClick={()=>setInstallHelp(v=>!v)}>{t('profile.install')}</button>{installHelp&&<p className="nx-note">{t('profile.installHelp')}</p>}</div>
      <div className="nx-field"><button className="nx-btn" disabled={exporting} onClick={()=>void exportAll()}>{exporting?t('profile.exporting'):t('profile.export')}</button><p className="nx-note">{t('profile.exportHelp')}</p></div>
      <div className="nx-sheet-foot"><button className="nx-btn" onClick={()=>setMenu(false)}>{t('common.close')}</button></div>
    </Sheet>
    <Toast message={toast} onDone={()=>setToast('')}/>
  </div>;
}
