'use client';
import {CopyAudience,CopyError} from './copy-feedback';
import {trNow as tr} from './space-lang';
import {House} from 'lucide-react';
import SimpleItinerary from './simple-itinerary';
import PersonalMoney from './personal-money';
import {RecordT} from './trip-types';
import {Space} from './space-navigation';
import {JSX,Dispatch,SetStateAction} from 'react';

// Extracted from TripApp unchanged: the values this view used to close over are passed in ctx.
export type MemberItineraryContext={
  rec:RecordT;
  tab:string;
  appearance:JSX.Element;
  setAppearanceOpen:Dispatch<SetStateAction<boolean>>;
  choose:(id: string) => void;
  records:RecordT[];
  switchSpace:(next: Space, activityId?: string) => void;
  error:string;
  plannerSelection:{ day: string; type: string; mode?: "day" | "bookings" | undefined; };
  setPlannerSelection:Dispatch<SetStateAction<{ day: string; type: string; mode?: "day" | "bookings" | undefined; }>>;
  busy:boolean;
  load:(force?: boolean, groupOverride?: string | undefined) => Promise<any>;
};

export function renderMemberItinerary(ctx:MemberItineraryContext){
  const {rec,tab,appearance,setAppearanceOpen,choose,records,switchSpace,error,plannerSelection,setPlannerSelection,busy,load}=ctx;
    const itinerary=rec.planning;
    const space:Space=itinerary&&tab!=='My spending'?'trip':'money';
    return <CopyAudience owner={!!rec?.owner}><div data-space={space} className="app workspace-app simple-member-app">{appearance}<header className="simple-member-header"><a className="brand" href="/">{tr('tripshare')}<span className="brand-dot">.</span></a><span>{rec.personal!.name}</span><button className="secondary" onClick={()=>setAppearanceOpen(true)}>{tr('Appearance')}</button></header><main><div className="simple-member-controls"><label className="field"><span>{tr('Trip / Money')}</span><select value={rec.id} onChange={event=>choose(event.target.value)}>{records.map(r=><option key={r.id} value={r.id}>{r.data.name}</option>)}</select></label><div className="simple-member-switch" role="group" aria-label={tr('My pages')}><a className="secondary" href="/?section=home"><House size={18}/>{tr('Home')}</a>{itinerary&&<button className="secondary" aria-pressed={space==='trip'} onClick={()=>switchSpace('trip')}>{tr('Itinerary')}</button>}<button className="secondary" aria-pressed={space==='money'} onClick={()=>switchSpace('money')}>{tr('My Money')}</button></div></div>{error&&<p className="message error" role="alert"><CopyError value={error} owner={!!rec?.owner}/></p>}{space==='trip'&&itinerary?<SimpleItinerary key={rec.id} event={itinerary} initialDay={plannerSelection.day} onDayChange={day=>setPlannerSelection(s=>({...s,day}))}/>:<PersonalMoney key={rec.id} view={rec.personal!} currency={rec.data.settlement}/>}<button className="text-button" disabled={busy} onClick={()=>load(true)}>{tr('Refresh latest')}</button></main></div></CopyAudience>;
  }
