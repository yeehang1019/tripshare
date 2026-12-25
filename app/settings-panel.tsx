'use client';
import {roles,unit,allowed,Event as TripEvent,Expense,Activity} from '@/lib/ledger';
import {Field,People} from './trip-controls';
import {checksum} from '@/lib/checkpoints';
import {GroupCheckpoints} from './group-checkpoints';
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
                            <hr />
                            <Field label="Name">
                              <input
                                value={groupName}
                                onChange={(v) => setGroupName(v.target.value)}
                                placeholder="Car A / Room 1"
                              />
                            </Field>
                            <People
                              people={e.people}
                              selected={groupPeople}
                              onChange={setGroupPeople}
                            />
                            <button
                              className="secondary"
                              disabled={busy}
                              onClick={async () => {
                                if (
                                  await send("group", {
                                    entity: {
                                      id: crypto.randomUUID(),
                                      name: groupName,
                                      people: groupPeople,
                                    },
                                  })
                                ) {
                                  setGroupName("");
                                  setGroupPeople([]);
                                }
                              }}
                            >
                              Save
                            </button>
                          </>
                        )}
                        {e.groups.map((g) => (
                          <div className="split-row" key={g.id}>
                            <span>{g.name}: {g.people.map(name).join(", ")}</span>
                            {can('members')&&<button className="text-button danger-text" disabled={busy} onClick={()=>ask('Delete '+g.name+'?',"This removes the Saved people selection. Your existing expenses and the people included in them won't change.",'deleteGroup',g.id)}>Remove</button>}
                          </div>
                        ))}
                      </div>
                      <div className="panel">
                        <h2>Settings &amp; downloads</h2>
                        {rec.owner&&<button className="secondary danger-text" disabled={busy} onClick={()=>{const eventId=rec.id,revision=rec.revision,eventName=e.name;setConfirm({title:`Delete ${eventName}?`,description:'Permanently delete this Trip / Money, including all expenses, repayment history, itinerary, bookings and checklist. Sharing links and admin access will also be removed. Export a backup below first if you want to keep a copy. This cannot be undone.',run:async()=>{if(await send('deleteEvent',{id:eventId,revision,confirmName:eventName})){setId('');setTab('Dashboard');setBill(null);setActivity(null);setPayment(null);setSettings(null);setPlannerDirty(false);setTemplateDirty(false);setCreating(false);setNotice(eventName+' deleted.')}}})}}>Delete {e.kind==='trip'?'Trip':'Money'}</button>}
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
                        <p className="muted">
                          Your download reflects the data at the time it was created. Downloading it won't record a payment or change what's owed.
                        </p>
                        {(rec.owner || can("export")) && (
                          <div className="export-grid">
                            <button
                              className="secondary"
                              onClick={() =>
                                download(
                                  JSON.stringify(
                                    {
                                      format: "tripshare-backup-v2",
                                      exportedAt: new Date().toISOString(),
                                      data: e,
                                    },
                                    null,
                                    2,
                                  ),
                                  "application/json",
                                  "TripShare_Backup.json",
                                )
                              }
                            >
                              Download full backup
                            </button>
                            <button
                              className="secondary"
                              onClick={() => {
                                const rows = [
                                  [
                                    "Date",
                                    "Merchant",
                                    "Category",
                                    "Currency",
                                    "Receipt total",
                                    "Settlement currency",
                                    "Settlement value",
                                    "Payers",
                                    "Consumers",
                                  ],
                                  ...e.expenses
                                    .filter((x) => !x.deleted)
                                    .map((b) => {
                                      const c = billCalc(b);
                                      return [
                                        b.date,
                                        b.merchant,
                                        b.category,
                                        b.currency,
                                        c.cashTotal / unit(b.currency),
                                        e.settlement,
                                        c.total / unit(e.settlement),
                                        b.payers
                                          .map((p) => name(p.person))
                                          .join(" / "),
                                        Object.entries(c.consumed)
                                          .map(
                                            ([p, v]) => name(p) + ": " + fmt(v),
                                          )
                                          .join(" / "),
                                      ];
                                    }),
                                ];
                                download(
                                  "\ufeff" +
                                    rows
                                      .map((r) =>
                                        r
                                          .map(
                                            (x) =>
                                              '"' +
                                              String(x)
                                                .replace(/^[=+@-]/, "'")
                                                .replaceAll('"', '""') +
                                              '"',
                                          )
                                          .join(","),
                                      )
                                      .join("\r\n"),
                                  "text/csv;charset=utf-8",
                                  "TripShare_Expenses.csv",
                                );
                              }}
                            >
                              Download expense CSV
                            </button>
                            <button
                              className="secondary"
                              onClick={() => {
                                import("../lib/report-export").then((m) =>
                                  m.exportExcel(e),
                                );
                              }}
                            >
                              Download Excel report
                            </button>
                          </div>
                        )}
                        <button
                          className="secondary"
                          onClick={() => {
                            setTab("Settlement");
                            setTimeout(() => window.print(), 100);
                          }}
                        >
                          Print / Save settlement PDF
                        </button>
                        {rec.owner && (
                          <>
                            <hr />
                            <Field label="Restore backup as a NEW event">
                              <input
                                type="file"
                                accept=".json"
                                onChange={async (v) => {
                                  const file = v.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    if (file.size > 4000000)
                                      throw Error("Backup too large");
                                    const j = JSON.parse(await file.text());
                                    if(j.checkpointSchema===1){if(typeof j.payload!=='string'||await checksum(j.payload)!==j.checksum)throw Error('Backup integrity check failed');j.data=JSON.parse(j.payload)}
                                    setConfirm({
                                      title: "Import as a new event?",
                                      description:
                                        "Existing events will not be overwritten. Sharing links and admin access are not restored.",
                                      run: async () => {
                                        if (
                                          await send("import", {
                                            data: j.data || j,
                                          })
                                        ) {
                                          setTab("Dashboard");
                                          setNotice(
                                            "Backup restored as a new event.",
                                          );
                                        }
                                      },
                                    });
                                  } catch (err) {
                                    setError((err as Error).message);
                                  }
                                }}
                              />
                            </Field>
                          </>
                        )}
                      </div>
                    </section>
                    {rec.owner&&<GroupCheckpoints disabled={busy||!!(settings||bill||payment||activity||plannerDirty||templateDirty)} key={rec.id} group={rec.id} event={e} revision={rec.revision} session={authenticatedSession} onDirty={setToolsDirty} onRestore={entity=>send("restoreCheckpoint",entity).then(Boolean)}/>}
                    {rec.owner&&<section className="panel"><h2>Members and permissions</h2><p>Account sign-in connection, invitations and roles now have a dedicated workspace.</p><button className="secondary" onClick={()=>navigate('People & Access')}>Open People & Access</button></section>}
                    {(rec.owner || rec.permissions.length > 0) && (
                      <section className="two-col">
                        <div className="panel">
                          <h2>Trash</h2>
                          {e.expenses
                            .filter((b) => b.deleted)
                            .map((b) => (
                              <div className="split-row" key={b.id}>
                                <span>
                                  {b.merchant}
                                  <small>{b.date}</small>
                                </span>
                                {allowed(
                                  rec.permissions,
                                  "restoreExpense",
                                  user,
                                  b,
                                ) && (
                                  <button
                                    className="secondary"
                                    onClick={() =>
                                      ask(
                                        "Restore expense?",
                                        "The expense will participate in balances again.",
                                        "restoreExpense",
                                        b.id,
                                      )
                                    }
                                  >
                                    Restore
                                  </button>
                                )}
                              </div>
                            ))}
                          {!e.expenses.some((b) => b.deleted) && (
                            <p className="muted">Your Trash is empty.</p>
                          )}
                        </div>
                        <div className="panel">
                          <h2>Activity log</h2>
                          {e.audit
                            .slice()
                            .reverse()
                            .map((a) => (
                              <details key={a.id}>
                                <summary>
                                  {a.action}
                                  <small>
                                    {a.date} · {a.actor}
                                  </small>
                                </summary>
                                <p className="muted">Record {a.entity}</p>
                                <h3>Before</h3>
                                <pre className="audit-json">
                                  {JSON.stringify(a.before, null, 2)}
                                </pre>
                                <h3>After</h3>
                                <pre className="audit-json">
                                  {JSON.stringify(a.after, null, 2)}
                                </pre>
                              </details>
                            ))}
                          {!e.audit.length && (
                            <p className="muted">
                              Changes made in this version will appear here.
                            </p>
                          )}
                        </div>
                      </section>
                    )}
                  </>
                );
}
