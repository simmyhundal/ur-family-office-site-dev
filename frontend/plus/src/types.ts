import type {BalancesData} from './balances-model';
export type Benchmark = {
  value: number | null;
  irr: number | null;
  note: string;
  values?: number[];
};

/** One account or asset's share of each figure; the parts add up to the totals (src/ufo/performance/dashboard.py). */
export type SourcePart = {label:string;owned_on?:string;already_owned?:number;/** Net moved in from the other accounts (out is negative); already left out of `gain`. */transfers?:number;opening:number;deposits:number;withdrawals:number;gain:number;value:number};
export type Sources = {already_owned?:number;opening:number;deposits:number;withdrawals:number;gain:number;value:number;parts?:SourcePart[]};

export type OverviewWindow = {
  excluded_stale?: string[];
  /** The latest balances, when returns stop earlier; `waiting_for` names the accounts with nothing newer. */
  /** `start` and `opening_by_class`: every account's, when `by_class` above leaves out accounts with old balances. */
  current?: {end:string;sources:Sources;waiting_for?:string[];start?:string;opening_by_class?:Partial<Record<import('./family-model').Kind,number>>;
    /** Every account's balance by class at `end`; `parts` index into `sources.parts` here, and a return is null where none covers the row. */
    by_class?:Partial<Record<import('./family-model').Kind,{value:number;parts:number[];part_returns:(number|null)[]}>>};
  sources?: Sources;
  /** Indices refer to this window's sources.parts in the same order. */
  by_class?: Partial<Record<import('./family-model').Kind,{start?:string;annualized?:boolean;opening:number;value:number;irr:number|null;parts:number[];opening_at_cost?:boolean;prior_labor?:number;economic_irr?:number|null;adjustment?:number;part_returns?:(number|null)[]}>>;
  start: string; end: string; annualized: boolean; irr: number | null; value: number;
  /** Too much of the money has no trustworthy value near the start, so no return is claimed. */
  withheld?: boolean;
  /** The accounts without that value. */
  withheld_for?: string[];
  /** Why it is withheld, when money went in or out that the activity does not list: the dates it must fall between. */
  activity_gap?: {label:string;between:[string,string][]}[];
  /** Why it is withheld, when a download begins after the account did: its first day. What was in the account before then is unknown. */
  starts_late?: {label:string;first:string}[];
  /** Sharpe of the whole line, only on a real household's family views (src/ufo/family.py window_sharpe); null when the window is too short. */
  sharpe?: number | null;
  months: string[]; values: number[]; estimated: boolean[];
  benchmarks: Record<string, Benchmark>;
};

/** "Since you started" against the old portfolio, household-wide, in percent (issue 499; src/ufo/performance/since_start.py). Absent: nothing is shown.
 * Percent points (7.4 means 7.4%), not fractions. `series` is an index, 100 at the start date; bands may be null. Worst drop is negative. */
export type SinceStartRisk={volatility_pct:number|null;worst_drop_pct:number|null;largest_holding:{symbol:string;share_pct:number}|null};
export type SinceStart={
  status:'ready';/** What the comparison is called (one variable, set in Python: COUNTERFACTUAL_LABEL). */label:string;started_on:string;as_of:string;years:number|null;short_history:boolean;note:string;notes:string[];
  return_pct:{actual:number|null;do_nothing:number|null;gap_pp:number|null;noise_pp:number|null;range_pp:[number,number]|null};
  /** Both changes are actual minus do-nothing. */
  risk_pct:{actual:SinceStartRisk;do_nothing:SinceStartRisk;volatility_change_pp:number|null;worst_drop_change_pp:number|null}|null;
  series:{start_date:string;dates:string[];actual_index:number[];do_nothing_index:number[];band_low:number[]|null;band_high:number[]|null};
};

export type DashboardData = {
  /** Since you started vs the old portfolio (Overview's tile, marker and chart comparison); absent when there is no saved start. */
  since_start?: SinceStart;
  pendingAccounts?: string[];
  /** How fresh each account's balance is (Overview's Balances card); absent when the page cannot say. */
  balances?: BalancesData;
  schema_version: 1;
  benchmark: string;
  benchmarks: [string, string][];
  /** What each benchmark fund holds, in plain words, by symbol (shown in an (i) beside its name). */
  benchmarkHolds?: Record<string, string>;
  windows: [string, string][];
  overview: {
    windows?: Record<string, OverviewWindow>;
    /** Value by asset class at each year's last point on the line (src/ufo/performance/dashboard.py overview_balance); absent when an account has no class. */
    years?: import('./family-model').YearEnd[];
    value: number;
    irr: number | null;
    accounts: number;
    as_of: string;
    months: string[];
    values: number[];
    estimated: boolean[];
    missing: string[];
    statements: { label: string; as_of: string }[];
    benchmarks: Record<string, Benchmark>;
  } | null;
};

export type PeriodKey = 'ytd' | '1y' | '3y' | '5y' | 'all' | string;
