// Safety net for static English text that is not wired through tr(). While the language is Chinese it
// replaces exact dictionary matches in text nodes and aria-label/placeholder/title attributes, and
// watches for later changes. Logic never reads these strings from the DOM, so this is display only.
import {zhSpace} from './space-zh';
import {zhExtra,zhPatterns} from './dom-zh';

const dict=new Map<string,string>();
for(const [k,v] of Object.entries({...zhSpace,...zhExtra}))if(!k.includes('|')&&k!==v)dict.set(k,v);
// Text people typed themselves. A member or bill called "Home" or "Paid" must be shown as written.
const typed=new Set<string>();
const TYPED_KEYS=new Set(['name','title','description','merchant','location','address','notes','remarks','details','text','destination','people']);
export function protectText(value:unknown,key=''):void{
  if(typeof value==='string'){if(TYPED_KEYS.has(key)&&value.trim())typed.add(value.trim());return}
  if(Array.isArray(value)){for(const v of value)protectText(v,key);return}
  if(value&&typeof value==='object')for(const [k,v] of Object.entries(value))protectText(v,k);
}
const ATTRS=['aria-label','placeholder','title'];
const SKIP='script,style,textarea,input,select,option,[data-no-translate]';

export function translateText(text:string):string{
  const trimmed=text.trim();
  if(!trimmed||typed.has(trimmed)||!/[A-Za-z]{2}/.test(trimmed))return text;
  let out=dict.get(trimmed);
  if(out===undefined)for(const [re,fn] of zhPatterns){const m=trimmed.match(re);if(m){out=fn(m);break}}
  if(out===undefined)return text;
  const lead=text.match(/^\s*/)![0],tail=text.match(/\s*$/)![0];
  return lead+out+tail;
}
function visit(node:Node){
  if(node.nodeType===Node.TEXT_NODE){
    const p=node.parentElement;if(!p||p.closest(SKIP))return;
    const next=translateText(node.nodeValue||'');if(next!==node.nodeValue)node.nodeValue=next;return;
  }
  if(node.nodeType!==Node.ELEMENT_NODE)return;
  const el=node as Element;if(el.matches(SKIP))return;
  for(const a of ATTRS){const v=el.getAttribute(a);if(v){const next=translateText(v);if(next!==v)el.setAttribute(a,next)}}
  el.childNodes.forEach(visit);
}
export function startDomTranslate(root:HTMLElement=document.body):()=>void{
  visit(root);
  const observer=new MutationObserver(records=>{
    observer.disconnect();
    try{for(const r of records){
      if(r.type==='childList')r.addedNodes.forEach(visit);
      else if(r.type==='characterData')visit(r.target);
      else if(r.type==='attributes')visit(r.target);
    }}finally{observe()}
  });
  function observe(){observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTRS})}
  observe();
  return ()=>observer.disconnect();
}
