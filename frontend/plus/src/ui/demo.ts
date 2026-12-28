/** The website's public demo, and any invented-household demo page: the data carries `demo` (the generated page's note; every household's payload has it)
 * or, on the demo's default household, `households`. Installed Plus has neither. Used where the demo deliberately shows less than the installed app
 * (owner, 2026-12-13): no Refresh balances, fewer benchmarks, no bond mixes in What if. */
export const isPublicDemo=(data:object|null|undefined)=>{const d=data as {demo?:string;households?:unknown[]}|null|undefined;return !!d&&(!!d.demo||!!d.households?.length);};

/** Only the generated interview page opts in. The full family demo remains available for multigenerational reviews. */
export const interviewPreview=()=>typeof document!=='undefined'&&
 !!document.querySelector('meta[name="ufo-interview"]')&&new URLSearchParams(location.search).get('family')!=='extended';
