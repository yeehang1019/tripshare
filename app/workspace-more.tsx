import {ChevronRight, type LucideIcon} from 'lucide-react';
import {AdvancedAppLinks} from './workspace-design';
import {useTr} from './space-lang';

type Destination = {id:string; label:string; icon:LucideIcon; description?:string};
type Group = {label:string; destinations:Destination[]};

export function WorkspaceMore({space, groups, allowed, onNavigate}:{
  space:string;
  groups:Group[];
  allowed:string[];
  onNavigate:(destination:string)=>void;
}){
  const {tr}=useTr();
  return <section className="money-more panel">
    <h2>{tr('More')}</h2>
    <nav aria-label={tr('More {space} pages',{space:tr(space)})}>
      {groups.map(group=>{
        const destinations=group.destinations.filter(destination=>allowed.includes(destination.id));
        if(!destinations.length)return null;
        return <div className="workspace-more-group" key={group.label}>
          <h3>{tr(group.label)}</h3>
          {destinations.map(({id,label,icon:Icon,description})=><button className="workspace-more-row" type="button" key={id} onClick={()=>onNavigate(id)}>
            <Icon size={20} aria-hidden="true"/>
            <span>{tr(label)}{description&&<small>{tr(description)}</small>}</span>
            <ChevronRight size={16} aria-hidden="true"/>
          </button>)}
        </div>;
      })}
    </nav>
    <AdvancedAppLinks/>
  </section>;
}
