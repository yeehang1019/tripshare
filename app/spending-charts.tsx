'use client';
import {useTr} from './space-lang';
import {trNow as tr} from './space-lang';
import type {Expense} from '@/lib/ledger';
import {chartSlices,OTHER_CATEGORIES} from '@/lib/amount-expression';

type Calc={consumed:Record<string,number>;total:number};
type Common={bills:Expense[];me:string;billCalc:(bill:Expense)=>Calc;fmt:(amount:number)=>string;personal:boolean};
const sliceColors=['var(--chart-1)','var(--chart-2)','var(--chart-3)','var(--chart-4)','var(--chart-5)'];

export function SpendingBars({bills,me,billCalc,fmt,personal,field,onPick}:Common&{field:'category'|'merchant'|'date';onPick:(field:'category'|'merchant'|'date',value:string)=>void}){const {tr}=useTr();
  const data:Record<string,number>={};
  bills.forEach(bill=>{const calc=billCalc(bill);data[bill[field]]=(data[bill[field]]||0)+(personal?calc.consumed[me]||0:calc.total)});
  const sorted=Object.entries(data).sort((a,b)=>b[1]-a[1]),max=Math.max(1,...Object.values(data));
  return <div className="bars">
    {sorted.map(([label,value],index)=><button className="bar-row" key={label} onClick={()=>onPick(field,label)}>
      <span>{field==='category'?tr(label):label}</span><b>{fmt(value)}</b>
      <div><i style={{width:Math.max(value/max*100,1)+'%',background:sliceColors.slice(0,4)[index%4]}}/></div>
    </button>)}
    {!sorted.length&&<p className="muted">{tr('No expenses yet. Add one with the + button.')}</p>}
  </div>;
}

export function SpendingDonut({bills,me,billCalc,fmt,personal,onPick}:Common&{onPick:(category:string)=>void}){const {tr}=useTr();
  const data:Record<string,number>={};
  bills.forEach(bill=>{const calc=billCalc(bill);data[bill.category]=(data[bill.category]||0)+(personal?calc.consumed[me]||0:calc.total)});
  const entries=chartSlices(data),total=entries.reduce((sum,[,value])=>sum+value,0);
  let cursor=0;
  const gradient=entries.map(([,value],index)=>{const start=cursor;cursor+=total?value/total*100:0;return `${sliceColors[index%sliceColors.length]} ${start}% ${cursor}%`}).join(', ');
  return <div className="donut-chart-wrap">
    <div className="donut-chart" style={{background:total?`conic-gradient(${gradient})`:'var(--muted)'}}><div><b>{fmt(total)}</b><small>{tr('Total')}</small></div></div>
    <div className="donut-legend">{entries.map(([label,value],index)=><button key={label} onClick={()=>onPick(label===OTHER_CATEGORIES?'All':label)}><i style={{background:sliceColors[index%sliceColors.length]}}/><span>{tr(label)}</span><b>{fmt(value)}</b></button>)}</div>
  </div>;
}
