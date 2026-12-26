// Small message catalogue for the new screens (zh / en). Amounts and dates stay locale-neutral.
import {messages,type MessageKey} from './i18n-messages';
export type Lang='zh'|'en';
export const LANG_KEY='tripshare_lang';
export const languages:{id:Lang;label:string}[]=[{id:'zh',label:'中文'},{id:'en',label:'English'}];
/** Stored choice wins; otherwise Chinese (the owner's decision), whatever the browser language is. */
export function detectLang(stored:string|null|undefined,_browser:readonly string[]=[]):Lang{
  if(stored==='zh'||stored==='en')return stored;
  return 'zh';
}
export function translate(lang:Lang,key:MessageKey,vars?:Record<string,string|number>):string{
  const text=messages[lang][key]??messages.en[key]??key;
  return vars?text.replace(/\{(\w+)\}/g,(_,name)=>String(vars[name]??'')):text;
}
export type {MessageKey};
