import {useEffect,useState} from 'react';
import sharedStyles from './ui/styles.css';
const sharedStyle=document.createElement('style');sharedStyle.id='plus-shared-ui';sharedStyle.textContent=sharedStyles;document.head.appendChild(sharedStyle);
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {Decisions,type Scenario,type ReviewData} from './FamilyReview';
import {Details} from './Details';
import {NextSteps} from './NextSteps';
import {Overview} from './Overview';
import {Tax} from './Tax';
import {COPY} from './copy';
import {PeopleToggles,PeriodSelector,StatusMessage} from './ui/components';
import {toggleOwner,ownIds,householdName} from './family-model';
import {Family} from './Family';
import {useDefinitions} from './ui/definitions';
import {familyOf,type FamilyData,type Selection} from './family-model';
import type {DashboardData} from './types';

type Snapshot={data:DashboardData;benchmark:string;period:string;tab?:string};
declare global {interface Window {
  UFOBridge:{snapshot():Snapshot;benchmark(value:string):void;period(value:string):void;navigate(value:string):void;refresh?():void};
  UFOPilot:{ready():void;fail():void;select(mode:'legacy'|'react'):void};
}}
const filters=document.createElement('div');
filters.className='plus-ui report-filters';
function Pilot(){
  const [comparison,setComparison]=useState<HTMLDivElement|null>(null);
  const [state,setState]=useState(()=>window.UFOBridge.snapshot());
  // One household selection for every tab.
  const review=document.documentElement.hasAttribute('data-family-review');
  // In the family layout the first visit shows the primary household alone; relatives opt in (A01).
  const [sel,setSel]=useState<Selection>(()=>({on:Object.fromEntries(((state.data as unknown as {family?:FamilyData}).family?.people??[]).map(p=>[p.id,!review||ownIds((state.data as unknown as {family:FamilyData}).family).includes(p.id)]))}));
  const [choice,setChoice]=useState<Scenario>();
  const explore=(scenario:Scenario)=>{setChoice(scenario);if(state.tab!=='next')window.UFOBridge.navigate('next');};
  const taxData=(state.data as ReviewData).tax;
  useEffect(()=>{
    if(!review)return;
    if(state.tab!=='next'&&choice){setChoice(undefined);return;}
    const target=document.querySelector<HTMLElement>('#tab-'+(state.tab||'main')+' [id^="react-"]');
    if(target&&state.tab!=='main'){target.tabIndex=-1;target.focus({preventScroll:true});}
    window.scrollTo({top:0});
  },[state.tab,choice,review]);
  const tip=useDefinitions({},true);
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
  const decisionPage=review&&!choice&&!!(state.data as ReviewData).whatif;
  const familyData=familyOf(state.data);
  const people=familyData?.people??[],primary=people[0];
  const own=familyData?ownIds(familyData):[],taxOwner=familyData?householdName(familyData):undefined;
  const multi=people.length>1;
  // The tax data is the household's return (a couple files together), so any of the household's own people may be shown; a relative may not.
  const taxSupported=!multi||people.every(person=>own.includes(person.id)||!sel.on[person.id]);
  return <>
    {tip&&createPortal(tip,document.body)}
    {review&&(!state.tab||state.tab==='main'||state.tab==='details')&&createPortal(
      <div className="wr-overview"><div className="review-top">
        {multi&&<PeopleToggles people={people} on={sel.on} onToggle={id=>setSel(s=>toggleOwner(s,id))}/>}
        <PeriodSelector value={state.period} onChange={props.onPeriod}/>
      </div></div>,filters)}
    <Overview comparison={comparison} {...props} explore={review?explore:undefined} firstView={!review} ready={!state.tab||state.tab==='main'}/>
    {family&&familyData&&createPortal(<Family data={familyData} names={(state.data as unknown as {planNames:{family:string;plus:string}}).planNames}/>,family)}
    {tax&&createPortal(<>
      {multi&&<div className="review-top"><PeopleToggles people={people} on={sel.on} onToggle={id=>setSel(s=>toggleOwner(s,id))}/></div>}
      {!taxSupported&&primary&&taxOwner?<StatusMessage kind="missing">
        {COPY.tax.scope(taxOwner)} <button type="button" className="review-link" onClick={()=>setSel({on:Object.fromEntries(people.map(p=>[p.id,own.includes(p.id)]))})}>{COPY.tax.switchTo(taxOwner)}</button>
      </StatusMessage>:<Tax key={visits.tax??0} owner={familyData?.couple?.label||primary?.sub} blank samplePreview={review&&!!(state.data as {demo?:unknown}).demo} data={taxData}/>}</>,tax)}
    {details&&createPortal(<Details comparisonRef={setComparison} {...props} explore={review?explore:undefined}/>,details)}
    {next&&createPortal(decisionPage
      ?<Decisions data={state.data} benchmark={state.benchmark} sel={sel} setSel={setSel} explore={explore}/>
      :<NextSteps sel={review?sel:undefined} scenario={choice} onReset={()=>setChoice(undefined)} key={visits.next??0} blank data={state.data}
        benchmark={state.benchmark} onBenchmark={props.onBenchmark} onNavigate={props.onNavigate}/>,next)}
  </>;
}
try{
  const node=document.getElementById('react-overview');
  if(!node)throw new Error('Missing Overview mount.');
  (document.getElementById('tab-main')??node).before(filters);
  createRoot(node,{onUncaughtError:()=>window.UFOPilot.fail()}).render(<Pilot/>);
}catch{window.UFOPilot.fail();}
