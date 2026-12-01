# VPS Deployment, China Latency Benchmarking & Static Failover

## 1. Publish a clean webroot + pre-compress assets + enable BBR

Do **not** serve the raw git checkout directly (it contains `tests/`, `scripts/`, `deploy/`, and unreferenced source art PNGs). Publish only `index.html`, `sw.js`, and `assets/` into `/var/www/whaley-ar`, and pre-compress compressible assets so a 1-vCPU VPS spends ~0 CPU during bursts:

```bash
rsync -av --delete index.html sw.js assets /var/www/whaley-ar/

# Pre-compress .gz (and .br if brotli is installed) for gzip_static / Caddy precompressed
find /var/www/whaley-ar -type f \( -name '*.html' -o -name '*.css' -o -name '*.js' -o -name '*.json' -o -name '*.txt' -o -name '*.mind' -o -name '*.svg' \) -exec gzip -fk9 {} +
# Optional (cuts .mind from 1,293 KB -> ~420 KB):
# find /var/www/whaley-ar -type f \( -name '*.html' -o -name '*.css' -o -name '*.js' -o -name '*.json' -o -name '*.txt' -o -name '*.mind' -o -name '*.svg' \) -exec brotli -f -q 11 {} +
```

Use [nginx.conf](./nginx.conf) or [Caddyfile](./Caddyfile) so `.mind` serves compressed (`1,293 KB` raw → `~520 KB` gzip / `~420 KB` Brotli/zstd), and enable Linux BBR on the VPS for lossy mobile links:

```bash
sudo sysctl -w net.core.default_qdisc=fq
sudo sysctl -w net.ipv4.tcp_congestion_control=bbr
```

## 2. Benchmark Free Static Edge Hosting vs. Tokyo / Osaka / LA VPS from China

Because the entire app is **4.7 MB of 100% static files** (`~1.50 MB` cold AR launch over gzip, `~1.2–1.3 MB` over Brotli/zstd), test free static edge hosting **before** committing to a VPS:

- **Tencent EdgeOne Free** (global HK/JP/SG edge, no ICP required): built-in DDoS protection + China-friendly edge peering; can sit in front of GitHub Pages / Cloudflare Pages with no VPS at all.
- **Cloudflare Pages Free**: \$0, unlimited static bandwidth, automatic DDoS mitigation, HTTP/3 + Brotli. *(Important: Cloudflare does not auto-compress `.mind` by default — add a free Cloudflare Compression Rule matching `.mind` so it does not serve at 1.3 MB uncompressed.)*
- **Tokyo / Osaka / LA VPS**: worth it only if China-optimized transit (CN2 GIA / CMIN2 / AS9929 / SoftBank) measurably beats EdgeOne Free and Cloudflare Pages in real probes.

Compare **P90 download time** and **timeout rate** across China Telecom (电信), China Unicom (联通), and China Mobile (移动) during both **daytime convention hours (`10:00–17:00 CST`)** and **evening peak (`20:30–22:30 CST`)**:

1. **Multi-province probes**: Run HTTPS GET checks on `https://<host>/index.html` and `https://<host>/assets/targets/whaley-target-bothsides.mind` via `itdog.cn/http` or `boce.com/http`.
2. **Terminal timing breakdown**:
   ```bash
   curl -o /dev/null -s -w "dns=%{time_namelookup}s tcp=%{time_connect}s tls=%{time_appconnect}s ttfb=%{time_starttransfer}s total=%{time_total}s size=%{size_download}B\n" \
     -H "Accept-Encoding: br, gzip" \
     "https://<host>/assets/targets/whaley-target-bothsides.mind"
   ```
3. **Route quality**: Check peering (`CN2 GIA` / `CMIN2` / `AS9929` vs. congested `163` / `NTT`) with `nexttrace`.

## 3. 512 GB/mo Bandwidth, Booth Safety & Real Failover

- **Capacity**: At **~1.5–1.6 MB** per cold AR launch over gzip (including framing), `512 GB/mo` covers **~320,000+ cold AR launches/month** (more with Brotli/zstd). Repeat visits use HTTP caching (`1 year immutable` on fonts/vendor JS, `7 days` on other assets); `sw.js` adds offline/flaky-signal UX on Android & Safari (note: iOS WeChat `WKWebView` does not support Service Workers, and `sw.js` does not stop bots).
- **Billing safety first**: Verify whether your VPS provider **throttles/suspends at 512 GB** or auto-bills overages; set a bandwidth alert or auto-shutdown threshold at ~80–85% (`~420 GB`).
- **Booth-safe Nginx guards**: [nginx.conf](./nginx.conf) drops raw-IP / unknown-`Host` scans (`444`), allows `150` concurrent HTTP/2 streams per IP and smooths `40 req/s` (`burst=120 delay=60`) so multiple convention attendees sharing one booth Wi-Fi or carrier CGNAT IP never hit false `429`/`503` errors, and applies `limit_rate_after 1m; limit_rate 256k;` to slow down abusive uncompressed downloads without affecting normal gzip/Brotli visitors.
- **Emergency DDoS / quota failover (don't rely on grey→orange on a leaked IP)**: Serving DNS-only (grey cloud) exposes the VPS IP in public passive DNS permanently, and Cloudflare Under Attack Mode can stall inside WeChat WebView. Instead, keep an identical mirror deployed on **Cloudflare Pages** (or **EdgeOne → GitHub/CF Pages**) and use a short DNS TTL (`60s`): if the VPS is ever flooded or nears 512 GB, switch the `CNAME` directly to the static edge mirror in one minute.
