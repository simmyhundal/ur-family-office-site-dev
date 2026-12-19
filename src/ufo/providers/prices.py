"""Historical prices for performance reports: dividend-adjusted closes and a risk-free rate.

Privacy: only a ticker symbol and a date range ever leave the machine. Never amounts, accounts or quantities.
This is *historical* data, separate from live prices for rebalancing (issue 2).

Layers:
  PriceClient (Protocol)  -> where bytes come from (Yahoo chart API, FRED CSV, or a fake in tests)
  PriceStore              -> local cache in `.data/prices/` plus a CSV fallback so it works offline
  Series                  -> sorted points with gap reporting and "value on or before a date"

Offline fallback: drop `SYMBOL.csv` (columns `date,adj_close[,close]`, ISO dates) into the cache folder and it is used as is.
"""
from __future__ import annotations

import csv
import json
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
from bisect import bisect_right
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Protocol

from pydantic import BaseModel, PrivateAttr

RISK_FREE_ID = "DTB3"  # FRED: 3-month Treasury bill, secondary market rate (annualized, percent)
# A copy of the public DTB3 series ships with the app, so a network that FRED refuses still gets a first report (issue 1042).
# Refresh it from FRED before each release: copy a fresh .data/prices/DTB3.csv over it.
BUNDLED_RISK_FREE = Path(__file__).resolve().parent.parent / "data" / f"{RISK_FREE_ID}.csv"
SAVED_NOTE_DAYS = 3  # saved prices older than this (before the report date) are named in a note when a refresh fails
GAP_DAYS = 7  # a hole longer than this between points is reported (long weekends and holidays are normal)


THROTTLED_MESSAGE = "The price service is busy. Try again in a few minutes."


class PriceError(Exception):
    """A readable failure (no network, unknown symbol, bad file). Never contains secrets."""


class Point(BaseModel):
    day: date
    value: float  # adjusted close (dividends and splits reinvested), or an annualized % for the risk-free series
    close: float | None = None  # actual close (split-adjusted only): what a share was worth that day; used to value holdings
    split: float | None = None  # shares after / shares before, on the day a split took effect (3:1 -> 3.0)


class Series(BaseModel):
    symbol: str
    points: list[Point]
    later_splits: list[tuple[date, float]] = []  # closes reflect splits even after the report end
    _days: list[date] = PrivateAttr(default_factory=list)
    _days_n: int = PrivateAttr(default=-1)

    def _day_index(self) -> list[date]:
        """Sorted point dates, rebuilt only when the number of points changes (lookups run thousands of times)."""
        if self._days_n != len(self.points):
            self._days, self._days_n = [p.day for p in self.points], len(self.points)
        return self._days

    def on_or_before(self, day: date) -> float | None:
        """Last known adjusted value on or before `day` (total-return index), or None before the first point."""
        i = bisect_right(self._day_index(), day)
        return self.points[i - 1].value if i else None

    def splits(self) -> list[tuple[date, float]]:
        return [(p.day, p.split) for p in self.points if p.split] + self.later_splits

    def close_on_or_before(self, day: date) -> float | None:
        """Last known actual close on or before `day` (falls back to the adjusted value if none was stored)."""
        i = bisect_right(self._day_index(), day)
        if not i:
            return None
        p = self.points[i - 1]
        return p.close if p.close is not None else p.value

    def gaps(self, start: date, end: date) -> list[str]:
        """Human-readable holes: late start, early end, and any run longer than GAP_DAYS."""
        if not self.points:
            return [f"{self.symbol}: no prices between {start} and {end}."]
        out = []
        first, last = self.points[0].day, self.points[-1].day
        if first > start + timedelta(days=GAP_DAYS):
            out.append(f"{self.symbol}: prices start {first}, after the requested {start}.")
        if last < end - timedelta(days=GAP_DAYS):
            out.append(f"{self.symbol}: prices end {last}, before the requested {end}.")
        for a, b in zip(self.points, self.points[1:]):
            if (b.day - a.day).days > GAP_DAYS:
                out.append(f"{self.symbol}: no prices from {a.day} to {b.day}.")
        return out


class PriceClient(Protocol):
    def fetch(self, symbol: str, start: date, end: date) -> list[Point]: ...
    def fetch_risk_free(self, start: date, end: date) -> list[Point]: ...


# ---- parsing (pure, tested with invented payloads) ----

def parse_yahoo_chart(payload: dict, symbol: str) -> list[Point]:
    try:
        r = payload["chart"]["result"][0]
        stamps = r.get("timestamp") or []
        adj = r["indicators"]["adjclose"][0]["adjclose"]
        raw = (r["indicators"].get("quote") or [{}])[0].get("close") or []
        splits = {datetime.fromtimestamp(v["date"], tz=timezone.utc).date(): float(v["numerator"]) / float(v["denominator"])
                  for v in ((r.get("events") or {}).get("splits") or {}).values()}
    except (KeyError, IndexError, TypeError):
        err = (payload.get("chart") or {}).get("error") if isinstance(payload, dict) else None
        raise PriceError(f"No price data for {symbol}" + (f" ({err.get('description')})" if isinstance(err, dict) else "") + ".")
    pts = [Point(day=datetime.fromtimestamp(t, tz=timezone.utc).date(), value=float(v),
                 close=float(raw[i]) if i < len(raw) and raw[i] is not None else None,
                 split=splits.get(datetime.fromtimestamp(t, tz=timezone.utc).date()))
           for i, (t, v) in enumerate(zip(stamps, adj)) if v is not None]
    if splits.keys() - {p.day for p in pts if p.split}:
        raise PriceError(f"Incomplete prices on a split date for {symbol}.")
    return sorted(pts, key=lambda p: p.day)


HOUSE_PRICE_ID = "HPIPONM226S"  # FRED: FHFA US house price index, purchase only, monthly, seasonally adjusted
COMMERCIAL_PRICE_ID = "COMREPUSQ159N"  # FRED (BIS): US commercial real estate prices, % change from a year earlier, quarterly, since 2005


def parse_fred_csv(text: str, series_id: str = RISK_FREE_ID) -> list[Point]:
    pts = []
    for row in csv.DictReader(text.splitlines()):
        d, v = (row.get("observation_date") or row.get("DATE") or "").strip(), (row.get(series_id) or "").strip()
        if not d or v in ("", "."):  # FRED marks holidays with "."
            continue
        pts.append(Point(day=date.fromisoformat(d), value=float(v)))
    return sorted(pts, key=lambda p: p.day)


# ---- the real network client ----

class WebClient:
    """Yahoo's public chart endpoint (no key) and FRED's public CSV. Both are unofficial or best-effort: failures are
    reported plainly and the CSV fallback in PriceStore keeps the report possible offline."""
    # Yahoo turns away non-browser agents; FRED stalls browser-looking ones that do not behave like a browser. So each
    # host gets the header it accepts (measured against both on 2026-11-05).
    YAHOO_UA = "Mozilla/5.0"
    FRED_UA = "ur-family-office-price-loader/0.1"

    THROTTLE_CODES = (403, 429)  # Yahoo answers 403 (and sometimes 429) once a burst of symbols trips its throttle
    BUSY_RETRIES = 3  # extra tries after a throttled answer
    BUSY_BACKOFF = (2.0, 5.0, 10.0)  # seconds to wait before each retry (grows)
    PACE_SECONDS = 0.5  # minimum gap between two Yahoo symbol requests, so a first build of ~50 symbols is not a burst
    MAX_BACKOFF_TOTAL = 45.0  # seconds of backoff one client may spend in all; past it a throttled answer fails at once, so a build cannot hang

    @staticmethod
    def _ssl_context() -> ssl.SSLContext:
        """HTTPS trust store from certifi, so a packaged app does not depend on the build machine's certificate paths."""
        try:
            import certifi
            return ssl.create_default_context(cafile=certifi.where())
        except Exception:  # noqa: BLE001 - fall back to the system store rather than fail to start
            return ssl.create_default_context()

    def _open(self, req: urllib.request.Request):
        return urllib.request.urlopen(req, timeout=30, context=self._ssl_context())

    def _sleep(self, seconds: float) -> None:
        time.sleep(seconds)

    def _now(self) -> float:
        return time.monotonic()

    def _pace(self) -> None:
        """Wait out the rest of PACE_SECONDS since the last Yahoo request (clock and sleep are replaceable in tests)."""
        last = getattr(self, "_last_yahoo", None)
        if last is not None:
            wait = self.PACE_SECONDS - (self._now() - last)
            if wait > 0:
                self._sleep(wait)
        self._last_yahoo = self._now()

    def _get(self, url: str, user_agent: str | None) -> bytes:
        req = urllib.request.Request(url, headers={"Accept": "*/*", **({"User-Agent": user_agent} if user_agent else {})})
        for attempt in range(self.BUSY_RETRIES + 1):
            try:
                with self._open(req) as r:
                    return r.read()
            except urllib.error.HTTPError as e:
                if e.code in self.THROTTLE_CODES:
                    wait = self.BUSY_BACKOFF[min(attempt, len(self.BUSY_BACKOFF) - 1)]
                    spent = getattr(self, "_backoff_spent", 0.0)
                    if attempt < self.BUSY_RETRIES and spent + wait <= self.MAX_BACKOFF_TOTAL:
                        self._backoff_spent = spent + wait
                        self._sleep(wait)
                        continue
                    raise PriceError(THROTTLED_MESSAGE) from None
                raise PriceError(f"The price service answered {e.code}.") from None
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                reason = getattr(e, "reason", e)
                if isinstance(reason, ssl.SSLCertVerificationError) or isinstance(e, ssl.SSLCertVerificationError):
                    raise PriceError("Could not verify the price service's security certificate. Check the computer's date and time, "
                                     "and any VPN or security software that inspects web traffic.") from None
                raise PriceError("Could not reach the price service (check the internet connection).") from None
        raise PriceError(THROTTLED_MESSAGE)

    def fetch(self, symbol: str, start: date, end: date) -> list[Point]:
        p1 = int(datetime(start.year, start.month, start.day, tzinfo=timezone.utc).timestamp())
        p2 = int(datetime(end.year, end.month, end.day, tzinfo=timezone.utc).timestamp()) + 86400
        q = urllib.parse.urlencode({"period1": p1, "period2": p2, "interval": "1d", "events": "div,splits"})
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}?{q}"
        self._pace()
        try:
            payload = json.loads(self._get(url, self.YAHOO_UA))
        except ValueError:
            raise PriceError(f"Unreadable answer for {symbol}.") from None
        return parse_yahoo_chart(payload, symbol)

    def fetch_fred(self, series_id: str, start: date, end: date, user_agent: str | None = None) -> list[Point]:
        """`user_agent` None sends Python's own. FRED drops some user agents without an answer (FRED_UA on 2026-12-02 and
        again on 2026-12-10, when it failed every account in a fresh install), so on a connection failure try the others."""
        q = urllib.parse.urlencode({"id": series_id, "cosd": start.isoformat(), "coed": end.isoformat()})
        url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?{q}"
        agents = [user_agent] + [a for a in (None, self.FRED_UA) if a != user_agent]
        for i, agent in enumerate(agents):
            try:
                return parse_fred_csv(self._get(url, agent).decode("utf-8", "replace"), series_id)
            except PriceError as e:
                if i == len(agents) - 1 or "Could not reach" not in str(e):
                    raise
        raise AssertionError("unreachable")

    def fetch_risk_free(self, start: date, end: date) -> list[Point]:
        return self.fetch_fred(RISK_FREE_ID, start, end)


# ---- cache + fallback ----

def _read_csv(path: Path) -> list[Point]:
    pts = []
    with path.open(newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            try:
                c, sp = (row.get("close") or "").strip(), (row.get("split") or "").strip()
                pts.append(Point(day=date.fromisoformat(row["date"].strip()), value=float(row["adj_close"]),
                                 close=float(c) if c else None, split=float(sp) if sp else None))
            except (KeyError, ValueError):
                raise PriceError(f"{path.name}: expected columns date,adj_close with ISO dates.") from None
    return sorted(pts, key=lambda p: p.day)


def _write_csv(path: Path, pts: list[Point]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["date", "adj_close", "close", "split"])
        w.writerows((p.day.isoformat(), repr(p.value), "" if p.close is None else repr(p.close),
                     "" if p.split is None else repr(p.split)) for p in pts)


class PriceStore:
    def __init__(self, cache_dir: Path, client: PriceClient | None = None, today: date | None = None):
        self.dir, self.client, self.today = Path(cache_dir), client, today or date.today()
        self._refreshed: set[str] = set()
        self.saved_used: dict[str, date] = {}  # name -> last saved day, for every series served from disk because a fetch failed
        self.own: dict[str, list[Point]] = {}  # series supplied by an importer from its own files
        self.bundled_used: date | None = None  # last day of the shipped T-bill rate, when it was used because FRED did not answer

    def add_own(self, series: dict[str, list[Point]]) -> None:
        self.own.update({k.strip().upper(): v for k, v in series.items()})

    def _load(self, name: str, start: date, end: date, fetch, *, market=False) -> list[Point]:
        if name.upper() in self.own:
            return [p for p in self.own[name.upper()] if start <= p.day <= end]
        path = self.dir / f"{name.upper()}.csv"
        have = _read_csv(path) if path.exists() else []
        # The cache is enough when it reaches the requested window; ends within a week of a weekend/holiday count.
        covers = bool(have) and have[0].day <= start + timedelta(days=GAP_DAYS) and have[-1].day >= min(end, self.today) - timedelta(days=GAP_DAYS)
        if market and have:
            # A later split changes every older close. Re-fetch the entire cached range
            # together so we never mix prices expressed in two different share units.
            covers = covers and (have[-1].day >= self.today or name in self._refreshed)
        if not covers and self.client is not None:
            try:
                fresh = fetch(min(start, have[0].day) if have else start) if market else fetch()
            except PriceError:
                if not have and name.upper() == RISK_FREE_ID and BUNDLED_RISK_FREE.exists():
                    # Nothing saved and FRED refused: use the rate that ships with the app, and say so (issue 1042)
                    have = _read_csv(BUNDLED_RISK_FREE)
                    self.bundled_used = have[-1].day
                    return [p for p in have if start <= p.day <= end]
                if not have:
                    raise
                fresh = []  # offline but something is cached: use it, gaps get reported
                if have[-1].day < min(end, self.today) - timedelta(days=SAVED_NOTE_DAYS):  # a cache a weekend old is current, not news
                    self.saved_used[name.upper()] = have[-1].day
            if fresh:
                if market:
                    self._refreshed.add(name)
                    have = []
                have = sorted({p.day: p for p in have + fresh}.values(), key=lambda p: p.day)
                _write_csv(path, have)
        elif not covers and not have:
            raise PriceError(f"No cached prices for {name} and no price service configured. Add {path.name} (date,adj_close) to {self.dir}.")
        return [p for p in have if start <= p.day <= end]

    def saved_price_note(self) -> str:
        """One plain sentence when this store had to use saved prices because the price service did not answer; "" otherwise.
        Names the oldest saved date among the series used, so the reader knows the figures stop there at the latest."""
        notes = []
        if self.saved_used:
            oldest, n = min(self.saved_used.values()), len(self.saved_used)
            notes.append("The price service did not answer, so this report uses prices saved on this computer "
                         f"(the oldest saved price used is from {oldest.isoformat()}; {n} price {'list' if n == 1 else 'lists'} could not be refreshed). "
                         "Figures may change slightly once prices refresh.")
        if self.bundled_used:
            notes.append("The Treasury bill rate service did not answer, so this report uses the rate that came with the app "
                         f"(through {self.bundled_used.isoformat()}). Only the Sharpe ratio and the return above cash depend on it.")
        return " ".join(notes) + " Information only, not advice." if notes else ""

    def house_prices(self, start: date, end: date) -> Series:
        """The public house-price index (HOUSE_PRICE_ID), cached like prices. It is published about two months late, so
        a network store asks again each time and a cache-only store uses what it has."""
        return Series(symbol=HOUSE_PRICE_ID, points=self._load(HOUSE_PRICE_ID, start, end, lambda: self.client.fetch_fred(HOUSE_PRICE_ID, start, end)))

    def fred(self, series_id: str, start: date, end: date) -> Series:
        """Any public FRED series, cached like prices (the what-if's growth ranges: COMMERCIAL_PRICE_ID)."""
        return Series(symbol=series_id, points=self._load(series_id, start, end, lambda: self.client.fetch_fred(series_id, start, end)))

    def series(self, symbol: str, start: date, end: date) -> Series:
        sym = symbol.strip().upper()
        through = max(end, self.today)
        points = self._load(sym, start, through, lambda first: self.client.fetch(sym, first, through), market=True)
        return Series(symbol=sym, points=[p for p in points if p.day <= end],
                      later_splits=[(p.day, p.split) for p in points if p.day > end and p.split])

    def risk_free(self, start: date, end: date) -> Series:
        return Series(symbol=RISK_FREE_ID, points=self._load(RISK_FREE_ID, start, end, lambda: self.client.fetch_risk_free(start, end)))

    def report(self, symbols: list[str], start: date, end: date) -> tuple[dict[str, Series], list[str]]:
        """Load every symbol; a failure or a gap becomes a warning instead of stopping the whole report."""
        out, warnings = {}, []
        for s in dict.fromkeys(x.strip().upper() for x in symbols if x.strip()):
            try:
                out[s] = self.series(s, start, end)
                warnings += out[s].gaps(start, end)
            except PriceError as e:
                warnings.append(f"{s}: {e}")
        return out, warnings
