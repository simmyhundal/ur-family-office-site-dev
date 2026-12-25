import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveView,moneyAxis} from '../src/model';
import type {DashboardData,OverviewWindow} from '../src/types';
const months=['2020-01-01','2025-11-13','2025-12-31','2026-06-30','2026-11-14'];
const data:DashboardData={schema_version:1,benchmark:'IDX',benchmarks:[['IDX','Index'],['FLAT','Cash']],windows:[],overview:{value:1300,irr:.08,accounts:2,as_of:'2026-11-14',months,values:[100,1100,1150,1250,1300],estimated:[false,true,true,true,false],missing:['Demo'],statements:[],benchmarks:{IDX:{value:1500,irr:.1,note:'',values:[100,1150,1200,1400,1500]},FLAT:{value:1100,irr:0,note:'',values:[100,1000,1000,1100,1100]}}}};
const one:OverviewWindow={start:'2025-11-14',end:'2026-11-14',annualized:true,irr:.12,value:1300,months:['2025-11-14','2025-12-31','2026-06-30','2026-11-14'],values:[1101,1150,1250,1300],estimated:[true,true,true,false],benchmarks:{IDX:{value:1400,irr:.14,note:'',values:[1101,1200,1300,1400]},FLAT:{value:1101,irr:0,note:'',values:[1101,1101,1101,1101]}}};
data.overview!.windows={'1y':one,ytd:{...one,start:'2025-12-31',annualized:false,irr:.06,months:one.months.slice(1),values:one.values.slice(1),estimated:one.estimated.slice(1),benchmarks:{IDX:{value:1350,irr:.1,note:'',values:[1150,1250,1350]}}}};

test('periods use precomputed window IRRs and same-period counterfactual endpoints',()=>{
 const all=deriveView(data,'IDX','inception'),year=deriveView(data,'IDX','1y'),ytd=deriveView(data,'IDX','ytd');
 assert.equal(all.months.length,5);assert.equal(year.months[0],'2025-11-14');assert.equal(ytd.months[0],'2025-12-31');
 assert.equal(year.values.at(-1),1300);assert.equal(year.irr,.12);assert.equal(all.irr,.08);assert.equal(ytd.irr,.06);assert.equal(ytd.annualized,false);
 assert.equal(year.comparison!.value,1400);assert.equal(year.series.length,2);assert.equal(year.series[1].key,'IDX');
 assert.equal(year.values[0],year.series[1].values[0]);
});
test('positive returns can trail; selection updates comparative colour',()=>{
 assert.equal(deriveView(data,'IDX','1y').tone,'down');assert.equal(deriveView(data,'FLAT','1y').tone,'up');
 const close=structuredClone(data);close.overview!.windows!['1y'].irr=.141;assert.equal(deriveView(close,'IDX','1y').tone,'neutral');
});
test('missing benchmark is not zero; missing periods and corrupt data fail',()=>{
 const d=structuredClone(data);delete d.overview!.windows!['1y'].benchmarks.IDX;
 assert.equal(deriveView(d,'IDX','1y').comparison,null);assert.equal(deriveView(d,'IDX','1y').series.length,1);
 assert.throws(()=>deriveView(d,'IDX','5y'));
 d.overview!.values[1]=NaN;assert.throws(()=>deriveView(d,'FLAT','inception'));
});
test('axis labels follow rounded money steps, with a tighter short-period range',()=>{
 const broad=moneyAxis([0,265000,335000],true);assert.equal(broad.step,100000);assert.deepEqual(broad.ticks,[0,100000,200000,300000,400000]);
 const short=moneyAxis([250000,265000,335000],false);assert.ok(short.lo>=200000);assert.ok(short.step<=50000);assert.ok(short.ticks.every(v=>v%short.step===0));
});

// First-visit confusions (issue 547): what the benchmark holds, what IRR means, and what period the figures cover.
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Overview} from '../src/Overview';
import {MoneyMapCard} from '../src/Family';
import {IRR_DEF} from '../src/ui/definitions';
const noop=()=>{};
const page=(period:string,extra:object={})=>renderToStaticMarkup(React.createElement(Overview,{data:{...data,benchmarkHolds:{IDX:'About 3,600 invented companies.'},...extra} as never,benchmark:'IDX',period,onBenchmark:noop,onPeriod:noop,onNavigate:noop}));
test('Overview: an (i) by the benchmark says what it holds, read from the page data',()=>{
 const h=page('1y');
 assert.match(h,/data-def-title="Index"[^>]*data-def-body="About 3,600 invented companies\."/);
 assert.doesNotMatch(page('1y',{benchmarkHolds:undefined}),/invented companies/);
});
test('Overview: no "IRR a year" text beside the figures; the (i) explains IRR once in the shared wording (issue 673)',()=>{
 const h=page('1y');
 assert.doesNotMatch(h.slice(0,h.indexOf('Fine print')).replace(/aria-label="[^"]*"/g,''),/IRR (a year|for the period)/);
 assert.ok(h.includes(`data-def-body="${IRR_DEF[1]}"`));
 assert.equal(IRR_DEF[1],'Your yearly return, counting when money went in and out. Like an interest rate on everything you put in.');
});
test('Overview: no "Covers" line under the hero figures (the chart axis and period selector say it)',()=>{
 for(const k of ['1y','ytd','inception'])assert.doesNotMatch(page(k),/Covers /);
});

// Tap a total to see what is behind it (issue 550). Invented accounts; every figure on the page adds up from its lines.
import {JSDOM} from 'jsdom';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {TotalBreakdown} from '../src/ui/components';
import {breakdownLines} from '../src/ui/format';
import type {Sources,SourcePart} from '../src/types';
const part=(label:string,opening:number,deposits:number,withdrawals:number,value:number):SourcePart=>({label,opening,deposits,withdrawals,value,gain:+(value-opening-deposits+withdrawals).toFixed(2)});
const parts=[part('Joint brokerage',600.4,100.2,0,760.65),part('Roth IRA',300.3,50.1,20.2,370.3),part('Rollover IRA',399.45,0,0,169.05)];
const sum=(k:keyof SourcePart)=>+parts.reduce((s,p)=>s+(p[k] as number),0).toFixed(2);
const sources:Sources={opening:sum('opening'),deposits:sum('deposits'),withdrawals:sum('withdrawals'),gain:sum('gain'),value:sum('value'),parts};
const withParts=(p=parts,s=sources)=>({overview:{...data.overview,value:s.value,windows:{'1y':{...one,value:s.value,sources:{...s,parts:p}},ytd:{...one,value:s.value,sources:{...s,parts:p}},inception:{...one,value:s.value,sources:{...s,parts:p}}}}});
const dollars=(t:string)=>Number(t.replace(/[−-]/,'-').replace(/[$,]/g,''));
/** Every breakdown on the page: the figure on its button, and the lines in its panel with the Total line last. */
function breakdowns(html:string){
 const doc=new JSDOM(html).window.document;
 return [...doc.querySelectorAll('button[aria-expanded][aria-controls]')].map(b=>{
  const panel=doc.getElementById(b.getAttribute('aria-controls')!)!,lis=[...panel.querySelectorAll('ul[aria-label] > li')];
  const total=lis.at(-1)!,lines=lis.slice(0,-1).map(li=>dollars(li.lastElementChild!.textContent!));
  return {text:b.textContent!,expanded:b.getAttribute('aria-expanded'),hidden:panel.hasAttribute('hidden'),lines,total:dollars(total.lastElementChild!.textContent!),totalLabel:total.firstElementChild!.textContent,label:panel.querySelector('ul')!.getAttribute('aria-label')!};
 });
}
test('Overview: the balance and every "where your money came from" row opens the accounts behind it, adding up to the figure',()=>{
 const b=breakdowns(page('1y',withParts()));
 assert.equal(b.length,6);  // balance, starting balance, deposits, withdrawals, investment gain, current value
 for(const x of b){
  assert.equal(x.expanded,'false');assert.ok(x.hidden);assert.equal(x.totalLabel,'Total');assert.ok(x.lines.length>=1);
  assert.equal(x.lines.reduce((s,v)=>s+v,0),x.total,x.label);
  assert.ok(x.text.includes('$'+Math.abs(x.total).toLocaleString('en-US')),x.label+': the button shows the figure it opens');
 }
 assert.deepEqual(b.map(x=>x.total),[1300,1300,150,-20,Math.round(sum('gain')),1300]);
 assert.deepEqual(b.map(x=>x.lines.length),[3,3,2,1,3,3]);  // a line worth $0 (no withdrawals from two accounts) is left out
 assert.match(b[0].label,/your portfolio/);assert.match(b[3].label,/withdrawals/);
});
test('Overview: lines that do not make up the total, or no lines at all, leave the figure plain (no button)',()=>{
 assert.equal(breakdowns(page('1y')).length,0);
 // Dropping an account: only figures it did not contribute to (deposits, withdrawals) still add up; the rest stay plain.
 assert.deepEqual(breakdowns(page('1y',withParts(parts.slice(0,2)))).map(x=>x.label),['What deposits is made of','What withdrawals is made of']);
 assert.doesNotMatch(page('1y'),/<button(?![^>]*ui-share-button)[^>]*aria-expanded/,'only the Share button opens something');
});
test('breakdownLines: whole dollars that add up to the total shown, largest first; zero lines dropped; null when it does not add up',()=>{
 const l=breakdownLines([{label:'a',value:1.4},{label:'b',value:1.4},{label:'c',value:1.4},{label:'z',value:0}],4.2)!;
 assert.equal(l.reduce((s,i)=>s+i.value,0),4);assert.deepEqual(l.map(i=>i.label).sort(),['a','b','c']);
 const n=breakdownLines([{label:'out',value:-20.2},{label:'out2',value:-5.3}],-25.5)!;assert.equal(n.reduce((s,i)=>s+i.value,0),-25);
 assert.equal(breakdownLines([{label:'a',value:10}],12),null);assert.equal(breakdownLines([],0),null);assert.equal(breakdownLines([{label:'a',value:1}],NaN),null);
});
test('a total toggles its list with aria-expanded, by click (and so by keyboard on the native button)',()=>{
 const dom=new JSDOM('<div id="r"></div>');Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const root=createRoot(dom.window.document.getElementById('r')!);
 flushSync(()=>root.render(React.createElement(TotalBreakdown,{label:'deposits',total:150,items:[{label:'One',value:100},{label:'Two',value:50}],children:'Deposits $150'})));
 const btn=dom.window.document.querySelector('button')!,panel=dom.window.document.getElementById(btn.getAttribute('aria-controls')!)!;
 assert.equal(btn.getAttribute('aria-expanded'),'false');assert.ok(panel.hidden);
 flushSync(()=>btn.click());
 assert.equal(btn.getAttribute('aria-expanded'),'true');assert.ok(!panel.hidden);assert.equal(panel.querySelectorAll('li').length,3);
 flushSync(()=>btn.click());
 assert.equal(btn.getAttribute('aria-expanded'),'false');assert.ok(panel.hidden);
 assert.equal(dom.window.document.querySelectorAll('button').length,1);flushSync(()=>root.unmount());
});
// The family’s groups (Stocks and bonds, Real estate, ...) on the money map: invented block, lines from the same figures as the totals.
const family={people:[{id:'you',name:'You',sub:'A',accts:3},{id:'par',name:'Mom & Dad',sub:'B',accts:2}],
 base:{you:{pub:1300,cash:800,cry:55},par:{pub:5000,cash:2100,cry:0}},
 homes:[{p:'you',name:'Starter home',value:2000,bal:500},{p:'par',name:'Family house',value:7000,bal:0}],
 banks:[{p:'you',name:'Joint checking',balance:300},{p:'you',name:'Savings',balance:500},{p:'par',name:'Parents savings',balance:2100}],
 crypto:[{p:'you',name:'Bitcoin',flows:[],value:55}],stakes:[{p:'par',name:'The studio',pct:50,rev:1,mult:1,value:900}],now:2026.9};
// What the accounts hold, by class: the class name comes from it (src/family-model.ts pubName).
const classes:{kind:string;label:string;holdings:{by_class:Record<string,number>}}[]=[{kind:'account',label:'Joint brokerage',holdings:{by_class:{us_stock:.7,bonds:.3}}}];
const famPage=(on:Record<string,boolean>,fam=family)=>renderToStaticMarkup(React.createElement(Overview,{data:{...data,...withParts(),entities:classes,family:fam} as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop,sel:{on},setSel:noop}));
test('Overview money map: each group total opens the accounts and assets behind it, adding up to the group',()=>{
 const html=famPage({you:true,par:true}),doc=new JSDOM(html).window.document;
 const groups=breakdowns(html).filter(x=>/^What (stocks and bonds|real estate|family business|bank cash|crypto) is made of$/.test(x.label));
 // The map is drawn twice (wide and narrow), so each group appears twice; both lists are identical.
 assert.equal(groups.length,10);
 const byLabel=new Map(groups.map(g=>[g.label,g]));assert.equal(byLabel.size,5);
 for(const g of groups){assert.equal(g.lines.reduce((s,v)=>s+v,0),g.total,g.label);assert.ok(g.lines.length>=1);}
 assert.equal(byLabel.get('What stocks and bonds is made of')!.total,6300);
 assert.equal(byLabel.get('What stocks and bonds is made of')!.lines.length,3+0+1);  // You's three accounts, Mom & Dad's accounts as one line
 assert.equal(byLabel.get('What real estate is made of')!.total,8500);
 assert.equal(byLabel.get('What bank cash is made of')!.total,2900);
 const pubPanel=[...doc.querySelectorAll('.ui-breakdown-list')].find(u=>u.getAttribute('aria-label')==='What stocks and bonds is made of')!;
 assert.match(pubPanel.textContent!,/Joint brokerage/);assert.match(pubPanel.textContent!,/Mom & Dad’s investment accounts \(2\)/);
});
test('Overview money map: choosing one person lists only their pieces',()=>{
 const g=breakdowns(famPage({you:true,par:false})).filter(x=>x.label==='What real estate is made of');
 assert.equal(g.length,2);assert.equal(g[0].total,1500);assert.deepEqual(g[0].lines,[1500]);
});
// The installed app's accounts-only page: yearly columns by class come from the overview itself (no family block needed).
test('Overview: yearly columns by asset class draw from the accounts-only overview, and are absent when it has none',()=>{
 const years=[{date:'2025-12-31',by:{pub:1150}},{date:'2026-11-14',by:{pub:1300}}];
 const withYears=page('inception',{overview:{...data.overview,years}});
 assert.match(withYears,/By asset class/);assert.match(withYears,/class="ui-columns"/);
 assert.doesNotMatch(page('inception'),/By asset class/);
});
import {TimeSeriesChart} from '../src/ui/charts';
test('a last column taller than the line (assets added at today\u2019s value) still fits the axis',()=>{
 const dates=['2025-01-01','2025-12-31','2026-11-14'],mk=(big:number)=>renderToStaticMarkup(React.createElement(TimeSeriesChart,{dates,label:'Invented',zeroBaseline:true,
  series:[{key:'a',label:'A',role:'portfolio',values:[1000,1150,1300]}],columns:[{date:'2025-12-31',segments:[{key:'pub',label:'S',color:'red',value:1150}]},{date:'2026-11-14',segments:[{key:'pub',label:'S',color:'red',value:1300},{key:'biz',label:'B',color:'blue',value:big}]}]}));
 assert.doesNotMatch(mk(0),/\$1M|1,000K|1000K/);assert.match(mk(900000),/\$?1M|1,000K|\$1\.0M|1000k/i);
});
test('Overview: the By asset class note shows with the columns, and names the money map only when there is one',()=>{
 const years=[{date:'2025-12-31',by:{pub:1150}},{date:'2026-11-14',by:{pub:1300}}];
 const h=page('inception',{overview:{...data.overview,years}});
 assert.match(h,/By asset class: one column a year/);assert.doesNotMatch(h,/split as on the money map/);
 assert.doesNotMatch(page('inception'),/By asset class: one column/);
});
// Clicking a kind in the money map's chart opens Details, opens that kind's row and scrolls to it (issue 550).
test('Overview money map: a kind in the chart opens its breakdown (click or keyboard), and the Family tab’s chart stays an image',()=>{
 const dom=new JSDOM('<div id="r"></div>');Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const scrolled:string[]=[];(dom.window as never as {HTMLElement:{prototype:Record<string,unknown>}}).HTMLElement.prototype.scrollIntoView=function(this:HTMLElement){scrolled.push(this.id);};
 const root=createRoot(dom.window.document.getElementById('r')!);
 flushSync(()=>root.render(React.createElement(Overview,{data:{...data,...withParts(),family} as never,benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop,sel:{on:{you:true,par:true}},setSel:noop})));
 const doc=dom.window.document,details=doc.querySelector('.sk-drill details') as HTMLDetailsElement;
 const kinds=[...doc.querySelectorAll('g.sk-kind')];
 assert.equal(kinds.length,5);
 assert.ok(kinds.every(k=>k.getAttribute('role')==='button'&&k.getAttribute('tabindex')==='0'&&/^Show what is in /.test(k.getAttribute('aria-label')!)));
 assert.ok(!doc.querySelector('.sk-wide[role=img]'));assert.equal(doc.querySelector('.sk-wide svg')!.getAttribute('role'),'group');
 assert.ok(!details.open);
 const re=kinds.find(k=>k.getAttribute('aria-label')==='Show what is in Real estate')!;
 flushSync(()=>{re.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true}));});
 assert.ok(details.open,'Details opens');
 const btn=(label:string)=>[...details.querySelectorAll('button[aria-expanded]')].find(b=>doc.getElementById(b.getAttribute('aria-controls')!)!.querySelector('ul')!.getAttribute('aria-label')===label)!;
 assert.equal(btn('What real estate is made of').getAttribute('aria-expanded'),'true');
 assert.equal(scrolled.length,1);assert.match(scrolled[0],/-kind-/);
 // Only the clicked kind is open, so it lands at the top of Details rather than below every other list.
 assert.equal(btn('What bank cash is made of').getAttribute('aria-expanded'),'false');
 const bank=kinds.find(k=>k.getAttribute('aria-label')==='Show what is in Bank cash')!;
 flushSync(()=>{bank.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));});
 assert.equal(btn('What bank cash is made of').getAttribute('aria-expanded'),'true');assert.equal(scrolled.length,2);
 assert.equal(btn('What real estate is made of').getAttribute('aria-expanded'),'false');
 flushSync(()=>root.unmount());
 // No drill (the Family tab): the chart is an image with no buttons, as before.
 const fam=renderToStaticMarkup(React.createElement(MoneyMapCard,{data:family as never,sel:{on:{you:true,par:true}}}));
 assert.match(fam,/class="sk-wide"[^>]*role="img"/);assert.doesNotMatch(fam,/sk-kind/);
});

import {WealthReview} from '../src/WealthReview';
test('existing balances explain jumps in both charts and stay out of net additions and gains',()=>{
 const p=[...parts,{...part('Savings',0,0,0,15000),already_owned:15000,owned_on:'2026-06-30',gain:0}];
 const s={...sources,parts:p,already_owned:15000,value:sources.value+15000};
 const html=page('1y',withParts(p,s));
 assert.deepEqual(breakdowns(html).find(x=>x.label.includes('already yours'))?.lines,[15000]);
 assert.deepEqual(breakdowns(html).find(x=>x.label.includes('deposits'))?.lines,[100,50]);
 const review=renderToStaticMarkup(React.createElement(WealthReview,{w:{...one,value:s.value,sources:s},years:[],compare:noop}));
 for(const out of [html,review])assert.match(out,/Already yours when added · \$15,000.*Jun.*excluded from deposits and gains/);
 assert.match(review,/Unchanged since/);
 assert.match(review,/Net additions <b>\$130/);
});
import {Details as InvestmentsTab} from '../src/Details';
test('a withheld period names the account, and returns that stop early carry their date (clean-Mac test of rc.2)',()=>{
 const z={opening:80,deposits:0,withdrawals:0,gain:20,value:100,parts:[]};
 const w={start:'2025-06-30',end:'2026-06-30',annualized:true,irr:.16,value:100,months:['2025-06-30','2026-06-30'],values:[80,100],estimated:[true,true],benchmarks:{},sources:z,current:{end:'2026-12-16',sources:z,waiting_for:['Old IRA']}};
 const hand={label:'Typed 401(k)',kind:'account',no_opening:['1y'],windows:{'1y':null},values:[100]};
 const show=(win:object)=>renderToStaticMarkup(React.createElement(InvestmentsTab,{data:{schema_version:1,benchmark:'IDX',benchmarks:[['IDX','Index']],windows:[],entities:[hand],overview:{windows:{'1y':win}}} as never,benchmark:'IDX',period:'1y',onBenchmark:()=>{},onPeriod:()=>{},explore:()=>{}} as never));
 const late=show(w);
 assert.match(late,/a year, to Jun 30, 2026/);assert.match(late,/because Old IRA has no newer balance/);assert.match(late,/entered by hand, with no balance/);
 const none=show({...w,irr:null,withheld:true,withheld_for:['Typed 401(k)']});
 assert.match(none,/Typed 401\(k\) has no reliable balance/);assert.doesNotMatch(none,/Investments earned|Returns stop/);
});

test('an account under a year old shows its return so far, never a yearly rate',async()=>{
 const {selectedStats}=await import('../src/details-model');
 const stats={value:1,irr:.343,bench_irr:.063,excess:.28,bench_end:1,twr:null,sharpe:null,dd:null};
 const young={label:'401(k)',kind:'account',start:'2026-04-01',as_of:'2026-11-30',windows:{inception:stats}} as never;
 const shown=selectedStats(young,'inception','SPY','SPY')!,part=243/365;
 assert.equal(shown.cum,true);assert.ok(Math.abs(shown.irr!-(1.343**part-1))<1e-9);assert.ok(Math.abs(shown.excess!-(1.343**part-1.063**part))<1e-9);
 const old={label:'IRA',kind:'account',start:'2024-04-01',as_of:'2026-11-30',windows:{inception:stats}} as never;
 assert.equal(selectedStats(old,'all','SPY','SPY')!.irr,.343);
});
test('a return withheld for missing activity names the account and the dates to download',async()=>{
 const {withheldNote}=await import('../src/details-model');
 const note=withheldNote({withheld:true,activity_gap:[{label:'Joint brokerage',between:[['2026-11-24','2026-12-14'],['2026-12-15','2026-12-15']]}]} as never);
 assert.match(note,/Joint brokerage: .*24.* to .*14.*, .*15/);assert.match(note,/Download all activity for those dates, with no filter/);
});

test('money the activity does not explain is never shown as a gain',()=>{
 const s={opening:1000,deposits:100,withdrawals:0,gain:5050,value:6150,parts:[]};
 const w={...({start:'2025-12-14',end:'2026-12-14',annualized:true,irr:null,value:6150,months:['2025-12-14','2026-12-14'],values:[1000,6150],estimated:[true,true],benchmarks:{}}),sources:s,withheld:true,
  activity_gap:[{label:'Rollover IRA',between:[['2026-11-24','2026-12-14']]}]} as never;
 const html=renderToStaticMarkup(React.createElement(WealthReview,{w,years:[],compare:()=>{}}));
 assert.doesNotMatch(html,/5,050/);assert.match(html,/Recorded additions/);assert.match(html,/Rollover IRA: /);assert.doesNotMatch(html,/still shows the return/);
});

test('an account older than its download says so and claims no gain',async()=>{
 const {withheldNote}=await import('../src/details-model');
 const note=withheldNote({starts_late:[{label:'Old IRA',first:'2024-03-05'}],withheld:true,withheld_for:['Old IRA']} as never);
 assert.match(note,/Old IRA starts on Mar 5, 2024/);assert.match(note,/Check my numbers/);assert.doesNotMatch(note,/“All” still shows/);
});

test('wealth, comparison and investments date the selected window and name stale exclusions',()=>{
 const w={...one,sources,current:{end:one.end,sources},excluded_stale:['Older savings']};
 const overview={...data.overview,windows:{'1y':w}};
 const account=(label:string,open_source:string)=>({label,kind:'account',windows:{'1y':{value:100,irr:.1,actual_start:one.start,thru:one.end,open_source}}});
 const entities=[account('First','statement'),account('Second','rebuilt'),{label:'New',kind:'account',as_of:'2026-12-12',windows:{'1y':null},window_reasons:{'1y':'History begins too late.'}}];
 const investments=renderToStaticMarkup(React.createElement(InvestmentsTab,{data:{...data,entities,overview},benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop} as never));
 const wealth=renderToStaticMarkup(React.createElement(WealthReview,{w,years:[],compare:noop}));
 for(const html of [wealth,page('1y',{overview}),investments]){
  assert.match(html,/As of Nov 14, 2026/);
  assert.match(html,/balances are out of date: Older savings/);
  assert.doesNotMatch(html,/Returns stop/);
 }
 assert.match(investments,/Return covers Nov 14, 2025 to Nov 14, 2026/);
 assert.match(investments,/Starting value from a statement/);
 assert.match(investments,/Starting value rebuilt from holdings and prices/);
 assert.match(investments,/History begins too late.*As of Dec 12, 2026/);
});

test('the first wealth column holds the same accounts as the balance and the later columns (issue 1153)',()=>{
 const z=(opening:number,value:number)=>({opening,deposits:0,withdrawals:0,gain:value-opening,value});
 // One account's latest value is months old: left out of the return (by_class), but still part of the wealth (current).
 const w={start:'2025-12-14',end:'2026-12-14',annualized:true,irr:.1,value:110,months:['2025-12-14','2026-12-14'],values:[100,110],estimated:[true,true],benchmarks:{},
  sources:z(100,110),by_class:{pub:{opening:100,value:110,irr:.1,parts:[]}},excluded_stale:['Quarterly'],
  current:{start:'2025-12-10',end:'2026-12-14',opening_by_class:{pub:700},sources:z(700,750)}} as never;
 const html=renderToStaticMarkup(React.createElement(WealthReview,{w,years:[{date:'2025-12-31',by:{pub:705}},{date:'2026-12-14',by:{pub:750}}],compare:noop}));
 assert.deepEqual([...html.matchAll(/class="wr-col" role="img" aria-label="([^"]*)"/g)].map(m=>m[1].match(/\$\d+/)![0]),['$700','$750']);
 assert.match(html,/Up \$50 since Dec 2025/);
});

test('a move with one side in the period stays in that account\'s gain line, so the rows add up without a new row (issue 1155)',()=>{
 // The household gain still holds 40 that had left one account before the period began and arrived inside it.
 const p=[part('Old IRA',100,0,0,90),{...part('New Roth',200,0,0,260),gain:20,transfers:40}];
 const s={opening:300,deposits:0,withdrawals:0,gain:50,value:350,parts:p};
 const html=page('1y',withParts(p,s));
 assert.deepEqual(breakdowns(html).find(x=>x.label.includes('investment gain'))?.lines.slice().sort((a,b)=>a-b),[-10,60]);
 assert.doesNotMatch(html,/Moved between/);
});

test('class balances are every account at the latest day; returns keep the dates and accounts they cover (issue 1164)',async()=>{
 const part=(label:string,value:number)=>({label,value,opening:value,deposits:0,withdrawals:0,gain:0});
 const sources=(parts:ReturnType<typeof part>[])=>{const value=parts.reduce((n,p)=>n+p.value,0);return {opening:value,deposits:0,withdrawals:0,gain:0,value,parts};};
 const covered=sources([part('Brokerage',36955)]),latest=sources([part('Brokerage',36963),part('Savings bonds',5300)]);
 const w={...one,sources:covered,by_class:{pub:{opening:36955,value:36955,irr:.05,parts:[0],part_returns:[.05]}},
  current:{end:'2026-12-23',sources:latest,by_class:{pub:{value:42263,parts:[0,1],part_returns:[.05,null]}}}} as never;
 const html=renderToStaticMarkup(React.createElement(WealthReview,{w,years:[],compare:noop}));
 assert.match(html,/aria-label="Balance \$42,263"/);assert.match(html,/<strong>\+?5\.0%<\/strong>/);
 const {kindBreakdowns}=await import('../src/overview-breakdown');
 const d={people:[{id:'you',name:'You',sub:'',accts:2}],base:{you:{pub:42263,cash:0,cry:0}},homes:[]} as never;
 assert.deepEqual(kindBreakdowns(d,{on:{you:true}},{inception:w}).pub.map(x=>x.value),[36963,5300]);
});

test('an account too new to measure is called that on Investments, not a gap in its history (issue 1163)',()=>{
 const why='too new to measure; returns start after 2026-12-31';
 const entities=[{label:'Newbie',kind:'account',history_incomplete:why,too_new:true,statement_value:5151,as_of:'2026-12-23'}];
 const html=renderToStaticMarkup(React.createElement(InvestmentsTab,{data:{...data,entities},benchmark:'IDX',period:'1y',onBenchmark:noop,onPeriod:noop,onNavigate:noop} as never));
 assert.match(html,/Too new to measure/);assert.doesNotMatch(html,/History incomplete|complete history/);
});
