import {useEffect,useState} from 'react';
import sharedStyles from './ui/styles.css';
const sharedStyle=document.createElement('style');sharedStyle.id='plus-shared-ui';sharedStyle.textContent=sharedStyles;document.head.appendChild(sharedStyle);
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {Details} from './Details';
import {NextSteps} from './NextSteps';
import {Overview} from './Overview';
import {Tax} from './Tax';
import {Family} from './Family';
import {HouseholdPicker,showPicker,type HouseholdCard} from './HouseholdPicker';
import {useDefinitions} from './ui/definitions';
import type {FamilyData,Selection} from './family-model';
import type {TaxData} from './tax-model';
import type {DashboardData} from './types';

type Snapshot={data:DashboardData;benchmark:string;period:string;tab?:string};
declare global {interface Window {
  UFOBridge:{snapshot():Snapshot;benchmark(value:string):void;period(value:string):void;navigate(value:string):void;refresh?():void};
  UFOPilot:{ready():void;fail():void;select(mode:'legacy'|'react'):void};
}}
function Pilot(){
  const [state,setState]=useState(()=>window.UFOBridge.snapshot());
  // Whose money to show (issues 332, 462): one selection for Overview and Details; default the whole family.
  const [sel,setSel]=useState<Selection>(()=>({on:Object.fromEntries(((state.data as unknown as {family?:FamilyData}).family?.people??[]).map(p=>[p.id,true]))}));
  const tip=useDefinitions({},true);
  const households=(state.data as unknown as {households?:HouseholdCard[]}).households;
  const [picking,setPicking]=useState(()=>showPicker(households,location.search,location.hash));
  // Tax and What if start blank on every visit (owner, 2026-12-10): leaving a tab remounts its forms, so the next visit
  // opens a fresh, empty one (remounting on leave, not on entry, never discards what is typed right after opening).
  const [visits,setVisits]=useState<Record<string,number>>({});
  const [lastTab,setLastTab]=useState(state.tab);
  if(state.tab!==lastTab){const left=lastTab;setLastTab(state.tab);if(left)setVisits(v=>({...v,[left]:(v[left]??0)+1}));}
  if(state.data.schema_version!==1)throw new Error('Unsupported Overview data version.');
  useEffect(()=>{
    const update=()=>setState(window.UFOBridge.snapshot());
    window.addEventListener('ufo:state',update);
    window.UFOPilot.ready();
    return()=>window.removeEventListener('ufo:state',update);
  },[]);
  const props={...state,sel,setSel,onBenchmark:(value:string)=>window.UFOBridge.benchmark(value),onPeriod:(value:string)=>window.UFOBridge.period(value),onNavigate:(value:string)=>window.UFOBridge.navigate(value),onRefresh:window.UFOBridge.refresh?()=>window.UFOBridge.refresh?.():undefined};
  const details=document.getElementById('react-details');
  const next=document.getElementById('react-next'),tax=document.getElementById('react-tax'),family=document.getElementById('react-family');
  return <>{tip&&createPortal(tip,document.body)}{picking&&households&&createPortal(<HouseholdPicker households={households} onClose={()=>setPicking(false)}/>,document.body)}<Overview {...props} firstView ready={(!state.tab||state.tab==='main')&&!picking}/>{family&&(state.data as unknown as {family?:FamilyData}).family&&createPortal(<Family data={(state.data as unknown as {family?:FamilyData}).family} names={(state.data as unknown as {planNames:{family:string;plus:string}}).planNames}/>,family)}{tax&&createPortal(<Tax key={visits.tax??0} blank data={(state.data as unknown as {tax?:TaxData}).tax}/>,tax)}{details&&createPortal(<Details {...props}/>,details)}{next&&createPortal(<NextSteps key={visits.next??0} blank data={state.data} benchmark={state.benchmark} onBenchmark={props.onBenchmark} onNavigate={props.onNavigate}/>,next)}</>;
}
try{
  const node=document.getElementById('react-overview');
  if(!node)throw new Error('Missing Overview mount.');
  createRoot(node,{onUncaughtError:()=>window.UFOPilot.fail()}).render(<Pilot/>);
}catch{window.UFOPilot.fail();}
