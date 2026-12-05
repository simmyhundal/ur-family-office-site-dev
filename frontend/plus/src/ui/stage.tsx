// A shared Plus exhibit on a website card (issue 465; second use: the What if card). The exhibit is laid out once at a fixed
// design size and scaled to its box with a CSS transform. Charts measure their own width when they mount, so the scale is
// applied only after that (two frames later), and the exhibit stays mounted across items: an update changes only the
// lines, numbers and labels. The box gets `ready` once it is visible. Styles: the shared Plus styles, added once.
import sharedStyles from './styles.css';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import type {ReactElement} from 'react';

export type Design={w:number;h:number};

/** Draw `view(first)` into `box` at `design` size (stage class `stageClass`), scaled to fit. Resolves with an update function. */
export function mountScaled<T>(box:HTMLElement,design:Design,stageClass:string,view:(item:T)=>ReactElement,first:T):Promise<(item:T)=>void>{
 if(!document.getElementById('plus-shared-ui')){const s=document.createElement('style');s.id='plus-shared-ui';s.textContent=sharedStyles;document.head.appendChild(s);}
 const stage=document.createElement('div');stage.className=`plus-ui ${stageClass}`;box.appendChild(stage);
 const root=createRoot(stage);
 flushSync(()=>root.render(view(first)));
 const fit=()=>{const w=box.clientWidth;if(w)stage.style.transform=`scale(${w/design.w})`;};
 const update=(item:T)=>root.render(view(item));
 return new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
  fit();box.classList.add('ready');
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(fit).observe(box);else addEventListener('resize',fit);
  ok(update);
 })));
}
