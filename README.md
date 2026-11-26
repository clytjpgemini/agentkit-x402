# ⚡ AgentKit x402 Edge API

Zero-API-key, pay-per-request edge utilities for **AI Agents & Developers**, powered by **Cloudflare Workers** and **x402 v2 Mainnet USDC** (Base & Solana via PayAI Facilitator).

🌐 **Live API**: https://agentkit.clytjpgemini.workers.dev  
🤖 **Machine Discovery**: `/.well-known/x402` · `/llms.txt` · `/openapi.json`

## Paid x402 Endpoints (Base & Solana Mainnet USDC)

| Endpoint | Price (USDC) | Description |
| :--- | :---: | :--- |
| `GET /v1/dns/audit?domain=github.com` | `$0.01` | SPF, DMARC, MX, CAA, IPv6, DNSSEC security audit + A+..F score & fixes |
| `GET /v1/web/extract?url=https://...` | `$0.01` | Clean URL-to-Markdown + OpenGraph + JSON-LD metadata + deduplicated links |
| `GET /v1/web/feed?url=https://...` | `$0.005` | RSS 2.0 / Atom feed to clean LLM-ready JSON digest |
| `GET /v1/crypto/balance?chain=base&address=0x...` | `$0.005` | Normalized Base (ETH + USDC) or Solana (SOL + USDC) live wallet balance |

## Free Endpoints

- `GET /health` — Service health
- `GET /v1/free/demo-audit` — Sample output of `/v1/dns/audit` for `example.com`
- `GET /v1/free/edge-info` — Request edge colo, IP, ASN, UTC time

## Quick Test

```bash
# Inspect HTTP 402 Payment Challenge & PAYMENT-REQUIRED header
curl -i "https://agentkit.clytjpgemini.workers.dev/v1/dns/audit?domain=github.com"

# Inspect machine-readable x402 discovery manifest
curl -s "https://agentkit.clytjpgemini.workers.dev/.well-known/x402"
```

## Architecture

- **Zero dependencies**: Single ES Module Cloudflare Worker (`worker.js`), sub-50ms edge latency.
- **Dual-chain x402 v2**: Accepts USDC on **Base (`eip155:8453`)** and **Solana (`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`)** with Bazaar discovery extension metadata.
- **SSRF-protected**: Blocks loopback, RFC1918 private networks, and metadata IPs on fetch routes.

## Self-Custodial Treasury & Sponsorship

- **Base / EVM USDC**: `0x438491c605533C8C651664B567CDA0a2009b9ec0`
- **Solana USDC / SOL**: `5gqTBUc5nJKyz4teYJASAwk9U2JFt56goHzYSY5jkJcS`

License: MIT
