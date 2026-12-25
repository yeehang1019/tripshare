'use client';
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
import {detectLang,translate,LANG_KEY,type Lang,type MessageKey} from '@/lib/i18n';
type Ctx={lang:Lang;setLang:(l:Lang)=>void;t:(key:MessageKey,vars?:Record<string,string|number>)=>string};
const LangContext=createContext<Ctx>({lang:'zh',setLang(){},t:(key)=>key});
export function LangProvider({children}:{children:ReactNode}){
  const [lang,set]=useState<Lang>('zh');
  // Read the stored/browser language after hydration so server and first client render match.
  useEffect(()=>{set(detectLang(localStorage.getItem(LANG_KEY),navigator.languages||[navigator.language]))},[]);
  useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-Hans':'en'},[lang]);
  const value=useMemo<Ctx>(()=>({lang,setLang(l){localStorage.setItem(LANG_KEY,l);set(l)},t:(key,vars)=>translate(lang,key,vars)}),[lang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}
export const useT=()=>useContext(LangContext);
