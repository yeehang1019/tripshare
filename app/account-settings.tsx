'use client';
// The one account menu, used by the overview screens and inside every space.
import {useState} from 'react';
import {languages,translate,type Lang,type MessageKey} from '@/lib/i18n';
import './nx/nx.css';

export type Mode='system'|'light'|'dark';

export function AccountSettings({lang,setLang,mode,onMode,email,session,hideEmail=false}:{hideEmail?:boolean;lang:Lang;setLang:(l:Lang)=>void;mode:Mode;onMode:(m:Mode)=>void;email:string;session:string}){
  const t=(key:MessageKey)=>translate(lang,key);
  const [installHelp,setInstallHelp]=useState(false),[exporting,setExporting]=useState(false),[failed,setFailed]=useState(false);
  const read=async(path:string)=>{const r=await fetch(path,{headers:session?{'X-TripShare-Session':session}:{},cache:'no-store'});if(!r.ok)throw Error('export');return r.json()};
  const exportAll=async()=>{setExporting(true);setFailed(false);try{const [spaces,personal]=await Promise.all([read('/api/trips'),read('/api/me')]);
    const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),email,spaces,personal},null,1)],{type:'application/json'}),a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='tripshare-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(a.href)}catch{setFailed(true)}finally{setExporting(false)}};
  return <>
    {!hideEmail&&<p className="nx-note">{email}</p>}
    <div className="nx-field"><label>{t('profile.language')}</label><div className="nx-seg" role="group">{languages.map(l=><button type="button" key={l.id} aria-pressed={lang===l.id} onClick={()=>setLang(l.id)}>{l.label}</button>)}</div></div>
    <div className="nx-field"><label>{t('profile.appearance')}</label><div className="nx-seg" role="group">{(['system','light','dark'] as Mode[]).map(m=><button type="button" key={m} aria-pressed={mode===m} onClick={()=>onMode(m)}>{t(('profile.'+m) as MessageKey)}</button>)}</div></div>
    <div className="nx-field"><button type="button" className="nx-btn" onClick={()=>setInstallHelp(v=>!v)}>{t('profile.install')}</button>{installHelp&&<p className="nx-note">{t('profile.installHelp')}</p>}</div>
    <div className="nx-field"><button type="button" className="nx-btn" disabled={exporting} onClick={()=>void exportAll()}>{exporting?t('profile.exporting'):t('profile.export')}</button><p className="nx-note">{failed?t('err.generic'):t('profile.exportHelp')}</p></div>
  </>;
}

/** Wraps the menu in the shared look when it sits inside one of a space's dialogs. */
export function AccountSettingsEmbed(props:Parameters<typeof AccountSettings>[0]){
  return <div className="nx-root nx-portal" data-mode={props.mode} data-no-translate><AccountSettings {...props}/></div>;
}
