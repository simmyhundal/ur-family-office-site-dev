import {build} from 'esbuild';
import {mkdirSync,writeFileSync,renameSync,readdirSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir=new URL('../../src/ufo/performance/react-assets/',import.meta.url);
const sha=data=>createHash('sha256').update(data).digest('hex');
const result=await build({entryPoints:['src/entry.tsx'],bundle:true,minify:true,format:'iife',target:['es2020'],jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},write:false,loader:{'.css':'text'},legalComments:'inline'});
const code=result.outputFiles[0].contents;
// Page styles (src/page.css): the dashboard inlines this one file in <head>, after its own styles. Nesting is lowered.
const css=(await build({entryPoints:['src/page.css'],bundle:true,minify:true,write:false,target:['chrome100','safari15','firefox100']})).outputFiles[0].contents;
mkdirSync(dir,{recursive:true});
writeFileSync(new URL('overview.js.tmp',dir),code);
writeFileSync(new URL('page.css.tmp',dir),css);
writeFileSync(new URL('manifest.json.tmp',dir),JSON.stringify({schema_version:1,sha256:sha(code),page_css_sha256:sha(css)})+'\n');
renameSync(new URL('overview.js.tmp',dir),new URL('overview.js',dir));
renameSync(new URL('page.css.tmp',dir),new URL('page.css',dir));
renameSync(new URL('manifest.json.tmp',dir),new URL('manifest.json',dir));
// The website's Home: the hero (src/hero.tsx -> site/js/hero-chart.mjs) and the second card (src/whatif-card.tsx ->
// site/js/whatif-chart.mjs), the same shared charts as ES modules the static site imports. React and the shared UI go into one
// shared chunk (site/js/plus-ui-<hash>.mjs), downloaded once for both; old chunks are removed.
const siteJs=new URL('../../site/js/',import.meta.url);
const home=await build({entryPoints:{'hero-chart':'src/hero.tsx','whatif-chart':'src/whatif-card.tsx'},bundle:true,splitting:true,minify:true,format:'esm',target:['es2020'],jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},write:false,outdir:'out',outExtension:{'.js':'.mjs'},chunkNames:'plus-ui-[hash]',loader:{'.css':'text'},legalComments:'inline'});
for(const f of readdirSync(siteJs))if(/^plus-ui-.*\.mjs$/.test(f))unlinkSync(new URL(f,siteJs));
for(const f of home.outputFiles){const name=f.path.split('/').pop(),out=new URL(name,siteJs);writeFileSync(new URL(name+'.tmp',siteJs),f.contents);renameSync(new URL(name+'.tmp',siteJs),out);}
console.log(`Built self-contained React Overview (${Math.round(code.length/1024)} KiB) and page styles (${Math.round(css.length/1024)} KiB).`);
