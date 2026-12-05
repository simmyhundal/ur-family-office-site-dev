import {Card,CardHeader,DataTable,Disclosure,FamilyMark,Metric,MetricPair,StatusMessage,Takeaway} from './ui/components';
import {Info} from './ui/definitions';
import {money,percent,formatDate} from './ui/format';
import type {FamilyData,Stock} from './family-model';
import {holdingShare,isConcentrated,ownerWords,taxSaved} from './company-stock-model';
// One vested company-stock holding (issue 552): share of the household, gain since vesting, and the tax if sold now versus after a year.
// A Family-plan card (it reads the family block), so it carries the family mark. Information, not advice.
const pct=(r:number)=>`${Math.round(r*1000)/10}%`;
export function CompanyStock({data,stock:s,family}:{data:FamilyData;stock:Stock;family:string}){
 const share=holdingShare(data,s),who=ownerWords(data,s.p),first=s.long_term_first;
 const sold=s.lots.every(l=>l.is_long_term);
 return <Card className="details-stock" data-tier="family">
 <Takeaway>{share==null?`${s.name} company stock`:`${s.name} is ${percent(share)} of ${who}’s money`}</Takeaway>
 <CardHeader title="Company stock" caption={<><FamilyMark name={family}/> {s.name} ({s.ticker}) · {s.shares.toLocaleString('en-US')} vested shares at ${s.price.toFixed(2)}</>}/>
 <><Metric label={<>Share of the household<Info title="Share of the household">{`The shares' value divided by everything ${who} own: investment accounts, company stock, home equity, cash and crypto. The same total as the money map on Overview.`}</Info></>} value={share==null?'—':percent(share)}/>
 {isConcentrated(share)&&<StatusMessage kind="estimated">More than a tenth of the family’s money is in one company, on top of the paycheck from it.</StatusMessage>}</>
 <Metric label={<>Gain since vesting<Info title="Gain since vesting">{`What the shares are worth now less what they were worth when they vested. The vest value was already taxed as pay, so it is the starting point. Cost: ${money(s.basis)}.`}</Info></>} value={`${s.gain>=0?'+':'−'}${money(Math.abs(s.gain))}`} detail={<small className="ui-metric-basis">{money(s.value)} now, from {money(s.basis)} at vest</small>}/>
 <MetricPair left={{label:<>Tax if sold now<Info title="Tax if sold now">{`Gain times the short-term rate (${percent(s.rates.short)}: ordinary federal rate, net investment income tax and state tax) for shares held a year or less, or the long-term rate once a lot is past a year. The What if's default rates, at today's price. A loss owes none here.`}</Info></>,value:money(s.tax_now)}}
 right={{label:<>Tax after a year<Info title="Tax if sold after a year">{`Gain times the long-term rate (${percent(s.rates.long)}: long-term federal rate, net investment income tax and state tax), once each lot has been held more than a year from its vest date. Same price as today, so it shows the tax difference only.`}</Info></>,value:money(s.tax_long)}}/>
 <p className="ui-caption">{sold?'Every lot is already long-term.':`${money(taxSaved(s))} less${first?`; long-term from ${formatDate(first,'day')}`:''}.`}</p>
 <p className="ui-caption">Facts about your shares, not a suggestion to keep or sell.</p>
 <Disclosure title="Each vest"><DataTable label="Company stock by vest date"><thead><tr><th>Vested</th><th>Shares</th><th>Vest price</th><th>Gain</th><th>Long-term from</th></tr></thead><tbody>{s.lots.map(l=><tr key={l.vested}><th scope="row">{formatDate(l.vested,'day')}</th><td>{l.shares.toLocaleString('en-US')}</td><td>{money(l.vest_price)}</td><td>{money(l.gain)}</td><td>{l.is_long_term?'now':formatDate(l.long_term_on,'day')}</td></tr>)}</tbody></DataTable>
 <p>Short-term: {pct(s.rates.short)} (ordinary federal rate, net investment income tax, state). Long-term: {pct(s.rates.long)} (long-term federal rate, same two). The rates are the What if’s defaults. Prices here are invented; it assumes the price stays where it is.</p></Disclosure>
 </Card>;
}
