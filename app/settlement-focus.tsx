'use client';
import {trNow as tr} from './space-lang';
type Direction='all'|'owe'|'owed';
export default function SettlementFocus({scope,direction,personal,member,onChange}:{scope:'mine'|'everyone';direction:Direction;personal:boolean;member:boolean;onChange:(scope:'mine'|'everyone',direction:Direction)=>void}){
 return <div className="scope-switch" role="group" aria-label={tr('Settlement view')}>{personal&&<><button aria-pressed={scope==='mine'&&direction==='owe'} className={scope==='mine'&&direction==='owe'?'active':''} onClick={()=>onChange('mine','owe')}>{tr('You owe')}</button><button aria-pressed={scope==='mine'&&direction==='owed'} className={scope==='mine'&&direction==='owed'?'active':''} onClick={()=>onChange('mine','owed')}>{tr('You\'re owed')}</button></>}{!member&&<button aria-pressed={scope==='everyone'} className={scope==='everyone'?'active':''} onClick={()=>onChange('everyone','all')}>{tr('Everyone')}</button>}</div>
}
