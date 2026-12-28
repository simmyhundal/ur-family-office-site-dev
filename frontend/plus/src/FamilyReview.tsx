import {useState} from 'react';
import {Card,CardStack,PageHeader,PeopleToggles,SelectField} from './ui/components';
import {comparisonTone,money,periodWords} from './ui/format';
import {selectedStats,type DetailsData} from './details-model';
import {familyOf,amounts,people,sum,toggleOwner,ownOn,householdName,shows,accountShown,type Selection} from './family-model';
import {portfolios,type NextData} from './next-model';
import {type TaxData} from './tax-model';
import type {WhatIfData} from './whatif-model';
import {HOME,RES,demoWhatIfMixes} from './WhatIf';
import {COPY} from './copy';
import {isPublicDemo} from './ui/demo';

export type ReviewData=NextData & DetailsData & {whatif?:WhatIfData;tax?:TaxData};
export type Scenario={id:string;dest:string};
export type Explore=(choice:Scenario)=>void;

export function accountMatch(data:ReviewData,label:string){
 const accounts=data.nextSteps?.accounts?.filter(a=>a.label===label)??[];
 if(accounts.length!==1)return undefined;
 return data.whatif?.assets.find(a=>a.kind==='account'&&a.id==='account-'+accounts[0].id);
}

export function marketFor(data:ReviewData,benchmark:string){
 const mixes=portfolios(data.nextSteps);
 const available=(isPublicDemo(data)?demoWhatIfMixes(mixes):mixes).filter(m=>m.forward);
 return available.find(m=>m.key==='fixed:'+benchmark+'-100')??available.find(m=>m.key==='fixed:SPY-100');
}

export function ReviewLink({title,detail,action,onClick}:{title:string;detail?:string;action:string;onClick():void}){
 return <button className="review-link" type="button" onClick={onClick}>
  <strong>{title}</strong>{detail&&<span>{detail}</span>}<b>{action} <span aria-hidden="true">→</span></b>
 </button>;
}

export function reviewAssets(data:ReviewData,sel?:Selection){
 const fam=familyOf(data);
 return (data.whatif?.assets??[]).filter(a=>{
  if(!fam||!sel)return true;
  const owner=fam.assets?.find(x=>x.id===a.id)?.p;
  if(owner)return shows(fam,sel.on,owner);
  if(a.kind==='account'&&fam.account_people?.[a.name])return accountShown(fam,sel.on,a.name);
  if(a.kind==='account'||a.buy)return ownOn(fam,sel.on);
  return false;
 });
}

export function FamilyReview({data,sel,benchmark,period,explore,navigate}:{
 data:ReviewData;sel?:Selection;benchmark:string;period:string;explore:Explore;navigate(tab:string):void;
}){
 const fam=familyOf(data),include=!fam||!sel||ownOn(fam,sel.on);
 const owner=fam?householdName(fam):'Your household';
 const accounts=(data.entities??[]).filter(e=>e.kind==='account'&&(!fam||!sel||accountShown(fam,sel.on,e.label)));
 const stats=accounts.map(e=>selectedStats(e,period,benchmark,data.benchmark)).filter(s=>s&&Number.isFinite(s.excess));
 const behind=stats.filter(s=>comparisonTone(s?.excess)==='down').length;
 const totals=fam&&sel?people(fam,sel).map(p=>amounts(fam,p.id,sel.on)):[];
 const total=totals.reduce((n,x)=>n+sum(x),0),property=totals.reduce((n,x)=>n+x.re,0);
 const assets=reviewAssets(data,sel);
 const real=assets.find(a=>a.buy||a.kind==='commercial'||a.kind==='rental')??assets.find(a=>a.kind==='home'||a.kind==='business');
 const tax=data.tax;
 const showAccounts=include&&accounts.length>0;
 const showDecision=real&&data.nextSteps;
 const suggested=real?.buy?HOME:real?.kind==='home'||real?.kind==='business'?marketFor(data,benchmark)?.key??RES:RES;
 const showTax=include&&tax;
 if(!showAccounts&&!showDecision&&!showTax)return null;
 return <Card className="family-review" aria-label="Worth a closer look">
  <h2>Worth a closer look</h2>
  <div className="review-grid">
   {showAccounts&&<ReviewLink title={stats.length?behind?behind+' of '+stats.length+' '+(stats.length===1?'account trails ':'accounts trail ')+benchmark:'No accounts trail '+benchmark+' by more than 0.5 points':'Check account coverage'}
    detail={owner+' · '+periodWords(period)+(stats.length<accounts.length?' · '+(accounts.length-stats.length)+' unavailable':'')}
    action="Review accounts" onClick={()=>navigate('details')}/>}
   {showDecision&&<ReviewLink title={real.buy?'Rent or buy a first home?':real.kind!=='business'&&total>0&&property>0?Math.round(100*property/total)+'% of assets in real estate':'Keep or sell '+real.name+'?'}
    detail={[real.owner,real.name].filter(Boolean).join(' · ')}
    action={real.buy?'Compare housing costs':'Compare keeping vs. selling'} onClick={()=>explore({id:real.id,dest:suggested})}/>}
   {showTax&&<ReviewLink title="Review investment taxes" detail={owner}
    action="Explore tax scenarios" onClick={()=>navigate('tax')}/>}
  </div>
 </Card>;
}

const startingPoints=[
 {key:'liquid',title:'Stocks & funds',example:'Brokerage and retirement accounts',icon:'M3 20h18M4 15l6-6 4 4 7-9M15 4h6v6'},
 {key:'property',title:'Property & businesses',example:'Homes, rentals and private companies',icon:'M2 11L12 3l10 8M5 9v12h14V9M10 21v-7h4v7'},
] as const;

export function Decisions({data,sel,setSel,benchmark,explore}:{data:ReviewData;sel?:Selection;setSel?(f:(s:Selection)=>Selection):void;benchmark:string;explore:Explore}){
 const market=marketFor(data,benchmark),assets=reviewAssets(data,sel);
 const [group,setGroup]=useState(''),[id,setId]=useState(''),[choice,setChoice]=useState('');
 const eligible=(key:string)=>assets.filter(a=>key==='liquid'?a.kind==='account'&&!a.buy:a.buy||!['cash','account'].includes(a.kind));
 const fam=familyOf(data);
 const unavailable=(data.nextSteps?.accounts??[]).filter(a=>
  (!fam||!sel||accountShown(fam,sel.on,a.label))&&!accountMatch(data,a.label));
 const items=eligible(group),asset=items.find(a=>a.id===id)??items[0];
 const owner=familyOf(data)&&householdName(familyOf(data)!);
 const options=asset?.buy?[{value:HOME,label:'Rent or buy a home'}]:[
  ...(market?[{value:market.key,label:'Invest in '+Object.keys(market.weights)[0]}]:[]),
  ...(!asset?.sheltered&&!asset?.growth.startsWith('stock:')&&asset?.kind!=='business'?[{value:RES,label:'Buy a rental property'}]:[]),
  ...(asset?.kind==='account'&&!asset.sheltered&&!asset.growth.startsWith('stock:')?[{value:HOME,label:'Buy a primary home'}]:[]),
 ];
 const dest=options.find(o=>o.value===choice)?.value??options[0]?.value;
 // Offer a concrete comparison only for a rental in the selected family scope.
 const rental=isPublicDemo(data)&&market?eligible('property').find(a=>a.kind==='rental'):undefined;
 const rentalPrompt=rental&&market?COPY.preview.rental(rental.name,Object.keys(market.weights)[0]):undefined;
 const available=startingPoints.filter(x=>eligible(x.key).length);
 const toggle=(id:string)=>setSel?.(s=>toggleOwner(s,id));
 return <CardStack><PageHeader title="Decisions"/>
 {fam&&sel&&setSel&&fam.people.length>1&&<div className="review-top"><PeopleToggles people={fam.people} on={sel.on} onToggle={toggle}/></div>}
 <Card className="family-review review-decisions">
  <h2>What are you considering changing?</h2>
  {available.length?<div className="review-grid">{available.map(x=>
   <button type="button" key={x.key} className="review-choice" aria-pressed={x.key===group} onClick={()=>{setGroup(x.key);setId(x.key==='property'&&rental?rental.id:'');setChoice('');}}>
    <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d={x.icon}/></svg>
    <strong>{x.title}</strong><span>{x.key==='property'&&rentalPrompt?rentalPrompt:x.example}</span>
   </button>)}</div>:<p>No scenarios for this selection. Add someone above.</p>}
  {(group==='liquid'||(!group&&!isPublicDemo(data)))&&unavailable.length>0&&<p className="ui-caption">
   Unavailable for comparison: {unavailable.map(a=>a.label).join(', ')}. Check account type, return history and cost basis for taxable holdings.
  </p>}
  {group&&asset&&<div className="review-config">
   <SelectField label={group==='liquid'?'Investment account':'Starting asset'} value={asset.id} onChange={v=>{setId(v);setChoice('');}}
     options={items.map(a=>({value:a.id,label:[a.name,a.owner&&a.owner!=='You'?a.owner:owner].filter(Boolean).join(' · ')}))}/>
   <p className="ui-caption">{money(asset.value-asset.loan)} {asset.loan?'in equity':'current value'}</p>
   {dest?<><SelectField label="Compare with" options={options} value={dest} onChange={setChoice}/>
   <button type="button" className="review-link" onClick={()=>explore({id:asset.id,dest})}>Review assumptions <span aria-hidden="true">→</span></button></>:<p>No comparable alternative available.</p>}
  </div>}
 </Card></CardStack>;
}
