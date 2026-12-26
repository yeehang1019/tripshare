import {orderDestinations} from '@/lib/navigation';
import {useTr} from './space-lang';
import type {RecordT} from './trip-app';
// `Space` is derived from the record (a trip or an everyday money group), never chosen by the user.
export type Space='trip'|'money';
export const tripSections=['Simple itinerary','Itinerary','Checklist'];
export const isTripSection=(tab:string)=>tripSections.includes(tab);
export function tripRecords(records:RecordT[]){return records.filter(r=>r.data.kind==='trip'&&(!!r.planning||!r.personal&&(r.owner||r.permissions.length>0)))}
export function spaceDestinations(record:RecordT|undefined,space:Space,shared=false){
  if(space==='trip')return record&&(record.owner||record.permissions.includes('plan'))?tripSections:['Simple itinerary'];
  if(!record)return [];
  if(record.personal)return ['My spending'];
  return ['Dashboard','Expenses','Settlement',...(record.owner||(!shared&&record.data.people.some(p=>p.id===record.person))?['My spending']:[]),...(record.owner&&!shared?['People & Access','Settings']:[])];
}
// Every destination allowed in one space, in navigation order. Shared (PIN) viewers keep the
// money-only list they always had; trip pages are never widened for them.
export function workspaceDestinations(record:RecordT|undefined,shared=false){
  if(!record)return [];
  const money=spaceDestinations(record,'money',shared);
  if(shared)return money;
  const trip=tripRecords([record]).length?spaceDestinations(record,'trip'):[];
  return orderDestinations([...money,...trip,...(trip.includes('Itinerary')?['Dashboard']:[]),...(!record.personal||record.ownEntries?.length?['Tools']:[]),'More']);
}
export function resolveSpaceRoute(records:RecordT[],requested:string|null,group:string|null){
  // `space=trip` is a legacy URL hint: it only picks the fallback space when the group is missing or inaccessible.
  const available=requested==='trip'?tripRecords(records):records;
  return {record:records.find(r=>r.id===group)||available[0]};
}
