import test from 'node:test';
import assert from 'node:assert/strict';
import {selectedStats,selectedRisk,scopedRisk,latestValue,mixLine,BENCHMARK_MIX,type Entity,type DetailsData} from '../src/details-model';
const stats={value:200,irr:.1,excess:.02,bench_irr:.08,bench_end:190,twr:.09,sharpe:.7,dd:-.1};
const entity:Entity={label:'Example account',kind:'account',months:['2025-01-01','2026-01-01'],values:[100,200],bench:[100,190],windows:{inception:stats,'1y':stats},bm:{ALT:{inception:{bench_irr:.12,excess:-.02,bench_end:220,bench:[100,220]},'1y':{bench_irr:.12,excess:-.02,bench_end:220,bench:[100,220]}}}};
test('existing account figures stay fixed while selected benchmark changes',()=>{
 const base=selectedStats(entity,'inception','IDX','IDX')!,alt=selectedStats(entity,'inception','ALT','IDX')!;
 assert.equal(base.irr,alt.irr);assert.equal(alt.value,base.value);assert.equal(alt.bench_irr,.12);assert.equal(alt.excess,-.02);
 assert.deepEqual(alt.chart?.values,[100,200]);assert.deepEqual(alt.chart?.bench,[100,220]);
});
test('missing alternate and missing windows never masquerade as a default comparison',()=>{
 const missing=selectedStats(entity,'inception','UNKNOWN','IDX')!;
 assert.equal(missing.bench_irr,null);assert.equal(missing.excess,null);assert.deepEqual(missing.chart?.bench,[]);
 assert.equal(selectedStats(entity,'5y','IDX','IDX'),null);assert.equal(latestValue(entity),200);
 assert.equal(latestValue({...entity,statement_value:250,history_incomplete:'Missing statement'}),250);
});
test('risk reference follows selected benchmark instead of default reference',()=>{
 const point={label:'IDX',kind:'benchmark',vol:.1,ret:.08,sharpe:.5};
 const data={benchmark:'IDX',risk:{'1y':{points:[point,{...point,label:'Example account',kind:'account'}],left_off:[],bm:{ALT:{...point,label:'ALT',vol:.2,ret:.12}}}}} as unknown as DetailsData;
 assert.equal(selectedRisk(data,'1y','ALT').benchmark!.label,'ALT');
 assert.equal(selectedRisk(data,'1y','IDX').benchmark!.label,'IDX');
 assert.equal(selectedRisk(data,'1y','UNKNOWN').benchmark,null);
});

test('unreconciled balance curves are withheld while inception IRR is retained',()=>{
 const result=selectedStats({...entity,unreconciled:'Needs reconciliation'},'inception','IDX','IDX')!;
 assert.equal(result.irr,.1);assert.equal(result.chart,undefined);
});

test('whole-portfolio risk estimate takes priority and keeps the matched benchmark',()=>{
 const point={label:'Your portfolio',kind:'all',vol:.2,ret:.1,sharpe:.4,estimated:true,accounts:9};
 const data={benchmark:'IDX',risk:{'1y':{points:[],left_off:[],bm:{}}},estimatedPortfolioRisk:{'1y':{point,benchmarks:{IDX:{...point,label:'IDX',kind:'benchmark',sharpe:.6}}}}} as unknown as DetailsData;
 const selected=selectedRisk(data,'1y','IDX');assert.equal(selected.portfolio!.accounts,9);assert.equal(selected.portfolio!.sharpe,.4);assert.equal(selected.benchmark!.sharpe,.6);
});
// PR 2 (issues 256, 263, 264): every tab opens with the same masthead, says why figures are missing, and empty states name the fix.
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Details} from '../src/Details';
import {Overview} from '../src/Overview';
const base={schema_version:1,benchmark:'IDX',benchmarks:[['IDX','Index']],windows:[],overview:null} as const;
const noop=()=>{};
test('tabs share the masthead and empty states say what to do',()=>{
 const o=renderToStaticMarkup(React.createElement(Overview,{data:base as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
 assert.match(o,/<h1 class="ui-sr">/);assert.match(o,/No accounts yet/);assert.match(o,/Add accounts/);
 const d=renderToStaticMarkup(React.createElement(Details,{data:{...base,entities:[]} as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
 assert.match(d,/<h1 class="ui-sr">/);assert.match(d,/No accounts yet/);
});
test('an account whose statements do not reconcile says so instead of showing bare dashes',()=>{
 const odd={...entity,label:'Example odd account',unreconciled:'Does not reconcile'};
 const d=renderToStaticMarkup(React.createElement(Details,{data:{...base,entities:[entity,odd]} as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
 assert.match(d,/Statements don’t match the history/);
 assert.equal((d.match(/Statements don’t match/g)??[]).length,1);
});

// ROI per account with Family-plan data: family assets are grouped in the picker and graded like accounts. Invented figures.
const fam={people:[{id:'you',name:'You'},{id:'par',name:'Mom & Dad'}],homes:[],base:{},now:2026.9,assets:[
 {id:'sold-one',kind:'home',name:'Old flat',p:'you',owner:'You',value:0,asof:'2020-01-01',sale:{proceeds:60000,destination:'Example savings',deposit_date:'2020-01-05'}},
 {id:'sold-two',kind:'home',name:'Old house',p:'you',owner:'You',value:0,asof:'2020-01-01',sale:{proceeds:10000}},
 {id:'home-test-flat',kind:'home',name:'Test flat',p:'you',owner:'You',value:140000,irr:.071,since:'2020-07-01',bench:{IDX:{irr:.09,excess:-.019,end:150000}}},
 {id:'business-test-shop',kind:'business',name:'Test shop',p:'par',owner:'Mom & Dad',value:400000,irr:.2,since:'2019-01-01',bench:{IDX:{irr:null,excess:null,end:null,note:'No IDX prices back to 2019.'}}},
 {id:'bank-test-savings',kind:'bank',name:'Test savings',p:'you',owner:'You',value:5000}]};
test('ROI per account has a real title and Plus-only data has no family group',()=>{
 const d=renderToStaticMarkup(React.createElement(Details,{data:{...base,entities:[entity]} as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
 assert.match(d,/<h2>ROI per account vs\. IDX<\/h2>/);assert.doesNotMatch(d,/Family assets|optgroup/);assert.doesNotMatch(d,/<h2>Exhibit \d+<\/h2>/);
});
test('family assets are grouped in the picker and show value, IRR, benchmark IRR and excess',()=>{
 const g=globalThis as {location?:{hash:string}};const old=g.location;
 const render=(hash:string)=>{g.location={hash};try{return renderToStaticMarkup(React.createElement(Details,{data:{...base,entities:[entity],family:fam} as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop}));}finally{g.location=old;}};
 const sale=render('#details/asset:sold-one');
 assert.match(sale,/Sold on Jan 1, 2020 for \$60,000 net. Proceeds went to Example savings/);
 assert.match(sale,/Equity today/);
 assert.match(sale,/A deposit for this amount appears on Jan 5, 2020/);
 assert.doesNotMatch(render('#details/asset:sold-two'),/A deposit for this amount/);
 assert.match(render('#details/asset:sold-two'),/Destination unknown/);
 const home=render('#details/asset:home-test-flat');
 assert.doesNotMatch(home,/Proceeds went to|Destination unknown/);
 assert.match(home,/<optgroup label="Investment accounts">/);assert.match(home,/<optgroup label="Family assets">/);assert.match(home,/Test shop · Mom &amp; Dad/);
 assert.match(home,/Equity · your estimate/);assert.match(home,/\$140,000/);assert.match(home,/7\.1%/);assert.match(home,/9\.0%/);assert.match(home,/Excess -1\.9%/);
 assert.match(home,/n\/a: no market prices/);assert.doesNotMatch(home,/ui-chart/);
 assert.match(render('#details/asset:business-test-shop'),/No IDX prices back to 2019\./);
 const bank=render('#details/asset:bank-test-savings');assert.match(bank,/Balance/);assert.match(bank,/Value only/);assert.doesNotMatch(bank,/<p class="ui-comparison/);
});
test('no numbered "Exhibit N" labels anywhere in the Plus styles',async()=>{
 const {readFileSync}=await import('node:fs');
 for(const f of ['page.css','tax.css','family.css'])assert.doesNotMatch(readFileSync(new URL(`../src/${f}`,import.meta.url),'utf8'),/counter\(exhibit\)|"Exhibit "/,f);
});

// First-visit confusions (issue 547) on Details. Invented figures.
test('Details: explain IRR once beside the account exhibit and retain the benchmark definition',()=>{
 const html=renderToStaticMarkup(React.createElement(Details,{data:{...base,benchmarkHolds:{IDX:'About 3,600 invented companies.'},overview:{value:200,irr:.1,accounts:1,as_of:'2026-11-14',months:['2020-01-01','2026-11-14'],values:[100,200],estimated:[false,false],missing:[],statements:[],benchmarks:{}},entities:[{...entity,windows:{...entity.windows,'1y':{...stats,open:'2025-11-14',thru:'2026-11-14'}}}]} as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
 assert.match(html,/data-def-title="Index"[^>]*data-def-body="About 3,600 invented companies\."/);
 assert.equal((html.match(/data-def-body="Your yearly return, counting when money went in and out\./g)??[]).length,1);
 assert.match(html,/Excess IRR .*same cash flows/);
 assert.doesNotMatch(html,/Covers /,'no "Covers" dates: the chart axis shows the range (issue 678)');
 assert.doesNotMatch(renderToStaticMarkup(React.createElement(Details,{data:{...base,overview:null,entities:[entity]} as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop})),/invented companies/);
});

// Chart text polish (issue 678): fewer words on the page, the detail in Fine print.
test('Details risk chart: short axis title, source and estimated said once in Fine print, no "Covers" on the table',()=>{
 const pt={label:'IDX',kind:'benchmark',vol:.1,ret:.08,sharpe:.5};
 const data={...base,entities:[entity],risk:{'1y':{points:[{...pt,label:'Example account',kind:'account'}],left_off:[],bm:{IDX:pt}}},estimatedPortfolioRisk:{'1y':{point:{label:'Your portfolio',kind:'all',vol:.2,ret:.1,sharpe:.4,estimated:true,accounts:1},benchmarks:{IDX:{...pt,sharpe:.6}}}}};
 const render=(period:string)=>renderToStaticMarkup(React.createElement(Details,{data:data as never,benchmark:'IDX',period,onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
 const h=render('1y');
 assert.match(h,/<text class="ui-axis-title"[^>]*text-anchor="middle"[^>]*>Return \/ year<\/text>/);assert.doesNotMatch(h,/Time-weighted return \/ year/);
 assert.match(h,/<h3>Portfolio Sharpe<\/h3>/);assert.doesNotMatch(h,/Portfolio Sharpe · estimated|Interpolated balances can understate/);
 assert.match(h,/Your Sharpe ratio was 0.2 lower than IDX’s/);
 assert.match(h,/role="button" aria-label="Example account: return .*volatility .*Sharpe 0.50"/);
 const fine=h.slice(h.indexOf('Fine print'));
 assert.match(fine,/Source: <\/span>monthly values rebuilt from your account histories; IDX month-end prices\./);
 assert.match(fine,/Estimated: .*interpolated balances can understate risk/);
 assert.equal((h.match(/monthly values rebuilt/g)??[]).length,1);
 const table=h.slice(h.indexOf('details-table'),h.indexOf('details-risk'));
 assert.doesNotMatch(table,/Covers /);assert.doesNotMatch(table,/Each account from its own first record/);
 assert.match(render('inception').slice(h.indexOf('details-table')),/Each account from its own first record/);
});

// The separate Excess IRR bar chart is gone (owner, 2026-12-13): the Excess column draws its own bars, signed, on one shared scale.
test('the Excess column carries each account\'s bar on one scale, and the separate Excess IRR chart is gone',()=>{
 const win=(excess:number)=>({...stats,excess,irr:.08+excess});
 const mk=(label:string,excess:number|null):Entity=>({...entity,label,windows:{inception:{...stats,...win(excess??0),excess:excess as number},'1y':{...stats,...win(excess??0),excess:excess as number}}});
 const h=renderToStaticMarkup(React.createElement(Details,{data:{...base,entities:[mk('Best IRA',.04),mk('Worst IRA',-.02),mk('No-gap IRA',null)]} as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
 assert.doesNotMatch(h,/details-excess/);assert.doesNotMatch(h,/<h2[^>]*>Excess IRR/);
 const cells=[...h.matchAll(/<span class="ui-excess-cell">(.*?)<\/span>(?:<span class="ui-bar-track[^>]*>(.*?)<\/span>)?<\/span>/g)];
 assert.equal(cells.length,3);
 const bar=(i:number)=>cells[i][0];
 assert.match(bar(0),/\+4\.0%/);assert.match(bar(0),/class="up" style="width:49%;left:50%"/);   // the largest value fills half the track, to the right
 assert.match(bar(1),/-2\.0%/);assert.match(bar(1),/class="down" style="width:24\.5%;left:25\.5%"/); // half the size, to the left, same scale
 assert.doesNotMatch(bar(2),/ui-bar-track/);                                                       // no figure, no bar
 assert.match(bar(0),/aria-hidden="true"/);                                                        // the number stays the text
});

test('ROI per account shows the account\'s asset mix and the benchmark\'s, one short line each; none when the account has no holdings',()=>{
 assert.equal(mixLine({us_stock:.8314,bonds:.1686}),'83% US stocks · 17% bonds');
 assert.equal(mixLine({us_stock:.5,intl_stock:.3,cash:.2,other:.001}),'50% US stocks · 30% international stocks · 20% cash');
 assert.equal(mixLine({balanced:1}),'100% balanced fund');assert.equal(mixLine(undefined),'');assert.equal(mixLine({}),'');
 assert.equal(BENCHMARK_MIX.SPY,'100% US stocks');
 const mk=(by?:Record<string,number>):Entity=>({...entity,label:'Test IRA',holdings:by?{by_class:by}:undefined});
 const h=(e:Entity,b='SPY')=>renderToStaticMarkup(React.createElement(Details,{data:{...base,benchmark:b,benchmarks:[[b,b]],entities:[e]} as never,benchmark:b,period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
 const html=h(mk({us_stock:.8,bonds:.15,cash:.05}));
 assert.match(html,/<p class="ui-caption ui-mix"><span><b>Test IRA<\/b> 80% US stocks · 15% bonds · 5% cash<\/span><span><b>SPY<\/b> 100% US stocks<\/span><\/p>/);
 assert.ok(!h(mk()).includes('ui-mix'));
 assert.ok(!h(mk({us_stock:1}),'IDX').includes('<b>IDX</b>'),'a benchmark with no known mix shows no line');
});

import {earnings,trailsAcrossWindows} from '../src/details-model';
test('earnings exclude property, separate winners and losses and require the selected scope',()=>{
 const w={sources:{parts:[{gain:600},{gain:-8},{gain:20}]},by_class:{pub:{parts:[1,2],value:212,irr:null}}} as unknown as import('../src/types').OverviewWindow;
 const a=earnings(w,true)!;
 assert.equal(a.gain,12);assert.equal(a.best?.gain,20);assert.equal(a.worst?.gain,-8);assert.equal(a.irr,null);
 assert.equal(earnings({...w,by_class:undefined},true),null);
 assert.equal(earnings(undefined,true),null);
});
test('repeated underperformance requires all three selected benchmark windows',()=>{
 const loss={...stats,irr:.05,excess:-.03};
 const e={...entity,windows:{'1y':loss,'3y':loss,'5y':loss}};
 assert.ok(trailsAcrossWindows(e,'IDX','IDX'));
 assert.ok(!trailsAcrossWindows(e,'ALT','IDX'));
 assert.ok(!trailsAcrossWindows({...e,unreconciled:true},'IDX','IDX'));
});

test('Investments withholds incomplete risk, respects owner selection and exposes every overlapping point',()=>{
 const point={label:entity.label,kind:'account',vol:.1,ret:.08,sharpe:.5};
 const family={...fam,assets:[],people:[fam.people[0],{...fam.people[1],accts:3}],
  investment_accounts:[{...entity,type:'fund',owner:'par',label:'Family funds'}]};
 const render=(you:boolean,par:boolean,sharpe:number|null=.5,count=1)=>{
  const data={...base,family,entities:[entity],risk:{'1y':{points:[point,{...point,label:'Combined',kind:'all',sharpe,accounts:count}],left_off:[],bm:{IDX:{...point,label:'IDX',kind:'benchmark'}}}}};
  return renderToStaticMarkup(React.createElement(Details,{data:data as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop,sel:{on:{you,par}},setSel:noop}));
 };
 const both=render(true,true);
 assert.match(both,/Missing comparable monthly history for Family funds/);
 assert.doesNotMatch(both,/Portfolio Sharpe|Your Sharpe ratio|value="Family funds"/);
 const parents=render(false,true);
 assert.match(parents,/Group total/);
 assert.match(parents,/Whose money to show/);
 assert.doesNotMatch(parents,/Example account|data-point=|Portfolio Sharpe|account-name/);
 const primary=render(true,false);
 assert.doesNotMatch(primary,/Family funds/);
 assert.match(primary,/Your Sharpe ratio matched IDX’s/);
 assert.equal(primary.match(/ui-point-readout/g)?.length,3);
 assert.match(render(true,false,.65),/0.15 higher than IDX’s/);
 assert.match(render(true,false,null),/Sharpe comparison unavailable/);
 assert.match(render(true,false,.7,2),/Combined risk is unavailable/);
});
test('money moved between accounts counts for each account and not for the total (issue 1155)',()=>{
 const w={sources:{gain:25,parts:[{label:'Old IRA',gain:-5,transfers:-895},{label:'New Roth',gain:30,transfers:895}]}} as unknown as import('../src/types').OverviewWindow;
 const a=earnings(w,false)!;
 assert.equal(a.gain,25);assert.deepEqual([a.best?.label,a.best?.gain,a.worst?.label,a.worst?.gain],['New Roth',30,'Old IRA',-5]);
});
test('a move with only one side in the period leaves the investments total as it was',()=>{
 const w={sources:{gain:925,parts:[{label:'Old IRA',gain:-5},{label:'New Roth',gain:30,transfers:895}]}} as unknown as import('../src/types').OverviewWindow;
 assert.equal(earnings(w,false)!.gain,925);
});

// Issue 1194: accounts known only from statement balances are left out of the combined risk, and the page says so.
test('a combined risk point worked out without an account is shown for the rest, labelled, with the reason',()=>{
 const why='UFO has only statement balances for Old plan, so it cannot measure ups and downs.';
 const point={label:'Your portfolio (without Old plan)',kind:'all',vol:.2,ret:.1,sharpe:.4,estimated:true,accounts:1,without:['Old plan'],note:why};
 const held={...entity,label:'Funds'},old={...entity,label:'Old plan',market:false};
 const data={...base,entities:[held,old],risk:{'1y':{points:[{label:'Funds',kind:'account',vol:.2,ret:.1,sharpe:.4}],left_off:[['Old plan',why,'account','']],bm:{}}},estimatedPortfolioRisk:{'1y':{point,benchmarks:{IDX:{...point,label:'IDX',kind:'benchmark'}},without:['Old plan'],note:why}}};
 const risk=scopedRisk(data as never,'1y','IDX',[held,old],true,[]);
 assert.equal(risk.portfolio?.label,'Your portfolio (without Old plan)');assert.equal(risk.note,why);
 const render=(d:unknown)=>renderToStaticMarkup(React.createElement(Details,{data:d as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
 const h=render(data);assert.match(h,/Your portfolio \(without Old plan\) \(1 account\)/);assert.match(h,new RegExp(why));
 const none=render({...data,entities:[old],risk:{'1y':{points:[],left_off:[['Old plan',why,'account','']],bm:{}}},estimatedPortfolioRisk:{'1y':{point:null,benchmarks:{},without:['Old plan'],note:why}}});
 assert.match(none,new RegExp('Combined risk is unavailable for this selection\\. '+why));assert.doesNotMatch(none,/Missing comparable monthly history|Portfolio Sharpe/);
});
