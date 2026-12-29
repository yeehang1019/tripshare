"use client";
import {useTr,trNow} from './space-lang';
import {trNow as tr} from './space-lang';
import {pairSettlement,type BillSettlement} from '@/lib/settlement-display';
import {successFeedback,type SuccessKind} from '@/lib/ui-interactions';
import HomeCharts from "./home-charts";
import MoneyHome,{HomeSkeleton} from "./money-home";
import {CopyAudience,CopyError} from "./copy-feedback";
import {watchLighting} from '@/lib/appearance';
import {directoryEvent} from '@/lib/group-directory';
import {BottomNav,MoreMenu} from './workspace-navigation';
import {readRoute,writeRoute,navLabel} from '@/lib/navigation';
import {groupCache} from '@/lib/group-cache';
import {isSpaceAddress,LEAVE_EVENT,openRoute} from '@/lib/app-route';
import {outstandingSummary,outstandingText} from '@/lib/settlement-outstanding';
import { useEffect, useState, useRef, useMemo } from "react";
import {Plus, Check as CheckIcon, HandCoins, UserRound, LayoutDashboard, MapPinned, ReceiptText, Settings2, ShieldCheck} from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {Event as TripEvent, Expense, Activity, Permission, ledger, calculate, blankExpense, repeatExpense, currencies, money, allowed} from "@/lib/ledger";
import {Pick, Field, Amount, RateInput} from "./trip-controls";
import { usableRate } from "@/lib/amount-expression";
import {SaveStatus} from "./save-recovery";
import {draftScope as makeDraftScope, removeDraft} from "@/lib/local-drafts";
import {MoneyTools} from "./money-tools";
import ExpenseEditor from "./expense-editor";
import {SupplierPayment,ExpenseConflict,PaymentConflict} from "./money-actions";
import TripPlanner from "./trip-planner";
import AgongFund from "./agong-fund";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import MotionLayer from "./motion-layer";
import {PeopleAccess} from "./collaboration";
import {isTripSection,workspaceDestinations,resolveSpaceRoute,type Space} from "./space-navigation";
import {PanelRight} from "lucide-react";
import CreateShell from "./create-shell";
import {inviteToken as readInvite} from "@/lib/invite-link";
import {AccountSettingsEmbed} from "./account-settings";
import {AppearancePanel,ShellHeader,WorkspaceChrome,completeThemes,monthBounds} from "./workspace-design";
import {useWorkspace, TemplateShelf, PersonalHub, TravelFunding, feedback} from "./experience";
import SimpleItinerary from './simple-itinerary';
import {newEvent,paletteLabels,resolvePalette,type RecordT,type InstallPrompt,type PaletteName,type ThemeMode,type MotionMode} from './trip-types';
export type {RecordT} from './trip-types';
import {SpendingBars,SpendingDonut} from './spending-charts';
import {loadTripData,sendTripAction,type LoadContext,type SendContext} from './trip-data';
import {renderExpenseRows,ExpenseFilters,type ExpenseRowsContext} from './expense-list';
import {renderMemberItinerary} from './member-itinerary-view';
import {renderPersonalMoney} from './personal-money-view';
import {renderExpensesTab} from './expenses-panel';
import {renderSettlement} from './settlement-panel';
import {renderSettings} from './settings-panel';
export default function TripApp({ authenticatedEmail = "", authenticatedAccount = "", authenticatedSession = "" }: { authenticatedEmail?: string; authenticatedAccount?:string; authenticatedSession?: string }) {
  const [records, setRecords] = useState<RecordT[]>([]),
    [id, setId] = useState(""),
    [me, setMe] = useState(""),
    [tab, setTabState] = useState("Dashboard"),
    [user, setUser] = useState(authenticatedEmail),
    [canCreateEvents, setCanCreateEvents] = useState(false),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null),
    [installHelp, setInstallHelp] = useState(false),
    [standalone, setStandalone] = useState(false),
    [bill, setBill] = useState<Expense | null>(null),
    [draftRevision, setDraftRevision] = useState(0),
    [creating, setCreating] = useState(false),
    [settings, setSettings] = useState<TripEvent | null>(null),
    [names, setNames] = useState("YH, ET, YC, FZ, WZ, ZY, IVAN, JH"),
    [activity, setActivity] = useState<Activity | null>(null),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [cat, setCat] = useState("All"),
    [merchant, setMerchant] = useState(""),
    [accessInfo, setAccessInfo] = useState<any>({ grants: [] }),
    [target, setTarget] = useState(""),
    [targetPerson, setTargetPerson] = useState(""),
    [role, setRole] = useState("Member · own data only"),
    [permissions, setPermissions] = useState<Permission[]>([]),
    [memberName, setMemberName] = useState(""),
    [payment, setPayment] = useState<any>(null),
    [settlementScope, setSettlementScope] = useState<"mine" | "everyone">("everyone"),
    [theme, setTheme] = useState<ThemeMode>("light"),
    [palette, setPalette] = useState<PaletteName>("cyberpunk"),
    [motionMode, setMotionMode] = useState<MotionMode>("smooth"),
    [confirm, setConfirm] = useState<{
      title: string;
      description: string;
      run: () => void;
    } | null>(null);
  const groupDirectory=useRef<RecordT[]>([]),groupMemory=useRef(new Map<string,{record:RecordT;etag:string}>());
  const diskCache=useRef<ReturnType<typeof groupCache>|null>(null),cachePending=useRef(false);
  const {tr,lang,setLang}=useTr();
  const [allGroupsLoaded,setAllGroupsLoaded]=useState(false),[allGroupsBusy,setAllGroupsBusy]=useState(false);
  const responseCache=useRef<{etag:string;snapshot:any;session:string}|null>(null);
  const loading=useRef<Promise<any>|null>(null);
  // Request ordering: each load/loadAcross bumps the epoch; revokedAt records the epoch at which a
  // space was found inaccessible, so an older in-flight response can't bring it back.
  const requestEpoch=useRef(0),revokedAt=useRef(new Map<string,number>());
  const transport=<T,>(work:Promise<T>)=>work.catch(error=>{throw Object.assign(error instanceof Error?error:Error(String(error)),{transport:true})});
  const [problemId,setProblemId]=useState("");
  const [syncState,setSyncState]=useState("loaded"),[lastSync,setLastSync]=useState("");
  function setTab(next:string){setTabState(next)}
  const [focusActivity,setFocusActivity]=useState("");
  const [expenseMine,setExpenseMine]=useState(false);
  const [selectedSettlement,setSelectedSettlement]=useState('');
  const [settlementBillFilter,setSettlementBillFilter]=useState('');
  const [settlementDirection,setSettlementDirection]=useState<'all'|'owe'|'owed'>('all');
  const [focusExpense,setFocusExpense]=useState(''),[jumpEpoch,setJumpEpoch]=useState(0);
  const baselineBill=useRef<Expense|null>(null),sending=useRef(false);
  const [undoExpense,setUndoExpense]=useState<Expense|null>(null);
  useEffect(()=>{if(!undoExpense)return;const timer=setTimeout(()=>{setUndoExpense(null);setNotice("")},5000);return()=>clearTimeout(timer)},[undoExpense]);
  const appearanceSaveQueue=useRef(Promise.resolve());
  useEffect(()=>{if(!notice||notice.length>70)return;const timer=setTimeout(()=>setNotice(""),5000);return()=>clearTimeout(timer)},[notice]);
  const lightingTouched=useRef(false);
  const appearanceTouched=useRef(false);
  const billDirty = useRef(false);
  const [editorEpoch,setEditorEpoch]=useState(0),[templateEpoch,setTemplateEpoch]=useState(0);
  const [supplierBill,setSupplierBill]=useState<{expense:Expense;revision:number}|null>(null);
  const [expenseConflict,setExpenseConflict]=useState<{base:Expense|null;mine:Expense;latest?:Expense;record:RecordT}|null>(null);
  const [paymentConflict,setPaymentConflict]=useState<{payment:any;before:number;record:RecordT}|null>(null);
  const [routeReady,setRouteReady]=useState(false);
  const navigationCursor=useRef({url:'',index:0,ready:false}),restoringPop=useRef(false),approvedPop=useRef(false),applyingPop=useRef(false),routeLoading=useRef(false);
  const popHandler=useRef<(event:PopStateEvent)=>void>(()=>{});
  const allowedFor=(record:RecordT|undefined)=>workspaceDestinations(record,false);
  const [activityFilter,setActivityFilter]=useState("");
  const [plannerDirty,setPlannerDirty]=useState(false);
  const [toolsDirty,setToolsDirty]=useState(false),[toolsEpoch,setToolsEpoch]=useState(0);
  const [plannerSelection,setPlannerSelection]=useState<{day:string;type:string;mode?:'day'|'bookings'}>({day:"",type:"All"});
  const [payerFilter,setPayerFilter]=useState(""),[statusFilter,setStatusFilter]=useState("All");
  const [templateDirty,setTemplateDirty]=useState(false);
  const workspace=useWorkspace(authenticatedSession,true);
  const [templateSource,setTemplateSource]=useState<Expense|null>(null);
  const [inviteToken,setInviteToken]=useState(''),[invitePrompt,setInvitePrompt]=useState(false),[newInviteLink,setNewInviteLink]=useState('');
  const [expenseLimit,setExpenseLimit]=useState(50);
  const [appearanceOpen,setAppearanceOpen]=useState(false);
  const [railOpen,setRailOpen]=useState(false);
  useEffect(()=>{setRailOpen(localStorage.getItem("tripshare-context-rail")==="open");},[]);
  function setDetailsOpen(open:boolean){
    setRailOpen(open);
    localStorage.setItem("tripshare-context-rail",open?"open":"closed");
    requestAnimationFrame(()=>{
      document.querySelector<HTMLElement>(open?"#workspace-context-rail .rail-close":".space-details-toggle")?.focus();
    });
  }

  useEffect(()=>{const invitation=readInvite(window.location.search,window.location.hash),kept=new URLSearchParams(window.location.search);kept.delete('invite');if(invitation&&true){setInviteToken(invitation);setInvitePrompt(true);history.replaceState(null,'',window.location.pathname+(kept.size?'?'+kept:''))}},[]);
  function celebrateSave(message='Expense saved.',kind:SuccessKind='expense',rowId?:string){feedback(workspace.data.sound,false);successFeedback(message,kind,rowId)}
 const rec = records.find((x) => x.id === id&&!x.directoryOnly) || records.filter(x=>!x.directoryOnly)[0],
    e = (isTripSection(tab)?rec?.planning:undefined)||rec?.data;
  const space:Space=e?.kind==='trip'&&rec&&(!rec.personal||!!rec.planning)?'trip':'money';
  const localScope=user&&rec?.id?makeDraftScope(user,rec.id):undefined;
  const can = (p: Permission) => !!rec?.permissions.includes(p);
  const isMember = !!rec && !rec.owner && rec.permissions.length === 0 && !!rec.person;
  const canViewGroup = !!rec && !rec.personal && (rec.owner || rec.permissions.includes("viewAll") || rec.permissions.includes("editAll"));
  const canViewTrip=!!e&&e.kind==="trip"&&(canViewGroup||!!rec?.planning);
  const editing = useRef(false),
    accessLoaded = useRef(false);
  editing.current = !!(bill || activity || settings || payment || busy || toolsDirty || plannerDirty || templateDirty || supplierBill || expenseConflict || paymentConflict);
  function load(force=false,groupOverride?:string):Promise<any>{if(loading.current)return force?loading.current.then(()=>load(true,groupOverride)):loading.current;const work=performLoad(groupOverride);loading.current=work;return work.finally(()=>{if(loading.current===work)loading.current=null})}
  const loadContext:LoadContext={requestEpoch,id,shared:false,diskCache,authenticatedAccount,authenticatedEmail,groupMemory,cachePending,setRecords,setLoaded,setLastSync,setSyncState,transport,authenticatedSession,groupDirectory,revokedAt,setCanCreateEvents,setError,setProblemId,responseCache,setAllGroupsLoaded,setUser};
  function performLoad(groupOverride?:string){return loadTripData(loadContext,groupOverride)}
  useEffect(() => {
    const savedTheme = localStorage.getItem("tripshare-theme");
    const savedPalette = localStorage.getItem("tripshare-palette");
    const savedMotion = localStorage.getItem("tripshare-motion");
    const upgradedMotion=localStorage.getItem("tripshare-motion-upgraded")==="yes";
    localStorage.setItem("tripshare-motion-upgraded","yes");
    setTheme(localStorage.getItem("tripshare-lighting-explicit")==="1"&&(["light","night","system"].includes(savedTheme||"")) ? savedTheme as ThemeMode : "system");
    const restoredPalette = resolvePalette(savedPalette);
    if (restoredPalette) setPalette(restoredPalette);
    if (["full", "smooth", "battery"].includes(savedMotion || "") && (upgradedMotion||savedMotion==="battery")) setMotionMode(savedMotion as MotionMode);
    if (authenticatedSession) {
      fetch("/api/preferences", { headers: { "X-TripShare-Session": authenticatedSession } })
        .then((response) => response.ok ? response.json() : null)
        .then((preference:any) => {
          if (!preference) return;
          const syncedPalette = resolvePalette(preference.palette);
          if (syncedPalette&&!appearanceTouched.current) setPalette(syncedPalette);
          if (!lightingTouched.current&&["system", "light", "night"].includes(preference.mode)){localStorage.setItem("tripshare-lighting-explicit",preference.lightingExplicit?"1":"0");setTheme(preference.lightingExplicit?preference.mode:"system");}
          if (["full", "smooth", "battery"].includes(preference.motion) && (upgradedMotion||preference.motion==="battery")) setMotionMode(preference.motion);
        })
        .catch(() => {});
    }
  }, [authenticatedSession]);
  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setStandalone(isStandalone);
    const capturePrompt = (event: globalThis.Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", capturePrompt);
    return () => window.removeEventListener("beforeinstallprompt", capturePrompt);
  }, []);
  useEffect(() => {
    const device = window.matchMedia("(prefers-color-scheme: dark)");
    const stopLighting=watchLighting(theme,device,value=>{document.documentElement.dataset.theme=value});
    document.documentElement.dataset.palette = completeThemes.find(t=>t.style===workspace.data.style)!.palette;
    document.documentElement.dataset.motionMode = motionMode;
    document.documentElement.dataset.touchFeedback = workspace.data.haptics?'on':'off';
    localStorage.setItem("tripshare-theme", theme);
    localStorage.setItem("tripshare-palette", palette);
    localStorage.setItem("tripshare-motion", motionMode);
    return stopLighting;
  }, [motionMode, palette, theme,workspace.data.style,workspace.data.haptics]);
  function saveAppearance(nextPalette: PaletteName, nextTheme: ThemeMode, nextMotion: MotionMode, lightingChanged=false) {
    if(lightingChanged){lightingTouched.current=true;localStorage.setItem("tripshare-lighting-explicit","1");localStorage.setItem("tripshare_nx_mode",nextTheme==="night"?"dark":nextTheme)}
    appearanceTouched.current=true;
    setPalette(nextPalette);
    setTheme(nextTheme);
    setMotionMode(nextMotion);
    if (authenticatedSession) {
      appearanceSaveQueue.current=appearanceSaveQueue.current.catch(()=>{}).then(()=>fetch("/api/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-TripShare-Session": authenticatedSession },
        body: JSON.stringify({ palette: nextPalette, mode: nextTheme, motion: nextMotion, lightingChanged }),
      })).then(response=>{if(!response.ok)throw Error("Appearance save failed")}).catch(()=>{setError("We couldn't save your appearance settings. Your choice still applies on this device.")});
    }
  }
  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (!editing.current && !sending.current && document.visibilityState === "visible") load();
    }, 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!e) return;
    const pref = rec.person;
    setMe(
      rec.owner
        ? e.people.some((p) => p.id === pref) ? pref! : ""
        : e.people.some((p) => p.id === rec.person) ? rec.person : "",
    );
    setExpenseMine(false);setPayerFilter("");setStatusFilter("All");setPlannerSelection({day:"",type:"All"});
    setActivityFilter("");
    setStart("");
    setEnd("");
    setCat("All");
    setMerchant("");
    setSettlementBillFilter('');setSettlementDirection('all');
    setSettlementScope(!!rec.person?"mine":"everyone");
    if(!routeReady&&!applyingPop.current){const params=new URLSearchParams(window.location.search);setTab(readRoute(params,allowedFor(rec)))}
    setBill(null);
    setActivity(null);
setPlannerDirty(false);setTemplateDirty(false);
    setSettings(null);
    setAccessInfo({ grants: [] });
    accessLoaded.current = false;
    setSupplierBill(null);setExpenseConflict(null);setPaymentConflict(null);setPayment(null);baselineBill.current=null;
    setFocusExpense('');
  }, [rec?.id]);
  useEffect(()=>{if(!editing.current)setMe(rec?.person||'')},[rec?.person]);
  useEffect(()=>{
    if(!loaded||routeReady)return;
    const params=new URLSearchParams(window.location.search);
    const route=resolveSpaceRoute(records,params.get('space'),params.get('group'));
    if(route.record)setId(route.record.id);
    setTab(readRoute(params,allowedFor(route.record)));
    setFocusActivity(params.get('activity')||'');setRouteReady(true);
  },[loaded,routeReady]);
  useEffect(()=>{
    if(!routeReady||!loaded)return;
    const url=new URL(window.location.href);
    if(rec?.id)url.searchParams.set('group',rec.id);else url.searchParams.delete('group');
    if((tab==='Itinerary'||tab==='Dashboard')&&focusActivity)url.searchParams.set('activity',focusActivity);else url.searchParams.delete('activity');
    if(tab==='Simple itinerary')url.searchParams.set('simple','1');else url.searchParams.delete('simple');
    if(routeLoading.current)return;
    writeRoute(url,tab);
    const path=url.pathname+url.search+url.hash,cursor=navigationCursor.current;
    if(!cursor.ready||applyingPop.current){const index=history.state?.tripshareIndex??(applyingPop.current?cursor.index:0);history.replaceState({...history.state,tripshareIndex:index},'',path);navigationCursor.current={url:window.location.href,index,ready:true};applyingPop.current=false}
    else if(window.location.href!==url.href){const index=cursor.index+1;history.pushState({...history.state,tripshareIndex:index},'',path);navigationCursor.current={url:window.location.href,index,ready:true}}

  },[tab,rec?.id,focusActivity,routeReady,loaded]);
  popHandler.current=(event:PopStateEvent)=>{
    if(restoringPop.current){restoringPop.current=false;return}
    const target=window.location.href,cursor=navigationCursor.current,targetIndex=event.state?.tripshareIndex??0,delta=cursor.index-targetIndex;
    if(editing.current&&!approvedPop.current&&delta){restoringPop.current=true;history.go(delta);setConfirm({title:'Leave unsaved input?',description:'Open editors will close. Expense and plan drafts remain recoverable on this browser.',run:()=>{if(sending.current)return;clearUnsavedInput();approvedPop.current=true;history.go(-delta)}});return}
    approvedPop.current=false;
    if(!isSpaceAddress(new URL(target).searchParams))return; // leaving for the overview
    void (async()=>{routeLoading.current=true;try{const params=new URL(target).searchParams,group=params.get('group');let targetRecord=records.find(r=>r.id===group);if(group&&(!targetRecord||targetRecord.directoryOnly)){const result=await load(true,group);if(!result)return;targetRecord=groupMemory.current.get(group)?.record}const route=resolveSpaceRoute(targetRecord?[targetRecord,...records.filter(r=>r.id!==targetRecord.id)]:records,params.get('space'),group);clearUnsavedInput();applyingPop.current=true;if(route.record)setId(route.record.id);setFocusActivity(params.get('activity')||'');setTab(readRoute(params,allowedFor(route.record)));navigationCursor.current={url:target,index:targetIndex,ready:true}}finally{routeLoading.current=false}})();
  };
  useEffect(()=>{const pop=(event:PopStateEvent)=>popHandler.current(event),leave=(event:BeforeUnloadEvent)=>{if(editing.current){event.preventDefault();event.returnValue=''}};window.addEventListener('popstate',pop);window.addEventListener('beforeunload',leave);return()=>{window.removeEventListener('popstate',pop);window.removeEventListener('beforeunload',leave)}},[]);
  // Moving to the overview no longer reloads the page, so ask about unsaved input here.
  useEffect(()=>{const leave=(event:Event)=>{if(!editing.current)return;event.preventDefault();const {proceed}=(event as CustomEvent<{proceed?:()=>void}>).detail;if(proceed)setConfirm({title:'Leave unsaved input?',description:'Open editors will close. Expense and plan drafts remain recoverable on this browser.',run:()=>{if(sending.current)return;clearUnsavedInput();proceed()}})};window.addEventListener(LEAVE_EVENT,leave);return()=>window.removeEventListener(LEAVE_EVENT,leave)});
  useEffect(()=>{if(focusExpense){setStart("");setEnd("");setCat("All");setMerchant("");return;}if(tab==="My spending"){const [a,b]=monthBounds();setStart(a);setEnd(b);setCat("All");setMerchant("");}else if(tab==="Expenses"){setStart("");setEnd("");}},[tab,rec?.id,jumpEpoch]);
  useEffect(() => {
    if (tab === "Settings" && rec?.owner && !accessLoaded.current) {
      accessLoaded.current = true;
      send("accessInfo", {}, false).then((j) => {
        if (j) setAccessInfo(j);
      });
    }
  }, [tab, rec?.id, rec?.owner]);
  const name = (p: string) => e?.people.find((x) => x.id === p)?.name || p;
  useEffect(()=>setExpenseLimit(50),[rec?.id,tab,start,end,cat,merchant,payerFilter,statusFilter]);
  const hasPersonalAccess = !!e && (rec.owner || (e.people.some((p) => p.id === rec.person)));
  const fmt = (n: number) => money(n, e?.settlement || "MYR");
  async function reviewLatestPlan(){
    if(busy)return false;setSyncState('refreshing');const snapshot=await load(true);
    const latest=snapshot?.trips?.find((r:RecordT)=>r.id===rec?.id);
    if(!latest){setError("Your browser draft is kept. This space may no longer be accessible.");return false}
    setDraftRevision(latest.revision);setNotice('Latest plan loaded. Review your changes and their impact before saving again.');return true;
  }
  const sendContext:SendContext={cachePending,setError,sending,setBusy,diskCache,setSyncState,setAllGroupsLoaded,authenticatedSession,rec,setProblemId,space,setTab,user,baselineBill,setExpenseConflict,setPaymentConflict,setId,groupDirectory,load,setNotice,setLastSync,localScope};
  function send(action: string, extra: any = {}, refresh = true){return sendTripAction(sendContext,action,extra,refresh)}
  function add(mode: "simple" | "itemized" = "simple", a?: Activity, inTrip=false, status:Expense["paymentStatus"]="paid") {
    if (!e || !can("addExpense")) return;
    const context=rec.entryContext||e;
    const payer = context.people.find((p) => p.id === me)?.id || context.people[0].id;
    const b = blankExpense(context, payer);
    b.mode = mode;
    b.paymentStatus=status;
    setError("");
    if (mode === "itemized") {
      b.items[0].people = [payer];
      b.items[0].weights = [1];
    }
    if (a) {
      b.merchant = a.name;
      b.date = a.date;
      b.category = a.category;
      b.activity = a.id;
      if (a.people.length) {
        b.items[0].people = [...a.people];
        b.items[0].weights = a.people.map(() => 1);
      }
    }
    baselineBill.current=null;
    setBill(b);
    setDraftRevision(rec.revision);
  }
  function edit(b: Expense) {
    baselineBill.current=structuredClone(b);
    setError("");
    setBill(structuredClone(b));
    setDraftRevision(rec.revision);

  }
  function duplicateExpense(source: Expense) {
    try {
      setError("");
      baselineBill.current=null;
      setBill(repeatExpense(source));
      setDraftRevision(rec.revision);
    } catch (err) {
      setError(err instanceof Error?err.message:"Could not repeat this expense");
    }
  }
  function clearUnsavedInput() {
    setToolsDirty(false);setToolsEpoch(v=>v+1);
    setSupplierBill(null);setExpenseConflict(null);setPaymentConflict(null);baselineBill.current=null;
    setBill(null);
    setActivity(null);
    setPlannerDirty(false);setTemplateDirty(false);
    setPayment(null);
    setSettings(null);
    setCreating(false);setTemplateSource(null);
  }
  function openSupplierPayment(expense:Expense){
    const run=()=>{clearUnsavedInput();baselineBill.current=structuredClone(expense);setSupplierBill({expense:structuredClone(expense),revision:rec.revision})};
    if(editing.current)setConfirm({title:"Replace your unsaved changes?",description:"Your unsaved input will be discarded before confirming this business payment.",run});else run();
  }
  function choose(id:string){
    const target=records.find(r=>r.id===id);
    const next=target?.personal?'My spending':'Dashboard';
    const run=async()=>{clearUnsavedInput();if(target?.directoryOnly){const result=await load(true,id);if(!result)return}setFocusExpense('');setFocusActivity('');setId(id);setTab(next)};
    if(editing.current)setConfirm({title:'Leave unsaved input?',description:'Open editors will close. Expense and plan drafts remain recoverable on this browser.',run});else run();
  }
  function whatsapp(text: string) {
    window.open(
      "https://wa.me/?text=" + encodeURIComponent(text),
      "_blank",
      "noopener,noreferrer",
    );
  }
  function shareText() {
    if (!e) return "";
    const heading = isMember
      ? `${name(me)}'s settlement`
      : `Settlement`;
    return `${e.name}\n${heading}\n${outstandingText(outstandingSummary(e,visibleTransfers.map(t=>({...t,fromName:name(t.from),toName:name(t.to)})),{billId:settlementBillFilter,person:settlementScope==='mine'||isMember?me:undefined},sum?.calculations)) || "No outstanding balance"}`;
  }
  const calculations=useMemo(()=>new WeakMap<Expense,ReturnType<typeof calculate>>(),[e]);
  function billCalc(b:Expense){let value=calculations.get(b);if(!value){value=calculate(b,e!.settlement);calculations.set(b,value)}return value}
  const sum = useMemo(()=>e ? ledger(e) : null,[e]),
    personal = sum?.people[me];
  const settlementRowsByBill=useMemo(()=>{const index=new Map<string,BillSettlement[]>();for(const calculation of sum?.calculations||[])for(const row of pairSettlement(calculation).rows){const rows=index.get(row.id)||[];rows.push(row);index.set(row.id,rows)}return index},[sum]);
  const scopedTransfers = sum
    ? settlementScope === "mine"
      ? sum.transfers.filter((transfer) => transfer.from === me || transfer.to === me)
      : sum.transfers
    : [];
  const visibleTransfers=scopedTransfers.filter(t=>settlementScope==='everyone'||!hasPersonalAccess||settlementDirection==='all'||settlementDirection==='owe'&&t.from===me||settlementDirection==='owed'&&t.to===me);
  const filteredSettlement=settlementBillFilter&&tab==='Settlement'&&e&&sum
    ?outstandingSummary(e,visibleTransfers,{billId:settlementBillFilter},sum.calculations):null;
  const selectedSettlementBill=e?.expenses.find(bill=>bill.id===settlementBillFilter);
  const settlementCount=filteredSettlement?filteredSettlement.rows.length:visibleTransfers.length;
  const settlementReviews=(sum?.calculations||[]).filter(c=>(settlementScope==='everyone'||c.from===me||c.to===me)&&(c.unappliedForward||c.unappliedReverse));
  const visiblePayments = e
    ? e.payments.filter((p) => !isMember || p.from === me || p.to === me)
    : [];
  const crossGroupBalances = useMemo(()=>tab==="Settlement" ? records.flatMap((record) => {
    const memberId = record.person;
    if (!memberId || !record.data.people.some((person) => person.id === memberId)) return [];
    const groupLedger = record.personal ? null : ledger(record.data);
    const transfers = record.personal?.transfers || groupLedger!.transfers;
    const consumption = record.personal?.consumed ?? groupLedger?.people[memberId]?.consumed ?? 0;
    const paid = record.personal?.paid ?? groupLedger?.people[memberId]?.paid ?? 0;
    return [{
      id: record.id,
      name: record.data.name,
      kind: record.data.kind,
      currency: record.data.settlement,
      member: record.data.people.find((person) => person.id === memberId)!.name,
      consumed: consumption,
      paid,
      unpaid: record.personal?.unpaid ?? groupLedger?.people[memberId]?.unpaid ?? 0,
      prepaid: record.personal?.prepaid ?? groupLedger?.people[memberId]?.prepaid ?? 0,
      pay: transfers.filter((transfer) => transfer.from === memberId).reduce((total, transfer) => total + transfer.amount, 0),
      receive: transfers.filter((transfer) => transfer.to === memberId).reduce((total, transfer) => total + transfer.amount, 0),
    }];
  }) : [],[tab,records,me]);
  const crossGroupTotals = Object.entries(crossGroupBalances.reduce<Record<string, { pay: number; receive: number }>>((totals, group) => {
    const currency = totals[group.currency] ||= { pay: 0, receive: 0 };
    currency.pay += group.pay;
    currency.receive += group.receive;
    return totals;
  }, {}));
  const unselectedOwnerGroups = records.filter(record=>record.owner&&!crossGroupBalances.some(group=>group.id===record.id)).length;
  useEffect(()=>{setExpenseMine(false);setSettlementDirection('all');setSelectedSettlement('')},[rec?.id]);
  useEffect(()=>{if(tab!=='Expenses')setExpenseMine(false);if(tab!=='Settlement'){setSelectedSettlement('');setSettlementDirection('all')}},[tab]);
  const filtered =
    e?.expenses.filter(
      (b) =>
        !b.deleted &&
        (!expenseMine||b.items.some(item=>item.people.includes(me))||(b.supplierPayments||b.payers).some(p=>p.person===me)) &&
        (!activityFilter||b.activity===activityFilter) &&
        (!payerFilter||(b.supplierPayments||b.payers).some(p=>p.person===payerFilter)) &&
        (statusFilter==="All"||billCalc(b).effectivePaymentStatus===statusFilter) &&
        (!start || b.date >= start) &&
        (!end || b.date <= end) &&
        (cat === "All" || cat === b.category) &&
        (!merchant ||
          b.merchant.toLowerCase().includes(merchant.toLowerCase())),
    ) || [];
  // Home charts pass all bills; Expenses/My spending views pass their filtered list.
  function bars(key: "category" | "merchant" | "date", personal = false, source = filtered) {
    return <SpendingBars bills={source} me={me} billCalc={billCalc} fmt={fmt} personal={personal} field={key} onPick={(field, value) => {
      if (field === "category") setCat(value);
      if (field === "merchant") setMerchant(value);
      if (field === "date") { setStart(value); setEnd(value); }
      setTab(personal ? "My spending" : "Expenses");
    }} />;
  }
  function donut(personalOnly = false, source = filtered) {
    return <SpendingDonut bills={source} me={me} billCalc={billCalc} fmt={fmt} personal={personalOnly} onPick={category => { setCat(category); setTab(personalOnly ? "My spending" : "Expenses"); }} />;
  }
  const ask = (
    title: string,
    description: string,
    action: string,
    entityId: string,
  ) =>
    setConfirm({
      title,
      description,
      run: async () => {
        if (await send(action, { entityId })){setNotice("Saved.");if(action.startsWith("undo"))successFeedback("Payment undone.","undo")}
      },
    });
  function removeExpenseFromList(b:Expense){const linked=e!.payments.filter(p=>!p.deleted).flatMap(p=>p.allocations||[]).some(a=>a.expense===b.id&&a.amount>0);ask('Delete expense?',tr(linked?'{name} has a recorded repayment. The linked amount is set aside with this expense and will not reduce newer expenses. You can restore it from Recently deleted.':'{name} will be excluded from balances. You can restore it from Recently deleted.',{name:b.merchant}),'deleteExpense',b.id)}
  async function restoreExpense(b:Expense){if(await send('restoreExpense',{entityId:b.id}))setNotice('Expense restored.')}
  const expenseRowsContext:ExpenseRowsContext={tr,billCalc,e,setConfirm,edit,me,shared:false,rec,user,busy,openSupplierPayment,removeExpenseFromList,can,duplicateExpense,setTemplateSource,name,fmt,settlementRowsByBill,canViewGroup,switchSpace};
  function expenseRows(list: Expense[], personalOnly = false, expanded=false, closePreview?:()=>void) {return renderExpenseRows(expenseRowsContext,list,personalOnly,expanded,closePreview)}
  function expenseFilters(showSearch:boolean){if(!e)return null;return <ExpenseFilters e={e} showSearch={showSearch} start={start} setStart={setStart} end={end} setEnd={setEnd} cat={cat} setCat={setCat} payerFilter={payerFilter} setPayerFilter={setPayerFilter} statusFilter={statusFilter} setStatusFilter={setStatusFilter} activityFilter={activityFilter} setActivityFilter={setActivityFilter} merchant={merchant} setMerchant={setMerchant} setExpenseMine={setExpenseMine} setPlannerSelection={setPlannerSelection}/>}
  function navigate(next:string,direction:'all'|'owe'|'owed'='all'){
    if(!allowedFor(rec).includes(next))return;
    const run=()=>{
      if(next==='Settlement'){
        const personalDirection=hasPersonalAccess&&me?direction:'all';
        setSettlementDirection(personalDirection);
        setSettlementScope(isMember||personalDirection!=='all'||(!!rec.person)?'mine':'everyone');
        setSettlementBillFilter('');
      }
      clearUnsavedInput();setFocusExpense('');setActivityFilter('');setFocusActivity('');setTab(next);
    };
    if(editing.current)setConfirm({title:'Leave unsaved input?',description:'Open editors will close. Expense and plan drafts remain recoverable on this browser.',run});else run();
  }
  function requestCloseBill(){if(busy)return;if(!billDirty.current&&!templateDirty){if(localScope&&bill)removeDraft(localScope,"expense",bill.id);setBill(null);setTemplateSource(null);return}setConfirm({title:"Discard this expense?",description:(rec.personal?rec.ownEntries||[]:e?.expenses||[]).some(saved=>saved.id===bill?.id)?"Your saved bill will stay unchanged.":"",run:()=>{if(localScope&&bill)removeDraft(localScope,"expense",bill.id);setBill(null);setTemplateSource(null);setTemplateDirty(false)}})}
  async function saveExpense(entity:Expense){
    const existing=(rec.personal?rec.ownEntries||[]:e?.expenses||[]).some(saved=>saved.id===entity.id);
    if(!await send('expense',{entity,revision:draftRevision}))return false;
    if(localScope)removeDraft(localScope,'expense',entity.id);
    setBill(null);setUndoExpense(null);setNotice(existing?'Expense saved.':'Expense added.');
    if(!existing&&(rec.owner||allowed(rec.permissions,'deleteExpense',user,{...entity,createdBy:user})))setUndoExpense(entity);
    celebrateSave(existing?'Expense saved.':'Expense added.','expense',entity.id);return true;
  }
  function openPreparedExpense(entity:Expense){const run=()=>{setDraftRevision(rec?.revision||0);billDirty.current=false;setBill(entity);setEditorEpoch(n=>n+1)};if(billDirty.current)setConfirm({title:"Replace your unsaved changes?",description:"Your current draft will be replaced.",run});else run()}
  function requestAdd(){if(editing.current){setConfirm({title:"Replace your unsaved changes?",description:"Your unsaved changes will be discarded before starting a new expense.",run:()=>{clearUnsavedInput();add()}})}else add()}
  function startNewEvent(kind:'trip'|'daily'){
    const run=()=>{clearUnsavedInput();setCreating(true);setSettings({...newEvent(),kind});if(!rec)setTab('Settings')};
    if(editing.current)setConfirm({title:'Create a new space?',description:'Your current input will be discarded. Saved trips and bills will stay unchanged.',run});else run();
  }
  // Cancelling a form that was opened from the Spaces page returns there.
  function cancelSpaceForm(){setSettings(null);setCreating(false);setTemplateSource(null);if(newRequested.current){editing.current=false;openRoute('/?section=spaces')}} // the form is closing: nothing left to ask about
  // `?add=1` (from the big + on Home) opens the expense form once the space is loaded.
  const addRequested=useRef(false);
  useEffect(()=>{if(addRequested.current||!loaded||!rec)return;const url=new URL(window.location.href);if(url.searchParams.get('add')!=='1'||url.searchParams.get('group')!==rec.id)return;addRequested.current=true;url.searchParams.delete('add');history.replaceState(history.state,'',url);if(rec.owner||can('addExpense'))requestAdd()},[loaded,rec]);
  // `?new=trip|group` (from the Spaces page) opens the create-space form once, then clears the parameter.
  const newRequested=useRef(false);
  useEffect(()=>{if(newRequested.current||false||!loaded||!canCreateEvents)return;const want=new URLSearchParams(window.location.search).get('new');if(want!=='trip'&&want!=='group')return;newRequested.current=true;const url=new URL(window.location.href);url.searchParams.delete('new');history.replaceState(history.state,'',url);startNewEvent(want==='trip'?'trip':'daily')},[loaded,canCreateEvents]);
  // Opens the itinerary or the expenses of the current space, optionally focused on one plan.
  function switchSpace(next:Space,activityId=''){
    const target=next==='trip'?(rec?.personal&&!rec.permissions.length?'Simple itinerary':activityId?'Itinerary':'Dashboard'):rec?.personal?'My spending':activityId?'Expenses':'Dashboard';
    if(!allowedFor(rec).includes(target))return;
    const run=()=>{clearUnsavedInput();setFocusExpense('');setFocusActivity(next==='trip'?activityId:'');setActivityFilter(next==='money'?activityId:'');setTab(target)};
    if(editing.current)setConfirm({title:'Leave unsaved input?',description:'Open editors will close. Expense and plan drafts remain recoverable on this browser.',run});else run();
  }
  const destinations=allowedFor(rec);
  const spaceRecords=records;
  const confirmationDialog=(<AlertDialog
        open={!!confirm}
        onOpenChange={(v) => {
          if (!v) setConfirm(null);
        }}
      >
        <AlertDialogContent aria-describedby={confirm?.description?"workspace-confirm-description":undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?tr(confirm.title):''}</AlertDialogTitle>
            {confirm?.description&&<AlertDialogDescription id="workspace-confirm-description">{tr(confirm.description)}</AlertDialogDescription>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant={/^(Discard|Undo|Reverse)/.test(confirm?.title||"")?"default":"outline"}>{confirm?.title.startsWith("Discard")?tr("Keep editing"):/^(Undo|Reverse)/.test(confirm?.title||"")?tr("Keep payment"):tr("Cancel")}</AlertDialogCancel>
            <AlertDialogAction variant={/^(Discard|Undo|Reverse)/.test(confirm?.title||"")?"outline":"default"} className={/^(Discard|Undo|Reverse)/.test(confirm?.title||"")?"negative-confirm":undefined}
              onClick={() => {
                const run = confirm?.run;
                setConfirm(null);
                run?.();
              }}
            >
              {confirm?.title==="Discard this expense?"?tr("Discard expense"):confirm?.title.startsWith("Discard")?tr("Discard changes"):/^(Undo|Reverse)/.test(confirm?.title||"")?tr("Undo payment"):tr("Confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>);
  function homeCharts(){const allBills=e!.expenses.filter(b=>!b.deleted);return <HomeCharts owner={!!rec.owner} category={donut(false,allBills)} daily={bars('date',false,allBills)} categoryBars={bars('category',false,allBills)} upfront={()=><div className="bars">{Object.entries(sum!.people).map(([id,p])=><p className="split-row" key={id}><span>{name(id)}</span><b>{fmt(p.paid)}</b></p>)}</div>}/>}

  const invitationFlow=<div className="invitation-flow">{invitePrompt&&<section className="panel invitation-prompt"><h2>{tr('Join your friends')}</h2><p>{tr('Join using the name selected for you. You\'ll see your own spending and payments.')}</p><button className="primary" disabled={busy} onClick={async()=>{if(await send("acceptInvite",{token:inviteToken})){setInvitePrompt(false);setInviteToken("");setNotice("Joined.")}}}>{trNow('Accept as')}{' '}{user}</button><button className="secondary" onClick={()=>{setInvitePrompt(false);setInviteToken("")}}>{tr('Dismiss')}</button></section>}</div>;
  const shellHeader=<ShellHeader name={e?.name||'TripShare'} records={spaceRecords} selected={rec?.id||''} onGroup={choose} onCreateTrip={loaded&&canCreateEvents?()=>startNewEvent('trip'):undefined} onCreateMoney={loaded&&canCreateEvents?()=>startNewEvent('daily'):undefined} spaceDetails={tab==='Expenses'&&focusExpense&&<button type="button" className="icon-button space-details-toggle" onClick={()=>setDetailsOpen(!railOpen)} aria-label={tr("Space details")} aria-expanded={railOpen} aria-controls="workspace-context-rail"><PanelRight size={18} aria-hidden="true"/></button>} profile={<><div className="profile-identity"><UserRound size={28}/><div><b>{user||trNow('Read-only')}</b><p>{rec?.owner?trNow('Owner'):rec?.personal?trNow('Member'):trNow('Admin')}</p></div></div>{e&&rec?.owner&&<Field label={tr("Viewing")}><Pick label={tr("Viewing member")} value={me} options={e.people} onChange={person=>{setMe(person);localStorage.setItem('tripshare-person-'+rec.id,person)}}/>{me&&me!==rec.person&&<button className="secondary" disabled={workspace.busy} onClick={async()=>{if(await workspace.save({action:'selfMember',group:rec.id,person:me}))await load(true)}}>{tr('Confirm this member is me')}</button>}{!rec.person&&<small>{tr('Your identity is unconfirmed. Choose your own name and confirm.')}</small>}</Field>}<AccountSettingsEmbed hideEmail={user===authenticatedEmail} lang={lang} setLang={setLang} email={authenticatedEmail} session={authenticatedSession} mode={theme==='night'?'dark':theme} onMode={m=>saveAppearance(palette,m==='dark'?'night':m,motionMode,true)}/></>}/>;
  const chrome=<WorkspaceChrome add={can('addExpense')&&!bill?<button type="button" className="primary desktop-add-expense" onClick={requestAdd}><Plus size={20}/> {tr('Add expense')}</button>:undefined} records={spaceRecords} selected={rec?.id||""} onGroup={choose} onAppearance={()=>setAppearanceOpen(true)} onNavigate={navigate} destinations={rec?.owner?destinations.filter(item=>item!=="Simple itinerary"):destinations} tab={tab} style={workspace.data.style} palette={paletteLabels[palette]} event={e} member={!!rec?.personal} railOpen={railOpen} onRailClose={()=>setDetailsOpen(false)} space={space} selectedDetail={tab==='Expenses'&&focusExpense&&e&&filtered.some(b=>b.id===focusExpense)?<><button className="text-button" onClick={()=>{const id=focusExpense;setFocusExpense('');requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-expense-id="'+CSS.escape(id)+'"]')?.focus()||document.querySelector<HTMLElement>('.expense-stream')?.focus())}}>{tr('Close details')}</button>{expenseRows(filtered.filter(b=>b.id===focusExpense),false,true)}</>:undefined}/>;
  const appearance=<AppearancePanel email={authenticatedEmail} session={authenticatedSession} open={appearanceOpen} onOpenChange={setAppearanceOpen} workspace={workspace} palette={palette} labels={paletteLabels} mode={theme} motion={motionMode} shared={false} onChange={(p,m,v,changed)=>saveAppearance(p as PaletteName,m as ThemeMode,v as MotionMode,changed)}/>;
  const moneyReviews=<>
    {supplierBill&&<SupplierPayment key={supplierBill.expense.id} expense={supplierBill.expense} event={rec.entryContext||e!} busy={busy} onCancel={()=>setSupplierBill(null)} onSave={async entity=>{if(await send('expense',{entity,revision:supplierBill.revision})){setNotice('Payment saved.');celebrateSave('Payment saved.','payment');return true}return false}}/>}
    {expenseConflict&&<ExpenseConflict key={expenseConflict.record.revision+expenseConflict.mine.id} base={expenseConflict.base} mine={expenseConflict.mine} latest={expenseConflict.latest} event={expenseConflict.record.entryContext||expenseConflict.record.data} onCancel={()=>setExpenseConflict(null)} onApply={entity=>{
      const latest=expenseConflict.record;setRecords(rows=>rows.map(row=>row.id===latest.id?latest:row));baselineBill.current=expenseConflict.latest?structuredClone(expenseConflict.latest):null;
      setBill(entity);setDraftRevision(latest.revision);setEditorEpoch(v=>v+1);setTemplateEpoch(v=>v+1);setTemplateSource(null);setSupplierBill(null);setExpenseConflict(null);setError('');setNotice('Draft ready.');
    }}/ >}
    {paymentConflict&&<PaymentConflict payment={paymentConflict.payment} before={paymentConflict.before} event={paymentConflict.record.data} busy={busy} onCancel={()=>{const latest=paymentConflict.record;setRecords(rows=>rows.map(row=>row.id===latest.id?latest:row));setDraftRevision(latest.revision);setPaymentConflict(null)}} onRecorded={()=>{const latest=paymentConflict.record;setRecords(rows=>rows.map(row=>row.id===latest.id?latest:row));setPayment(null);setPaymentConflict(null);setNotice('Balances updated.')}} onRetry={async()=>{const conflict=paymentConflict;if(await send('payment',{entity:conflict.payment,revision:conflict.record.revision})){setPayment(null);setPaymentConflict(null);setNotice('Payment recorded.');celebrateSave('Payment recorded.','payment')}}}/ >}
  </>;
  const syncStatusUI=loaded&&rec&&localScope?<SaveStatus reference={problemId} state={syncState} last={lastSync} retry={()=>{if(!busy){setSyncState('refreshing');load()}}}/ >:null;
  const recoveryUI=loaded&&rec&&localScope?<>{(canViewGroup||!!rec.ownEntries?.length)&&<MoneyTools key={rec.id+':money:'+toolsEpoch} controlledOpen={tab==='Tools'} hideLauncher onOpenChange={open=>{if(!open)setTab('More')}} event={rec.personal?{...(rec.entryContext||rec.planning||rec.data),expenses:rec.ownEntries||[]}:rec.data} canBatch={can('editAll')} busy={busy} revision={rec.revision} canBudget={rec.owner} onBudget={(entity,revision)=>send('categoryBudgets',{entity,revision}).then(Boolean)} onRefresh={()=>load(true).then(Boolean)} disabled={editing.current} onDirty={setToolsDirty} saveError={error} onEdit={b=>{if(allowed(rec.permissions,'expense',user,b))edit(b);else{setTab("Expenses");setFocusExpense(b.id);setJumpEpoch(v=>v+1);setStart("");setEnd("");setCat("All");setMerchant("")}}} onApply={(entity,revision)=>send('expenseBatch',{entity,revision:revision??rec.revision}).then(Boolean)}/ >}</>:null;
  async function loadAcrossGroups(){if(allGroupsBusy)return;setAllGroupsBusy(true);requestEpoch.current++;try{const r=await fetch('/api/trips',{signal:AbortSignal.timeout(20000),headers:authenticatedSession?{'X-TripShare-Session':authenticatedSession}:{}});const j:any=await r.json();if(!r.ok)throw Error(j.error||'Could not load across groups');
      // This response can arrive after a newer current-space refresh. A strictly newer copy in
      // memory wins (its ETag stays valid); an equal revision is replaced, because permissions can
      // change without a revision bump and this response carries the current projection. Spaces a
      // later refresh found inaccessible are never put back.
      const startedAt=requestEpoch.current;
      const visible=(j.trips as RecordT[]).filter(r=>!(revokedAt.current.get(r.id)! >= startedAt));
      for(const record of visible){const existing=groupMemory.current.get(record.id);if(existing&&existing.record.revision>record.revision)continue;groupMemory.current.set(record.id,{record,etag:''})}
      groupDirectory.current=visible.map((r:RecordT)=>({...r,directoryOnly:true,data:directoryEvent(r.data.name,r.data.kind)}));setRecords(groupDirectory.current.map(d=>groupMemory.current.get(d.id)?.record||d));setAllGroupsLoaded(true)}catch(e){setError((e as Error).message)}finally{setAllGroupsBusy(false)}}
  useEffect(()=>{if(loaded&&tab==='Settlement'&&canViewGroup&&!allGroupsLoaded&&!allGroupsBusy){const timer=setTimeout(()=>{if(!editing.current)loadAcrossGroups()},250);return()=>clearTimeout(timer)}},[loaded,tab,space,allGroupsLoaded]);
  function spendingOverview() { return allGroupsLoaded?<PersonalHub records={records} workspace={workspace} onGroup={choose} viewerKey={me}/>:<section className="panel"><h2>{tr('Across all spaces')}</h2><p>{tr('Load your spending across all spaces.')}</p><button className="primary" disabled={allGroupsBusy} onClick={loadAcrossGroups}>{allGroupsBusy?trNow('Loading…'):trNow('Load my overview')}</button></section>; }
  if(rec?.personal&&!rec.permissions.length){return renderMemberItinerary({rec,tab,appearance,setAppearanceOpen,choose,records,switchSpace,error,plannerSelection,setPlannerSelection,busy,load})}
  if(rec?.personal&&!isTripSection(tab)){return renderPersonalMoney({rec,start,end,cat,statusFilter,merchant,payerFilter,activityFilter,e,space,railOpen,chrome,appearance,moneyReviews,confirmationDialog,shared:false,editing,load,motionMode,workspace,shellHeader,notice,undoExpense,busy,send,setUndoExpense,setNotice,syncStatusUI,loaded,authenticatedSession,recoveryUI,invitationFlow,error,can,bill,requestAdd,requestCloseBill,billDirty,localScope,draftRevision,editorEpoch,openPreparedExpense,templateSource,setTemplateDirty,setTemplateSource,saveExpense,tab,destinations,navigate,templateDirty,jumpEpoch,focusExpense,spendingOverview,choose,records,fmt,setStart,setEnd,setMerchant,setCat,setStatusFilter,setPayerFilter,id,setFocusExpense,openSupplierPayment,setConfirm,clearUnsavedInput,edit,user})}
  const railActive=tab==='Expenses'&&!!focusExpense&&!!e&&filtered.some(b=>b.id===focusExpense);
  return <CopyAudience owner={!!rec?.owner}><div data-space={space} data-rail={railActive?'on':'off'} className={"app workspace-app phase3c"+(tab==='Expenses'?' expenses-wide':tab==='Settlement'?' settlement-view':'')+(" money-nav-shell")+(space==='trip'&&['Dashboard','Itinerary','Checklist','Simple itinerary'].includes(tab)?' trip-entry-workspace':'')+(railOpen?" rail-open":"")}>
      <MotionLayer onRefresh={()=>editing.current?Promise.resolve(false):load(true)} scene={`${rec?.id || "empty"}-${tab}-${workspace.data.style}-${palette}`} mode={motionMode} style={workspace.data.style} palette={completeThemes.find(t=>t.style===workspace.data.style)!.palette} />
      {chrome}{appearance}{moneyReviews}
      {shellHeader}
      <AlertDialog open={installHelp} onOpenChange={setInstallHelp}>
        <AlertDialogContent aria-describedby={confirm?.description?"workspace-confirm-description":undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr('Install TripShare')}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr('In Edge, open ⋯ › Apps › Install TripShare. On iPhone, open TripShare in Safari, tap Share, then Add to Home Screen.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setInstallHelp(false)}>{tr('Got it')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <main>
        {loaded&&canCreateEvents&&<div className={"workspace-create-bar"+(["More","Settings"].includes(tab)?" workspace-create-visible":"")} aria-label={tr("Create a new workspace")}><span>{tr('Workspace')}</span><div><button className="secondary" disabled={busy} onClick={()=>startNewEvent('trip')}><Plus size={16}/> {tr('New Trip')}</button>{space==='money'&&<button className="secondary" disabled={busy} onClick={()=>startNewEvent('daily')}><Plus size={16}/> {tr('Money')}</button>}</div></div>}
        <div className="mobile-context-row">
        {e&&rec.owner&&<div className="mobile-viewing"><label htmlFor="mobile-viewing-member">{tr('Viewing')}</label><Pick id="mobile-viewing-member" label={tr("Viewing member")} value={me} onChange={person=>{setMe(person);localStorage.setItem("tripshare-person-"+rec.id,person)}} options={e.people}/></div>}</div>
        {recoveryUI}

        {invitationFlow}
        {error && (
          <div className="message error" role="alert">
            <CopyError value={error} owner={!!rec?.owner}/>
          </div>
        )}
        {notice && (
          <div className="message" role="status">
            <CheckIcon size={16} />
            {tr(notice)}
            {undoExpense&&<button className="text-button" disabled={busy} onClick={async()=>{if(await send('deleteExpense',{entity:undoExpense.id})){setUndoExpense(null);setNotice('Expense undone.');successFeedback('Expense undone.','undo')}}}>{tr('Undo')}</button>}
            <button className="text-button" onClick={() => setNotice("")}>
              {tr('Dismiss')}
            </button>
          </div>
        )}
        {!loaded && (
          <HomeSkeleton/>
        )}
        {loaded && (
          <>
            <div className="topline">
              <div>
                {space!=="trip"&&<p className="eyebrow">
                  {e?.kind === "daily"
                      ? trNow('EVERYDAY, TOGETHER')
                      : trNow('YOUR SHARED ADVENTURE')}
                </p>}
                <h1>{space==="trip"&&(e?.kind!=="trip"||rec?.personal)?tr("Your trips"):e?.name || (space==="trip"?tr("Your trips"):tr("Your shared money"))}</h1>
                <p className="muted"><span className="context-desktop">
                  {space==='trip'&&(e?.kind!=='trip'||rec?.personal&&!rec.planning)?tr("Plan your trip here. View the same expenses in Trip or Money."):e
                    ? `${tr('{n} people',{n:e.people.length})} · ${e.settlement}`
                    : tr("Your Trip plans and Money expenses, together.")}
                </span>{e&&<span className="context-mobile">{tr('{n} people',{n:e.people.length})} · {e.settlement}</span>}</p>
              </div>
              <div className="topline-sync">{syncStatusUI}</div><div className="top-actions">
              </div>
            </div>
            {e && destinations.length>1 && false && (
              <Tabs
                value={tab}
                onValueChange={navigate}
              >
                <TabsList className="navigation" variant="line">
                  {destinations.map((t) => {
                    const Icon =
                      t === "Dashboard"
                        ? LayoutDashboard
                          : t === "Expenses"
                            ? ReceiptText
                            : t === "Settlement"
                              ? HandCoins
                              : t === "My spending"
                                ? UserRound
                                : Settings2;
                    return (
                      <TabsTrigger key={t} value={t} title={tr(navLabel(t))}>
                        <Icon className="nav-icon" size={17} />
                        <span className="nav-label">{tr(navLabel(t))}</span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </Tabs>
            )}
            {["More","Tools"].includes(tab)&&<MoreMenu allowed={rec?.owner?destinations.filter(t=>t!=="Simple itinerary"):destinations} onNavigate={navigate}/>}{tab==="People & Access"&&rec?.owner&&<PeopleAccess key={rec.id} record={rec} onAction={send} onMemberPreview={e?.kind==='trip'&&destinations.includes('Simple itinerary')?()=>navigate('Simple itinerary'):undefined}/>}
            
            {tab === "My spending" && <details className="focus-analytics"><summary>{tr('Across all spaces')}</summary>{spendingOverview()}</details>}

            {((canCreateEvents && (!e || creating)) || (rec?.owner && !!settings)) && (
              <CreateShell modal={creating&&!!e} title={settings?.kind==='daily'?trNow('New Money space'):trNow('New Trip')} onClose={cancelSpaceForm}>
                <h2>
                  {creating || !e
                    ? settings?.kind==='daily'?trNow('New Money space'):trNow('New Trip')
                    : trNow('Event settings')}
                </h2>
                {(() => {
                  const s = settings || newEvent();
                  return (
                    <>
                      <div className="mode-picker">
                        <button
                          className={s.kind === "trip" ? "selected" : ""}
                          onClick={() => setSettings({ ...s, kind: "trip" })}
                        >
                          <b>{tr('Trip')}</b>
                          <small>{tr('Dates, itinerary and foreign currency')}</small>
                        </button>
                        <button
                          className={s.kind === "daily" ? "selected" : ""}
                          onClick={() => setSettings({ ...s, kind: "daily" })}
                        >
                          <b>{tr('Money')}</b>
                          <small>{tr('Ongoing household or everyday expenses')}</small>
                        </button>
                      </div>
                      <div className="fields">
                        <Field label={tr("Name")}>
                          <input
                            value={s.name}
                            placeholder={tr("JB Trip / Household")}
                            onChange={(v) =>
                              setSettings({ ...s, name: v.target.value })
                            }
                          />
                        </Field>
                        {s.kind === "trip" && (
                          <>
                            <Field label={tr("Start")}>
                              <input
                                type="date"
                                value={s.start}
                                onChange={(v) =>
                                  setSettings({ ...s, start: v.target.value })
                                }
                              />
                            </Field>
                            <Field label={tr("End")}>
                              <input
                                type="date"
                                value={s.end}
                                onChange={(v) =>
                                  setSettings({ ...s, end: v.target.value })
                                }
                              />
                            </Field>
                          </>
                        )}
                        <Field label={tr("Default expense currency")}>
                          <Pick
                            label={tr("Default currency")}
                            value={s.currency}
                            options={currencies}
                            onChange={(currency) =>
                              // Keep any rate already saved; never store a 1:1 placeholder.
                              setSettings({ ...s, currency })
                            }
                          />
                        </Field>
                        <Field label={tr("Settlement currency")}>
                          <Pick
                            label={tr("Settlement currency")}
                            value={s.settlement}
                            options={currencies}
                            onChange={(settlement) =>
                              setSettings({
                                ...s,
                                settlement,
                                rates: { ...s.rates, [settlement]: 1 },
                              })
                            }
                          />
                        </Field>
                        {s.currency !== s.settlement && (
                          <Field
                            label={trNow('1 {v1} = how many {v2}?',{v1:s.currency,v2:s.settlement})}
                          >
                            <RateInput
                              value={usableRate(s.rates[s.currency])}
                              blank={!usableRate(s.rates[s.currency])}
                              onChange={(rate) => setSettings({ ...s, rates: { ...s.rates, [s.currency]: rate } })}
                            />
                          </Field>
                        )}
                        {s.currency !== s.settlement && (
                          <Field label={trNow('or: 1 {v1} = how many {v2}?',{v1:s.settlement,v2:s.currency})}>
                            <RateInput
                              placeholder={tr("e.g. 7.5")}
                              value={usableRate(s.rates[s.currency]) ? 1 / usableRate(s.rates[s.currency]) : 0}
                              blank={!usableRate(s.rates[s.currency])}
                              onChange={(inverse) => setSettings({ ...s, rates: { ...s.rates, [s.currency]: 1 / inverse } })}
                            />
                          </Field>
                        )}
                        <Field
                          label={trNow('Group budget ({v1}) · optional',{v1:s.settlement})}
                        >
                          <Amount
                            value={s.budget}
                            currency={s.settlement}
                            onChange={(budget) =>
                              setSettings({ ...s, budget: budget || 0 })
                            }
                          />
                        </Field>
                      </div>
                      {(creating || !e) && (
                        <Field label={tr("Member names · comma separated")}>
                          <textarea
                            value={names}
                            onChange={(v) => setNames(v.target.value)}
                          />
                        </Field>
                      )}
                      <p className="muted">{trNow('Saved expense rates never change when you change the default rate. Settlement currency locks after the first record.')}</p>
                      <div className="checks">
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={async () => {
                            const isNew = creating || !e;
                            const data = isNew
                              ? {
                                  ...s,
                                  people: names
                                    .split(/[,，\n]/)
                                    .map((p) => p.trim())
                                    .filter(Boolean)
                                    .map((name) => ({
                                      id: crypto.randomUUID(),
                                      name,
                                      active: true,
                                    })),
                                }
                              : s;
                            if (
                              await send(
                                isNew ? "create" : "settings",
                                isNew ? { data } : { entity: data },
                              )
                            ) {
                              setSettings(null);
                              setCreating(false);setTemplateSource(null);
                              setTab('Dashboard');
                              setNotice("Space saved.");
                            }
                          }}
                        >
                          {creating||!e?(s.kind==='trip'?tr('Create trip'):tr('Create space')):tr('Save event')}
                        </button>
                        {e && (
                          <button
                            className="secondary"
                            onClick={cancelSpaceForm}
                          >
                            {tr('Cancel')}
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()}
              </CreateShell>
            )}
            {!e && !canCreateEvents && loaded && (
              <section className="panel empty">
                <ShieldCheck size={30} />
                <h2>{tr('No event access yet')}</h2>
                <p className="muted">{tr('Ask the owner to add your sign-in email to a Trip or Money.')}</p>
              </section>
            )}
            {e && !creating && !settings && (
              <>
                {tab === "Dashboard" && canViewGroup && !(space==="trip"&&can("plan")) && <MoneyHome key={rec.id} onSettle={direction=>navigate('Settlement',direction)} trips={records.filter(r=>!r.directoryOnly&&r.data.kind==='trip').map(r=>({id:r.id,name:r.data.name,start:r.data.start}))} onTrip={id=>choose(id)} event={e} person={hasPersonalAccess?me:undefined} onNavigate={navigate} onExpense={expense=>{setFocusExpense(expense);navigate('Expenses')}} charts={homeCharts()}/>}
                {tab==='Dashboard'&&canViewGroup&&e.kind==='trip'&&<details className="money-funding-summary"><summary>{tr('Trip funding · linked plan estimates')}</summary><TravelFunding event={e}/></details>}
                {canViewGroup&&e.kind==='trip'&&['Trip Plan','Expenses','Dashboard'].includes(tab)&&<AgongFund key={rec.id} event={e} canRecord={!!rec.owner} busy={busy} onRecord={async entity=>!!(await send('agongContribution',{entity}))} onChangeContribution={async (id,amount)=>!!(await send('changeAgongContribution',{entity:{id,amount}}))}
                  onChangeBatch={async (id,amount)=>!!(await send('changeAgongBatch',{entity:{id,amount}}))}
                  onMovement={async entity=>!!(await send('agongMovement',{entity}))}
                  onUndoMovement={async id=>!!(await send('undoAgongMovement',{entity:{id}}))}/>}
                {bill && (
                  <Dialog open onOpenChange={v=>{if(!v)requestCloseBill()}}><DialogContent className="workspace-editor-sheet" showCloseButton={false} onCloseAutoFocus={event=>{event.preventDefault();requestAnimationFrame(()=>{const control=[...document.querySelectorAll<HTMLButtonElement>('.mobile-quick-add,.desktop-add-expense')].find(node=>node.getClientRects().length>0);control?.focus()})}} onEscapeKeyDown={event=>{event.preventDefault();requestCloseBill()}} onOpenAutoFocus={event=>{event.preventDefault();requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.expense-editor [data-primary-amount]')?.focus())}} onInteractOutside={v=>v.preventDefault()}><DialogTitle className="sr-only">{tr('Expense editor')}</DialogTitle><DialogDescription className="sr-only">{tr('Record or edit one expense, then return to your selected record.')}</DialogDescription>{error&&<p role="alert" className="message error"><CopyError value={error} owner={!!rec?.owner}/></p>}{bill.activity&&<div className="space-link-note editor-origin"><MapPinned size={18}/><div><b>{space==='trip'?trNow('Record trip expense'):trNow('Money · linked to your trip')}</b><p>{e.activities.find(a=>a.id===bill.activity)?.name||trNow('Trip plan')} · {bill.date}. {e.expenses.some(b=>b.id===bill.id)?trNow('Update this bill; it will not create a second expense.'):trNow('Saved once and shared with Money.')}</p></div>{space==='money'&&<button className="text-button" onClick={()=>switchSpace('trip',bill.activity)}>{tr('Return to Trip')}</button>}</div>}<ExpenseEditor selfPerson={rec.person} onDirty={dirty=>{billDirty.current=dirty}} stickyActions draftScope={localScope} draftRevision={draftRevision}
                    key={bill.id+editorEpoch}
                    event={rec.entryContext||e}
                    initial={bill} onPreset={openPreparedExpense} quickPicks={<TemplateShelf compact workspace={workspace} event={rec.entryContext||e!} group={rec.id} canAdd busy={busy} source={templateSource} onDirty={setTemplateDirty} onSaved={()=>setTemplateSource(null)} onRecord={async entity=>{openPreparedExpense(entity);return true}}/>}
                    busy={busy}
                    onCancel={requestCloseBill}
                    onSave={saveExpense}
                  /></DialogContent></Dialog>
                )}
                {(isTripSection(tab)||tab==="Dashboard"&&can("plan")) && canViewTrip && e.kind === "trip" && (
                  <>{tab==='Simple itinerary'&&<SimpleItinerary key={rec.id} group={rec.id} event={e} initialDay={plannerSelection.day} onDayChange={day=>setPlannerSelection(s=>({...s,day}))} canCopyLink={rec.owner||can('plan')}/ >}{['Dashboard','Itinerary','Checklist'].includes(tab)&&can('plan')&&<TripPlanner section={tab==='Dashboard'?'Overview':tab} onDayChange={day=>setPlannerSelection(s=>({...s,day}))} initialDay={plannerSelection.day} initialType={plannerSelection.type} initialMode={plannerSelection.mode} onSectionChange={(v,day,type)=>{setPlannerSelection({day:day||'',type:type||'All',mode:v==='Bookings'?'bookings':'day'});navigate(v==='Overview'?'Dashboard':v==='Bookings'?'Itinerary':v)}} key={rec.id+tab+jumpEpoch} event={e} busy={busy} canPlan={can("plan")} canExpense={can("addExpense")} draft={activity} setDraft={value=>{if(!value&&localScope&&activity)removeDraft(localScope,"plan",activity.id);setActivity(value)}} onDirty={setPlannerDirty}
                    saveError={error} onReviewLatest={reviewLatestPlan} overviewPerson={hasPersonalAccess?me:undefined} overviewCharts={rec.personal?undefined:homeCharts()} onOverviewNavigate={navigate} onOverviewExpense={expense=>{setFocusExpense(expense);navigate("Expenses")}} showFinancial={!rec.personal} onOverviewSettle={direction=>navigate("Settlement",direction)} onBegin={()=>{setError("");setDraftRevision(rec.revision)}}
                    onSave={async entity=>!!(await send("activity",{entity,revision:draftRevision}))}
                    onAction={(action,entity)=>send(action,{entity})}
                    onDelete={id=>ask("Remove this plan?","Linked expenses remain in your ledger.","deleteActivity",id)}
                    onExpense={a=>add("simple",a,true)} focusActivity={focusActivity} onOpenMoney={id=>switchSpace("money",id)} onShare={whatsapp}/ >}</>
                )}
                {((tab === "Expenses" && canViewGroup) || (tab === "My spending" && hasPersonalAccess)) && renderExpensesTab({tr,busy,restoreExpense:restoreExpense,tab,e,fmt,billCalc,hasPersonalAccess,me,name,filtered,activityFilter,switchSpace,setActivityFilter,merchant,setMerchant,cat,start,end,expenseMine,payerFilter,statusFilter,setCat,setStart,setEnd,setExpenseMine,setPayerFilter,setStatusFilter,expenseFilters,navigate,sum,donut,bars,rec,focusExpense,setFocusExpense,expenseRows,edit,shared:false,user,removeExpenseFromList,jumpEpoch})}
                {tab === "Settlement" && renderSettlement({tr,setSettlementScope,settlementScope,settlementCount,settlementBillFilter,settlementReviews,settlementDirection,name,me,selectedSettlementBill,setSettlementBillFilter,visibleTransfers,isMember,navigate,sum,e,rec,authenticatedSession,whatsapp,shareText,can,shared:false,allGroupsLoaded,loadAcrossGroups,crossGroupBalances,allGroupsBusy,crossGroupTotals,choose,unselectedOwnerGroups,records,setSelectedSettlement,busy,fmt,load,groupMemory,visiblePayments,ask})}
                {canViewGroup&&e.kind==='trip'&&tab==='Settlement'&&<AgongFund key={'settle-'+rec.id} event={e} canRecord={!!rec.owner} busy={busy} onRecord={async entity=>!!(await send('agongContribution',{entity}))} onChangeContribution={async (id,amount)=>!!(await send('changeAgongContribution',{entity:{id,amount}}))}
                  onChangeBatch={async (id,amount)=>!!(await send('changeAgongBatch',{entity:{id,amount}}))}
                  onMovement={async entity=>!!(await send('agongMovement',{entity}))}
                  onUndoMovement={async id=>!!(await send('undoAgongMovement',{entity:{id}}))}/>}
                {tab === "Settings" && rec.owner && renderSettings({e,accessInfo,can,setTarget,setTargetPerson,setRole,setPermissions,busy,send,memberName,setMemberName,setNotice,name,ask,rec,setConfirm,setId,setTab,setBill,setActivity,setPayment,setSettings,setPlannerDirty,setTemplateDirty,setCreating,setTemplateSource,billCalc,fmt,setError,settings,bill,payment,activity,plannerDirty,templateDirty,authenticatedSession,setToolsDirty,navigate,user})}
              </>
            )}
          </>
        )}
      </main>
      {<BottomNav add={can('addExpense')&&!bill&&!payment&&!settings?<button type="button" className="mobile-quick-add primary" onClick={requestAdd} aria-label={tr("Add expense")}><Plus size={23}/></button>:undefined} loading={!loaded||!rec||!!rec.directoryOnly} tab={tab} allowed={destinations} onNavigate={navigate} pending={sum?.transfers.filter(t=>t.from===me||t.to===me).length||0}/>}
      {confirmationDialog}
    </div></CopyAudience>;
}
