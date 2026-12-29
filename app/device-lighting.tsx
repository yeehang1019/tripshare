"use client";
import {useEffect} from 'react';
import {resolveLighting,type Lighting} from '@/lib/appearance';
// Prepare the next page while the pointer is on its link, so opening it feels immediate. Added here
// because a script written into the page head does not survive the app starting up.
const PRERENDER={prerender:[{where:{and:[{href_matches:'/*'},{not:{href_matches:'/api/*'}},{not:{href_matches:'/cdn-cgi/*'}},{not:{href_matches:'/signout*'}}]},eagerness:'moderate'}]};
export default function DeviceLighting(){useEffect(()=>{if(!HTMLScriptElement.supports?.('speculationrules')||document.querySelector('script[type=speculationrules]'))return;const s=document.createElement('script');s.type='speculationrules';s.textContent=JSON.stringify(PRERENDER);document.head.appendChild(s)},[]);useEffect(()=>{const device=window.matchMedia('(prefers-color-scheme: dark)');const update=()=>{let mode:Lighting='system';try{const saved=localStorage.getItem('tripshare-theme');if(localStorage.getItem('tripshare-lighting-explicit')==='1'&&(saved==='light'||saved==='night'||saved==='system'))mode=saved}catch{}document.documentElement.dataset.theme=resolveLighting(mode,device.matches)};update();device.addEventListener('change',update);window.addEventListener('storage',update);return()=>{device.removeEventListener('change',update);window.removeEventListener('storage',update)}},[]);return null}
