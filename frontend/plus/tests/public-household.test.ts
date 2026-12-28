import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';

const page=readFileSync(new URL('../../../site/plus-demo/index.html',import.meta.url),'utf8');
const payload=page.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)![1];
const data=JSON.parse(payload);
const expected=['demo-taxable','demo-roth-a','demo-roth-b','demo-ira','demo-401k','demo-annuity'];
async function until(check:()=>boolean){for(let i=0;i<100;i++){if(check())return;await new Promise(r=>setTimeout(r,20));}assert.ok(check(),'Public household did not become ready');}

test('published household embeds the current shared bundle and only invented accounts',()=>{
 const bundle=readFileSync(new URL('../../../src/ufo/performance/react-assets/overview.js',import.meta.url),'utf8').replaceAll('</script','<\\/script');
 assert.equal(page.match(/<script id="react-overview-bundle" type="text\/plain">([\s\S]*?)<\/script>/)![1],bundle,'Rebuild the public household after changing the shared frontend');
 const css=readFileSync(new URL('../../../src/ufo/performance/react-assets/page.css',import.meta.url),'utf8').replaceAll('</style','<\\/style');
 assert.equal(page.match(/<style id="plus-page">([\s\S]*?)<\/style>/)?.[1],css,'Rebuild the public household after changing the page styles');
 assert.match(data.demo,/invented household/);
 assert.equal(data.overview.accounts,6);
 assert.deepEqual(data.nextSteps.accounts.map((a:{id:string})=>a.id).sort(),[...expected].sort());
 assert.equal(data.benchmark,'SPY');
 assert.deepEqual(data.nextSteps.mixes.map((m:{key:string})=>m.key),[['VTI','SPY'],['VT','ACWI']].flatMap(g=>[30,60,80,100].flatMap(p=>g.map(s=>`fixed:${s}-${p}`))).concat(["QQQ","IXN","AOR","BND","BNDW"].map(s=>`fixed:${s}-100`)));
 assert.equal(data.nextSteps.holdout,undefined,'the holdout test is shelved (M22)');
 assert.ok(data.nextSteps.grid.months.length>36);
 assert.ok(data.benchmarks.every(([s,label]:[string,string])=>label.endsWith('ETF')&&label.includes(s)));
 assert.doesNotMatch(page,/github\.com|\/Users\/|XMLHttpRequest|WebSocket|sendBeacon|\bfetch\(/);
});

test('public household runs all three shared tabs and changes benchmark, period and account',async()=>{
 const errors:unknown[]=[];
 const console=new VirtualConsole();console.on('jsdomError',e=>errors.push(e));
 // Also exercise the standard product entry point when the demo is staged for review.
 const dom=new JSDOM(page.replace(' data-family-review>','>'),{url:'https://example.test/plus-demo/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,beforeParse(w){w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){}}) as unknown as MediaQueryList;}});
 try{
  const w=dom.window;
  await until(()=>w.document.getElementById('legacy-overview')!.hidden===true);
  const overview=w.document.getElementById('react-overview')!;
  assert.match(overview.textContent!,/Your investments/);
  assert.match(overview.textContent!,/Where your money came from/);
  const benchmark=overview.querySelector('select')!;
  benchmark.value=[...benchmark.options].find(o=>o.value!==data.benchmark)!.value;
  benchmark.dispatchEvent(new w.Event('change',{bubbles:true}));
  await until(()=>w.UFOBridge.snapshot().benchmark===benchmark.value);
  const all=[...overview.querySelectorAll('button')].find(b=>b.textContent==='All')!;
  all.click();await until(()=>w.UFOBridge.snapshot().period==='inception');
  w.UFOBridge.navigate('details');
  const details=w.document.getElementById('react-details')!;
  await until(()=>!details.hidden);
  assert.match(details.textContent!,/Risk versus return/);
  const account=details.querySelector('select[aria-label="Asset"]') as HTMLSelectElement;
  assert.ok(account.options.length>=4);account.value=account.options[1].value;account.dispatchEvent(new w.Event('change',{bubbles:true}));
  await until(()=>details.textContent!.includes(account.selectedOptions[0].textContent!));
  // The vested company stock is a 7th investment account of its own (issue 552), with its share of the household in one line.
  assert.equal([...account.querySelectorAll('optgroup[label="Investment accounts"] option')].length,7);
  const plan=[...account.options].find(o=>/^Acme stock plan · Fidelity Stock Plan Services$/.test(o.textContent!))!;
  account.value=plan.value;account.dispatchEvent(new w.Event('change',{bubbles:true}));
  await until(()=>/Acme Corp is \d+\.\d% of Alex & Sam’s money, on top of the paycheck from it/.test(details.querySelector('.details-solo')!.textContent!));
  assert.doesNotMatch(details.querySelector('.details-solo')!.textContent!,/same cash flows/);
  w.UFOBridge.navigate('next');const next=w.document.getElementById('react-next')!;
  await until(()=>!next.hidden);
  // What if… opens looking ahead (issue 463); the history replay and its portfolio picker are under Looking back.
  assert.match(next.textContent!,/What if/);assert.ok(!next.querySelector('.ui-gate'),'looking ahead hides the replay');
  // Looking ahead starts with results and Fine print hidden until "Show results" (issue 495).
  assert.doesNotMatch(next.textContent!,/Fine print|Stress test/);assert.ok(next.querySelector('.ui-panel-go'));
  // The Cash flow section (issue 494) waits for "Show results" in Looking back too, where Fine print is already open.
  const tab=(name:string)=>([...next.querySelectorAll('button')].find(b=>b.textContent===name) as HTMLButtonElement).click();
  tab('Looking back');await until(()=>!!next.querySelector('.ui-gate'));assert.ok(!next.querySelector('.ui-cashflow'));
  tab('Looking ahead');await until(()=>!next.querySelector('.ui-gate'));assert.ok(!next.querySelector('.ui-cashflow'));
  // Showing the results adds it under the page's one Fine print: a table a year for each choice.
  (next.querySelector('.ui-panel-go') as HTMLButtonElement).click();
  await until(()=>!!next.querySelector('details .ui-cashflow'));
  assert.ok(next.querySelectorAll('.ui-cashflow table').length>=2);assert.equal((next.textContent!.match(/Fine print/g)??[]).length,1);
  ([...next.querySelectorAll('button')].find(b=>b.textContent==='Looking back') as HTMLButtonElement).click();
  await until(()=>!!next.querySelector('.ui-gate'));
  assert.ok(next.querySelector('.ui-gate.blur'),'the replay starts locked until a choice is confirmed');
  const rule=next.querySelector('select[aria-label="Proposed portfolio"]') as HTMLSelectElement;
  rule.value='fixed:SPY-80';rule.dispatchEvent(new w.Event('change',{bubbles:true}));
  (next.querySelector('.ui-pick input[type=checkbox]') as HTMLInputElement).click();
  await until(()=>!(next.querySelector('.ui-gate-go') as HTMLButtonElement).disabled);
  (next.querySelector('.ui-gate-go') as HTMLButtonElement).click();
  await until(()=>!next.querySelector('.ui-gate.blur'));assert.match(next.textContent!,/Risk versus return/);
  await until(()=>next.querySelector('#evidence [data-point="proposed"]')?.getAttribute('aria-label')?.startsWith('US large cap 80/20 · SPY/BND alone')===true);
  assert.ok(next.querySelector('[data-series="moved"]'),'Sharpe over time compares the checked account');
  for(const id of ['react-overview','react-details','react-next']){const t=w.document.getElementById(id)!.textContent!;
   assert.doesNotMatch(t,/\bmix(es)?\b/i,id);assert.doesNotMatch(t,/Information, not (investment )?advice/,id);}
  const foot=w.document.querySelector('footer.foot')!.textContent!;assert.equal(foot.split('Information, not advice').length-1,1,'one disclaimer line, shown under every tab');
  assert.doesNotMatch(foot,/not investment advice/);
  // One "Get UFO" button, to the same place the website's header button goes.
  const joins=w.document.querySelectorAll('header .demo-join');assert.equal(joins.length,1);
  assert.equal(joins[0].textContent,'Get UFO');assert.equal(joins[0].getAttribute('href'),'../pricing/#family');
  assert.equal(w.document.querySelector('header .dj-plus, header .dj-family'),null);
  assert.equal(w.document.querySelector('div.demo'),null,'one invented-household label, in the header');
  assert.equal(w.document.querySelector('header [data-act="opts"]'),null,'no options panel button');
  assert.match(w.document.querySelector('header')!.textContent!,/invented household/);
  assert.doesNotMatch(w.document.getElementById('tabs')!.textContent!,/Learn/);
  assert.deepEqual(errors,[]);
 }finally{dom.window.close();}
});

test('extended demo keeps the family selection intact',{skip:!page.includes(' data-family-review>')},async()=>{
 const dom=new JSDOM(page,{url:'https://example.test/plus-demo/?family=extended',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(w){w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){}}) as unknown as MediaQueryList;}});
 try{
  const doc=dom.window.document;
  await until(()=>!!doc.querySelector('.wr-bar'));
  doc.querySelectorAll<HTMLButtonElement>('.review-top .pt')[2].click();  // Mom & Dad (issue 1016: You, Sam (partner), Mom & Dad)
  await until(()=>/Real estate/.test(doc.querySelector('.wr-bars')?.textContent??''));
  const classes=data.family.views['par+sam+you'].windows['5y'].by_class;
  assert.equal(doc.querySelectorAll('.wr-bar').length,Object.keys(classes).length);
  assert.match(doc.querySelector('.wr-bar')!.textContent!,/Real estate/);
  const notes=[...doc.querySelectorAll('.wr-row .ui-info')].map(b=>b.getAttribute('aria-description')).join(' ');
  assert.match(notes,/rent saved/);
  assert.match(notes,/forgone pay/);
  for(const i of [0,1])doc.querySelectorAll<HTMLButtonElement>('.review-top .pt')[i].click();  // Mom & Dad alone
  await until(()=>!doc.querySelector('.wr-find')?.textContent?.includes('Employer stock'));
  dom.window.UFOBridge.navigate('details');
  await until(()=>!!doc.querySelector('#react-details .details-table')?.textContent?.includes('Group total'));
  assert.equal(doc.querySelector('#react-details .account-name'),null);
  assert.match(doc.querySelector('#react-details .details-table')!.textContent!,/Mom & Dad’s investment accounts/);
  dom.window.UFOBridge.navigate('next');
  await until(()=>!!doc.querySelector('#react-next .review-choice'));
 }finally{dom.window.close();}
});

test('interview preview scopes Alex to the couple and puts returns in Investments',async()=>{
 const dom=new JSDOM(page,{url:'https://example.test/plus-demo/?household=alex&ui=react',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(w){w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){}} as unknown as MediaQueryList);}});
 try{
  const doc=dom.window.document;
  const people=(id:string)=>[...doc.querySelectorAll('#react-'+id+' .review-top .pt')].map(el=>el.textContent);
  await until(()=>!!doc.querySelector('#react-overview .wr-number'));
  assert.equal(doc.querySelector('.ver')?.textContent,'UFO 0.6.0 Preview');
  assert.deepEqual(people('overview'),['You','Sam (partner)']);
  assert.equal(doc.querySelector('#react-overview .wr-bars'),null);
  doc.querySelectorAll<HTMLButtonElement>('#react-overview .review-top .pt')[1].click();
  await until(()=>doc.querySelectorAll('#react-overview .review-top .pt')[1]?.getAttribute('aria-pressed')==='false');
  dom.window.UFOBridge.navigate('details');
  await until(()=>!!doc.querySelector('#react-details .wr-bar'));
  assert.match(doc.querySelector('#react-details .wr-pair')!.textContent!,/Annualized return by asset class/);
  assert.equal(doc.querySelector('#react-details .investment-report'),null);
  assert.equal(doc.querySelectorAll('#react-details .review-top .pt')[1].getAttribute('aria-pressed'),'false');
  for(const id of ['details','next','tax']){
   dom.window.UFOBridge.navigate(id);
   await until(()=>people(id).length>0);
   assert.deepEqual(people(id),['You','Sam (partner)']);
  }
 }finally{dom.window.close();}
});
