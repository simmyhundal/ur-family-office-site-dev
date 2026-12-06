import type {BalancesData} from './balances-model';
export type Benchmark = {
  value: number | null;
  irr: number | null;
  note: string;
  values?: number[];
};

/** One account or asset's share of each figure; the parts add up to the totals (src/ufo/performance/dashboard.py). */
export type SourcePart = {label:string;opening:number;deposits:number;withdrawals:number;gain:number;value:number};
export type Sources = {opening:number;deposits:number;withdrawals:number;gain:number;value:number;parts?:SourcePart[]};

export type OverviewWindow = {
  sources?: Sources;
  start: string; end: string; annualized: boolean; irr: number | null; value: number;
  months: string[]; values: number[]; estimated: boolean[];
  benchmarks: Record<string, Benchmark>;
};

export type DashboardData = {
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
