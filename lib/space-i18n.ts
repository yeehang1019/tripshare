// Chinese strings for the space pages (Expenses, Settle up). English text is the key.
// Placeholders use {name}. Unknown text falls back to English, so a missing entry is never blank.
import {detectLang,LANG_KEY,type Lang} from './i18n';
import {zhSpace} from './space-zh';
import {zhExtra} from './dom-zh';
export type Tr=(text:string,vars?:Record<string,string|number>)=>string;
export function trFor(lang:Lang):Tr{
  return (text,vars)=>{
    // "Text|context" separates two meanings of the same English word; English shows only the text.
    const plain=text.split('|')[0],base=lang==='zh'?zhSpace[text]??zhExtra[text]??plain:plain;
    return vars?base.replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??'')):base;
  };
}
export {detectLang,LANG_KEY};
export type {Lang};
