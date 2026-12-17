// WHAT IF ANALYSIS (issue 463): one asset, three choices, valued after tax at each year end. Mirrors src/ufo/whatif_forward.py
// `project` line for line; tests/fixtures/whatif-parity.json pins both. Hypothetical, not a forecast; information, not advice.
/** `federal` is the long-term rate on a gain; `ordinary` the federal rate on rent (issue 514). NIIT and state apply to both. */
export type Tax={federal:number;ordinary:number;niit:number;niitRoom?:number;/** The year's federal brackets and what sits under the sale (issue 879). Missing: one flat rate each. */brackets?:Brackets;state:number;recapture:number};
/** `base` is pay less the standard deduction, negative when some of the deduction is unused. `ord` the ordinary brackets [top, rate], the last top null; `low` and `high` where 15% and 20% on long-term gains start.
 * Today's sale only: `year`, what this year already holds. `short` and `long` are its net short- and long-term results (a loss is negative, carried losses included), `carried` the part of `long` carried in from earlier years, `qualified` its qualified dividends. Ordinary dividends are in `base`. */
export type Brackets={base:number;ord:[number|null,number][];low:number;high:number;year?:YearSoFar};
export type YearSoFar={short:number;long:number;carried?:number;qualified:number};
export type Range={lo:number;mid:number;hi:number;worst?:number;/** The 10-year stretch `worst` comes from. */worstFrom?:string;worstTo?:string;crash?:number|null;back?:Record<string,number>;windows?:number;from?:string;to?:string;source?:string;label?:string};
export type WhatIfAsset={id:string;name:string;kind:string;owner?:string;value:number;loan:number;rate:number;payment:number;basis:number;depreciation:number;income:number;runCost?:number;sellCost?:number;growth:string;since?:number|null;exclusion?:number;deprYear?:number;deprLeft?:number;past?:PastStart[];/** A retirement account (issue 681): a sale inside it owes no capital gains tax. */sheltered?:boolean;/** Gain on vested company shares held a year or less (issue 681): sold today it is taxed at the ordinary rate. */shortGain?:number;/** An account of funds, not company shares: keeping it pays dividends. */fund?:boolean;/** The first-home story: what buying a home to live in starts from (price, and the rent you would stop paying a month). */buy?:{price:number;rent:number}};
/** The same asset 5 or 10 years ago (src/ufo/whatif_forward.py past_starts); `actual` is keeping it until today, estimated. */
export type PastStart={back:number;year:number;value:number;loan:number;basis:number;depreciation:number;income:number;actual:number;deprYear?:number;deprLeft?:number};
/** A residential purchase: `loan` on top of the cash the sale leaves (cash down), `income` the rent a year in dollars, before running costs (issue 513); `runCost` the yearly running costs as a share of its value (issue 560); `closing` the closing costs paid on buying, a share of the price, out of the cash the sale leaves (issue 515); `sellCost` the selling costs when it is sold (issue 564); `exchange` a 1031 exchange (issue 562): the sale today pays no tax, the gain is deferred into the new property's basis and its depreciation carries over; `costSeg` (issue 561) the share of the building taken as short-life parts, 0 or missing for none, `bonus` the share of those parts deducted in year 1 (default `BONUS_RATE`). */
export type ResLevers={loan:number;rate:number;term:number;income:number;/** Yearly rent increase for this purchase; missing uses `Inputs.rentGrowth`. */rentGrowth?:number;building?:number;life?:number;runCost?:number;sellCost?:number;closing?:number;exchange?:boolean;costSeg?:number;bonus?:number;/** A home you live in: `income` is the rent you stop paying, a saving that is not taxed; no depreciation, recapture, exchange or cost segregation; up to `exclusion` of gain is not taxed on the sale (default `HOME_EXCLUSION_SINGLE`). */primary?:boolean;exclusion?:number;/** A home you live in, each off when absent (the page always sets them): `std` the standard deduction for the filing status (itemizing saves tax only above it; the saving is at `tax.ordinary`), `propTax` the property-tax share of the value (part of `runCost`), `pmi` a yearly share of the original loan while it is above `PMI_STOP_LTV` of the price, `moving` dollars paid at purchase. */std?:number;propTax?:number;pmi?:number;moving?:number;/** The renter in the first-home story (issue 774): `renterIns` renter's insurance in dollars a year, which owning also saves (it rises with rent); `deposit` the security deposit in months of rent, paid today and returned at the end with no return. */renterIns?:number;deposit?:number};
export type Inputs={housing?:{budget:number[];spy:Growth};asset:{kind?:string;std?:number;propTax?:number}&Pick<WhatIfAsset,'value'|'loan'|'rate'|'payment'|'basis'|'depreciation'|'income'|'runCost'|'sellCost'|'deprYear'|'deprLeft'|'sheltered'|'shortGain'|'fund'>;horizon:number;tax:Tax;/** The rates for a sale today: `tax` with this year's other investment income under it. Later years use `tax`. */taxToday?:Tax;res:ResLevers;rentGrowth:number;dividend?:number;lossUse?:LossUse;cashReturn?:number;refi?:Refi;/** A fair renter (issue 774; a home you live in only; `withRenter` sets it): the S&P 500's growth, which the owner's yearly surplus over renting earns; `adds` what renting leaves to invest, from the home's middle case (adds[0] the moving costs less the deposit, today; adds[t] year t's cost of owning above rent, invested at its end); `deposit` the security deposit in dollars, returned at the end. */fair?:Fair};
/** See `Inputs.fair`. */
export type Fair={spy:Growth;adds:number[];deposit:number};
type Comparison=Record<'keep'|'dest'|'spy',Range>;
export type WhatIfData={asof:string;assets:WhatIfAsset[];growth:Record<string,Range>;comparisons?:Record<string,Record<string,Comparison>>;defaults:{tax:Tax;res:{rate:number;term:number;yield:number;loanShare:number;building:number;life:number;costSegShare?:number;bonus?:number;pmi?:number;moving?:number;propTax?:number};rentGrowth:number;runCost?:number;dividend?:number;cashReturn?:number;sellCost?:number;closeCost?:number;horizons:number[]}};
/** The residential purchase's depreciation when the page data gives none: 80% of the price, straight-line over 27.5 years (as the Python model). */
export const BUILDING_SHARE=.8,RENTAL_LIFE=27.5;
/** The gain on a home you live in that a sale does not tax (IRS section 121): the one default, a single filer's $250,000; a married couple filing jointly sets $500,000 (`ResLevers.exclusion`). Mirrors HOME_EXCLUSION_SINGLE in the Python model. */
export const HOME_EXCLUSION_SINGLE=250000;
/** A home you live in: what a purchase costs and saves beyond the loan. Mirror the Python model's PMI_RATE, PMI_STOP_LTV, PMI_TOLERANCE, MOVING_COST, PROPERTY_TAX, SALT_CAP and MORTGAGE_DEBT_CAP. PMI: a yearly share of the original loan, charged while the loan is above 80% of the purchase price (under 20% down); moving costs: dollars paid once at purchase; property tax: a yearly share of the value, part of the running costs; SALT cap: the 2025 law's $40,000 (no high-income phase-down, no state income tax); the mortgage interest counts on at most $750,000 of the original loan. */
/** The renter in the first-home story (issue 774): renter's insurance a month and the security deposit in months of rent, placeholders. */
export const RENTER_INSURANCE=15,SECURITY_DEPOSIT=1;
export const PMI_RATE=.007,PMI_STOP_LTV=.8,PMI_TOLERANCE=.5,MOVING_COST=3000,PROPERTY_TAX=.01,SALT_CAP=40000,MORTGAGE_DEBT_CAP=750000;
/** What a home you live in adds to `property` (src/ufo/whatif_forward.py `_own_use`): the federal bracket, the standard deduction (none: no deduction), the property-tax share, the yearly PMI in dollars, the loan balance PMI stops at, the moving costs and the share of the interest that counts. */
type Own={rate:number;std?:number;propTax:number;pmi:number;pmiBelow:number;moving:number;debt:number;/** A fair renter (issue 774): the owner's yearly surplus over renting goes into the S&P 500 (growth `g`, dividend yield `dy`); a shortfall and the moving costs are paid from the budget both sides share, so they are not cash out here (`Breakdown.budget`). */side?:{g:Growth;dy:number}};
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
/** NIIT on this increment of investment income. A profile supplies annual room
 * (threshold less pay, floored at zero). No room field means an explicit flat
 * assumption, including the legacy credit on losses. See IRS Net Investment Income Tax.
 * Each year-end sale is hypothetical, so its gain never consumes next year's room. */
function niit(t:Tax,amount:number,prior=0){
 if(t.niitRoom==null)return amount*t.niit;
 return t.niit*(Math.max(0,prior+amount-t.niitRoom)-Math.max(0,prior-t.niitRoom));
}
const LOSS_LIMIT=3000;
/** Federal tax on a year: ordinary income, then depreciation recapture at the ordinary brackets but never above the recapture rate, then long-term gains at 0/15/20%. Unused deduction (a negative base) covers them in that order.
 * Recapture taxed at the top rate uses up the 0% band but not the 15% band (worksheet lines 14 to 30).
 * See the Schedule D Tax Worksheet, https://www.irs.gov/instructions/i1040sd. Mirrors _stack. */
function stack(t:Tax,b:Brackets,base:number,ordinary:number,recapture:number,long:number){
 const top1=Math.max(0,base+ordinary),top2=Math.max(0,base+ordinary+recapture),top3=Math.max(0,base+ordinary+recapture+long);let sum=0,lo=0,below=top1;
 for(const [edge,rate] of b.ord){const hi=edge??Infinity;sum+=rate*Math.max(0,Math.min(top1,hi)-lo)+Math.min(rate,t.recapture)*Math.max(0,Math.min(top2,hi)-Math.max(top1,lo));if(rate<t.recapture)below=Math.max(top1,Math.min(top2,hi));lo=hi;}
 const free=Math.max(0,Math.min(top3,b.low)-top2),middle=Math.min(top3-top2-free,Math.max(0,Math.min(top3,b.high)-below-free));
 return sum+.15*middle+.2*(top3-top2-free-middle);
}
/** Federal tax on a whole year: short- and long-term results net against each other, and up to $3,000 of a net loss lowers other income.
 * A short-term loss and losses carried in come off recapture before the rest of the gain (the Unrecaptured Section 1250 Gain Worksheet in the same instructions). Mirrors _year_tax. */
function yearTax(t:Tax,b:Brackets,base:number,ordinary:number,short:number,recapture:number,long:number){
 const y=b.year,s=short+(y?.short??0),l=recapture+long+(y?.long??0),net=s+l;
 const gain=Math.max(0,Math.min(l,net)),quick=Math.max(0,Math.min(s,net)),r=Math.min(gain,Math.max(0,recapture-Math.max(0,-s)-(y?.carried??0)));
 return stack(t,b,base-Math.min(LOSS_LIMIT,Math.max(0,-net)),ordinary+quick,r,gain-r+(y?.qualified??0));
}
/** Federal tax these amounts add on top of `prior` income of the same year. Flat rates when there are no brackets. Mirrors _federal. */
function federalTax(t:Tax,ordinary:number,recapture:number,long:number,prior=0,short=0){
 const b=t.brackets;if(!b)return (ordinary+short)*t.ordinary+recapture*Math.min(t.recapture,t.ordinary)+long*t.federal;
 return yearTax(t,b,b.base+prior,ordinary,short,recapture,long)-yearTax(t,b,b.base+prior,0,0,0,0);
}
/** Federal and state tax on rent or interest; a negative amount is a deduction. NIIT is separate. Mirrors _income_tax. */
const incomeTax=(t:Tax,amount:number,prior=0)=>amount*t.state+federalTax(t,amount,0,0,prior);
/** What a gain adds to the year's income once this year's losses are used against it. Mirrors _counted. */
function counted(t:Tax,gain:number){const y=t.brackets?.year,n=y?y.short+y.long:0;return Math.max(-LOSS_LIMIT,n+gain)-Math.max(-LOSS_LIMIT,n);}
/** Tax on a sale. `short` (issue 561) is the part of the depreciation taken on short-life parts (cost segregation): recaptured as ordinary income, at the rate on rent, before the rest at the recapture rate. */
export function saleTax(value:number,basis:number,depreciation:number,tax:Tax,short=0,prior=0){
 const gain=value-basis;if(gain<=0)return 0;
 const recap=Math.min(Math.max(depreciation,0),gain),quick=Math.min(Math.max(short,0),recap),amount=counted(tax,gain);
 return federalTax(tax,quick,recap-quick,gain-recap,prior)+amount*tax.state+niit(tax,amount,prior);
}
/** A retirement account (issue 681): selling inside it owes no capital gains tax, so every rate is zero for an asset marked `sheltered` (and for what its sale buys, which stays inside the account). Taking money out of the account is not modelled. Mirrors ZERO_TAX in the Python model. */
export const ZERO_TAX:Tax={federal:0,ordinary:0,niit:0,state:0,recapture:0};
export const shelteredTax=(a:Pick<WhatIfAsset,'sheltered'>,tax:Tax)=>a.sheltered?ZERO_TAX:tax;
/** What selling today costs on top of the long-term rate when part of the gain is short-term (issue 681; vested company shares held a year or less, `shortGain`): that part is taxed at the ordinary federal rate. Today only. Mirrors short_term_extra. */
export const shortTermExtra=(a:Inputs['asset'],tax:Tax)=>{const gain=Math.max(a.value*(1-(a.sellCost??0))-a.basis,0),s=Math.min(Math.max(a.shortGain??0,0),gain);return s>0?federalTax(tax,0,0,gain-s,0,s)-federalTax(tax,0,0,gain):0;};
export type Growth=number|number[];
export type Refi={year:number;add:number};
const gAt=(g:Growth,t:number)=>Array.isArray(g)?g[t]:g;
/** One year of cash flow (issue 494; src/ufo/whatif_forward.py cashflow): row 0 is today. `rent` before costs and tax; `costs` the running costs; `payments` all loan payments (principal
 * included); `interest` and `depreciation` shelter the rent; `kept` is rent less payments less rent tax so far, no interest; `earned` (issue 577) what that cash has earned so far, after tax; `value`, `loan`, `sellCost` (selling costs, issue 564) and `saleTax` if sold
 * that year end; `cash` = value - sellCost - loan - saleTax + kept + earned, the figure `project` gives for that year. `carried` (issue 563) is the rental loss carried forward at that year end, released at sale (it lowers `saleTax`). */
export type CashRow={year:number;rent:number;costs:number;payments:number;interest:number;depreciation:number;rentTax:number;kept:number;value:number;loan:number;sellCost:number;saleTax:number;cash:number;divTax:number;carried:number;earned:number};
/** Cost segregation (issue 561) for one property: `bonus` is deducted in year 1, then `year` a year until `left` is used up. All of it counts as short-life depreciation. */
type Seg={bonus:number;year:number;left:number};
function property(value:number,bal:number,rate:number,payment:number,income:number,rentGrowth:number,g:Growth,basis:number,depr:number,horizon:number,tax:Tax,refi?:Refi,unsold?:number[],parts?:Partial<Breakdown>,deprYear=0,deprLeft=0,rows?:CashRow[],runCost=0,sell=0,closing=0,lossUse:LossUse=LOSS_USE,seg:Seg={bonus:0,year:0,left:0},cashReturn=0,ownUse?:Own,saleIncome?:number[],taxToday:Tax=tax){
 // Rent is taxed each year (issue 514) at ordinary + NIIT + state on what is left after that year's loan interest and depreciation; a loss (issue 563) is carried forward to later rent and the sale ('carry') or credited that year at the same rate ('now');
 // each year's depreciation lowers the basis and adds to what the sale recaptures. Running costs (issue 560) are runCost x the value at the start of the year,
 // taken off the rent before tax (deductible). Selling costs (issue 564): `sell` x the value comes off the price when sold, and the gain is measured on what is left.
 // Return on cash (issue 577): the after-tax cash flow added up so far (`pot`: money put in is negative, a tax credit from a loss counts as cash in) earns `cashReturn` a year, taxed each year at the rent rate, so it grows at
 // cashReturn x (1 - rent rate), compounding; the balance at the start of a year earns, so a year's own flow starts earning the year after. `earn` is what it has earned so far; the ending value includes it.
 // `closing` (issue 515) is the closing cost already paid at purchase, part of `basis`; it only shows in the breakdown.
 // Cost segregation (issue 561): `seg` adds bonus depreciation in year 1 and a faster rest on top of the building's straight-line (`deprYear`, `deprLeft` already exclude the short-life share); `shortAcc` is what the sale recaptures as ordinary income.
 const first=bal;const moving=ownUse?.moving??0,side=ownUse?.side;let pot=side?0:-moving,budget=side?moving:0,sv=0,sb=0,earn=0,v=value,accrued=0,shortAcc=0,remAcc=0,rentTax=0,costsSum=moving,carried=0;let soldTax=saleTax(v*(1-sell),basis,depr,taxToday);
 const out=[v-v*sell-bal-soldTax+pot];
 saleIncome?.push(Math.max(0,v*(1-sell)-basis));unsold?.push(v-bal);
 rows?.push({year:0,rent:0,costs:moving,payments:0,interest:0,depreciation:0,rentTax:0,kept:pot,value:v,loan:bal,sellCost:v*sell,saleTax:soldTax,cash:out[0],divTax:0,carried:0,earned:0});
 for(let t=0;t<horizon;t++){
  const cashIncome=side?0:(pot+earn)*cashReturn;
  earn+=cashIncome-incomeTax(tax,cashIncome)-niit(tax,cashIncome);
  let prior=Math.max(0,cashIncome);
  const pot0=pot;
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
  else{
   let taxable:number;
   const now=lossUse!=='now'?0:tax.brackets?Math.min(Math.max(-net,0),Math.max(0,tax.brackets.base+prior)):Math.max(-net,0); // a loss lowers this year's taxable income to zero at most; the rest carries forward
   const used=Math.min(carried,Math.max(net,0));
   carried+=Math.max(-net,0)-now-used;
   taxable=Math.max(net,0)-used-now;
   dueTax=incomeTax(tax,taxable,prior)+niit(tax,taxable,prior);
   prior+=taxable;
  }
  pot+=rent-costs-dueTax;
  if(side){const f=pot-pot0,div=sv*side.dy,dt=saleTax(div,0,0,tax);pot=pot0+Math.max(f,0);budget+=Math.max(-f,0);sv=sv*(1+gAt(side.g,t))-dt+Math.max(f,0);sb+=div-dt+Math.max(f,0);earn=sv-saleTax(sv,sb,0,tax,0,div)-pot;prior=div+Math.max(sv-sb,0);}
  accrued+=step;shortAcc+=shortStep;remAcc+=remStep;rentTax+=dueTax;costsSum+=costs;
  bal=Math.max(bal,0);v*=1+gAt(g,t);// Release remaining rental losses once, against the same year's income and sale.
  soldTax=saleTax(v*(1-sell),basis-accrued,depr+accrued,tax,shortAcc,prior-carried)
   -incomeTax(tax,carried,prior-carried)+niit(tax,-carried,prior);
  saleIncome?.push(prior-carried+Math.max(0,v*(1-sell)-basis+accrued));
  out.push(v-v*sell-bal-soldTax+pot+earn);unsold?.push(v-bal+pot+earn);
  rows?.push({year:t+1,rent,costs,payments:paid,interest,depreciation:step,rentTax:dueTax,kept:pot,value:v,loan:bal,sellCost:v*sell,saleTax:soldTax,cash:out.at(-1)!,divTax:0,carried,earned:earn});
 }
 if(parts)Object.assign(parts,{start:value-first+closing,growth:v-value,paydown:first-bal,rent:pot-budget+rentTax+costsSum,costs:costsSum,rentTax,divTax:0,cashReturn:earn,closing,selling:v*sell,tax:soldTax,end:out.at(-1)!,...(side?{budget}:{})});
 return out;
}
/** A portfolio (issue 774's fair renter; the S&P 500 option): `start` today, then `adds[t]` put in at the end of year t; each year its dividend (`dy` of the value at the start of the year, part of the growth) is taxed before sale and the rest reinvested and added to the basis; `out` is its value after the tax on the gain, each year end. */
function invest(start:number,adds:number[]|undefined,g:Growth,h:number,dy:number,tax:Tax,initialBasis=start,otherIncome?:number[],saleIncome?:number[],taxToday:Tax=tax,interest=false){
 let v=start,basis=initialBasis,divSum=0,put=start;saleIncome?.push(Math.max(0,v-basis));const out=[v-saleTax(v,basis,0,taxToday)],vs=[v],puts=[put],divs=[0];
 for(let t=0;t<h;t++){const div=v*(interest?gAt(g,t):dy),divTax=interest?incomeTax(tax,div)+niit(tax,div):saleTax(div,0,0,tax),c=adds?.[t+1]??0;v=v*(1+gAt(g,t))-divTax;basis+=div-divTax;divSum+=divTax;v+=c;basis+=c;put+=c;// A parallel housing or renter portfolio shares the primary sale's threshold.
  const prior=otherIncome?.[t+1]??0;
  const extra=niit(tax,div,prior)-niit(tax,div)+(interest?federalTax(tax,div,0,0,prior)-federalTax(tax,div,0,0):federalTax(tax,0,0,div,prior)-federalTax(tax,0,0,div));
  out.push(v-saleTax(v,basis,0,tax,0,div+prior)-extra);
  saleIncome?.push(div+Math.max(0,v-basis));vs.push(v);puts.push(put);divs.push(divTax);}
 return {out,vs,puts,divs,divSum};
}
/** What selling today leaves: value less selling costs (issue 564), the loan and the tax on the gain, which is measured on the price less selling costs. In a 1031 exchange (issue 562) there is no tax today. */
export const proceeds=(a:Inputs['asset'],tax:Tax,exchange=false)=>{const net=a.value*(1-(a.sellCost??0)),t=shelteredTax(a,tax);return net-a.loan-(exchange?0:saleTax(net,a.basis,a.depreciation,t)+shortTermExtra(a,t));};
/** The gain a 1031 exchange defers (issue 562): the price less selling costs, over the basis (never below zero: a loss is not carried over). */
export const deferredGain=(a:Inputs['asset'])=>Math.max(a.value*(1-(a.sellCost??0))-a.basis,0);
/** The tax a 1031 exchange does not pay today: what selling the asset today without one would owe. */
export const deferredTax=(a:Inputs['asset'],tax:Tax)=>proceeds(a,tax,true)-proceeds(a,tax);
/** After-tax value at each year end 0..horizon for one option; g is its asset's growth, one rate or one a year.
 * 'keep' the asset, 'res' sell and buy residential real estate, 'market' sell and buy a market portfolio. */
export function withHousing(inp:Inputs,keep:Growth,spy:Growth,purchase?:Growth):Inputs{
 const raw={...inp,cashReturn:0,fair:undefined,housing:undefined};
 const budget=Array(Math.round(inp.horizon)+1).fill(0) as number[];
 for(const [option,g] of [['keep',keep],['res',purchase]] as const){
  if(g===undefined)continue;
  cashflow(raw,option,g).forEach((r,t,rows)=>{budget[t]=Math.max(budget[t],(rows[t-1]?.kept??0)-r.kept);});
 }
 return {...raw,housing:{budget,spy}};
}

function keptHome({asset:a,tax}:Inputs):Own|undefined{
 return a.kind==='home'?{rate:tax.ordinary,std:a.std,propTax:a.propTax??PROPERTY_TAX,pmi:0,pmiBelow:0,moving:0,debt:a.loan>0?Math.min(1,MORTGAGE_DEBT_CAP/a.loan):1}:undefined;
}

export function project(inp:Inputs,option:Option,g:Growth,parts?:Partial<Breakdown>,rows?:CashRow[],saleIncome?:number[]):number[]{
 const a=inp.asset,tax=shelteredTax(a,inp.tax),today=shelteredTax(a,inp.taxToday??inp.tax),h=Math.round(inp.horizon),refi=inp.refi;
 if(inp.housing){
  const {budget,spy}=inp.housing,flows=rows??[];
  const primary:number[]=[];
  const out=project({...inp,housing:undefined},option,g,parts,flows,primary);
  const adds=flows.map((r,t)=>budget[t]+r.kept-(flows[t-1]?.kept??0));
  const p=invest(adds[0],adds,spy,h,inp.dividend??0,tax,undefined,primary);
  flows.forEach((r,t)=>{
   out[t]+=p.out[t]-r.kept;
   Object.assign(r,{kept:p.puts[t],earned:p.out[t]-p.puts[t],cash:out[t]});
  });
  if(parts)Object.assign(parts,{budget:budget.reduce((a,b)=>a+b,0),cashReturn:flows[h].earned,end:out[h]});
  return out;
 }
 const savings=option==='keep'&&a.kind==='cash',keepFund=savings||option==='keep'&&a.kind==='account'&&(!!a.fund||!a.shortGain); // savings interest is ordinary income every year, not a gain at the end
 if(option==='keep'&&!keepFund){
  const primary=saleIncome??(inp.fair?[]:undefined);
  const out=property(a.value,a.loan,a.rate,a.payment,a.income,inp.rentGrowth,g,a.basis,a.depreciation,h,tax,refi,undefined,parts,a.deprYear??0,a.deprLeft??0,rows,a.runCost??0,a.sellCost??0,0,inp.lossUse,undefined,inp.cashReturn,keptHome(inp),primary,today);
  const extra=shortTermExtra(a,today); // today's row only (issue 681): later year ends have no short-term lots left
  if(extra){out[0]-=extra;if(rows?.length){rows[0].saleTax+=extra;rows[0].cash=out[0];}}
  if(inp.fair&&inp.res.primary){ // a fair renter (issue 774): keeping the cash means renting too, so what renting leaves goes in at the kept asset's own growth
   const f=inp.fair,p=invest(f.adds[0]??0,f.adds,g,h,0,tax,undefined,primary);
   out.forEach((_,t)=>{const add=p.out[t]+f.deposit;out[t]+=add;if(rows?.[t]){rows[t].kept+=p.puts[t]+f.deposit;rows[t].earned+=p.out[t]-p.puts[t];rows[t].cash=out[t];}});
   if(parts){parts.budget=p.puts[h]+f.deposit;parts.cashReturn=(parts.cashReturn??0)+p.out[h]-p.puts[h];parts.end=out[h];}}
  return out;}
 if(option==='res'&&a.sheltered)throw new Error('money cannot leave a retirement account to buy residential property here: taking money out of the account is not modelled');
 const own=option==='res'&&!!inp.res.primary,ex=option==='res'&&!!inp.res.exchange&&!own,cash=keepFund?a.value:proceeds(a,today,ex);
 const fair=inp.fair&&inp.res.primary?inp.fair:undefined,dep=fair?.deposit??0;
 if(option==='market'||keepFund){
  // The S&P 500 (issue 558): its dividend (a share of the value, part of the total return) is taxed each year at the gain rate; what is left is reinvested and added to the basis.
  // A fair renter (issue 774): what renting leaves to invest goes in too (`fair.adds`), and the security deposit comes back at the end.
  const p=invest(cash+(fair?.adds[0]??0),fair?.adds,g,h,inp.dividend??0,tax,keepFund?a.basis+(fair?.adds[0]??0):undefined,undefined,saleIncome,keepFund?today:tax,savings),out=p.out.map(x=>x+dep);
  if(keepFund&&!savings)out[0]-=shortTermExtra(a,today); // today's row only: a year on, every lot held now is long-term
  p.vs.forEach((v,t)=>rows?.push({year:t,rent:0,costs:0,payments:0,interest:0,depreciation:0,rentTax:0,kept:0,value:v+dep,loan:0,sellCost:0,saleTax:v+dep-out[t],cash:out[t],divTax:p.divs[t],carried:0,earned:0}));
  const v=p.vs[h],put=p.puts[h]-cash;
  if(parts)Object.assign(parts,{start:cash,growth:v-cash-put+p.divSum,paydown:0,rent:0,costs:0,rentTax:0,divTax:p.divSum,cashReturn:0,closing:0,selling:0,tax:v+dep-out[h],end:out[h],...(fair?{budget:put+dep}:{})});return out;}
 // Closing costs (issue 515) come out of the cash the sale leaves, so for the loan as set the price is (cash + loan) / (1 + closing); they are added to the basis.
 const r=inp.res,loan=Math.max(r.loan,0),close=r.closing??0,price=(cash+loan)/(1+close),paid=price*close;
 // 1031 exchange (issue 562): the deferred gain comes off the new basis and the old depreciation carries over, so the final sale taxes both; the building share of that new basis is depreciated over `life` years (a simplification).
 const defer=ex?deferredGain(a):0,newBasis=Math.max(price+paid-defer,0)+(own?r.exclusion??HOME_EXCLUSION_SINGLE:0),building=own?0:(ex?newBasis:price)*(r.building??BUILDING_SHARE);
 // Cost segregation (issue 561): `costSeg` of the building is short-life parts, `bonus` of those deducted in year 1 and the rest over SHORT_LIFE years; the remaining building depreciates over `life` as before.
 const cs=own?0:Math.min(Math.max(r.costSeg??0,0),1),shortPart=building*cs,bonus=Math.min(Math.max(r.bonus??BONUS_RATE,0),1),longPart=building-shortPart,seg:Seg={bonus:shortPart*bonus,year:shortPart*(1-bonus)/SHORT_LIFE,left:shortPart*(1-bonus)};
 return property(price,loan,r.rate,loanPayment(loan,r.rate,r.term),r.income+(own?r.renterIns??0:0),r.rentGrowth??inp.rentGrowth,g,ex||own?newBasis:price+paid,ex?a.depreciation:0,h,tax,refi,undefined,parts,longPart/(r.life??RENTAL_LIFE),longPart,rows,r.runCost??0,r.sellCost??0,paid,inp.lossUse,seg,inp.cashReturn,own?{rate:tax.ordinary,std:r.std,propTax:r.propTax??PROPERTY_TAX,pmi:(r.pmi??0)*loan,pmiBelow:PMI_STOP_LTV*price,moving:r.moving??0,debt:loan>0?Math.min(1,MORTGAGE_DEBT_CAP/loan):1,...(fair?{side:{g:fair.spy,dy:inp.dividend??0}}:{})}:undefined,saleIncome);
}
/** The year-by-year cash flow behind one option's after-tax value (issue 494); row 0 is today, then one row a year. Mirrors src/ufo/whatif_forward.py cashflow. */
export function cashflow(inp:Inputs,option:Option,g:Growth):CashRow[]{const rows:CashRow[]=[];project(inp,option,g,undefined,rows);return rows;}
export type Breakdown={start:number;growth:number;paydown:number;rent:number;costs:number;rentTax:number;divTax:number;cashReturn:number;closing:number;selling:number;tax:number;end:number;/** A fair renter (issue 774): money from the budget both sides share. Buying: the moving costs and each year's cost of owning above rent (not cash out). Renting and keeping: the same money, invested. */budget?:number};
/** Why an option ends where it does (issues 492, 514, 564, 515, 577): start + growth + paydown + rent - costs - rentTax - divTax - closing - selling - tax + cashReturn = end; start is what the sale leaves (closing costs are paid out of it), closing the closing costs on buying residential, selling the selling costs on the final sale; rent is before costs and tax, divTax the tax paid each year on the S&P 500's dividends (issue 558; growth is before it), cashReturn what the property's yearly cash flow earned, after tax (issue 577), tax the tax on the sale. Mirrors src/ufo/whatif_forward.py breakdown. */
export function breakdown(inp:Inputs,option:Option,g:Growth):Breakdown{const parts={} as Breakdown;project(inp,option,g,parts);return parts;}
/** The keep line as drawn (issue 493): value less the loan, plus rent kept (net of loan payments), while held, before tax; at the
 * horizon the cash left after selling. Display only; the tables use `project`. Mirrors src/ufo/whatif_forward.py held. */
export function held(inp:Inputs,g:Growth):number[]{
 if(inp.housing||inp.asset.kind==='account'||inp.asset.kind==='cash')return cashflow(inp,'keep',g).map((r,t,rows)=>t===rows.length-1?r.cash:r.value-r.loan+r.kept+r.earned);
 const a=inp.asset,h=Math.round(inp.horizon),unsold:number[]=[];
 const sold=property(a.value,a.loan,a.rate,a.payment,a.income,inp.rentGrowth,g,a.basis,a.depreciation,h,shelteredTax(a,inp.tax),inp.refi,unsold,undefined,a.deprYear??0,a.deprLeft??0,undefined,a.runCost??0,a.sellCost??0,0,inp.lossUse,undefined,inp.cashReturn,keptHome(inp));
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

/** A fair renter (issue 774; a home you live in): the inputs with `fair` set. Owning's yearly cash flow is worked out once, on the home's middle case
 * (`gHome`): what owning costs above the rent you stop paying, and the moving costs, renting puts into the S&P 500 (and keeping into its own asset);
 * what owning costs below the rent, the owner puts into the S&P 500 (`gSpy`). The security deposit (`res.deposit` months of today's rent) is paid
 * today and returned at the end. Mirrors src/ufo/whatif_forward.py with_renter. */
export function withRenter(inp:Inputs,gHome:Growth,gSpy:Growth):Inputs{
 const rows=cashflow({...inp,fair:undefined},'res',gHome),deposit=(inp.res.deposit??0)*inp.res.income/12;
 const adds=rows.map((r,i)=>i===0?-r.kept-deposit:Math.max(rows[i-1].kept-r.kept,0));
 return {...inp,fair:{spy:gSpy,adds,deposit}};
}
/** The rent a month at which buying and renting end even after `inp.horizon` years, middle case (issue 774; bisection on `res.income`):
 * renting a similar home for less comes out ahead. 'buy' when buying wins even at $0 rent; 'rent' when renting still wins at `top` a month. Mirrors break_even_rent. */
export function breakEvenRent(inp:Inputs,gHome:Growth,gSpy:Growth,top=20000,steps=40):{rent:number;kind:'cross'|'buy'|'rent'}{
 const gap=(m:number)=>{const i=withRenter({...inp,res:{...inp.res,income:m*12}},gHome,gSpy);return project(i,'res',gHome).at(-1)!-project(i,'market',gSpy).at(-1)!;};
 if(gap(0)>=0)return {rent:0,kind:'buy'};
 if(gap(top)<0)return {rent:top,kind:'rent'};
 let lo=0,hi=top;for(let k=0;k<steps;k++){const m=(lo+hi)/2;if(gap(m)<0)lo=m;else hi=m;}
 return {rent:(lo+hi)/2,kind:'cross'};
}
export type CostSide={initial:number;recurring:number;opportunity:number;proceeds:number;total:number};
/** What buying and renting each cost over the stay (issue 774, the NYT calculator's table), middle case, for `withRenter` inputs: initial (buying: the cash down,
 * closing and moving costs; renting: the deposit), recurring (buying: loan payments, running costs and PMI less the tax saved; renting: rent and renter's insurance),
 * opportunity (what the other side's invested money earned, after tax) and net proceeds at the end (buying: the sale after costs, loan and tax; renting: the deposit back).
 * total = initial + recurring + opportunity - proceeds, and rent.total - buy.total is buying's lead at the end. */
export function costTable(inp:Inputs,gHome:Growth,gSpy:Growth):{buy:CostSide;rent:CostSide}{
 const f=inp.fair!,h=Math.round(inp.horizon),own=cashflow(inp,'res',gHome),renter=cashflow(inp,'market',gSpy),cash=proceeds(inp.asset,inp.taxToday??inp.tax),last=own[h];
 const yrs=own.slice(1),sum=(fn:(r:CashRow)=>number)=>yrs.reduce((t,r)=>t+fn(r),0),put=cash+f.adds.slice(0,h+1).reduce((t,x)=>t+x,0);
 const side=(s:Omit<CostSide,'total'>)=>({...s,total:s.initial+s.recurring+s.opportunity-s.proceeds});
 return {buy:side({initial:cash+own[0].costs,recurring:sum(r=>r.payments+r.costs+r.rentTax),opportunity:renter[h].cash-f.deposit-put,proceeds:last.value-last.sellCost-last.loan-last.saleTax}),
  rent:side({initial:f.deposit,recurring:sum(r=>r.rent),opportunity:last.earned,proceeds:f.deposit})};
}


/** Python intersects the selected series before summarizing. Never fall back
 * to unrelated full-history rates if that intersection was unavailable. */
export function comparisonRanges(data:WhatIfData,key:string,destination:string):Comparison|undefined{
 const account=key.startsWith('own:'),cash=key==='cash';
 const pair=data.comparisons?.[account||cash?'spy':key]?.[destination];
 const native=data.growth[key];
 if(!pair?.spy||!native)return;
 if(cash)return {...pair,keep:native};
 if(!account)return pair;
 const spy=pair.spy;
 if(!data.growth.spy||spy.worst==null)return;
 const gap=native.mid-data.growth.spy.mid;
 const shift=(rate:number)=>Math.round((rate+gap)*10000)/10000;
 if(shift(spy.worst)<=-1)return;
 return {...pair,keep:{...spy,lo:shift(spy.lo),mid:shift(spy.mid),hi:shift(spy.hi),worst:shift(spy.worst),
  crash:null,back:{},label:native.label}};
}
