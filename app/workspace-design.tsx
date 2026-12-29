"use client";
import {useTr,trNow} from './space-lang';
import {trNow as tr} from './space-lang';
import {MemberAvatar} from './member-avatar';
import {CopyError} from "./copy-feedback";
import {userError} from '@/lib/ui-copy';
import {useState,useMemo} from "react";
import {Palette,ArrowUpRight,ArrowLeftRight,Orbit,Layers,MapPinned,Users,UserRound,Plus,X,LayoutGrid,House} from 'lucide-react';
import {translate,type MessageKey} from '@/lib/i18n';
import {AccountSettingsEmbed,type Mode} from './account-settings';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {type useWorkspace} from './experience';
import type {RecordT} from './trip-app';
import {navIcons} from './workspace-navigation';
import {navLabel,orderDestinations} from '@/lib/navigation';
import {calculate,type Event} from '@/lib/ledger';
/** Current month as yyyy-mm-dd bounds; with a zone, the month is read in that zone (same rule as Home). */
export function monthBounds(now=new Date(),zone?:string):[string,string]{let year=now.getFullYear(),month=now.getMonth()+1;if(zone){try{const [y,m]=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit'}).format(now).split('-').map(Number);if(y&&m){year=y;month=m}}catch{}}return [`${year}-${String(month).padStart(2,'0')}-01`,`${year}-${String(month).padStart(2,'0')}-${String(new Date(year,month,0).getDate()).padStart(2,'0')}`]}
// Persisted style IDs remain compatible; only the two lighting-based looks are selectable.
export const completeThemes=[{style:'arcade' as const,palette:'cyberpunk',name:'Neon'},{style:'glass' as const,palette:'cyberpunk',name:'Glass'},{style:'cosmic' as const,palette:'cyberpunk',name:'Neon'}];
export function AppearancePanel({open,onOpenChange,workspace:w,palette,mode,motion,onChange,shared,email='',session=''}:{email?:string;session?:string;open:boolean;onOpenChange:(v:boolean)=>void;workspace:ReturnType<typeof useWorkspace>;palette:string;labels:Record<string,string>;mode:string;motion:string;onChange:(p:string,m:string,v:string,lightingChanged?:boolean)=>void;shared:boolean}){const {tr,lang,setLang}=useTr();
 return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="profile-panel"><DialogTitle>{translate(lang,'profile.title')}</DialogTitle><DialogDescription className="sr-only">{tr('Choose the look you prefer.')}</DialogDescription><AccountSettingsEmbed lang={lang} setLang={setLang} email={email} session={session} mode={mode==='night'?'dark':mode as Mode} onMode={m=>onChange(palette,m==='dark'?'night':m,motion,true)}/>{!shared&&<><button className="secondary" disabled={!w.ready||w.busy} aria-pressed={w.data.haptics} onClick={()=>w.save({action:'appearance',style:w.data.style,sound:w.data.sound,haptics:!w.data.haptics})}>{tr(w.data.haptics?'Touch feedback on':'Touch feedback off')}</button><details><summary>{tr('Advanced')}</summary><button className="secondary" disabled={!w.ready||w.busy} aria-pressed={w.data.sound} onClick={()=>w.save({action:'appearance',style:w.data.style,sound:!w.data.sound,haptics:w.data.haptics})}>{tr(w.data.sound?'Sound on':'Sound off')}</button></details></>}{w.error&&<p role="alert"><CopyError value={w.error}/></p>}</DialogContent></Dialog>;
}
export function ShellHeader({name,records,selected,onGroup,onCreateTrip,onCreateMoney,notification,profile,spaceDetails}:{name:string;records:RecordT[];selected:string;onGroup:(id:string)=>void;onCreateTrip?:()=>void;onCreateMoney?:()=>void;notification?:import('react').ReactNode;profile:import('react').ReactNode;spaceDetails?:import('react').ReactNode}){const {tr}=useTr();
 const [picker,setPicker]=useState(false),[account,setAccount]=useState(false),[query,setQuery]=useState('');
 return <><header className="shell-header"><a className="icon-button app-home-link" href="/?section=home" aria-label={tr("TripShare home")} title={tr("TripShare home")}><House size={20}/></a><button className="space-title" onClick={()=>setPicker(true)} aria-label={tr("Switch space")}><Orbit size={23}/><span>{name||trNow('TripShare')}</span><span className="space-chevron">⌄</span></button><div className="header-right"><a className="icon-button all-spaces-link" href="/?section=spaces" aria-label={tr("All spaces · 全部空间")} title={tr("All spaces · 全部空间")}><LayoutGrid size={20}/></a>{spaceDetails}{notification}<button className="icon-button profile-trigger" onClick={()=>setAccount(true)} aria-label={tr("Profile and appearance")}><UserRound size={21}/></button></div></header><Dialog open={picker} onOpenChange={setPicker}><DialogContent className="space-picker-panel"><DialogTitle>{tr('Choose a space')}</DialogTitle><DialogDescription className="sr-only">{tr('Switch between your trips and money spaces.')}</DialogDescription><label className="field">{tr('Find a space')}<input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr("Search spaces…")}/></label><div className="space-picker-list">{records.filter(r=>r.data.name.toLowerCase().includes(query.toLowerCase())).map(r=><button className="secondary" key={r.id} aria-current={r.id===selected?'true':undefined} onClick={()=>{onGroup(r.id);setPicker(false);setQuery('')}}><MemberAvatar id={r.id} name={r.data.name}/><span>{r.data.name}<small>{r.data.kind==='trip'?trNow('Trip'):trNow('Money')}</small></span><ArrowUpRight size={18}/></button>)}</div>{(onCreateTrip||onCreateMoney)&&<div className="space-create-actions">{onCreateTrip&&<button className="secondary" onClick={()=>{setPicker(false);onCreateTrip()}}><Plus size={16}/>{tr('New Trip')}</button>}{onCreateMoney&&<button className="secondary" onClick={()=>{setPicker(false);onCreateMoney()}}><Plus size={16}/>{tr('New Money space')}</button>}</div>}</DialogContent></Dialog><Dialog open={account} onOpenChange={setAccount}><DialogContent className="profile-panel"><DialogTitle>{tr('Profile')}</DialogTitle><DialogDescription className="sr-only">{tr('Your current view and preferences.')}</DialogDescription><div className="profile-actions" onClick={event=>{if((event.target as Element).closest("button.secondary"))setAccount(false)}}>{profile}</div></DialogContent></Dialog></>;
}
export function AdvancedAppLinks({heading=true}:{heading?:boolean}){const {tr}=useTr();const [open,setOpen]=useState(false),[content,setContent]=useState<'install'|'pocket'>('install');return <div className="advanced-app-links">{heading&&<h3>{tr('Advanced')}</h3>}<button className="secondary" onClick={()=>{setContent('install');setOpen(true)}}>{tr(trNow('Install TripShare'))} <ArrowUpRight size={18}/></button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogTitle>{content==='install'?trNow('Install TripShare'):trNow('Pocket Ledger')}</DialogTitle><DialogDescription>{content==='install'?trNow('In Edge, open ⋯ › Apps › Install TripShare. On iPhone, open TripShare in Safari, tap Share, then Add to Home Screen.'):trNow('Pocket Ledger uses the existing read-only integration to receive your personal expenses and payments. PayLater repayments are managed in Pocket Ledger; payments between friends stay in Settle up. This panel does not connect an account or start a sync.')}</DialogDescription></DialogContent></Dialog></div>}
type NavigationProps={destinations?:string[];onNavigate?:(tab:string)=>void;tab?:string;railOpen?:boolean;onRailClose?:()=>void;space?:"trip"|"money";selectedDetail?:import("react").ReactNode};
export function recentVisibleExpenses(record?:RecordT){
  if(!record)return [];
  const rows=record.personal
    ?record.personal.expenses.map(b=>({id:b.id,title:b.title,date:b.date,amount:b.consumed,category:b.category}))
    :record.data.expenses.filter(b=>!b.deleted).map(b=>({id:b.id,title:b.merchant,date:b.date,amount:calculate(b,record.data.settlement).total,category:b.category}));
  return rows.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id)).slice(0,3);
}
export function WorkspaceChrome({records,selected,onGroup,onAppearance,style,palette,event,member,destinations=[],onNavigate,tab,railOpen=false,onRailClose,space="money",selectedDetail,add}:{add?:import('react').ReactNode;records:RecordT[];selected:string;onGroup:(id:string)=>void;onAppearance:()=>void;style:string;palette:string;event?:Event;member:boolean}&NavigationProps){const {tr,lang}=useTr();
  const [query,setQuery]=useState('');
  const items=orderDestinations(destinations),firstSecondary=items.find(t=>['Checklist','Simple itinerary','My spending'].includes(t));

  const matches=records.filter(r=>r.data.name.toLowerCase().includes(query.trim().toLowerCase()));
  const recent=useMemo(()=>space!=="trip"?recentVisibleExpenses(records.find(r=>r.id===selected)):[],[railOpen,records,selected,space]);
  return <>
    <aside className="workspace-sidebar" aria-label={tr("Your spaces")}>
      <div className="sidebar-insignia"><Orbit size={27}/><span>{tr('TripShare')}</span></div>
      <nav className="sidebar-global" aria-label={translate(lang,'nav.label')} data-no-translate>{([['home',House],['spaces',LayoutGrid],['settle',ArrowLeftRight],['me',UserRound]] as const).map(([section,Icon])=><a key={section} href={'/?section='+section} aria-current={section==='spaces'?'true':undefined}><Icon size={17}/>{translate(lang,('nav.'+section) as MessageKey)}</a>)}</nav>
      <div className="sidebar-current" data-no-translate>{records.find(r=>r.id===selected)?.data.name}</div>
      <nav className="sidebar-navigation" aria-label={tr("Workspace sections")}>{items.map(item=>{const Icon=navIcons[item]||Layers;return <button className={item===firstSecondary||item==='Tools'?'money-nav-divider':undefined} key={item} aria-current={item===tab?'page':undefined} onClick={()=>onNavigate?.(item)}><Icon size={17}/>{tr(navLabel(item))}</button>})}</nav>
      <div className="sidebar-section">{tr('YOUR SPACES')} <small>{records.length}</small></div>
      {records.length>5&&<input className="group-filter" aria-label={tr("Find a space")} placeholder={tr("Find a space…")} value={query} onChange={e=>setQuery(e.target.value)}/>}
      <div className="sidebar-groups">{matches.map((r,i)=><button key={r.id} aria-current={r.id===selected?'true':undefined} onClick={()=>onGroup(r.id)}><span className={'group-orbit orbit-'+i%3}>{r.data.kind==='trip'?<MapPinned size={18}/>:<Users size={18}/>}</span><span><b>{r.data.name}</b><small>{r.data.kind==='trip'?trNow('Trip'):trNow('Money')}</small></span><ArrowUpRight size={14}/></button>)}{!matches.length&&<p className="sidebar-empty">{records.length?trNow('No matching spaces.'):trNow('Your Trip and Money spaces will appear here.')}</p>}</div>
      <button className="sidebar-appearance" onClick={onAppearance}><UserRound size={19}/><span><b data-no-translate>{translate(lang,'profile.title')}</b></span></button>
      {add}
    </aside>
    {selectedDetail&&<aside id="workspace-context-rail" className="context-rail" aria-label={tr("Current space details")} data-open={railOpen} onKeyDown={event=>{if(event.key==="Escape"&&railOpen&&window.matchMedia("(1024px <= width < 1280px)").matches){event.preventDefault();onRailClose?.()}}}><button className="rail-close icon-button" onClick={onRailClose} aria-label={tr("Close space details")}><X size={16}/></button>{selectedDetail?<div className="context-selected">{selectedDetail}</div>:<><div className="rail-orbit"><Orbit size={40}/><i/><i/></div></>}</aside>}
  </>;
}
