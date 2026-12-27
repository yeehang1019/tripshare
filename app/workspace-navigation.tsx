'use client';
import {Fragment,type ReactNode} from 'react';
import {useTr} from './space-lang';
import {NavigationPill} from './navigation-pill';
import {WorkspaceMore} from './workspace-more';
import {Home,List,ArrowLeftRight,CalendarDays,Ellipsis,UserRound,Users,Settings2,ToolCase,Layers,Eye} from 'lucide-react';
import {navLabel,primaryTab} from '@/lib/navigation';
export const navIcons:Record<string,typeof Home>={Dashboard:Home,Itinerary:CalendarDays,Expenses:List,Settlement:ArrowLeftRight,More:Ellipsis,Checklist:Layers,'Simple itinerary':Eye,'My spending':UserRound,'People & Access':Users,Settings:Settings2,Tools:ToolCase};
const primary=['Dashboard','Itinerary','Expenses','Settlement','More'];
// Same bar for trips and everyday groups; Itinerary only appears where the space allows it.
export function BottomNav({tab,allowed,onNavigate,pending=0,loading=false,add}:{add?:ReactNode;tab:string;allowed:string[];onNavigate:(tab:string)=>void;pending?:number;loading?:boolean}){const {tr}=useTr();
  const items=primary.filter(t=>loading?t!=='Itinerary':allowed.includes(t));
  return <nav className="money-bottom-nav" aria-label={tr("Space navigation")} aria-busy={loading}><NavigationPill active={primaryTab(tab)}/>{items.map((t,i)=>{const Icon=navIcons[t];return <Fragment key={t}>{i===Math.ceil(items.length/2)&&add}<button disabled={loading} type="button" aria-current={primaryTab(tab)===t?'page':undefined} onClick={()=>onNavigate(t)}><span className="money-nav-icon"><Icon size={24}/>{t==='Settlement'&&pending>0&&<span role="img" className="money-nav-dot" aria-label={tr(pending===1?'{n} payment to settle':'{n} payments to settle',{n:pending})}/>}</span><span>{tr(navLabel(t))}</span></button></Fragment>})}</nav>;
}
const moreGroups=[
  {label:'Trip planning',destinations:[
    {id:'Checklist',label:navLabel('Checklist'),icon:Layers},
    {id:'Simple itinerary',label:navLabel('Simple itinerary'),icon:Eye},
  ]},
  {label:'Spending',destinations:[
    {id:'My spending',label:'My spending',icon:UserRound},
    {id:'Tools',label:navLabel('Tools'),icon:ToolCase,description:'Supplier balances, advance payments and bulk edits'},
  ]},
  {label:'Space',destinations:[
    {id:'People & Access',label:'People & Access',icon:Users},
    {id:'Settings',label:'Settings',icon:Settings2},
  ]},
];
export function MoreMenu({allowed,onNavigate}:{allowed:string[];onNavigate:(destination:string)=>void}){const {tr}=useTr();
  return <WorkspaceMore space="Space" groups={moreGroups} allowed={allowed} onNavigate={onNavigate}/>;
}
