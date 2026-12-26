'use client';
import type {ReactNode} from 'react';
import {useTr} from './space-lang';
export default function HomeCharts({owner,category,daily,categoryBars,upfront}:{owner:boolean;category:ReactNode;daily:ReactNode;categoryBars:ReactNode;upfront:()=>ReactNode}){const {tr}=useTr();
 return <section className="dashboard-charts"><div className="panel"><h2>{tr('Spending by category')}</h2>{category}</div><div className="panel"><h2>{tr('Daily spending')}</h2>{daily}</div>{owner?<div className="panel"><div className="section-title"><h2>{tr('Who paid upfront')}</h2><span className="pill">{tr('OWNER VIEW')}</span></div>{upfront()}</div>:<div className="panel"><h2>{tr('Spending by category')}</h2>{categoryBars}</div>}</section>;
}
