'use client';
import {createContext,Fragment,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
import {dayText} from '@/lib/day-format';
import {startDomTranslate} from '@/lib/dom-translate';
import {detectLang,LANG_KEY,trFor,type Lang,type Tr} from '@/lib/space-i18n';
export const dayNow=(iso:string)=>dayText(iso,current==='zh');
type Ctx={lang:Lang;setLang:(l:Lang)=>void;tr:Tr};
// No provider (unit tests, server snippets) means English, so existing English assertions stay valid.
const Context=createContext<Ctx>({lang:'en',setLang(){},tr:trFor('en')});
// Module-level translator for components that are not wired to the context. The provider sets the
// language during render and remounts its children when it changes, so these strings refresh too.
let current:Lang='en';
export const trNow:Tr=(text,vars)=>trFor(current)(text,vars);
export function SpaceLangProvider({children}:{children:ReactNode}){
  const [lang,set]=useState<Lang>('zh');
  useEffect(()=>{set(detectLang(localStorage.getItem(LANG_KEY),navigator.languages||[navigator.language]))},[]);
  useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-Hans':'en'},[lang]);
  useEffect(()=>{if(lang!=='zh')return;return startDomTranslate()},[lang]);
  const value=useMemo<Ctx>(()=>({lang,setLang(l){localStorage.setItem(LANG_KEY,l);set(l)},tr:trFor(lang)}),[lang]);
  current=lang;
  return <Context.Provider value={value}><Fragment key={lang}>{children}</Fragment></Context.Provider>;
}
export const useTr=()=>useContext(Context);
