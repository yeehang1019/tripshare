'use client';
import {roles,unit,allowed,Event as TripEvent,Expense,Activity} from '@/lib/ledger';
import {Field,People} from './trip-controls';
import {checksum} from '@/lib/checkpoints';
import {Dispatch,SetStateAction} from 'react';
import {RecordT} from './trip-types';

// Extracted from TripApp unchanged: the values the markup used to close over are passed in ctx.
export type SettingsContext={
  e:TripEvent;
  accessInfo:any;
  can:(p: "addExpense" | "editOwn" | "editAll" | "settle" | "plan" | "members" | "export" | "viewAll") => boolean;
  setTarget:Dispatch<SetStateAction<string>>;
  setTargetPerson:Dispatch<SetStateAction<string>>;
  setRole:Dispatch<SetStateAction<string>>;
  setPermissions:Dispatch<SetStateAction<("addExpense" | "editOwn" | "editAll" | "settle" | "plan" | "members" | "export" | "viewAll")[]>>;
  busy:boolean;
  send:(action: string, extra?: any, refresh?: boolean) => Promise<any>;
  memberName:string;
  setMemberName:Dispatch<SetStateAction<string>>;
  setNotice:Dispatch<SetStateAction<string>>;
  groupName:string;
  setGroupName:Dispatch<SetStateAction<string>>;
  groupPeople:string[];
  setGroupPeople:Dispatch<SetStateAction<string[]>>;
  name:(p: string) => string;
  ask:(title: string, description: string, action: string, entityId: string) => void;
  rec:RecordT;
  setConfirm:Dispatch<SetStateAction<{ title: string; description: string; run: () => void; } | null>>;
  setId:Dispatch<SetStateAction<string>>;
  setTab:(next: string) => void;
  setBill:Dispatch<SetStateAction<Expense | null>>;
  setActivity:Dispatch<SetStateAction<Activity | null>>;
  setPayment:Dispatch<any>;
  setSettings:Dispatch<SetStateAction<TripEvent | null>>;
  setPlannerDirty:Dispatch<SetStateAction<boolean>>;
  setTemplateDirty:Dispatch<SetStateAction<boolean>>;
  setCreating:Dispatch<SetStateAction<boolean>>;
  setTemplateSource:Dispatch<SetStateAction<Expense | null>>;
  download:(text: string, type: string, filename: string) => void;
  billCalc:(b: Expense) => { cashTotal: number; cashSettle: number; supplierPaid: number; supplierRemaining: number; supplierGrossPaid: number; refunded: number; refundDue: number; netCashTotal: number; effectivePaymentStatus: "paid" | "postpaid" | "prepaid"; settlementReady: boolean; total: number; unpaid: { [k: string]: number; }; prepaid: { [k: string]: number; }; cost: number; consumed: { [k: string]: number; }; paid: { [k: string]: number; }; funding: { [k: string]: number; }; responsible: { [x: string]: number; }; shares: Record<string, number>; benefits: Record<string, number>; lines: { name: string; total: number; discount: number; people: string[]; values: number[]; }[]; tax: number; service: number; contribution: number; };
  fmt:(n: number) => string;
  setError:Dispatch<SetStateAction<string>>;
  settings:TripEvent | null;
  bill:Expense | null;
  payment:any;
  activity:Activity | null;
  plannerDirty:boolean;
  templateDirty:boolean;
  authenticatedSession:string;
  setToolsDirty:Dispatch<SetStateAction<boolean>>;
  navigate:(next: string, direction?: "all" | "owe" | "owed") => void;
  user:string;
};

export function renderSettings(ctx:SettingsContext){
  const {e,accessInfo,can,setTarget,setTargetPerson,setRole,setPermissions,busy,send,memberName,setMemberName,setNotice,groupName,setGroupName,groupPeople,setGroupPeople,name,ask,rec,setConfirm,setId,setTab,setBill,setActivity,setPayment,setSettings,setPlannerDirty,setTemplateDirty,setCreating,setTemplateSource,download,billCalc,fmt,setError,settings,bill,payment,activity,plannerDirty,templateDirty,authenticatedSession,setToolsDirty,navigate,user}=ctx;
  return (
                  <>
                    <section className="two-col">
                      <div className="panel">
                        <h2>People &amp; Saved people</h2>
                        {e.people.map((p) => {
                          const account = accessInfo.grants.find((g: any) => g.person === p.id);
                          const isAdmin = !!account?.permissions?.length;
                          return <div className="split-row member-access-row" key={p.id}>
                            <span>
                              <b>{p.name}</b>
                              <small>
                                {isAdmin ? "Event Admin" : "Member"}
                                {account?.email ? ` · ${account.email}` : " · Not linked to an email"}
                                {!p.active ? " · Inactive; history retained" : ""}
                              </small>
                            </span>
                            {can("members") && <span className="member-row-actions">
                              <button
                                className="secondary compact"
                                onClick={() => {
                                  setTarget(account?.email || "");
                                  setTargetPerson(p.id);
                                  const nextRole = isAdmin ? "Event Admin · this event only" : "Member · own data only";
                                  setRole(nextRole);
                                  setPermissions(account?.permissions || roles[nextRole]);
                                  document.getElementById("member-access")?.scrollIntoView({ behavior: "smooth", block: "start" });
                                }}
                              >
                                {account ? "Edit access" : "Link email"}
                              </button>
                              <button
                                className="secondary compact"
                                disabled={busy}
                                onClick={() => send("person", { entity: { ...p, active: !p.active } })}
                              >
                                {p.active ? "Set inactive" : "Reactivate"}
                              </button>
                            </span>}
                          </div>;
                        })}
                        {can("members") && (
                          <>
                            <Field label="Add member">
                              <input
                                value={memberName}
                                onChange={(v) => setMemberName(v.target.value)}
                              />
                            </Field>
                            <button
                              className="secondary"
                              disabled={busy || !memberName.trim()}
                              onClick={async () => {
                                if (
                                  await send("person", {
                                    entity: {
                                      id: crypto.randomUUID(),
                                      name: memberName.trim(),
                                      active: true,
                                    },
                                  })
                                ) {
                                  setMemberName("");
                                  setNotice("Person added.");
                                }
                              }}
                            >
                              Add member
                            </button>
                            </>)}
                      </div>
                      <div className="panel">
                        <h2>Settings</h2>
                        {rec.owner&&<button className="secondary danger-text" disabled={busy} onClick={()=>{const eventId=rec.id,revision=rec.revision,eventName=e.name;setConfirm({title:`Delete ${eventName}?`,description:'Permanently delete this Trip / Money, including all expenses, repayment history, itinerary, bookings and checklist. Sharing links and admin access will also be removed. This cannot be undone.',run:async()=>{if(await send('deleteEvent',{id:eventId,revision,confirmName:eventName})){setId('');setTab('Dashboard');setBill(null);setActivity(null);setPayment(null);setSettings(null);setPlannerDirty(false);setTemplateDirty(false);setCreating(false);setNotice(eventName+' deleted.')}}})}}>Delete {e.kind==='trip'?'Trip':'Money'}</button>}
                        {rec.owner && (
                          <button
                            className="secondary"
                            onClick={() => {
                              setCreating(false);setTemplateSource(null);
                              setSettings(structuredClone(e));
                            }}
                          >
                            Edit settings
                          </button>
                        )}
                        
                        
                      </div>
                    </section>
                                        {rec.owner&&<section className="panel"><h2>Members and permissions</h2><p>Account sign-in connection, invitations and roles now have a dedicated workspace.</p><button className="secondary" onClick={()=>navigate('People & Access')}>Open People & Access</button></section>}
                    
                  </>
                );
}
