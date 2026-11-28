# VPS Deployment & China Latency Benchmark Notes

## 1. Enable `.mind` compression + BBR on the VPS

`assets/targets/whaley-target-bothsides.mind` is **1,293 KB** uncompressed, **505 KB** gzipped, and **~420 KB** with Brotli/zstd. Default Nginx does not compress binary extensions, so use [nginx.conf](./nginx.conf) or [Caddyfile](./Caddyfile) to ensure `.mind` is compressed over the wire.

Enable Linux BBR on the VPS (helps dramatically over high-RTT / lossy China mobile links):

```bash
sudo sysctl -w net.core.default_qdisc=fq
sudo sysctl -w net.ipv4.tcp_congestion_control=bbr
```

## 2. Comparing Current Host vs. Tokyo / Osaka / Los Angeles from China

Deploy this repo identically to each candidate host over HTTPS, then compare **P90 download time** and **timeout rate** across China Telecom (电信), China Unicom (联通), and China Mobile (移动) during both daytime (`13:00–17:00 CST`) and evening peak (`20:30–22:30 CST`):

1. **Multi-province probes**: Run HTTPS GET checks on `https://<host>/index.html` (TTFB/TLS) and `https://<host>/assets/targets/whaley-target-bothsides.mind` (throughput) via `itdog.cn/http` or `boce.com/http`.
2. **Phone / terminal timing breakdown**:
   ```bash
   curl -o /dev/null -s -w "dns=%{time_namelookup}s tcp=%{time_connect}s tls=%{time_appconnect}s ttfb=%{time_starttransfer}s total=%{time_total}s size=%{size_download}B\n" \
     -H "Accept-Encoding: br, gzip" \
     "https://<host>/assets/targets/whaley-target-bothsides.mind"
   ```
3. **Route quality**: Check whether the VPS uses China-optimized peering (CN2 GIA / CMIN2 / AS9929 / SoftBank) rather than congested NTT / Cogent / 163 via `nexttrace`.
