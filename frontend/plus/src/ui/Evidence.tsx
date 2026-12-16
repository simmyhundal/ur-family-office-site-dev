import type {ReactNode} from 'react';
import {seriesStyle,type Role} from './components';
import {money} from './format';

export function Insight({children}:{children:ReactNode}){
 return <div className="evidence-note">{children}</div>;
}

type Row={name:string;role:Role;value:number;range?:[number,number]};
/** Intervals share a dollar axis. Single estimates use a bar from zero. */
export function DollarPlot({rows,label}:{rows:Row[];label:string}){
 if(!rows.length||rows.some(r=>![r.value,...(r.range??[])].every(Number.isFinite)))return null;
 const values=rows.flatMap(r=>[r.value,...(r.range??[0])]);
 const min=Math.min(...values),span=Math.max(...values)-min;
 const x=(v:number)=>span?100*(v-min)/span:50;
 return <figure className="evidence" aria-label={label}><figcaption>{label}</figcaption>
  {rows.map(({name,role,value,range},i)=>{
   const [a,b]=range??[0,value],start=Math.min(a,b),end=Math.max(a,b);
   return <div key={i} className="evidence-row">
    <span>{name}</span><strong>{money(value)}</strong>
    <div aria-hidden="true" style={{color:seriesStyle(role).color}}>
     <i style={{left:x(start)+'%',width:(x(end)-x(start))+'%',borderStyle:role==='benchmark'?'dashed':'solid'}}/>
     <b style={{left:x(value)+'%'}}/>
    </div>
    {range&&<small>Low {money(a)} · High {money(b)}</small>}
   </div>;
  })}
 </figure>;
}
