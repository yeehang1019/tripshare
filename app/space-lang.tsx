'use client';
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
import {detectLang,LANG_KEY,trFor,type Lang,type Tr} from '@/lib/space-i18n';
type Ctx={lang:Lang;setLang:(l:Lang)=>void;tr:Tr};
// No provider (unit tests, server snippets) means English, so existing English assertions stay valid.
const Context=createContext<Ctx>({lang:'en',setLang(){},tr:trFor('en')});
export function SpaceLangProvider({children}:{children:ReactNode}){
  const [lang,set]=useState<Lang>('zh');
  useEffect(()=>{set(detectLang(localStorage.getItem(LANG_KEY),navigator.languages||[navigator.language]))},[]);
  useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-Hans':'en'},[lang]);
  const value=useMemo<Ctx>(()=>({lang,setLang(l){localStorage.setItem(LANG_KEY,l);set(l)},tr:trFor(lang)}),[lang]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useTr=()=>useContext(Context);
