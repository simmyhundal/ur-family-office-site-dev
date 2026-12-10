import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {money,percent,decimal,formatDate,duration,groupedNumber,parseNumberInput} from '../src/ui/format';
import {seriesStyle,SliderField} from '../src/ui/components';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

test('one formatting policy handles dates, precision, missing values and negative zero',()=>{
 assert.equal(money(1234.56),'$1,235');assert.equal(money(-.1),'$0');
 assert.equal(percent(.12345,true),'+12.3%');assert.equal(percent(-.00001,true),'0.0%');
 assert.equal(decimal(-.00001),'0.0');assert.equal(percent(null),'—');assert.equal(money(NaN),'—');
 assert.equal(formatDate('2026-10-31'),'Oct 2026');assert.equal(formatDate('2026-10-31','day'),'Oct 31, 2026');
 assert.equal(formatDate('2026-10','day'),'Oct 2026');assert.equal(formatDate('invalid'),'—');
 assert.equal(duration(18),'1.5 years');
});

test('series role and data quality share the same line and legend semantics',()=>{
 assert.equal(seriesStyle('portfolio','observed').dash,undefined);
 assert.equal(seriesStyle('portfolio','estimated').dash,'3 4');
 assert.equal(seriesStyle('benchmark','modeled').dash,'8 4');
 assert.equal(seriesStyle('previous','modeled').color,'var(--previous)');
 assert.equal(seriesStyle('previous','modeled').dash,'6 4');
 assert.equal(seriesStyle('portfolio','estimated').color,seriesStyle('portfolio','observed').color);
 assert.notEqual(seriesStyle('portfolio').color,seriesStyle('benchmark').color);
});

// SliderField (issue 556): one value in the slider and the box, spoken with its unit, coloured by tone; a typed value past max stays as typed.
test('SliderField shows one value in its slider and number box, with unit, tone and kept out-of-range values',()=>{
 const html=(p:Partial<Parameters<typeof SliderField>[0]>)=>renderToStaticMarkup(createElement(SliderField,{label:'Invented price',value:250000,onChange(){},min:0,max:500000,step:10000,prefix:'$',tone:'proposal',...p}));
 const a=html({});
 assert.match(a,/data-tone="proposal"/);
 assert.match(a,/type="range"[^>]*aria-valuetext="\$250,000"[^>]*value="250000"/);
 assert.match(a,/aria-label="Invented price" type="text" inputMode="decimal"[^>]*value="250,000"/);
 const pct=html({label:'Invented rate',value:6.125,min:2,max:12,step:.125,prefix:undefined,unit:'%',name:'Invented loan rate'});
 assert.match(pct,/aria-label="Invented loan rate" aria-valuetext="6\.125%"/);assert.match(pct,/<label for="[^"]+" class="ui-label">Invented rate<\/label>/);
 const far=html({value:900000});
 assert.match(far,/type="range"[^>]*value="500000"/);assert.match(far,/type="text"[^>]*value="900,000"/);
 assert.match(html({label:'Invented term',value:30,min:1,max:40,step:1,prefix:undefined,unit:'years'}),/aria-valuetext="30 years"/);
});

test('number boxes group thousands, parse typed text, clamp, and reject invalid text',()=>{
 assert.equal(groupedNumber(817491),'817,491');assert.equal(groupedNumber(6.125,3),'6.125');assert.equal(groupedNumber(30),'30');assert.equal(groupedNumber(NaN),'');
 assert.equal(parseNumberInput('1,250,000',0,5e6),1250000);assert.equal(parseNumberInput('$817,491',0,5e6),817491);assert.equal(parseNumberInput('6.125%',2,12,3),6.125);
 assert.equal(parseNumberInput('9,000,000',0,5e6),5e6);assert.equal(parseNumberInput('-5',0,100),0);
 for(const bad of ['','abc','1.2.3','12k','$'])assert.equal(parseNumberInput(bad,0,100),null);
});

test('product tabs compose shared controls, tables, disclosures and charts',()=>{
 for(const name of ['Overview','Details','NextSteps']){
  const source=readFileSync(new URL(`../src/${name}.tsx`,import.meta.url),'utf8');
  const violations=[...source.matchAll(/<\s*(select|details|table|svg)(?=[\s>])/g)].map(m=>m[1]);
  assert.deepEqual(violations,[],`${name} introduced a second implementation of a shared pattern`);
 }
});

test('scatter labels never sit on another point (phone report: labels over dots)',async()=>{
 const React=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');
 const {RiskScatterChart}=await import('../src/ui/charts');const {JSDOM}=await import('jsdom');
 // Invented points shaped like the phone report: three close together near the right edge, one ring.
 const points=[{key:'yours',label:'Your portfolio',markerLabel:'Yours',x:.197,y:.096,role:'portfolio' as const},{key:'changed',label:'With the change',markerLabel:'With the change',marker:'ring' as const,x:.19,y:.093,role:'proposal' as const},
  {key:'proposed',label:'Invented mix',markerLabel:'SPY/BND',x:.16,y:.11,role:'proposal' as const},{key:'bench',label:'SPY',markerLabel:'SPY',x:.172,y:.148,role:'benchmark' as const}];
 const dom=new JSDOM(renderToStaticMarkup(React.createElement(RiskScatterChart,{points,label:'Risk',xTitle:'Risk',yTitle:'Return'})));try{
  const doc=dom.window.document,dots=[...doc.querySelectorAll('g[data-point] circle')].map(c=>({x:+c.getAttribute('cx')!,y:+c.getAttribute('cy')!,r:+c.getAttribute('r')!}));
  for(const t of doc.querySelectorAll('g[data-point] text')){const w=t.textContent!.length*8,x0=t.getAttribute('text-anchor')==='end'?+t.getAttribute('x')!-w:+t.getAttribute('x')!,y0=+t.getAttribute('y')!-12;
   for(const d of dots)assert.ok(!(x0<d.x+d.r&&x0+w>d.x-d.r&&y0<d.y+d.r&&y0+15>d.y-d.r),`${t.textContent} covers a point`);}
 }finally{dom.window.close();}
});
test('scatter labels stay present near plot edges and crowded portfolio markers',async()=>{
 const React=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');
 const {RiskScatterChart}=await import('../src/ui/charts');const {JSDOM}=await import('jsdom');
 const points=[{key:'a',label:'Example A',markerLabel:'1',x:.164,y:.133,role:'portfolio' as const},{key:'b',label:'Example B',markerLabel:'2',x:.185,y:.178,role:'portfolio' as const},{key:'total',label:'Your portfolio',markerLabel:'P',marker:'ring' as const,x:.167,y:.145,role:'portfolio' as const}];
 const html=renderToStaticMarkup(React.createElement(RiskScatterChart,{points,label:'Risk',xTitle:'Risk',yTitle:'Return'}));
 const dom=new JSDOM(html);try{const groups=[...dom.window.document.querySelectorAll('g')].filter(g=>g.querySelector('title'));assert.deepEqual(groups.map(g=>g.querySelector('text')?.textContent),['1','2','P']);}finally{dom.window.close();}
});

test('the IRR meaning is written once in the source and the benchmark (i) reads page data (issue 547)',async()=>{
 const {readdirSync}=await import('node:fs');
 const files=(d:string):string[]=>readdirSync(new URL(`../src/${d}`,import.meta.url),{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(`${d}${e.name}/`):[`${d}${e.name}`]).filter(f=>/\.tsx?$/.test(f));
 const hits=files('').filter(f=>/counting when money went in and out/.test(readFileSync(new URL(`../src/${f}`,import.meta.url),'utf8')));
 assert.deepEqual(hits,['ui/definitions.tsx']);
 const {BenchmarkInfo}=await import('../src/ui/definitions');
 const data={benchmarks:[['IDX','Index']] as [string,string][],benchmarkHolds:{IDX:'Invented holdings.'}};
 assert.match(renderToStaticMarkup(createElement(BenchmarkInfo,{symbol:'IDX',data})),/data-def-body="Invented holdings\."/);
 assert.equal(renderToStaticMarkup(createElement(BenchmarkInfo,{symbol:'OTHER',data})),'');
});

test('risk chart: faint Better (up-left) and Worse (down-right) cues show on hover or focus, always on touch (issue 679)',async()=>{
 const {RiskScatterChart}=await import('../src/ui/charts');
 const h=renderToStaticMarkup(createElement(RiskScatterChart,{points:[{key:'a',label:'A',x:.1,y:.05,role:'portfolio'},{key:'b',label:'B',x:.2,y:.08,role:'benchmark'}],label:'Risk',xTitle:'Volatility / year',yTitle:'Return / year'}));
 assert.match(h,/<text class="ui-direction"[^>]*aria-hidden="true">↖ Better<\/text>/);assert.match(h,/<text class="ui-direction"[^>]*text-anchor="end"[^>]*aria-hidden="true">Worse ↘<\/text>/);
 const css=readFileSync(new URL('../src/ui/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.ui-direction\{opacity:0;/);assert.match(css,/\.ui-chart:hover \.ui-direction,\.plus-ui \.ui-chart:focus-within \.ui-direction\{opacity:/);assert.match(css,/@media\(hover:none\)\{\.plus-ui \.ui-chart-svg \.ui-direction\{opacity:/);
});
test('a legend says nothing about "estimated": the dashed line is explained once in Fine print',async()=>{
 const {Legend}=await import('../src/ui/components');
 assert.doesNotMatch(renderToStaticMarkup(createElement(Legend,{items:[{label:'Your portfolio',role:'portfolio',quality:'estimated'}]})),/estimated/);
});
