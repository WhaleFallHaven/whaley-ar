# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Mostly existing fans and players of 鲸落港 / Whalefall Haven who picked up a physical recognition card at a convention or event. They open the page on their own phone, often still at the event or shortly after, point the camera at the card, and meet Whaley (鲸鲸), the game's mascot. A smaller share are newcomers who got a card at the same events and discover the game through Whaley.

## Product Purpose

Whaley AR is a mobile-web AR companion to the event card. Scanning either side of the card brings Whaley to life on it as a Spine-animated character the user can greet. Success is a delightful moment with the mascot that makes the physical card feel worth keeping. The Steam link is a secondary courtesy, not the goal.

## Positioning

The card is a physical keepsake from Whalefall Haven events, and Whaley lives on it. You only get the experience with the card in hand, through a link that needs no app install.

## Operating Context

- Opened from a link on a phone's mobile browser, usually in a busy convention or event setting. The camera starts only after the user taps Start.
- Both sides of the recognition card are tracked. In-page previews of the card help users find what to scan.
- Works across mobile browsers including iOS Safari and iOS WeChat's in-app browser (via `assets/js/video-helper.js`, adapted from the verified BillyPung MindAR iOS/WeChat playback fixes).
- The interaction loop: scan, then the found / ready hints, then tap Whaley or "Say hello", then the greeting animation, then idle.

## Capabilities and Constraints

- A 100% single-origin static site with no build step. `index.html`, `sw.js` (runtime-only cache for repeat visits), plus `assets/` (JS modules, CSS, self-hosted LXGW WenKai WOFF2 subsets, vendored runtime ESM, Spine assets, MindAR targets). It runs on any static HTTPS host or localhost, since the camera needs a secure context.
- The runtime is vendored locally under `assets/vendor/` (zero external CDN or font requests at runtime; no A-Frame and no duplicate Three.js):
  - three 0.181.0 (`three.module.min.js` + `three.core.min.js`)
  - mind-ar 1.2.5 (`mindar-image.prod.js` pure `Controller`)
  - spine-threejs 4.2.95 (`spine-threejs.min.js`)
- The AR target is `assets/targets/whaley-target-bothsides.mind`, holding 4 compiled targets: classic card front/back (indices 0 and 1) and v4 cube card front/back (indices 2 and 3). Back-side targets mirror the Spine character.
- Whaley's Spine animations: `See` (greeting), `idle_adv`, `Idle_tired`.
- Error states are localized and recoverable: camera denied, camera not found, timeouts. The camera stops when the page is hidden.
- License: AGPL-3.0.
- Terminology: 鲸落港 / Whalefall Haven (the game), 鲸鲸工作室 / Whaley Studio (the studio), 鲸鲸 / Whaley (the mascot), "recognition card" / 识别图 (the scan target).
- Undecided: whether more characters, cards, or interactions will come later.

## Brand Commitments

- Names: 鲸落港 / Whalefall Haven, 鲸鲸工作室 / Whaley Studio, 鲸鲸 / Whaley.
- Credits: © 鲸鲸工作室. Art by Tworain, development by Billiton.
- Voice: spare, natural, and lightly chaotic—Whaley is not a purely cute mascot; avoid overly cutesy narration or wordy AR hint copy (in AR, use a single direct button: "戳一下鲸鲸" / "Poke Whaley").
- Whaley's character art and Spine animation (`assets/spine/Whaley.*`) are the authoritative depiction of the mascot.
- Steam: app 3061230, shown as "Whalefall Haven on Steam".
- Xiaoheihe (小黑盒): `https://api.xiaoheihe.cn/game/share_game_detail?appid=4ddc69b16b8c`.

## Evidence on Hand

- Character assets: `assets/spine/Whaley.json`, `Whaley.atlas.txt`, `Whaley.png`, `assets/img/whaley-splash.png` (10.9 KB splash portrait cropped from v4 art), and `assets/img/favicon.png` (64×64 browser icon).
- Card previews: `assets/targets/card-preview-0.png`, `card-preview-1.png` (classic), `card-preview-2.png`, `card-preview-3.png` (v4).
- All UI copy in zh and en: `assets/js/i18n.js`.
- Absent, and not to be fabricated: standalone wordmark/logo files, audio, testimonials, player counts, press, release dates, and event names or dates.

## Product Principles

1. Whaley is the experience. Everything else (the splash, hints, chrome) exists to get users to that moment quickly and then step aside.
2. The card is a keepsake. The experience should reward keeping and re-scanning the card, not push a sale.
3. Make it work for someone at an event. Phones, crowds, uneven light, and in-app browsers are the real conditions, so a stuck user always gets a clear next step.
4. Chinese first, fully bilingual. zh is the default and English is a complete secondary language, never a partial translation.
5. Keep it light. Static, no install, no build, and nothing loads before the user opts in.

## Accessibility & Inclusion

- Bilingual zh / en. The language is detected from localStorage key `whaley-lang` or the browser, and defaults to zh.
- Must preserve the existing commitments:
  - ARIA live regions and status/alert roles for AR state
  - visible focus rings (WCAG 2.4.7)
  - Esc to close the drawer
  - `prefers-reduced-motion` support: a static idle pose, with animation only on greet
