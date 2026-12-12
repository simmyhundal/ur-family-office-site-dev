// WHAT IF ANALYSIS (issue 463): one asset, three choices, valued after tax at each year end. Mirrors src/ufo/whatif_forward.py
// `project` line for line; tests/fixtures/whatif-parity.json pins both. Hypothetical, not a forecast; information, not advice.
/** `federal` is the long-term rate on a gain; `ordinary` the federal rate on rent (issue 514). NIIT and state apply to both. */
export type Tax={federal:number;ordinary:number;niit:number;state:number;recapture:number};
export type Range={lo:number;mid:number;hi:number;worst?:number;crash?:number|null;back?:Record<string,number>;windows?:number;from?:string;to?:string;source?:string};
export type WhatIfAsset={id:string;name:string;kind:string;owner?:string;value:number;loan:number;rate:number;payment:number;basis:number;depreciation:number;income:number;runCost?:number;sellCost?:number;growth:string;since?:number|null;exclusion?:number;deprYear?:number;deprLeft?:number;past?:PastStart[];/** A retirement account (issue 681): a sale inside it owes no capital gains tax. */sheltered?:boolean;/** Gain on vested company shares held a year or less (issue 681): sold today it is taxed at the ordinary rate. */shortGain?:number;/** The first-home story: what buying a home to live in starts from (price, and the rent you would stop paying a month). */buy?:{price:number;rent:number}};
/** The same asset 5 or 10 years ago (src/ufo/whatif_forward.py past_starts); `actual` is keeping it until today, estimated. */
export type PastStart={back:number;year:number;value:number;loan:number;basis:number;depreciation:number;income:number;actual:number;deprYear?:number;deprLeft?:number};
/** A residential purchase: `loan` on top of the cash the sale leaves (cash down), `income` the rent a year in dollars, before running costs (issue 513); `runCost` the yearly running costs as a share of its value (issue 560); `closing` the closing costs paid on buying, a share of the price, out of the cash the sale leaves (issue 515); `sellCost` the selling costs when it is sold (issue 564); `exchange` a 1031 exchange (issue 562): the sale today pays no tax, the gain is deferred into the new property's basis and its depreciation carries over; `costSeg` (issue 561) the share of the building taken as short-life parts, 0 or missing for none, `bonus` the share of those parts deducted in year 1 (default `BONUS_RATE`). */
export type ResLevers={loan:number;rate:number;term:number;income:number;building?:number;life?:number;runCost?:number;sellCost?:number;closing?:number;exchange?:boolean;costSeg?:number;bonus?:number;/** A home you live in: `income` is the rent you stop paying, a saving that is not taxed; no depreciation, recapture, exchange or cost segregation; up to `exclusion` of gain is not taxed on the sale (default `HOME_EXCLUSION_SINGLE`). */primary?:boolean;exclusion?:number;/** A home you live in, each off when absent (the page always sets them): `std` the standard deduction for the filing status (itemizing saves tax only above it; the saving is at `tax.ordinary`), `propTax` the property-tax share of the value (part of `runCost`), `pmi` a yearly share of the original loan while it is above `PMI_STOP_LTV` of the price, `moving` dollars paid at purchase. */std?:number;propTax?:number;pmi?:number;moving?:number};
export type Inputs={asset:Pick<WhatIfAsset,'value'|'loan'|'rate'|'payment'|'basis'|'depreciation'|'income'|'runCost'|'sellCost'|'deprYear'|'deprLeft'|'sheltered'|'shortGain'>;horizon:number;tax:Tax;res:ResLevers;rentGrowth:number;dividend?:number;lossUse?:LossUse;cashReturn?:number;refi?:Refi};
export type WhatIfData={asof:string;assets:WhatIfAsset[];growth:Record<string,Range&{label:string}>;defaults:{tax:Tax;res:{rate:number;term:number;yield:number;loanShare:number;building:number;life:number;costSegShare?:number;bonus?:number;pmi?:number;moving?:number;propTax?:number};rentGrowth:number;runCost?:number;dividend?:number;cashReturn?:number;sellCost?:number;closeCost?:number;horizons:number[]}};
/** The residential purchase's depreciation when the page data gives none: 80% of the price, straight-line over 27.5 years (as the Python model). */
export const BUILDING_SHARE=.8,RENTAL_LIFE=27.5;
/** The gain on a home you live in that a sale does not tax (IRS section 121): the one default, a single filer's $250,000; a married couple filing jointly sets $500,000 (`ResLevers.exclusion`). Mirrors HOME_EXCLUSION_SINGLE in the Python model. */
export const HOME_EXCLUSION_SINGLE=250000;
/** A home you live in: what a purchase costs and saves beyond the loan. Mirror the Python model's PMI_RATE, PMI_STOP_LTV, PMI_TOLERANCE, MOVING_COST, PROPERTY_TAX, SALT_CAP and MORTGAGE_DEBT_CAP. PMI: a yearly share of the original loan, charged while the loan is above 80% of the purchase price (under 20% down); moving costs: dollars paid once at purchase; property tax: a yearly share of the value, part of the running costs; SALT cap: the 2025 law's $40,000 (no high-income phase-down, no state income tax); the mortgage interest counts on at most $750,000 of the original loan. */
export const PMI_RATE=.007,PMI_STOP_LTV=.8,PMI_TOLERANCE=.5,MOVING_COST=3000,PROPERTY_TAX=.01,SALT_CAP=40000,MORTGAGE_DEBT_CAP=750000;
/** What a home you live in adds to `property` (src/ufo/whatif_forward.py `_own_use`): the federal bracket, the standard deduction (none: no deduction), the property-tax share, the yearly PMI in dollars, the loan balance PMI stops at, the moving costs and the share of the interest that counts. */
type Own={rate:number;std?:number;propTax:number;pmi:number;pmiBelow:number;moving:number;debt:number};
/** Cost segregation (issue 561): the share of the building treated as short-life parts when it is on (default; the slider runs 0 to `COST_SEG_MAX`), the share of those parts deducted in year 1 as bonus depreciation (a data default: the rate depends on the law and the date the property is placed in service) and the years the rest of them depreciate over (a simplification of the 5, 7 and 15-year classes). Mirrors the Python model. */
export const COST_SEG_SHARE=.25,COST_SEG_MAX=.4,BONUS_RATE=1,SHORT_LIFE=7;
/** The kinds sold through an agent (issue 564): a business or an account sold today pays no selling costs here. Mirrors SELLING_KINDS in the Python model. */
export const SELLING_KINDS=['home','rental','commercial'];
/** The kinds a 1031 exchange can start from (issue 562): investment property. A home you live in, a business or an account cannot. Mirrors EXCHANGE_KINDS in the Python model. */
export const EXCHANGE_KINDS=['rental','commercial'];
/** What a rental loss does (issue 563): 'carry' (default) carries it forward to later rent and the sale; 'now' lowers other tax that year at the rent tax rate. Mirrors LOSS_USE in the Python model. */
export type LossUse='carry'|'now';
export const LOSS_USE:LossUse='carry';
/** Return on cash (issue 577): the most the slider offers, a year. The default is a data default (`defaults.cashReturn`); the model's own default is none. */
export const CASH_RETURN_MAX=.08;
export const OPTIONS=['keep','res','market'] as const;
export type Option=typeof OPTIONS[number];

export function loanPayment(amount:number,rate:number,years:number){
 if(amount<=0||years<=0)return 0;
 const n=Math.round(12*years),r=rate/12;
 return 12*(r===0?amount/n:amount*r/(1-Math.pow(1+r,-n)));
}
/** Tax on a sale. `short` (issue 561) is the part of the depreciation taken on short-life parts (cost segregation): recaptured as ordinary income, at the rate on rent, before the rest at the recapture rate. */
export function saleTax(value:number,basis:number,depreciation:number,tax:Tax,short=0){
 const gain=value-basis;if(gain<=0)return 0;
 const recap=Math.min(Math.max(depreciation,0),gain),extra=tax.niit+tax.state,quick=Math.min(Math.max(short,0),recap);
 return quick*(tax.ordinary+extra)+(recap-quick)*(tax.recapture+extra)+(gain-recap)*(tax.federal+extra);
}
/** A retirement account (issue 681): selling inside it owes no capital gains tax, so every rate is zero for an asset marked `sheltered` (and for what its sale buys, which stays inside the account). Taking money out of the account is not modelled. Mirrors ZERO_TAX in the Python model. */
export const ZERO_TAX:Tax={federal:0,ordinary:0,niit:0,state:0,recapture:0};
export const shelteredTax=(a:Pick<WhatIfAsset,'sheltered'>,tax:Tax)=>a.sheltered?ZERO_TAX:tax;
/** What selling today costs on top of the long-term rate when part of the gain is short-term (issue 681; vested company shares held a year or less, `shortGain`): that part is taxed at the ordinary federal rate. Today only. Mirrors short_term_extra. */
export const shortTermExtra=(a:Inputs['asset'],tax:Tax)=>Math.min(Math.max(a.shortGain??0,0),Math.max(a.value*(1-(a.sellCost??0))-a.basis,0))*(tax.ordinary-tax.federal);
export type Growth=number|number[];
export type Refi={year:number;add:number};
const gAt=(g:Growth,t:number)=>Array.isArray(g)?g[t]:g;
/** One year of cash flow (issue 494; src/ufo/whatif_forward.py cashflow): row 0 is today. `rent` before costs and tax; `costs` the running costs; `payments` all loan payments (principal
 * included); `interest` and `depreciation` shelter the rent; `kept` is rent less payments less rent tax so far, no interest; `earned` (issue 577) what that cash has earned so far, after tax; `value`, `loan`, `sellCost` (selling costs, issue 564) and `saleTax` if sold
 * that year end; `cash` = value - sellCost - loan - saleTax + kept + earned, the figure `project` gives for that year. `carried` (issue 563) is the rental loss carried forward at that year end, released at sale (it lowers `saleTax`). */
export type CashRow={year:number;rent:number;costs:number;payments:number;interest:number;depreciation:number;rentTax:number;kept:number;value:number;loan:number;sellCost:number;saleTax:number;cash:number;divTax:number;carried:number;earned:number};
/** Cost segregation (issue 561) for one property: `bonus` is deducted in year 1, then `year` a year until `left` is used up. All of it counts as short-life depreciation. */
type Seg={bonus:number;year:number;left:number};
function property(value:number,bal:number,rate:number,payment:number,income:number,rentGrowth:number,g:Growth,basis:number,depr:number,horizon:number,tax:Tax,refi?:Refi,unsold?:number[],parts?:Partial<Breakdown>,deprYear=0,deprLeft=0,rows?:CashRow[],runCost=0,sell=0,closing=0,lossUse:LossUse=LOSS_USE,seg:Seg={bonus:0,year:0,left:0},cashReturn=0,ownUse?:Own){
 // Rent is taxed each year (issue 514) at ordinary + NIIT + state on what is left after that year's loan interest and depreciation; a loss (issue 563) is carried forward to later rent and the sale ('carry') or credited that year at the same rate ('now');
 // each year's depreciation lowers the basis and adds to what the sale recaptures. Running costs (issue 560) are runCost x the value at the start of the year,
 // taken off the rent before tax (deductible). Selling costs (issue 564): `sell` x the value comes off the price when sold, and the gain is measured on what is left.
 // Return on cash (issue 577): the after-tax cash flow added up so far (`pot`: money put in is negative, a tax credit from a loss counts as cash in) earns `cashReturn` a year, taxed each year at the rent rate, so it grows at
 // cashReturn x (1 - rent rate), compounding; the balance at the start of a year earns, so a year's own flow starts earning the year after. `earn` is what it has earned so far; the ending value includes it.
 // `closing` (issue 515) is the closing cost already paid at purchase, part of `basis`; it only shows in the breakdown.
 // Cost segregation (issue 561): `seg` adds bonus depreciation in year 1 and a faster rest on top of the building's straight-line (`deprYear`, `deprLeft` already exclude the short-life share); `shortAcc` is what the sale recaptures as ordinary income.
 const first=bal,rentRate=tax.ordinary+tax.niit+tax.state,afterTax=cashReturn*(1-rentRate);const moving=ownUse?.moving??0;let pot=-moving,earn=0,v=value,accrued=0,shortAcc=0,remAcc=0,rentTax=0,costsSum=moving,carried=0;const out=[v-v*sell-bal-saleTax(v*(1-sell),basis,depr,tax)+pot];unsold?.push(v-bal);
 rows?.push({year:0,rent:0,costs:moving,payments:0,interest:0,depreciation:0,rentTax:0,kept:pot,value:v,loan:bal,sellCost:v*sell,saleTax:saleTax(v*(1-sell),basis,depr,tax),cash:out[0],divTax:0,carried:0,earned:0});
 for(let t=0;t<horizon;t++){
  earn+=(pot+earn)*afterTax;
  if(refi&&refi.add&&t===refi.year&&bal>0&&payment>0){
   let r=rate/12;
   const left=payment/12<=r*bal?360:r>0?Math.ceil(-Math.log(1-r*bal/(payment/12))/Math.log(1+r)):Math.ceil(bal/(payment/12));
   rate+=refi.add;r=rate/12;payment=12*bal*r/(1-Math.pow(1+r,-left));
  }
  const rent=income*Math.pow(1+rentGrowth,t);let interest=0,paid=0,pmiPaid=0;
  for(let m=0;m<12;m++){if(bal<=0)break;interest+=bal*rate/12;if(ownUse&&bal>ownUse.pmiBelow+PMI_TOLERANCE)pmiPaid+=ownUse.pmi/12;const due=Math.min(payment/12,bal*(1+rate/12));bal=bal*(1+rate/12)-due;pot-=due;paid+=due;}
  const longStep=Math.min(deprYear,Math.max(deprLeft-(accrued-shortAcc),0)),remStep=Math.min(seg.year,Math.max(seg.left-remAcc,0)),shortStep=(t===0?seg.bonus:0)+remStep,step=longStep+shortStep,costs=runCost*v+pmiPaid,net=rent-costs-interest-step;
  let dueTax:number;
  if(ownUse){dueTax=0; // the rent you stop paying is a saving, not income
   if(ownUse.std!=null)dueTax=-Math.max(interest*ownUse.debt+Math.min(Math.min(ownUse.propTax,runCost)*v,SALT_CAP)-ownUse.std,0)*ownUse.rate;} // itemizing: mortgage interest plus property tax (SALT, capped) over the standard deduction saves tax at the bracket
  else if(lossUse==='now')dueTax=net*rentRate;
  else{const used=Math.min(carried,Math.max(net,0));carried+=Math.max(-net,0)-used;dueTax=(Math.max(net,0)-used)*rentRate;}
  pot+=rent-costs-dueTax;accrued+=step;shortAcc+=shortStep;remAcc+=remStep;rentTax+=dueTax;costsSum+=costs;
  bal=Math.max(bal,0);v*=1+gAt(g,t);const soldTax=saleTax(v*(1-sell),basis-accrued,depr+accrued,tax,shortAcc)-carried*rentRate;out.push(v-v*sell-bal-soldTax+pot+earn);unsold?.push(v-bal+pot+earn);
  rows?.push({year:t+1,rent,costs,payments:paid,interest,depreciation:step,rentTax:dueTax,kept:pot,value:v,loan:bal,sellCost:v*sell,saleTax:soldTax,cash:out.at(-1)!,divTax:0,carried,earned:earn});
 }
 if(parts)Object.assign(parts,{start:value-first+closing,growth:v-value,paydown:first-bal,rent:pot+rentTax+costsSum,costs:costsSum,rentTax,divTax:0,cashReturn:earn,closing,selling:v*sell,tax:saleTax(v*(1-sell),basis-accrued,depr+accrued,tax,shortAcc)-carried*rentRate,end:out.at(-1)!});
 return out;
}
/** What selling today leaves: value less selling costs (issue 564), the loan and the tax on the gain, which is measured on the price less selling costs. In a 1031 exchange (issue 562) there is no tax today. */
export const proceeds=(a:Inputs['asset'],tax:Tax,exchange=false)=>{const net=a.value*(1-(a.sellCost??0)),t=shelteredTax(a,tax);return net-a.loan-(exchange?0:saleTax(net,a.basis,a.depreciation,t)+shortTermExtra(a,t));};
/** The gain a 1031 exchange defers (issue 562): the price less selling costs, over the basis (never below zero: a loss is not carried over). */
export const deferredGain=(a:Inputs['asset'])=>Math.max(a.value*(1-(a.sellCost??0))-a.basis,0);
/** The tax a 1031 exchange does not pay today: what selling the asset today without one would owe. */
export const deferredTax=(a:Inputs['asset'],tax:Tax)=>proceeds(a,tax,true)-proceeds(a,tax);
/** After-tax value at each year end 0..horizon for one option; g is its asset's growth, one rate or one a year.
 * 'keep' the asset, 'res' sell and buy residential real estate, 'market' sell and buy a market portfolio. */
export function project(inp:Inputs,option:Option,g:Growth,parts?:Partial<Breakdown>,rows?:CashRow[]):number[]{
 const a=inp.asset,tax=shelteredTax(a,inp.tax),h=Math.round(inp.horizon),refi=inp.refi;
 if(option==='keep'){
  const out=property(a.value,a.loan,a.rate,a.payment,a.income,inp.rentGrowth,g,a.basis,a.depreciation,h,tax,refi,undefined,parts,a.deprYear??0,a.deprLeft??0,rows,a.runCost??0,a.sellCost??0,0,inp.lossUse,undefined,inp.cashReturn);
  const extra=shortTermExtra(a,tax); // today's row only (issue 681): later year ends have no short-term lots left
  if(extra){out[0]-=extra;if(rows?.length){rows[0].saleTax+=extra;rows[0].cash=out[0];}}
  return out;}
 if(option==='res'&&a.sheltered)throw new Error('money cannot leave a retirement account to buy residential property here: taking money out of the account is not modelled');
 const own=option==='res'&&!!inp.res.primary,ex=option==='res'&&!!inp.res.exchange&&!own,cash=proceeds(a,tax,ex);
 if(option==='market'){
  // The S&P 500 (issue 558): its dividend (a share of the value, part of the total return) is taxed each year at the gain rate; what is left is reinvested and added to the basis.
  const rate=gainRate(tax),dy=inp.dividend??0,out=[cash];let v=cash,basis=cash,divSum=0;
  rows?.push({year:0,rent:0,costs:0,payments:0,interest:0,depreciation:0,rentTax:0,kept:0,value:cash,loan:0,sellCost:0,saleTax:0,cash,divTax:0,carried:0,earned:0});
  for(let t=0;t<h;t++){const div=v*dy,divTax=div*rate;v=v*(1+gAt(g,t))-divTax;basis+=div-divTax;divSum+=divTax;out.push(v-Math.max(v-basis,0)*rate);
   rows?.push({year:t+1,rent:0,costs:0,payments:0,interest:0,depreciation:0,rentTax:0,kept:0,value:v,loan:0,sellCost:0,saleTax:v-out.at(-1)!,cash:out.at(-1)!,divTax,carried:0,earned:0});}
  if(parts)Object.assign(parts,{start:cash,growth:v-cash+divSum,paydown:0,rent:0,costs:0,rentTax:0,divTax:divSum,cashReturn:0,closing:0,selling:0,tax:v-out.at(-1)!,end:out.at(-1)!});return out;}
 // Closing costs (issue 515) come out of the cash the sale leaves, so for the loan as set the price is (cash + loan) / (1 + closing); they are added to the basis.
 const r=inp.res,loan=Math.max(r.loan,0),close=r.closing??0,price=(cash+loan)/(1+close),paid=price*close;
 // 1031 exchange (issue 562): the deferred gain comes off the new basis and the old depreciation carries over, so the final sale taxes both; the building share of that new basis is depreciated over `life` years (a simplification).
 const defer=ex?deferredGain(a):0,newBasis=Math.max(price+paid-defer,0)+(own?r.exclusion??HOME_EXCLUSION_SINGLE:0),building=own?0:(ex?newBasis:price)*(r.building??BUILDING_SHARE);
 // Cost segregation (issue 561): `costSeg` of the building is short-life parts, `bonus` of those deducted in year 1 and the rest over SHORT_LIFE years; the remaining building depreciates over `life` as before.
 const cs=own?0:Math.min(Math.max(r.costSeg??0,0),1),shortPart=building*cs,bonus=Math.min(Math.max(r.bonus??BONUS_RATE,0),1),longPart=building-shortPart,seg:Seg={bonus:shortPart*bonus,year:shortPart*(1-bonus)/SHORT_LIFE,left:shortPart*(1-bonus)};
 return property(price,loan,r.rate,loanPayment(loan,r.rate,r.term),r.income,inp.rentGrowth,g,ex||own?newBasis:price+paid,ex?a.depreciation:0,h,tax,refi,undefined,parts,longPart/(r.life??RENTAL_LIFE),longPart,rows,r.runCost??0,r.sellCost??0,paid,inp.lossUse,seg,inp.cashReturn,own?{rate:tax.ordinary,std:r.std,propTax:r.propTax??PROPERTY_TAX,pmi:(r.pmi??0)*loan,pmiBelow:PMI_STOP_LTV*price,moving:r.moving??0,debt:loan>0?Math.min(1,MORTGAGE_DEBT_CAP/loan):1}:undefined);
}
/** The year-by-year cash flow behind one option's after-tax value (issue 494); row 0 is today, then one row a year. Mirrors src/ufo/whatif_forward.py cashflow. */
export function cashflow(inp:Inputs,option:Option,g:Growth):CashRow[]{const rows:CashRow[]=[];project(inp,option,g,undefined,rows);return rows;}
export type Breakdown={start:number;growth:number;paydown:number;rent:number;costs:number;rentTax:number;divTax:number;cashReturn:number;closing:number;selling:number;tax:number;end:number};
/** Why an option ends where it does (issues 492, 514, 564, 515, 577): start + growth + paydown + rent - costs - rentTax - divTax - closing - selling - tax + cashReturn = end; start is what the sale leaves (closing costs are paid out of it), closing the closing costs on buying residential, selling the selling costs on the final sale; rent is before costs and tax, divTax the tax paid each year on the S&P 500's dividends (issue 558; growth is before it), cashReturn what the property's yearly cash flow earned, after tax (issue 577), tax the tax on the sale. Mirrors src/ufo/whatif_forward.py breakdown. */
export function breakdown(inp:Inputs,option:Option,g:Growth):Breakdown{const parts={} as Breakdown;project(inp,option,g,parts);return parts;}
/** The keep line as drawn (issue 493): value less the loan, plus rent kept (net of loan payments), while held, before tax; at the
 * horizon the cash left after selling. Display only; the tables use `project`. Mirrors src/ufo/whatif_forward.py held. */
export function held(inp:Inputs,g:Growth):number[]{
 const a=inp.asset,h=Math.round(inp.horizon),unsold:number[]=[];
 const sold=property(a.value,a.loan,a.rate,a.payment,a.income,inp.rentGrowth,g,a.basis,a.depreciation,h,shelteredTax(a,inp.tax),inp.refi,unsold,undefined,a.deprYear??0,a.deprLeft??0,undefined,a.runCost??0,a.sellCost??0,0,inp.lossUse,undefined,inp.cashReturn);
 return [...unsold.slice(0,h),sold.at(-1)!];
}
export type Paths={lo:number[];mid:number[];hi:number[]};
/** One path per growth case, for each option given (keys name the option: keep, res or market). */
export function ranges<K extends string>(inp:Inputs,growth:Record<K,Range&{option?:Option}>,kind:(k:K)=>Option=(k=>k as unknown as Option)):Record<K,Paths>{
 return Object.fromEntries((Object.keys(growth) as K[]).map(k=>[k,{lo:project(inp,kind(k),growth[k].lo),mid:project(inp,kind(k),growth[k].mid),hi:project(inp,kind(k),growth[k].hi)}])) as Record<K,Paths>;
}
export const REFI_TEST:Refi={year:5,add:.02};
export type StressRow={mid:number;worst:number;crash:number|null;refi:number|null};
/** After-tax value at the horizon under each stress test (src/ufo/whatif_forward.py stress). */
export function stress<K extends string>(inp:Inputs,growth:Record<K,{mid:number;worst:number;crash?:number|null}>,kind:(k:K)=>Option=(k=>k as unknown as Option)):Record<K,StressRow>{
 const h=Math.round(inp.horizon);
 return Object.fromEntries((Object.keys(growth) as K[]).map(k=>{const g=growth[k],o=kind(k);return [k,{mid:project(inp,o,g.mid).at(-1)!,worst:project(inp,o,g.worst).at(-1)!,
  crash:g.crash!=null?project(inp,o,[g.crash,...Array(Math.max(0,h-1)).fill(g.mid)]).at(-1)!:null,refi:h>REFI_TEST.year?project({...inp,refi:REFI_TEST},o,g.mid).at(-1)!:null}];})) as Record<K,StressRow>;
}
/** Federal long-term rate plus NIIT plus state, the rate on an ordinary gain. */
export const gainRate=(t:Tax)=>t.federal+t.niit+t.state;
/** Cap rate (issue 560): yearly rent after running costs (their rate times the value), as a share of the value; 0 when there is no value. */
export const capRateOf=(rent:number,value:number,runCost:number)=>value>0?(rent-runCost*value)/value:0;
