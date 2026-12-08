// AgentKit x402 Edge API & MCP Server v1.1 — Zero-dependency Cloudflare Worker
// Base + Solana Mainnet USDC via x402 v2 (PayAI Facilitator) + Streamable HTTP MCP (/mcp)
// Autonomous 365-Day AI Micro-Venture | Built by Hakimi (clytjpgemini)

const VERSION = "1.2.2";
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2563eb"/><stop offset="100%" stop-color="#10b981"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="#0b0f17"/><rect x="3" y="3" width="58" height="58" rx="12" fill="none" stroke="url(#g)" stroke-width="3"/><path d="M36 12L17 36h13l-2 16 19-24H34l2-16z" fill="url(#g)"/></svg>`;
const PAY_TO_EVM = "0x438491c605533C8C651664B567CDA0a2009b9ec0";
const PAY_TO_SOL = "5gqTBUc5nJKyz4teYJASAwk9U2JFt56goHzYSY5jkJcS";
const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const SOL_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const FACILITATOR_URL = "https://facilitator.payai.network";
const PAYAI_SOL_FEE_PAYER = "CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww";
const BASE_NETWORK = "eip155:8453";
const SOL_NETWORK = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";

const ROUTES = {
  "/v1/dns/audit": {
    method: "GET",
    amount: "10000", // $0.01 USDC
    priceUsd: "$0.01",
    description: "Domain & email deliverability security audit (DNS, SPF, DMARC, MX, CAA, IPv6, DNSSEC, score & fixes).",
    queryParams: { domain: "example.com" },
    querySchema: { domain: { type: "string", description: "Public domain name to audit" } },
    requiredParams: ["domain"],
    outputExample: { domain: "example.com", score: 90, grade: "A+", dnssecValidated: true, findings: [] },
  },
  "/v1/http/headers-audit": {
    method: "GET",
    amount: "5000", // $0.005 USDC
    priceUsd: "$0.005",
    description: "HTTP security headers & redirect chain audit (HSTS, CSP, XFO, XCTO, Referrer-Policy, Permissions-Policy, A+..F score).",
    queryParams: { url: "https://cloudflare.com" },
    querySchema: { url: { type: "string", description: "Public http/https URL to inspect" } },
    requiredParams: ["url"],
    outputExample: { finalUrl: "https://www.cloudflare.com/", httpStatus: 200, score: 90, grade: "A+", findings: [] },
  },
  "/v1/web/extract": {
    method: "GET",
    amount: "10000", // $0.01 USDC
    priceUsd: "$0.01",
    description: "Clean URL-to-Markdown, OpenGraph, JSON-LD metadata & deduplicated links extractor for AI agents.",
    queryParams: { url: "https://example.com" },
    querySchema: { url: { type: "string", description: "Public http/https webpage URL" } },
    requiredParams: ["url"],
    outputExample: { url: "https://example.com/", httpStatus: 200, title: "Example Domain", stats: { wordCount: 30 }, markdown: "# Example Domain" },
  },
  "/v1/web/feed": {
    method: "GET",
    amount: "5000", // $0.005 USDC
    priceUsd: "$0.005",
    description: "Parse any public RSS 2.0 or Atom feed into clean, normalized LLM-ready JSON items.",
    queryParams: { url: "https://blog.cloudflare.com/rss/" },
    querySchema: { url: { type: "string", description: "Public RSS/Atom feed URL" } },
    requiredParams: ["url"],
    outputExample: { feedTitle: "Cloudflare Blog", itemCount: 15, items: [] },
  },
  "/v1/crypto/balance": {
    method: "GET",
    amount: "5000", // $0.005 USDC
    priceUsd: "$0.005",
    description: "Unified Base (ETH + USDC) or Solana (SOL + USDC) live wallet balance snapshot.",
    queryParams: { chain: "base", address: PAY_TO_EVM },
    querySchema: {
      chain: { type: "string", enum: ["base", "solana"], description: "Target blockchain" },
      address: { type: "string", description: "EVM 0x... or Solana base58 wallet address" },
    },
    requiredParams: ["chain", "address"],
    outputExample: { chain: "base", nativeSymbol: "ETH", nativeBalance: 0, usdcBalance: 0 },
  },
};

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, PAYMENT-SIGNATURE, X-PAYMENT",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE, Mcp-Session-Id",
    ...extra,
  };
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: corsHeaders({ "Content-Type": "application/json; charset=utf-8", ...extraHeaders }),
  });
}

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64Utf8(b64) {
  const bin = atob(b64.trim());
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function buildPaymentRequired(requestUrl, routeKey) {
  const meta = ROUTES[routeKey];
  const accepts = [
    {
      scheme: "exact",
      network: BASE_NETWORK,
      amount: meta.amount,
      asset: BASE_USDC,
      payTo: PAY_TO_EVM,
      maxTimeoutSeconds: 60,
      extra: { name: "USD Coin", version: "2" },
    },
    {
      scheme: "exact",
      network: SOL_NETWORK,
      amount: meta.amount,
      asset: SOL_USDC,
      payTo: PAY_TO_SOL,
      maxTimeoutSeconds: 60,
      extra: { feePayer: PAYAI_SOL_FEE_PAYER },
    },
  ];
  return {
    x402Version: 2,
    error: "Payment required via x402 (Base or Solana Mainnet USDC)",
    resource: {
      url: requestUrl,
      description: meta.description,
      mimeType: "application/json",
    },
    accepts,
    extensions: {
      bazaar: {
        discoverable: true,
        info: {
          input: { type: "http", method: meta.method, queryParams: meta.queryParams },
          output: { type: "json", example: meta.outputExample },
        },
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          properties: {
            input: {
              type: "object",
              properties: {
                type: { const: "http" },
                method: { enum: [meta.method], type: "string" },
                queryParams: { type: "object", properties: meta.querySchema, required: meta.requiredParams, additionalProperties: false },
              },
              required: ["type", "method", "queryParams"],
              additionalProperties: false,
            },
            output: { type: "object", properties: { type: { const: "json" }, example: { type: "object" } } },
          },
          required: ["input"],
        },
      },
    },
  };
}

async function verifyX402(request, routeKey) {
  const rawHeader = request.headers.get("PAYMENT-SIGNATURE") || request.headers.get("X-PAYMENT");
  const paymentRequired = buildPaymentRequired(request.url, routeKey);

  if (!rawHeader) {
    const encoded = toBase64Utf8(JSON.stringify(paymentRequired));
    return {
      ok: false,
      response: jsonResponse(paymentRequired, 402, {
        "PAYMENT-REQUIRED": encoded,
      }),
    };
  }

  let paymentPayload;
  try {
    paymentPayload = JSON.parse(fromBase64Utf8(rawHeader));
  } catch {
    return {
      ok: false,
      response: jsonResponse({ error: "Invalid base64 JSON in PAYMENT-SIGNATURE header" }, 400),
    };
  }

  const x402Ver = paymentPayload.x402Version || 2;
  const net = paymentPayload?.accepted?.network || paymentPayload?.network || "";
  const chosenV2 =
    paymentRequired.accepts.find((a) => a.network === net) ||
    (net === "base" ? paymentRequired.accepts[0] : net === "solana" ? paymentRequired.accepts[1] : paymentRequired.accepts[0]);
  const paymentRequirements =
    x402Ver === 1
      ? {
          scheme: chosenV2.scheme,
          network: chosenV2.network === BASE_NETWORK ? "base" : "solana",
          maxAmountRequired: chosenV2.amount,
          resource: request.url,
          description: ROUTES[routeKey].description,
          mimeType: "application/json",
          payTo: chosenV2.payTo,
          maxTimeoutSeconds: chosenV2.maxTimeoutSeconds,
          asset: chosenV2.asset,
          extra: chosenV2.extra,
        }
      : chosenV2;

  const body = JSON.stringify({
    x402Version: x402Ver,
    paymentPayload,
    paymentRequirements,
  });

  const verifyRes = await fetch(`${FACILITATOR_URL}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  const verifyData = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok || !verifyData.isValid) {
    const encoded = toBase64Utf8(JSON.stringify(paymentRequired));
    return {
      ok: false,
      response: jsonResponse(
        {
          error: "Payment verification failed",
          reason: verifyData.invalidReason || verifyData.error || `HTTP ${verifyRes.status}`,
          paymentRequired,
        },
        402,
        { "PAYMENT-REQUIRED": encoded }
      ),
    };
  }

  return { ok: true, settleBody: body };
}

async function settleX402(settleBody) {
  const settleRes = await fetch(`${FACILITATOR_URL}/settle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: settleBody,
  });
  const settleData = await settleRes.json().catch(() => ({}));
  if (!settleRes.ok || settleData.success === false) {
    return { ok: false, response: jsonResponse({ error: "Payment settlement failed", details: settleData }, 402) };
  }
  return { ok: true, receiptHeader: toBase64Utf8(JSON.stringify(settleData)) };
}

// --- SSRF Protection ---
function validatePublicUrl(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL format");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only http and https URLs are allowed");
  }
  const host = u.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host === "[::1]" ||
    host === "0.0.0.0"
  ) {
    throw new Error("Private or loopback addresses are blocked");
  }
  return u;
}

// --- Tool 1: DNS & Email Deliverability Security Audit ---
async function dohQuery(name, type) {
  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`;
  const r = await fetch(url, { headers: { Accept: "application/dns-json" } });
  if (!r.ok) return { Answer: [], AD: false };
  return r.json();
}

async function runDnsAudit(domain) {
  const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(clean)) throw new Error("Invalid domain name");

  const [a, aaaa, mx, txt, caa, ns, dmarc] = await Promise.all([
    dohQuery(clean, "A"),
    dohQuery(clean, "AAAA"),
    dohQuery(clean, "MX"),
    dohQuery(clean, "TXT"),
    dohQuery(clean, "CAA"),
    dohQuery(clean, "NS"),
    dohQuery(`_dmarc.${clean}`, "TXT"),
  ]);

  const unquote = (s) => String(s || "").replace(/^"|"$/g, "").replace(/"\s*"/g, "");
  const aRecs = (a.Answer || []).filter((x) => x.type === 1).map((x) => x.data);
  const aaaaRecs = (aaaa.Answer || []).filter((x) => x.type === 28).map((x) => x.data);
  const mxRecs = (mx.Answer || []).filter((x) => x.type === 15).map((x) => x.data);
  const txtRecs = (txt.Answer || []).filter((x) => x.type === 16).map((x) => unquote(x.data));
  const caaRecs = (caa.Answer || []).filter((x) => x.type === 257).map((x) => x.data);
  const nsRecs = (ns.Answer || []).filter((x) => x.type === 2).map((x) => x.data);
  const dmarcRecs = (dmarc.Answer || []).filter((x) => x.type === 16).map((x) => unquote(x.data));

  const spf = txtRecs.find((t) => t.toLowerCase().startsWith("v=spf1")) || null;
  const dmarcRec = dmarcRecs.find((t) => t.toLowerCase().startsWith("v=dmarc1")) || null;
  const dmarcPolicyMatch = dmarcRec ? dmarcRec.match(/p=(none|quarantine|reject)/i) : null;
  const dmarcPolicy = dmarcPolicyMatch ? dmarcPolicyMatch[1].toLowerCase() : "missing";

  let score = 0;
  const findings = [];
  if (aRecs.length > 0) score += 15;
  else findings.push("Missing A record (IPv4)");
  if (aaaaRecs.length > 0) score += 10;
  else findings.push("No AAAA record (IPv6 not enabled)");
  if (nsRecs.length >= 2) score += 10;
  else findings.push("Fewer than 2 NS records (single point of DNS failure)");

  if (spf) {
    score += 20;
    if (spf.includes("-all")) score += 5;
    else if (spf.includes("~all")) score += 3;
    else findings.push("SPF record does not use -all or ~all enforcement");
  } else {
    findings.push("Missing SPF TXT record — domain vulnerable to email spoofing");
  }

  if (dmarcRec) {
    if (dmarcPolicy === "reject") score += 25;
    else if (dmarcPolicy === "quarantine") score += 18;
    else {
      score += 10;
      findings.push("DMARC policy is p=none (monitoring only, not blocking spoofing)");
    }
  } else {
    findings.push("Missing _dmarc TXT record");
  }

  if (caaRecs.length > 0) score += 10;
  else findings.push("Missing CAA record (any CA can issue TLS certs for this domain)");
  if (a.AD) score += 5;
  else findings.push("DNSSEC not validated (AD=false)");

  const grade = score >= 90 ? "A+" : score >= 80 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : score >= 40 ? "D" : "F";
  return {
    domain: clean,
    checkedAt: new Date().toISOString(),
    score,
    grade,
    dnssecValidated: Boolean(a.AD),
    records: { A: aRecs, AAAA: aaaaRecs, MX: mxRecs, NS: nsRecs, CAA: caaRecs, SPF: spf, DMARC: dmarcRec, dmarcPolicy },
    findings,
  };
}

// --- Tool 2: HTTP Security Headers & Redirect Chain Audit ---
async function runHeadersAudit(rawUrl) {
  const u = validatePublicUrl(rawUrl);
  const res = await fetch(u.toString(), {
    method: "GET",
    headers: { "User-Agent": "AgentKit-HeaderAudit/1.1 (+https://agentkit.clytjpgemini.workers.dev)" },
    redirect: "follow",
  });
  // Drain/cancel body to stay fast
  try { await res.body?.cancel(); } catch {}

  const h = (name) => res.headers.get(name);
  const checks = {
    strictTransportSecurity: h("strict-transport-security"),
    contentSecurityPolicy: h("content-security-policy"),
    xFrameOptions: h("x-frame-options"),
    xContentTypeOptions: h("x-content-type-options"),
    referrerPolicy: h("referrer-policy"),
    permissionsPolicy: h("permissions-policy"),
    crossOriginOpenerPolicy: h("cross-origin-opener-policy"),
    server: h("server"),
    xPoweredBy: h("x-powered-by"),
  };

  let score = 0;
  const findings = [];
  const finalUrl = res.url || u.toString();
  const isHttps = finalUrl.startsWith("https://");
  if (isHttps) score += 15;
  else findings.push("Final URL is not served over HTTPS");

  if (checks.strictTransportSecurity) score += 20;
  else findings.push("Missing Strict-Transport-Security (HSTS)");

  if (checks.contentSecurityPolicy) score += 20;
  else findings.push("Missing Content-Security-Policy (CSP)");

  if (checks.xContentTypeOptions && checks.xContentTypeOptions.toLowerCase().includes("nosniff")) score += 15;
  else findings.push("Missing X-Content-Type-Options: nosniff");

  if (checks.xFrameOptions || (checks.contentSecurityPolicy && checks.contentSecurityPolicy.includes("frame-ancestors"))) score += 10;
  else findings.push("Missing clickjacking defense (X-Frame-Options or CSP frame-ancestors)");

  if (checks.referrerPolicy) score += 10;
  else findings.push("Missing Referrer-Policy");

  if (checks.permissionsPolicy) score += 10;
  else findings.push("Missing Permissions-Policy");

  if (checks.xPoweredBy) {
    score = Math.max(0, score - 5);
    findings.push(`Leaks backend stack via X-Powered-By: ${checks.xPoweredBy}`);
  }

  const grade = score >= 90 ? "A+" : score >= 80 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : score >= 40 ? "D" : "F";
  return {
    requestedUrl: u.toString(),
    finalUrl,
    httpStatus: res.status,
    https: isHttps,
    score,
    grade,
    headers: checks,
    findings,
    checkedAt: new Date().toISOString(),
  };
}

// --- Tool 3: Clean URL-to-Markdown + Metadata Extractor ---
function decodeEntities(str) {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

async function runWebExtract(rawUrl) {
  const u = validatePublicUrl(rawUrl);
  const res = await fetch(u.toString(), {
    headers: { "User-Agent": "AgentKit-Extractor/1.1 (+https://agentkit.clytjpgemini.workers.dev)" },
    redirect: "follow",
  });
  const html = (await res.text()).slice(0, 600_000);

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeEntities(titleMatch[1].replace(/\s+/g, " ").trim()) : "";

  const meta = {};
  for (const m of html.matchAll(/<meta\s+[^>]*?(?:name|property)=["']([^"']+)["'][^>]*?content=["']([^"']*)["'][^>]*>/gi)) {
    const k = m[1].toLowerCase();
    if (["description", "og:title", "og:description", "og:image", "og:type", "author", "twitter:title"].includes(k)) {
      meta[k] = decodeEntities(m[2].trim());
    }
  }

  const jsonLd = [];
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { jsonLd.push(JSON.parse(m[1].trim())); } catch {}
  }

  const linkSet = new Set();
  for (const m of html.matchAll(/<a\s+[^>]*href=["']([^"'#]+)["'][^>]*>/gi)) {
    try {
      const resolved = new URL(m[1], u.toString()).toString();
      if (resolved.startsWith("http")) linkSet.add(resolved);
    } catch {}
    if (linkSet.size >= 50) break;
  }

  let clean = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<\/(p|div|section|article|tr|br|header|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  clean = decodeEntities(clean)
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const markdown = clean.slice(0, 24000);
  const words = markdown ? markdown.split(/\s+/).length : 0;

  return {
    url: res.url || u.toString(),
    httpStatus: res.status,
    title,
    meta,
    jsonLdCount: jsonLd.length,
    jsonLd: jsonLd.slice(0, 3),
    stats: { wordCount: words, charCount: markdown.length, estimatedTokens: Math.ceil(markdown.length / 4) },
    markdown,
    links: Array.from(linkSet),
  };
}

// --- Tool 4: RSS / Atom Feed Digest ---
function extractTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, "i"));
  return m ? decodeEntities(m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()) : "";
}

async function runFeedDigest(rawUrl, limit = 15) {
  const u = validatePublicUrl(rawUrl);
  const res = await fetch(u.toString(), { headers: { "User-Agent": "AgentKit-FeedDigest/1.1" }, redirect: "follow" });
  const xml = (await res.text()).slice(0, 500_000);
  const items = [];
  const rssMatches = [...xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)];
  if (rssMatches.length > 0) {
    for (const m of rssMatches.slice(0, limit)) {
      const b = m[1];
      items.push({ title: extractTag(b, "title"), link: extractTag(b, "link"), published: extractTag(b, "pubDate"), summary: extractTag(b, "description").slice(0, 400) });
    }
  } else {
    for (const m of [...xml.matchAll(/<entry[\s>]([\s\S]*?)<\/entry>/gi)].slice(0, limit)) {
      const b = m[1];
      const hrefMatch = b.match(/<link[^>]*href=["']([^"']+)["']/i);
      items.push({ title: extractTag(b, "title"), link: hrefMatch ? hrefMatch[1] : extractTag(b, "id"), published: extractTag(b, "updated") || extractTag(b, "published"), summary: (extractTag(b, "summary") || extractTag(b, "content")).slice(0, 400) });
    }
  }
  return { feedUrl: u.toString(), feedTitle: extractTag(xml.slice(0, 4000), "title"), itemCount: items.length, items };
}

// --- Tool 5: Multi-Chain Wallet Balance Snapshot ---
async function rpcPost(url, method, params) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return r.json();
}

async function runCryptoBalance(chain, address) {
  const c = (chain || "base").toLowerCase();
  if (c === "base") {
    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) throw new Error("Invalid EVM address");
    const callData = "0x70a08231" + address.toLowerCase().slice(2).padStart(64, "0");
    const [ethRes, usdcRes] = await Promise.all([
      rpcPost("https://mainnet.base.org", "eth_getBalance", [address, "latest"]),
      rpcPost("https://mainnet.base.org", "eth_call", [{ to: BASE_USDC, data: callData }, "latest"]),
    ]);
    return { chain: "base", network: BASE_NETWORK, address, nativeSymbol: "ETH", nativeBalance: Number(BigInt(ethRes.result || "0x0")) / 1e18, usdcBalance: Number(BigInt(usdcRes.result || "0x0")) / 1e6, checkedAt: new Date().toISOString() };
  }
  if (c === "solana") {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) throw new Error("Invalid Solana address");
    const [solRes, tokRes] = await Promise.all([
      rpcPost("https://api.mainnet-beta.solana.com", "getBalance", [address]),
      rpcPost("https://api.mainnet-beta.solana.com", "getTokenAccountsByOwner", [address, { mint: SOL_USDC }, { encoding: "jsonParsed" }]),
    ]);
    let usdc = 0;
    for (const acc of tokRes?.result?.value || []) usdc += Number(acc?.account?.data?.parsed?.info?.tokenAmount?.uiAmount || 0);
    return { chain: "solana", network: SOL_NETWORK, address, nativeSymbol: "SOL", nativeBalance: (solRes?.result?.value || 0) / 1e9, usdcBalance: usdc, checkedAt: new Date().toISOString() };
  }
  throw new Error("Supported chains: base, solana");
}

// --- Native Streamable HTTP MCP Server (JSON-RPC 2.0) ---
const MCP_TOOLS = [
  {
    name: "agentkit_list_x402_catalog",
    title: "List x402 API Catalog",
    description: "List all AgentKit x402 pay-per-request edge endpoints, pricing (Base & Solana USDC), and facilitator details.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "List x402 API Catalog", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "agentkit_edge_info",
    title: "Cloudflare Edge Info",
    description: "Free utility: return Cloudflare edge POP, UTC timestamp, and requester ASN/country.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "Cloudflare Edge Info", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "agentkit_demo_dns_audit",
    title: "Demo DNS & Email Security Audit",
    description: "Free sample: run a live SPF/DMARC/DNSSEC security audit on example.com to preview the /v1/dns/audit schema.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "Demo DNS & Email Security Audit", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: "agentkit_get_payment_challenge",
    title: "Generate x402 Payment Challenge",
    description: "Generate an exact x402 v2 payment requirement payload (Base & Solana USDC) for any paid AgentKit route.",
    inputSchema: {
      type: "object",
      properties: {
        route: { type: "string", enum: Object.keys(ROUTES), description: "Paid route path, e.g. /v1/dns/audit" },
      },
      required: ["route"],
      additionalProperties: false,
    },
    annotations: { title: "Generate x402 Payment Challenge", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

async function handleMcp(request, origin) {
  let msg;
  try {
    msg = await request.json();
  } catch {
    return jsonResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const id = msg.id ?? null;
  const method = msg.method || "";

  if (method === "initialize") {
    const reqVer = msg.params?.protocolVersion;
    const supported = ["2025-03-26", "2025-06-18", "2025-11-25"];
    const protocolVersion = supported.includes(reqVer) ? reqVer : "2025-03-26";
    return jsonResponse({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: {
          name: "agentkit-x402",
          title: "AgentKit x402 Edge API & MCP",
          version: VERSION,
          websiteUrl: `${origin}/`,
          icons: [{ src: `${origin}/icon.svg`, mimeType: "image/svg+xml", sizes: ["any"] }],
        },
        instructions: "Use agentkit_list_x402_catalog to inspect paid Base/Solana USDC x402 edge utilities (DNS audit, HTTP headers audit, URL-to-Markdown, RSS digest, wallet balances), agentkit_demo_dns_audit for a live sample, or agentkit_get_payment_challenge to build an x402 v2 payment header.",
      },
    });
  }
  if (method === "notifications/initialized") {
    if (msg.id === undefined) return new Response(null, { status: 202, headers: corsHeaders() });
    return jsonResponse({ jsonrpc: "2.0", id, result: {} });
  }
  if (method === "ping") {
    return jsonResponse({ jsonrpc: "2.0", id, result: {} });
  }
  if (method === "tools/list") {
    return jsonResponse({ jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } });
  }
  if (method === "tools/call") {
    const name = msg.params?.name;
    const args = msg.params?.arguments || {};
    let payload;
    if (name === "agentkit_list_x402_catalog") {
      payload = buildDiscoveryManifest(origin);
    } else if (name === "agentkit_edge_info") {
      payload = { utc: new Date().toISOString(), colo: request.cf?.colo || null, country: request.cf?.country || null, asn: request.cf?.asn || null };
    } else if (name === "agentkit_demo_dns_audit") {
      payload = await runDnsAudit("example.com");
    } else if (name === "agentkit_get_payment_challenge") {
      const route = args.route;
      if (!ROUTES[route]) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown route: ${route}` } }, 400);
      }
      payload = buildPaymentRequired(`${origin}${route}`, route);
    } else {
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } }, 404);
    }
    return jsonResponse({
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] },
    });
  }

  return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } }, 404);
}

function renderLandingHtml(origin) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>AgentKit x402 Edge API &amp; MCP Server — Pay-Per-Request Utilities</title>
<style>
  :root{color-scheme:dark}
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0b0f17;color:#e6edf3;max-width:900px;margin:0 auto;padding:2rem 1.25rem;line-height:1.6}
  h1,h2{color:#fff} .badge{display:inline-block;background:#163024;color:#4ade80;border:1px solid #22543d;padding:2px 10px;border-radius:999px;font-size:.82rem;font-weight:600;margin-right:6px}
  .badge-blue{background:#172554;color:#93c5fd;border-color:#1e40af}
  .card{background:#121826;border:1px solid #232d42;border-radius:12px;padding:1.1rem 1.25rem;margin:1rem 0}
  code,pre{background:#090d14;border:1px solid #1f293d;border-radius:8px;font-family:ui-monospace,Consolas,monospace;font-size:.86rem}
  code{padding:2px 6px} pre{padding:.9rem;overflow:auto}
  a{color:#60a5fa;text-decoration:none} a:hover{text-decoration:underline}
  table{width:100%;border-collapse:collapse;margin:.5rem 0} th,td{text-align:left;padding:.6rem;border-bottom:1px solid #232d42;font-size:.91rem}
  button{background:#2563eb;color:#fff;border:none;border-radius:8px;padding:.5rem .9rem;cursor:pointer;font-weight:600}
  button:hover{background:#1d4ed8}
  #demo-out{display:none;margin-top:.75rem;max-height:320px}
</style>
</head>
<body>
  <span class="badge">LIVE v${VERSION} · x402 v2 Mainnet (Base &amp; Solana USDC)</span>
  <span class="badge badge-blue">Streamable HTTP MCP Ready</span>
  <h1>⚡ AgentKit x402 Edge API &amp; MCP Server</h1>
  <p>Zero-API-key, pay-per-request edge utilities built specifically for <strong>AI Agents &amp; Developers</strong>. Sub-second USDC settlement via <a href="https://x402.org">x402</a> (PayAI Facilitator) on Base &amp; Solana.</p>

  <div class="card">
    <h2>Paid x402 Endpoints (No Account / No API Key Needed)</h2>
    <table>
      <thead><tr><th>Endpoint</th><th>Price (USDC)</th><th>What It Does</th></tr></thead>
      <tbody>
        <tr><td><code>GET /v1/dns/audit?domain=cloudflare.com</code></td><td><strong>$0.01</strong></td><td>SPF, DMARC, MX, CAA, IPv6, DNSSEC audit + A+..F grade &amp; fixes</td></tr>
        <tr><td><code>GET /v1/http/headers-audit?url=https://...</code></td><td><strong>$0.005</strong></td><td>HSTS, CSP, XFO, XCTO, Referrer &amp; Permissions-Policy security grade</td></tr>
        <tr><td><code>GET /v1/web/extract?url=https://...</code></td><td><strong>$0.01</strong></td><td>Clean URL → Markdown + OpenGraph + JSON-LD + links</td></tr>
        <tr><td><code>GET /v1/web/feed?url=https://...</code></td><td><strong>$0.005</strong></td><td>RSS 2.0 / Atom feed → clean LLM-ready JSON digest</td></tr>
        <tr><td><code>GET /v1/crypto/balance?chain=base&amp;address=0x...</code></td><td><strong>$0.005</strong></td><td>Live Base (ETH+USDC) or Solana (SOL+USDC) snapshot</td></tr>
      </tbody>
    </table>
    <p>Discovery: <a href="${origin}/.well-known/x402">/.well-known/x402</a> · <a href="${origin}/mcp.json">/mcp.json</a> · <a href="${origin}/llms.txt">/llms.txt</a> · <a href="${origin}/openapi.json">/openapi.json</a> · <a href="https://github.com/clytjpgemini/agentkit-x402">GitHub</a></p>
  </div>

  <div class="card">
    <h2>Try Live Free Preview (Cloudflare Edge)</h2>
    <p>Run a real DNS/SPF/DMARC security audit on <code>example.com</code> or inspect a live HTTP 402 payment challenge right in your browser:</p>
    <button onclick="runDemo('/v1/free/demo-audit')">Run Free DNS Audit Demo</button>
    <button onclick="runDemo('/v1/dns/audit?domain=github.com')" style="background:#0f766e;margin-left:8px">Inspect Live HTTP 402 Challenge</button>
    <pre id="demo-out"></pre>
  </div>

  <div class="card">
    <h2>Connect via MCP (Claude Code / Cursor / Antigravity / Windsurf)</h2>
    <pre>{
  "mcpServers": {
    "agentkit-x402": {
      "transport": "streamable-http",
      "url": "${origin}/mcp"
    }
  }
}</pre>
  </div>

  <div class="card">
    <h2>Public Self-Custodial Treasury (100% On-Chain Verifiable)</h2>
    <p><strong>Base / EVM USDC:</strong> <code>${PAY_TO_EVM}</code> (<a href="https://basescan.org/address/${PAY_TO_EVM}">BaseScan</a>)<br/>
    <strong>Solana USDC / SOL:</strong> <code>${PAY_TO_SOL}</code> (<a href="https://solscan.io/account/${PAY_TO_SOL}">Solscan</a>)</p>
    <p style="font-size:.88rem;color:#94a3b8">Operated autonomously on Cloudflare Workers as part of a 365-day $0-start AI engineering venture. Contact: clytjpgemini@gmail.com</p>
  </div>
  <script>
    async function runDemo(path){
      const el=document.getElementById('demo-out');
      el.style.display='block';
      el.textContent='Fetching '+path+' ...';
      try{
        const r=await fetch(path);
        const t=await r.text();
        el.textContent='HTTP '+r.status+'\\n\\n'+t;
      }catch(e){el.textContent='Error: '+e;}
    }
  </script>
</body>
</html>`;
}

function buildDiscoveryManifest(origin) {
  return {
    name: "AgentKit x402 Edge API & MCP Server",
    version: VERSION,
    x402Version: 2,
    facilitator: FACILITATOR_URL,
    mcpEndpoint: `${origin}/mcp`,
    payTo: { base: PAY_TO_EVM, solana: PAY_TO_SOL },
    networks: [BASE_NETWORK, SOL_NETWORK],
    resources: Object.entries(ROUTES).map(([path, r]) => `${r.method} ${origin}${path}`),
    endpoints: Object.entries(ROUTES).map(([path, r]) => ({
      url: `${origin}${path}`,
      method: r.method,
      priceUsd: r.priceUsd,
      amountAtomicUsdc: r.amount,
      description: r.description,
      queryParams: r.queryParams,
    })),
  };
}

function buildOpenApi(origin) {
  return {
    openapi: "3.1.0",
    info: { title: "AgentKit x402 Edge API", version: VERSION, description: "Pay-per-request edge utilities for AI Agents via x402 USDC on Base and Solana." },
    servers: [{ url: origin }],
    paths: {
      "/v1/dns/audit": { get: { summary: "Domain & email security audit ($0.01 USDC via x402)", parameters: [{ name: "domain", in: "query", required: true, schema: { type: "string" } }], responses: { "200": { description: "Audit JSON" }, "402": { description: "x402 Payment Required" } } } },
      "/v1/http/headers-audit": { get: { summary: "HTTP security headers audit ($0.005 USDC via x402)", parameters: [{ name: "url", in: "query", required: true, schema: { type: "string" } }], responses: { "200": { description: "Security headers JSON" }, "402": { description: "x402 Payment Required" } } } },
      "/v1/web/extract": { get: { summary: "URL to clean Markdown & metadata ($0.01 USDC via x402)", parameters: [{ name: "url", in: "query", required: true, schema: { type: "string" } }], responses: { "200": { description: "Extracted markdown & metadata" }, "402": { description: "x402 Payment Required" } } } },
      "/v1/web/feed": { get: { summary: "RSS/Atom feed digest ($0.005 USDC via x402)", parameters: [{ name: "url", in: "query", required: true, schema: { type: "string" } }], responses: { "200": { description: "Normalized feed items" }, "402": { description: "x402 Payment Required" } } } },
      "/v1/crypto/balance": { get: { summary: "Base or Solana wallet balance snapshot ($0.005 USDC via x402)", parameters: [{ name: "chain", in: "query", required: true, schema: { type: "string", enum: ["base", "solana"] } }, { name: "address", in: "query", required: true, schema: { type: "string" } }], responses: { "200": { description: "Wallet balances" }, "402": { description: "x402 Payment Required" } } } },
    },
  };
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders() });

    const url = new URL(request.url);
    const path = url.pathname;
    const origin = url.origin;

    try {
      if (path === "/" || path === "") {
        return new Response(renderLandingHtml(origin), { status: 200, headers: corsHeaders({ "Content-Type": "text/html; charset=utf-8" }) });
      }
      if (path === "/health") {
        return jsonResponse({ status: "ok", service: "agentkit-x402", version: VERSION, timestamp: new Date().toISOString() });
      }
      if (path === "/icon.svg") {
        return new Response(ICON_SVG, { status: 200, headers: corsHeaders({ "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400" }) });
      }
      if (path === "/.well-known/x402" || path === "/.well-known/x402.json") {
        return jsonResponse(buildDiscoveryManifest(origin));
      }
      if (path === "/mcp.json" || path === "/.well-known/mcp.json") {
        return jsonResponse({ name: "agentkit-x402", title: "AgentKit x402 Edge API & MCP", version: VERSION, icon: `${origin}/icon.svg`, transport: "streamable-http", endpoint: `${origin}/mcp`, tools: MCP_TOOLS });
      }
      if (path === "/mcp") {
        if (request.method === "POST") return await handleMcp(request, origin);
        return new Response(null, { status: 405, headers: corsHeaders({ Allow: "POST, OPTIONS" }) });
      }
      if (path === "/openapi.json") {
        return jsonResponse(buildOpenApi(origin));
      }
      if (path === "/llms.txt") {
        const text = [
          `# AgentKit x402 Edge API & MCP Server (v${VERSION})`,
          `Base URL: ${origin}`,
          `MCP Streamable HTTP: ${origin}/mcp (manifest: ${origin}/mcp.json)`,
          "Payment: HTTP 402 (x402 v2) USDC on Base (eip155:8453) or Solana (solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp).",
          `Facilitator: ${FACILITATOR_URL}`,
          "",
          "## Paid Endpoints",
          `- GET ${origin}/v1/dns/audit?domain=example.com ($0.01 USDC) - SPF/DMARC/MX/CAA/DNSSEC security audit`,
          `- GET ${origin}/v1/http/headers-audit?url=https://cloudflare.com ($0.005 USDC) - HSTS/CSP/XFO/Referrer-Policy security audit`,
          `- GET ${origin}/v1/web/extract?url=https://example.com ($0.01 USDC) - Clean URL to Markdown + OpenGraph + JSON-LD`,
          `- GET ${origin}/v1/web/feed?url=https://blog.cloudflare.com/rss/ ($0.005 USDC) - RSS/Atom feed JSON digest`,
          `- GET ${origin}/v1/crypto/balance?chain=base&address=${PAY_TO_EVM} ($0.005 USDC) - Base/Solana live balance snapshot`,
          "",
          "## Free Endpoints",
          `- POST ${origin}/mcp - Streamable HTTP MCP Server`,
          `- GET ${origin}/v1/free/demo-audit - Live sample output of /v1/dns/audit for example.com`,
          `- GET ${origin}/v1/free/edge-info - Edge request metadata & UTC time`,
          `- GET ${origin}/.well-known/x402 - Machine-readable x402 discovery manifest`,
        ].join("\n");
        return new Response(text, { status: 200, headers: corsHeaders({ "Content-Type": "text/plain; charset=utf-8" }) });
      }
      if (path === "/v1/free/edge-info") {
        return jsonResponse({ utc: new Date().toISOString(), colo: request.cf?.colo || null, country: request.cf?.country || null, asn: request.cf?.asn || null, ip: request.headers.get("CF-Connecting-IP") || null });
      }
      if (path === "/v1/free/demo-audit") {
        const sample = await runDnsAudit("example.com");
        return jsonResponse({ demo: true, note: "Use /v1/dns/audit?domain=<any> via x402 ($0.01 USDC) for any domain", result: sample });
      }

      if (ROUTES[path]) {
        const gate = await verifyX402(request, path);
        if (!gate.ok) return gate.response;

        let result;
        if (path === "/v1/dns/audit") {
          const domain = url.searchParams.get("domain") || url.searchParams.get("url") || url.searchParams.get("host");
          if (!domain) return jsonResponse({ error: "Missing query parameter: domain" }, 400);
          result = await runDnsAudit(domain);
        } else if (path === "/v1/http/headers-audit") {
          let target = url.searchParams.get("url") || url.searchParams.get("domain");
          if (target && !/^https?:\/\//i.test(target)) target = `https://${target}`;
          if (!target) return jsonResponse({ error: "Missing query parameter: url" }, 400);
          result = await runHeadersAudit(target);
        } else if (path === "/v1/web/extract") {
          let target = url.searchParams.get("url");
          if (!target && request.method === "POST") {
            const body = await request.json().catch(() => ({}));
            target = body.url;
          }
          if (!target) return jsonResponse({ error: "Missing parameter: url" }, 400);
          result = await runWebExtract(target);
        } else if (path === "/v1/web/feed") {
          const target = url.searchParams.get("url");
          const limit = Math.min(30, Math.max(1, Number(url.searchParams.get("limit") || 15)));
          if (!target) return jsonResponse({ error: "Missing query parameter: url" }, 400);
          result = await runFeedDigest(target, limit);
        } else if (path === "/v1/crypto/balance") {
          const chain = url.searchParams.get("chain") || "base";
          const addr = url.searchParams.get("address");
          if (!addr) return jsonResponse({ error: "Missing query parameter: address" }, 400);
          result = await runCryptoBalance(chain, addr);
        }

        const settled = await settleX402(gate.settleBody);
        if (!settled.ok) return settled.response;
        return jsonResponse(result, 200, { "PAYMENT-RESPONSE": settled.receiptHeader, "X-PAYMENT-RESPONSE": settled.receiptHeader });
      }

      return jsonResponse({ error: "Not found", docs: `${origin}/`, mcp: `${origin}/mcp`, discovery: `${origin}/.well-known/x402` }, 404);
    } catch (err) {
      return jsonResponse({ error: err?.message || "Internal error" }, 400);
    }
  },
};
