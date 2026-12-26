'use client';
import {useTr,trNow} from './space-lang';
import {useState,type ReactNode} from 'react';
import {SlidersHorizontal} from 'lucide-react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
type Chip={id:string;label:string;remove:()=>void};
export default function ExpenseFilterBar({all,mine,thisMonth,onAll,onMine,onThisMonth,chips,children}:{all:boolean;mine:boolean;thisMonth:boolean;onAll:()=>void;onMine:()=>void;onThisMonth:()=>void;chips:Chip[];children:ReactNode}){
 const {tr}=useTr();
 const [open,setOpen]=useState(false);
 return <><div className="expense-filter-chips" aria-label={tr("Expense filters")}><button className="secondary" aria-pressed={all} onClick={onAll}>{tr('All')}</button><button className="secondary" aria-pressed={mine} onClick={onMine}>{tr('Mine')}</button><button className="secondary" aria-pressed={thisMonth} onClick={onThisMonth}>{tr('This month')}</button><button className="secondary" onClick={()=>setOpen(true)}><SlidersHorizontal size={16}/>{tr('Filters')}</button></div><div className="selected-expense-filters" aria-label={tr("Selected filters")}>{chips.map(chip=><button key={chip.id} aria-label={trNow('Remove filter:')+' '+chip.label} onClick={chip.remove}>{chip.label} ×</button>)}</div><Dialog open={open} onOpenChange={setOpen}><DialogContent className="expense-filters-sheet"><DialogTitle>{tr('Filters')}</DialogTitle><DialogDescription className="sr-only">{tr('Choose which expenses to show.')}</DialogDescription>{children}<button className="primary" onClick={()=>setOpen(false)}>{tr('Show expenses')}</button></DialogContent></Dialog></>;
}
