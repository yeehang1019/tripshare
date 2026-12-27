'use client';
import type {ReactNode} from 'react';
import {Dialog,DialogContent,DialogTitle} from '@/components/ui/dialog';

/** The first space is filled in on the page; later ones get their own dialog. */
export default function CreateShell({modal,title,onClose,children}:{modal:boolean;title:string;onClose:()=>void;children:ReactNode}){
  if(!modal)return <section className="panel">{children}</section>;
  return <Dialog open onOpenChange={v=>{if(!v)onClose()}}><DialogContent className="workspace-editor-sheet create-space-sheet" showCloseButton={false} aria-describedby={undefined}><DialogTitle className="sr-only">{title}</DialogTitle><section className="panel">{children}</section></DialogContent></Dialog>;
}
