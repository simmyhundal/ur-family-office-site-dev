// WHAT IF ANALYSIS, cash flow (issue 494): under Fine print, one table a year for each choice (middle case), so every figure in
// the results tables can be traced to rows here. Rows come from whatif-model.ts `cashflow` (mirrors src/ufo/whatif_forward.py);
// nothing is calculated here. Reuses DataTable, Term and the shared money formatter.
import {DataTable,type Role} from './ui/components';
import {Term} from './ui/definitions';
import {money,percent} from './ui/format';
import {PMI_TOLERANCE,type CashRow,type LossUse} from './whatif-model';

export type FlowSpec={key:string;label:string;role:Role;rows:CashRow[];property:boolean;/** Savings: the yearly tax is on interest. */interest?:boolean;growth:number;closing?:number;deferred?:number;/** This property's own yearly rent increase (C01). */rentGrowth?:number;/** The first-home story's fair renter (issue 774). */fair?:boolean;housing?:boolean;/** A home you live in: the rent is rent you stop paying, and is not taxed. */home?:boolean;/** A home with PMI: the yearly premium in dollars and the loan balance at which it stops (`pmi` 0 or missing: none). */pmi?:number;pmiBelow?:number};
type Ctx={year:(i:number)=>number|string;rentGrowth:number;rentRate:number;rentWords?:string;lossUse?:LossUse};

const signed=(v:number)=>Math.round(v)>0?'+'+money(v):Math.round(v)<0?'−'+money(-v):money(0);
/** A figure that explains itself on hover or tap. */
const T=({title,body,children}:{title:string;body:string;children:string})=><Term title={title} body={body}>{children}</Term>;

/** The reasons the figures change from year to year, in plain words (one short line each). */
export function flowNotes(s:Pick<FlowSpec,'rows'|'property'|'interest'|'growth'|'closing'|'deferred'|'home'|'pmi'|'pmiBelow'|'fair'>,c:Ctx):string[]{
 const rows=s.rows,h=rows.length-1,first=rows[1];
 if(!first)return [];
 const renter=s.fair&&!s.home?['Renting invests what buying would have cost more: the moving costs today, and each year owning costs more than the rent, the difference. The security deposit is paid today and returned at the end, with no return.']:[];
 if(s.interest)return [...renter,`Savings earn ${percent(s.growth)} a year. The interest is taxed each year as ordinary income, so a sale owes nothing more.`];
 if(!s.property)return [...renter,rows.some(r=>r.divTax>0)?`Value grows ${percent(s.growth)} a year, dividends included. The dividend is taxed each year and the rest reinvested, which raises what it cost, so the tax on a sale is on the rest of the gain.`
  :`Value grows ${percent(s.growth)} a year; the tax on a sale is on the gain only.`];
 const out:string[]=s.home?[]:[...renter];
 out.push(s.home?`The rent you stop paying starts at ${money(first.rent)} a year and rises ${percent(c.rentGrowth)} each year; it is a saving, not income, so it is not taxed.`:first.rent>0?`Rent starts at ${money(first.rent)} a year and rises ${percent(c.rentGrowth)} each year.`:'No rent is counted.');
 if(rows[0].loan>0){
  const paid=rows.find(r=>r.year>0&&r.loan<=.005);
  out.push(first.payments>0?`Loan payments are ${money(first.payments)} a year${paid&&paid.year<h?`; the loan is paid off in ${c.year(paid.year)}, so they stop`:paid?'; the loan is paid off in the last year':`; the loan is not paid off by ${c.year(h)}`}.`:'The loan needs no payments.');
 }
 const pmiOn=!!s.home&&(s.pmi??0)>0,pmiEnd=pmiOn?rows.find(r=>r.year>0&&r.loan<=(s.pmiBelow??0)+PMI_TOLERANCE):undefined;
 if(first.costs-(pmiOn?s.pmi!:0)>0)out.push(`Running costs start at ${money(first.costs-(pmiOn?s.pmi!:0))} a year and grow with the property’s value.`);
 if(s.home&&rows[0].costs>0)out.push(s.fair?`Moving costs of ${money(rows[0].costs)} are paid today and are not deducted from tax; renting invests the same amount instead.`:`Moving costs of ${money(rows[0].costs)} are paid today, out of your cash, and are not deducted from tax.`);
 if(s.home&&s.fair)out.push('Years owning costs more than the rent, the difference comes from the same budget renting invests, so it is not taken off here. Years it costs less, the difference goes into the S&P 500: Kept so far, and what it earned after tax in Return on cash.');
 if(pmiOn)out.push(pmiEnd?`PMI of ${money(s.pmi!)} a year is in the running costs until the loan falls to ${money(s.pmiBelow!)}, 80% of the purchase price, in ${c.year(pmiEnd.year)}; then it stops.`:`PMI of ${money(s.pmi!)} a year is in the running costs: the loan stays above 80% of the purchase price to the end.`);
 if(s.home){const saved=-rows.reduce((t,r)=>t+Math.min(r.rentTax,0),0),yrs=rows.filter(r=>r.rentTax<0).length;
  out.push(saved>0?`Loan interest and property tax beat the standard deduction in ${yrs} of ${h} years, which saves ${money(saved)} of income tax in all: a plus under Mortgage-interest tax saved.`:'Loan interest and property tax do not beat the standard deduction, so the mortgage-interest deduction saves nothing.');}
 const lossYears=s.home?0:rows.filter((r,i)=>i>0&&r.carried>rows[i-1].carried).length,credit=-rows.reduce((t,r)=>t+Math.min(r.rentTax,0),0);
 if(lossYears>0)out.push(`Rent less running costs, loan interest and depreciation is negative in ${lossYears} of ${h} years. That loss is carried forward: it lowers the tax on later rent, and ${rows.at(-1)!.carried>0?`the ${money(rows.at(-1)!.carried)} left at the end lowers Tax on sale`:'all of it is used by the end'}.`);
 if(credit>0&&!s.home)out.push(`Years when rent less running costs, loan interest and depreciation is negative lower other tax at ${c.rentWords??percent(c.rentRate)}: ${money(credit)} in all, a plus under Tax on rent.`);
 if(s.home)out.push('No depreciation: a home you live in is not depreciated, so the sale taxes only the gain over the exclusion.');
 else if(rows.every(r=>r.rentTax===0))out.push('No tax on rent: running costs, loan interest and depreciation cover it.');
 else{
  const last=rows.filter(r=>r.depreciation>0).at(-1);
  out.push(`Tax on rent is ${c.rentWords??percent(c.rentRate)} of rent less running costs, loan interest and depreciation${rows[0].loan>0?', so it rises as interest falls':''}${last&&last.year<h?`; depreciation runs out after ${c.year(last.year)}`:''}.`);
 }
 if(s.deferred)out.push(`1031 exchange: no tax on today’s sale. The ${money(s.deferred)} of tax it would have cost is deferred, and Tax on sale carries it, with depreciation from both properties taxed back.`);
 if(s.closing)out.push(`Closing costs of ${money(s.closing)} are paid from the sale proceeds today and added to what the property cost.`);
 out.push(`Sale proceeds follow the property’s value, growing ${percent(s.growth)} a year.`);
 const sold=rows.at(-1)!;
 if(sold.sellCost>0)out.push(`If sold, selling costs of ${percent(sold.sellCost/sold.value)} of the price come off first, and the gain is measured after them.`);
 return out;
}

function FlowTable({s,first,c}:{s:FlowSpec;first:string;c:Ctx}){
 const {rows,property}=s,sum=(f:(r:CashRow)=>number)=>rows.reduce((t,r)=>t+f(r),0),last=rows.at(-1)!;
 const carries=property&&rows.some(r=>r.carried>0),earns=(property||s.housing)&&rows.some(r=>r.earned!==0),name=s.label,divs=!property&&rows.some(r=>r.divTax>0),sells=property&&rows.some(r=>r.sellCost>0);
 const head=(text:string,body:string)=><th><T title={`${name}: ${text.toLowerCase()}`} body={body}>{text}</T></th>;
 return <>
  <DataTable label={`Cash flow each year: ${name}`}>
   <thead><tr><th>Year</th>
    {property&&<>{head(s.home?'Rent saved':'Rent',s.home?'The rent you stop paying, for the year. It rises by the yearly rent increase. A saving, not income: not taxed.':'Rent for the year, before running costs, loan payments and tax. It rises by the yearly rent increase.')}
     {head(s.home?'Running costs, PMI and moving':'Running costs',s.home?'Property tax, insurance and upkeep: a share of the home’s value at the start of the year; PMI while the loan is above 80% of the purchase price; and, in the first row, the moving costs paid today.':'Property tax, insurance, repairs, management and HOA: a share of the property’s value at the start of the year, taken off the rent before tax.')}
     {head('Loan payments','Everything paid on the loan in the year, interest and principal.')}
     {head(s.home?'Mortgage-interest tax saved':'Tax on rent',s.home?'Loan interest plus property tax (capped), less the standard deduction, at your federal bracket: income tax you do not pay, shown as a plus. Nothing in years they do not beat the standard deduction.':c.lossUse==='now'?'Rent less that year’s running costs, loan interest and depreciation, taxed at the rate for rent. A loss lowers other tax by the same rate, shown as a plus.':'Rent less that year’s running costs, loan interest and depreciation, taxed at the rate for rent. A loss is not taxed and is carried forward; it is used up against later rent first.')}
    </>}
    {(property||s.housing)&&<>
     {head('Kept so far',s.housing?'Unused housing budget invested so far, including any rent saved or received after costs.':'Rent less running costs, loan payments and tax on rent, added up from the start with no interest; what it earns is in the next column when there is any.')}
     {earns&&head('Return on cash',s.housing?'After-tax earnings on unused budget invested at the middle S&P 500 rate.':'What the cash kept so far has earned, after tax: each year’s balance earns the Return on cash set under Advanced assumptions, taxed at the rate for rent, and it compounds.')}
     {carries&&head('Loss carried','The rental loss carried forward at the end of the year: what is left after offsetting rent. If sold, it lowers Tax on sale.')}</>}
    {divs&&(s.interest?head('Tax on interest','Tax paid this year on the interest, as ordinary income, the 3.8% tax and state tax included.'):head('Dividend tax','Tax paid this year on the dividends (a share of the value at the start of the year, part of its growth), at the long-term rate plus NIIT plus state. The rest is reinvested and raises what the portfolio cost, so it is not taxed again at sale.'))}
    {head('Sale proceeds','If sold at the end of the year: the property’s value less the loan left. For a portfolio, its value.')}
    {sells&&head('Selling costs','If sold at the end of the year: agent commission and transfer tax, a share of the property’s price. They come off before tax, so they lower the gain too.')}
    {head('Tax on sale','Tax if sold at the end of the year: on the gain over what it cost, with depreciation taxed back as recapture, less any rental loss still carried.')}
    {head('Cash if sold','Sale proceeds, less selling costs and tax on sale, plus what was kept from rent and what it earned. The figures in the results tables are these.')}</tr></thead>
   <tbody>{rows.map(r=><tr key={r.year}><th>{r.year===0?first:c.year(r.year)}</th>
    {property&&<>
     <td>{r.year===0?'—':<T title={`Rent, ${c.year(r.year)}`} body={r.year===1?'Rent today.':`${percent(c.rentGrowth)} more than the year before.`}>{signed(r.rent)}</T>}</td>
     <td>{r.year===0?(r.costs>0?signed(-r.costs):'—'):<T title={`Running costs, ${c.year(r.year)}`} body={s.home?'The running-cost rate times the home’s value at the start of the year, plus any PMI.':'The running-cost rate times the property’s value at the start of the year.'}>{signed(-r.costs)}</T>}</td>
     <td>{r.year===0?'—':<T title={`Loan payments, ${c.year(r.year)}`} body={`${money(r.interest)} interest and ${money(r.payments-r.interest)} principal. Loan left: ${money(r.loan)}.`}>{signed(-r.payments)}</T>}</td>
     <td>{r.year===0?'—':s.home?<T title={`Mortgage-interest tax saved, ${c.year(r.year)}`} body={`Interest ${money(r.interest)} plus property tax, less the standard deduction, at your federal bracket.`}>{signed(-r.rentTax)}</T>:<T title={`Tax on rent, ${c.year(r.year)}`} body={`Rent ${money(r.rent)} less running costs ${money(r.costs)}, interest ${money(r.interest)} and depreciation ${money(r.depreciation)}, taxed at ${c.rentWords??percent(c.rentRate)}.${r.rentTax<0?' A loss: it lowers other tax.':''}`}>{signed(-r.rentTax)}</T>}</td>
     <td>{r.year===0?(r.kept!==0?signed(r.kept):'—'):signed(r.kept)}</td>
     {earns&&<td>{r.year===0?'—':signed(r.earned)}</td>}
     {carries&&<td>{r.year===0?'—':money(r.carried)}</td>}</>}
    {divs&&<td>{r.year===0?'—':signed(-r.divTax)}</td>}
    <td><T title={`Sale proceeds, ${c.year(r.year)}`} body={property?`Value ${money(r.value)} less loan ${money(r.loan)}.`:`Value ${money(r.value)}.`}>{money(r.value-r.loan)}</T></td>
    {sells&&<td>{signed(-r.sellCost)}</td>}
    <td>{signed(-r.saleTax)}</td>
    <td><b>{money(r.cash)}</b></td></tr>)}
   {property&&<tr><th>Total</th><td>{signed(sum(r=>r.rent))}</td><td>{signed(-sum(r=>r.costs))}</td><td>{signed(-sum(r=>r.payments))}</td><td>{signed(-sum(r=>r.rentTax))}</td><td>{signed(last.kept)}</td>{earns&&<td>{signed(last.earned)}</td>}{carries&&<td>—</td>}<td>—</td>{sells&&<td>—</td>}<td>—</td><td>—</td></tr>}
   {divs&&<tr><th>Total</th><td>{signed(-sum(r=>r.divTax))}</td><td>—</td><td>—</td><td>—</td></tr>}
   </tbody></DataTable>
  {flowNotes(s,c).map((x,i)=><p key={i} className="ui-caption">{x}</p>)}</>;
}

/** The Fine print's Cash flow section: one table a year for each choice, middle case. `year(i)` names year i, `first` row 0. */
export function CashFlow({specs,first,year,rentGrowth,rentRate,rentWords,lossUse,note}:{specs:FlowSpec[];first:string;year:Ctx['year'];rentGrowth:number;rentRate:number;rentWords?:string;lossUse?:LossUse;note:string}){
 const c:Ctx={year,rentGrowth,rentRate,rentWords,lossUse};
 return <section className="ui-cashflow" aria-labelledby="whatif-cashflow"><h3 id="whatif-cashflow" className="ui-cashflow-title">Cash flow</h3>
  <p className="ui-caption">{note}</p>
  {specs.map(s=><div key={s.key} className="ui-cashflow-option" data-tone={s.role}><h4>{s.label}</h4><FlowTable s={s} first={first} c={{...c,rentGrowth:s.rentGrowth??c.rentGrowth}}/></div>)}
 </section>;
}
