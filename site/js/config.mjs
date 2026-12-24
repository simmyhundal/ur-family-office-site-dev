// Site configuration: defaults, validation and loading. Pure logic, no DOM, so node can test it.
export const DEFAULTS = Object.freeze({
  // product_name: what the site calls the product in text ("Get UFO", "UFO Family"); one edit renames it everywhere.
  // The wordmark is the logo's short form and stays separate.
  name: "Ur Family Office", wordmark: "UFO", product_name: "UFO",
  // baseline_name: what the site calls the comparison "since you started" is measured against (the app's "Old Portfolio").
  baseline_name: "your old portfolio", founding_spots_left: 0, tagline: "Compare past performance. Own the future.", tagline2: "A higher view of your money", logo: "img/logo.svg",
  legal_name: "Mycorrhiza Partners LLC DBA Ur Family Office",
  // One line under the name in the footer: the first half of the positioning statement (2026-12-04).
  footer_line: "For families with money in many places, {product} shows how each account, home and business is really doing against the market.",
  cta_label: "Get {product}", cta_plan: "family", contact_email: "", signup_endpoint: "", checkout_urls: {},
  base_url: "https://simmyhundal.github.io/ur-family-office-site/",
  founder: { name: "", photo: "", linkedin: "" },
});
// Tagline alternatives considered (issue 175): "See every investment from above", "Your whole portfolio, in one orbit",
// "Out-of-this-world clarity for down-to-earth money". The copyright year in the footer.
export const YEAR = 2026;

const str = (v, fallback) => (typeof v === "string" && v.trim() ? v.trim() : fallback);
// Only https links may be an endpoint or a checkout link; anything else counts as "not set".
export const httpsUrl = (v) => {
  if (typeof v !== "string" || !v.trim()) return "";
  try { const u = new URL(v.trim()); return u.protocol === "https:" ? u.href : ""; } catch { return ""; }
};
// The logo is a path inside the site (e.g. "img/logo.svg"): no scheme, no "//", no "..", so it cannot point elsewhere.
export const sitePath = (v, fallback) =>
  typeof v === "string" && /^[A-Za-z0-9_-][A-Za-z0-9_./-]*\.(svg|png|jpe?g)$/.test(v.trim()) && !v.includes("..") && !v.includes("//") ? v.trim() : fallback;
const email = (v) => (typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? v.trim() : "");

// The founder card: a name, a photo inside the site, and an https LinkedIn link (empty hides the link).
function founderOf(f) {
  const o = f && typeof f === "object" ? f : {};
  return { name: str(o.name, ""), photo: sitePath(o.photo, ""), linkedin: httpsUrl(o.linkedin) };
}
export const copyright = (cfg) => `© ${YEAR} ${cfg.legal_name}`;

// "{product}" in site copy becomes the product name (site.json product_name).
export const withProduct = (text, product) => String(text).replace(/\{product\}/g, () => product);
// "{product}" and "{baseline}" in site copy, from the merged config.
export const siteText = (text, cfg) => withProduct(String(text).replace(/\{baseline\}/g, () => cfg.baseline_name), cfg.product_name);
// A plan's displayed name: its `display` template ("{product} {name}" for Family, so it reads "UFO Family") or its name.
export const planDisplayName = (plan, product) =>
  withProduct(String(plan.display || "{name}").replace(/\{name\}/g, () => plan.name), product);
// The plans with `name` replaced by the displayed name, for every page that shows them.
// `baseline` fills {baseline} in the bullets (site.json baseline_name).
export const displayPlans = (plans, product, baseline = DEFAULTS.baseline_name) => plans.map((p) => ({
  ...p, name: planDisplayName(p, product),
  features: (p.features || []).map((f) => siteText(f, { product_name: product, baseline_name: baseline })),
}));

export function mergeConfig(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const checkout = {};
  if (r.checkout_urls && typeof r.checkout_urls === "object") {
    for (const [id, u] of Object.entries(r.checkout_urls)) { const ok = httpsUrl(u); if (ok) checkout[id] = ok; }
  }
  const name = str(r.name, DEFAULTS.name);
  const product = str(r.product_name, DEFAULTS.product_name);
  const prod = (v) => withProduct(v, product);
  return {
    name,
    wordmark: str(r.wordmark, name),
    product_name: product,
    baseline_name: str(r.baseline_name, DEFAULTS.baseline_name),
    // Founding 10 places left (updated by hand); 0 or anything not a whole number from 0 to 10 hides the offer.
    founding_spots_left: Number.isInteger(r.founding_spots_left) && r.founding_spots_left > 0 && r.founding_spots_left <= 10 ? r.founding_spots_left : 0,
    tagline: str(r.tagline, DEFAULTS.tagline),
    tagline2: str(r.tagline2, DEFAULTS.tagline2),  // the second line (e.g. the installer's); the main tagline stays the one shown on the site
    logo: sitePath(r.logo, DEFAULTS.logo),
    legal_name: str(r.legal_name, DEFAULTS.legal_name),
    footer_line: prod(str(r.footer_line, DEFAULTS.footer_line)),
    cta_label: prod(str(r.cta_label, DEFAULTS.cta_label)),
    // The plan the header button opens on the pricing page (a plan id from plans.json).
    cta_plan: /^[a-z][a-z0-9-]*$/.test(str(r.cta_plan, "")) ? str(r.cta_plan, "") : DEFAULTS.cta_plan,
    contact_email: email(r.contact_email),
    signup_endpoint: httpsUrl(r.signup_endpoint),
    checkout_urls: checkout,
    base_url: baseUrl(r.base_url),
    founder: founderOf(r.founder),
  };
}

// The public address of the site (link previews need absolute URLs). https only, always ending in "/".
export function baseUrl(v) {
  const u = httpsUrl(v);
  if (!u) return DEFAULTS.base_url;
  return u.split(/[?#]/)[0].replace(/\/?$/, "/");
}

// Link-preview tags for one page (Open Graph, Twitter card, home-screen icon). Static, in the page's <head>, because
// iMessage, Slack and WhatsApp read the HTML without running scripts. `rel` is the page's folder ("" for Home, "try/").
// `root` is the relative prefix back to the site root. No tracking: these are plain tags pointing at files on the site.
export const OG_IMAGE = { path: "img/og-card.png", width: 1200, height: 630, alt: "Ur Family Office: a higher view of your money" };
export function headTags(cfg, rel, root, title, description) {
  const base = cfg.base_url, img = base + OG_IMAGE.path, url = base + rel;
  const t = esc(title), d = esc(description);
  return `<!-- link preview: generated by scripts/sync_site_chrome.mjs from data/site.json -->
<link rel="apple-touch-icon" href="${root}img/apple-touch-icon.png">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(cfg.name)}">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="${OG_IMAGE.width}">
<meta property="og:image:height" content="${OG_IMAGE.height}">
<meta property="og:image:alt" content="${esc(OG_IMAGE.alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${esc(img)}">
<!-- /link preview -->`;
}

// Reads a JSON file; any failure gives the defaults so pages still work.
export async function loadJson(path, fetchFn = fetch) {
  const res = await fetchFn(path);
  if (!res.ok) throw new Error(path + " " + res.status);
  return res.json();
}
export async function loadSiteConfig(path, fetchFn = fetch) {
  try { return mergeConfig(await loadJson(path, fetchFn)); } catch { return mergeConfig(null); }
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Header and footer markup. `root` is the site root as a URL prefix ("../" etc.); `current` is a nav key.
// Header and footer show the logo and the name, with the wordmark's letters picked out in the accent colour
// ("Ur Family Office" with U, F and O marked). On narrow phones the header shows the logo and the wordmark only (CSS).
export const NAV = [["pricing", "Pricing"], ["about", "About"]];
// The name with each word's first letter marked when those letters spell the wordmark; else the plain name.
export function nameHtml(cfg) {
  const words = cfg.name.split(/\s+/);
  if (words.map((w) => w[0]).join("").toUpperCase() !== cfg.wordmark.toUpperCase()) return esc(cfg.name);
  return words.map((w) => `<b>${esc(w[0])}</b>${esc(w.slice(1))}`).join(" ");
}
const mark = (cfg, root, size) => `<img class="brand-mark" src="${esc(root + cfg.logo)}" alt="" width="${size}" height="${size}">`;
// `names` maps plan ids to their displayed names (site/data/plans.json); the static pages carry the same markup (scripts/sync_plan_names.py).
export function headerHtml(cfg, root, current, names = {}) {
  const links = NAV.map(([k, label]) => `<a href="${root}${k}/"${k === current ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  return `<div class="wrap head-row">
  <a class="brand" href="${root}" aria-label="${esc(cfg.name)}, home">${mark(cfg, root, 36)}<span class="brand-word" aria-hidden="true"><span class="brand-full">${nameHtml(cfg)}</span><span class="brand-short">${esc(cfg.wordmark)}</span></span></a>
  <nav class="main-nav" aria-label="Main">${links}</nav>
  <a class="nav-cta" href="${root}pricing/#${cfg.cta_plan}">${esc(cfg.cta_label)}</a>
</div>`;
}
// `current` is the page's nav key; the price and cash-rate note shows only on the Try page, where the numbers are.
export function footerHtml(cfg, root, current) {
  const contact = cfg.contact_email ? `<a href="mailto:${esc(cfg.contact_email)}">${esc(cfg.contact_email)}</a>` : "";
  return `<div class="wrap foot-grid">
  <div class="foot-brand"><a class="brand" href="${root}">${mark(cfg, root, 32)}<span class="brand-word">${nameHtml(cfg)}</span></a><p>${esc(cfg.footer_line)}</p></div>
  <nav class="foot-col" aria-label="Product"><h2>Product</h2><a href="${root}retire/">Retirement check</a><a href="${root}roth/">Roth conversion check</a><a href="${root}property/">Real estate check</a><a href="${root}pricing/">Pricing</a><a href="${root}plus-demo/">Demo</a></nav>
  <nav class="foot-col" aria-label="Company"><h2>Company</h2><a href="${root}about/">About</a><a href="${root}privacy/">Privacy</a><a href="${root}terms/">Terms</a>${contact}</nav>
</div>
<div class="wrap foot-legal">
  <p><b>Information, not investment advice.</b> ${current === "property" ? "Results are estimates after tax" : "Results are before taxes and trading costs"}, and past results don’t predict future ones.</p>
${current === "try" ? "  <p>Prices: month-end adjusted closes, completed months only. Cash rate: 3-month Treasury bills from FRED.</p>\n" : ""}  <p class="copy">${esc(copyright(cfg))}</p>
</div>`;
}
