import {useState} from 'react';
import {Card,SelectField} from './ui/components';
import {comparisonTone,formatDate,money,periodWords} from './ui/format';
import {selectedStats,type DetailsData} from './details-model';
import {familyOf,amounts,people,sum,type Selection} from './family-model';
import {portfolios,type NextData} from './next-model';
import {compute,incomeOf,type TaxData} from './tax-model';
import type {WhatIfData,WhatIfAsset} from './whatif-model';
import {HOME,RES,demoWhatIfMixes} from './WhatIf';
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

export function ReviewLink({title,detail,action,onClick}:{title:string;detail:string;action:string;onClick():void}){
 return <button className="review-link" type="button" onClick={onClick}>
  <strong>{title}</strong><span>{detail}</span><b>{action} <span aria-hidden="true">→</span></b>
 </button>;
}

export function reviewAssets(data:ReviewData,sel?:Selection){
 const fam=familyOf(data);
 return (data.whatif?.assets??[]).filter(a=>{
  if(!fam||!sel)return true;
  const owner=fam.assets?.find(x=>x.id===a.id)?.p;
  if(owner)return sel.on[owner];
  if(a.kind==='account'||a.buy)return sel.on[fam.people[0]?.id];
  return false;
 });
}

export function FamilyReview({data,sel,benchmark,period,explore,navigate}:{
 data:ReviewData;sel?:Selection;benchmark:string;period:string;explore:Explore;navigate(tab:string):void;
}){
 const fam=familyOf(data),primary=fam?.people[0],include=!primary||!sel||sel.on[primary.id];
 const owner=primary?.sub||'Your household';
 const accounts=(data.entities??[]).filter(e=>e.kind==='account');
 const stats=accounts.map(e=>selectedStats(e,period,benchmark,data.benchmark)).filter(s=>s&&Number.isFinite(s.excess));
 const behind=stats.filter(s=>comparisonTone(s?.excess)==='down').length;
 const totals=fam&&sel?people(fam,sel).map(p=>amounts(fam,p.id)):[];
 const total=totals.reduce((n,x)=>n+sum(x),0),property=totals.reduce((n,x)=>n+x.re,0);
 const assets=reviewAssets(data,sel);
 const real=assets.find(a=>a.buy||a.kind==='commercial'||a.kind==='rental')??assets.find(a=>a.kind==='home'||a.kind==='business');
 const tax=data.tax,inv=incomeOf(tax?.investment);
 const estimate=tax?.sampleRate&&inv?compute(tax.sampleRate,inv).total:null;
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
   {showTax&&<ReviewLink title={estimate!=null?money(estimate)+' in estimated investment tax':'Review investment taxes'}
    detail={owner+' · '+(estimate!=null?'Federal · sample income':'Taxable accounts')}
    action="Explore tax scenarios" onClick={()=>navigate('tax')}/>}
  </div>
 </Card>;
}

function DecisionChoice({title,assets,dest,explore,primary}:{
 title:string;assets:WhatIfAsset[];dest:string;explore:Explore;primary?:string;
}){
 const [id,setId]=useState('');
 const asset=assets.find(a=>a.id===id)??assets[0];
 if(!asset)return null;
 const owner=(a:WhatIfAsset)=>a.owner&&a.owner!=='You'?a.owner:primary;
 return <div className="review-choice">
  <span className="evidence-label">{dest===HOME?'Housing':dest===RES?'Rental income':asset.kind==='account'?'Portfolio mix':'Free up equity'}</span>
  <h3>{title}</h3>
  <p className="ui-caption">{dest===HOME?'Compare a down payment with investing while you rent.':dest===RES?'Weigh rent and borrowing costs against tying up equity in a property.':asset.kind==='account'?'Compare the same starting dollars after a change in holdings.':'Compare keeping the income stream with investing the sale proceeds.'}</p>
  <SelectField label={asset.kind==='account'?'Investment account':'Starting asset'} value={asset.id} onChange={setId}
   options={assets.map(a=>({value:a.id,label:[a.name,owner(a)].filter(Boolean).join(' · ')}))}/>
  <p className="ui-caption">{money(asset.value-asset.loan)} {asset.loan?'in equity':'current value'}</p>
  <button type="button" className="review-link" aria-label={'Compare outcomes for '+asset.name+' · '+title}
   onClick={()=>explore({id:asset.id,dest})}>Compare outcomes <span aria-hidden="true">→</span></button>
 </div>;
}

export function Decisions({data,sel,benchmark,explore}:{data:ReviewData;sel?:Selection;benchmark:string;explore:Explore}){
 const market=marketFor(data,benchmark),assets=reviewAssets(data,sel);
 const fund=market&&Object.keys(market.weights)[0];
 const groups=[
  {title:'Would renting or buying cost less?',assets:assets.filter(a=>a.buy),dest:HOME},
  {title:'Keep the property or buy a rental?',assets:assets.filter(a=>['commercial','rental','home'].includes(a.kind)),dest:RES},
  {title:'Keep the current mix or switch to '+fund+'?',assets:assets.filter(a=>a.kind==='account'),dest:market?.key},
  {title:'Sell a property or business and invest in '+fund+'?',assets:assets.filter(a=>!a.buy&&a.kind!=='account'&&a.kind!=='cash'),dest:market?.key},
  {title:'Move invested money into a rental?',assets:assets.filter(a=>a.kind==='account'&&!a.sheltered&&!a.growth.startsWith('stock:')),dest:RES},
 ].filter(group=>group.assets.length&&group.dest);
 return <Card className="family-review review-decisions">
  <h2>Which decision are you weighing?</h2>
  <p className="ui-caption">Compare estimated after-tax outcomes from {formatDate(data.overview?.as_of,'day')}. Change the time horizon, growth rates or costs to see what matters.</p>
  {groups.length?<div className="review-grid">{groups.map(group=><DecisionChoice key={group.title}
    title={group.title} assets={group.assets} dest={group.dest!} primary={familyOf(data)?.people[0]?.sub} explore={explore}/>)}</div>
   :<p>No scenarios for this selection. Change who’s included on Overview.</p>}
 </Card>;
}
