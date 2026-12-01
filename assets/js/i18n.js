/**
 * assets/js/i18n.js
 * Whaley AR — lightweight i18n (zh / en)
 *
 * Responsibilities:
 *   - Detect language from localStorage or navigator.language
 *   - Apply translated strings to [data-i18n] / [data-i18n-html] elements
 *   - Inject the 中 / EN language switcher and keep its pressed state in sync
 *   - Keep document.documentElement.lang current for screen readers
 *
 * Notes:
 *   - localStorage access is wrapped in try/catch (throws in some
 *     private/WebView modes); falls back to an in-memory store.
 *   - Web fonts are loaded by the Adobe Fonts (Typekit) snippet in
 *     index.html <head>; this module does not fetch any fonts.
 */

(function (global) {
  'use strict';

  /* ───────────────────────────────────────────
     STORAGE HELPER — safe localStorage wrapper
     SecurityError thrown in some private/WebView
  ─────────────────────────────────────────── */
  var _store = (function () {
    try {
      localStorage.setItem('_wt', '1');
      localStorage.removeItem('_wt');
      return {
        get: function (k) { return localStorage.getItem(k); },
        set: function (k, v) { localStorage.setItem(k, v); },
      };
    } catch (_) {
      // Storage unavailable — fall back to in-memory only
      var mem = {};
      return {
        get: function (k) { return mem[k] || null; },
        set: function (k, v) { mem[k] = v; },
      };
    }
  }());

  /* ───────────────────────────────────────────
     STRINGS
  ─────────────────────────────────────────── */
  var STRINGS = {
    zh: {
      pageTitle:             '鲸落港 · 鲸鲸 AR',
      whaleyAlt:             '抱着小方块的鲸鲸，正笑眯眯地看着你',
      whaleyPoke:            '戳戳鲸鲸',
      titleMain:             '鲸落港',
      titleSub:              'WHALEFALL HAVEN',
      instruction:           '用镜头对准你的鲸鲸卡片',
      cameraHint:            '点击开始后才会开启摄像头',
      cameraFirstHint:       '首次体验请在弹出提示时点击「允许」开启摄像头',
      cardGuide:             '看看支持哪些卡片',
      cardV4:                '新版方块鲸鲸卡片',
      cardV4Label:           '新版方块卡',
      cardClassic:           '经典款鲸鲸卡片',
      cardClassicLabel:      '经典卡',
      cardPreviewNote:       '新旧两款卡片的正反面都可以扫描。',
      cardStripNote:         '正反面均可扫描',
      arControls:            'AR 控制',
      arStatusSearching:     '正在扫描鲸鲸卡片',
      arStatusFound:         '已找到鲸鲸',
      arStatusReady:         '鲸鲸已就绪，可轻点画面或点击「戳一下鲸鲸」',
      arStatusGreeting:      '正在播放鲸鲸动画',
      exitAr:                '退出 AR',
      peekCards:             '查看可扫描卡片',
      hideCards:             '收起卡片预览',
      greetWhaley:           '戳一下鲸鲸',
      cameraStopped:         '摄像头已关闭，随时可以再次开始',
      startupCancelled:      '已取消加载，随时可以再次开始',
      btnReady:              '开始体验',
      btnLoading:            '加载中…',
      btnCancel:             '取消',
      btnRetry:              '重试',
      btnReload:             '重新加载',
      runtimeLoading:        '正在准备 AR 与鲸鲸（1/3）…',
      modelPreparing:        '正在唤醒鲸鲸（2/3）…',
      arLoading:             '正在开启摄像头（3/3）…',
      arLoadingFirst:        '请在弹窗中点击「允许」开启摄像头（3/3）…',
      videoPlayBlocked:      '省电模式暂停了摄像头画面，轻点屏幕任意处继续。',
      errRuntime:            '未能下载 AR 组件，请检查网络后点重试。',
      errRuntimeReload:      'AR 组件启动失败，请检查网络后重新加载页面。',
      errRuntimeTimeout:     'AR 组件加载超时（当前网络可能较慢），请重新加载页面。',
      errAssets:             '未能下载鲸鲸模型，请检查网络后点重试。',
      errAssetTimeout:       '鲸鲸模型加载超时，请检查网络后点重试。',
      errArReload:           '摄像头识别初始化失败，请重新加载页面再试。',
      errSceneTimeout:       'AR 画面准备超时，请点重试。',
      errStartTimeout:       '开启摄像头超时，请重新加载并允许摄像头权限。',
      errSecureContext:      '摄像头 AR 需要 HTTPS 安全连接，请使用正式链接打开。',
      errUnsupportedCamera:  '当前浏览器不支持调用摄像头，请换用 Safari、Chrome 或 Edge 打开。',
      errCameraDenied:       '摄像头权限被拒绝。',
      errCameraDeniedHint:   '请在地址栏（锁形/「AA」图标）、微信权限设置或手机系统设置中允许使用相机，再点重试。',
      errCameraNotFound:     '未找到可用的摄像头设备。',
      errCameraNotFoundHint: '请确认设备带有摄像头，且未被其他应用占用。',
      errCameraBusy:         '摄像头正被其他应用或页面占用。',
      errCameraBusyHint:     '请先关闭占用摄像头的其他应用或标签页，再点重试。',
      errSpine:              '鲸鲸动画未能准备就绪，请点重试。',
      errArGeneric:          '未能开启摄像头，请检查摄像头权限后点重试。',
      copyright:             '© 鲸鲸工作室 · 关于《鲸落港》',
      copyrightLine1:        '鲸落港 · Whalefall Haven',
      creditStudio:          '© 鲸鲸工作室 Whaley Studio',
      creditArt:             '美术 Tworain',
      creditDev:             '程序 Billiton',
      steamTitle:            '在 Steam 查看《鲸落港》',
      steamDesc:             '了解游戏详情或加入愿望单',
      heyboxTitle:           '在小黑盒查看《鲸落港》',
      heyboxDesc:            '查看游戏介绍、动态与社区讨论',
    },
    en: {
      pageTitle:             'Whalefall Haven · Whaley AR',
      whaleyAlt:             'Whaley smiling while holding a small cube',
      whaleyPoke:            'Poke Whaley',
      titleMain:             'Whalefall Haven',
      titleSub:              '鲸落港',
      instruction:           'Point your camera at your Whaley card',
      cameraHint:            'Camera opens when you tap Start',
      cameraFirstHint:       'First time? Tap Allow when asked for camera access',
      cardGuide:             'Which cards work?',
      cardV4:                'New Whaley cube card',
      cardV4Label:           'New Cube Card',
      cardClassic:           'Classic Whaley card',
      cardClassicLabel:      'Classic Card',
      cardPreviewNote:       'Both sides of the new and classic Whaley cards can be scanned.',
      cardStripNote:         'Both sides work',
      arControls:            'AR controls',
      arStatusSearching:     'Scanning for your Whaley card',
      arStatusFound:         'Whaley found',
      arStatusReady:         'Whaley is ready — tap Whaley or press Poke Whaley',
      arStatusGreeting:      'Playing Whaley animation',
      exitAr:                'Exit AR',
      peekCards:             'View scannable cards',
      hideCards:             'Hide cards',
      greetWhaley:           'Poke Whaley',
      cameraStopped:         'Camera off. Tap Start anytime.',
      startupCancelled:      'Cancelled. Tap Start anytime.',
      btnReady:              'Start',
      btnLoading:            'Loading…',
      btnCancel:             'Cancel',
      btnRetry:              'Retry',
      btnReload:             'Reload',
      runtimeLoading:        'Downloading AR & Whaley (1/3)…',
      modelPreparing:        'Waking Whaley up (2/3)…',
      arLoading:             'Opening camera (3/3)…',
      arLoadingFirst:        'Tap Allow to grant camera access (3/3)…',
      videoPlayBlocked:      'Low Power Mode paused the camera preview — tap anywhere to continue.',
      errRuntime:            'Could not download AR components. Check your connection and tap Retry.',
      errRuntimeReload:      'AR components failed to start. Check your connection and reload.',
      errRuntimeTimeout:     'AR components timed out on a slow connection. Reload to try again.',
      errAssets:             'Could not download Whaley. Check your connection and tap Retry.',
      errAssetTimeout:       'Whaley took too long to load. Check your connection and tap Retry.',
      errArReload:           'Camera tracking failed to initialize. Reload the page to try again.',
      errSceneTimeout:       'The AR view was not ready in time. Tap Retry.',
      errStartTimeout:       'Camera startup timed out. Reload and allow camera access.',
      errSecureContext:      'Camera AR requires a secure HTTPS link. Open the official link to continue.',
      errUnsupportedCamera:  'This browser cannot access the camera. Try opening in Safari, Chrome, or Edge.',
      errCameraDenied:       'Camera permission was denied.',
      errCameraDeniedHint:   'Allow Camera access in your browser bar, in-app permissions, or device Settings, then tap Retry.',
      errCameraNotFound:     'No camera device found.',
      errCameraNotFoundHint: 'Make sure your device has a working camera and no other app is using it.',
      errCameraBusy:         'Camera is already in use.',
      errCameraBusyHint:     'Close any other app or browser tab using the camera, then tap Retry.',
      errSpine:              'Whaley could not wake up right now. Tap Retry.',
      errArGeneric:          'Could not start the camera. Check camera permissions and tap Retry.',
      copyright:             '© Whaley Studio · About Whalefall Haven',
      copyrightLine1:        'Whalefall Haven · 鲸落港',
      creditStudio:          '© Whaley Studio',
      creditArt:             'Art: Tworain',
      creditDev:             'Dev: Billiton',
      steamTitle:            'Whalefall Haven on Steam',
      steamDesc:             'View game details or add to your wishlist',
      heyboxTitle:           'Whalefall Haven on Heybox (小黑盒)',
      heyboxDesc:            'Game updates and community posts',
    },
  };

  /* ───────────────────────────────────────────
     FONTS
     Web fonts are loaded via the Adobe Fonts (Typekit) snippet in
     index.html <head> (kit oep4rkz → "lxgw-wenkai-tc"). This module no
     longer fetches any fonts itself.
  ─────────────────────────────────────────── */

  /* ───────────────────────────────────────────
     LANG DETECTION
  ─────────────────────────────────────────── */
  function detectLang() {
    var saved = _store.get('whaley-lang');
    if (saved === 'zh' || saved === 'en') return saved;
    var nav = (navigator.language || navigator.userLanguage || 'zh').toLowerCase();
    return nav.startsWith('zh') ? 'zh' : 'en';
  }

  /* ───────────────────────────────────────────
     DOM RENDERER
  ─────────────────────────────────────────── */
  var _lang = 'zh';

  function t(key) {
    return (STRINGS[_lang] && STRINGS[_lang][key]) ||
           (STRINGS['zh'][key]) ||
           key;
  }

  function applyToDOM() {
    // data-i18n → textContent (safe DOM text sink; never innerHTML)
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });

    document.querySelectorAll('[data-i18n-alt]').forEach(function (el) {
      el.alt = t(el.dataset.i18nAlt);
    });
    document.querySelectorAll('[data-i18n-label]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    });

    // Keep sibling-script subtitle lang aligned with the opposite script
    document.querySelectorAll('[data-i18n-lang-alt]').forEach(function (el) {
      el.setAttribute('lang', _lang === 'zh' ? 'en' : 'zh-CN');
    });

    // Sync html[lang] and document.title so screen readers and browser tabs stay aligned
    document.documentElement.lang = _lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('pageTitle');

    // Sync lang toggle active state
    document.querySelectorAll('.lang-btn').forEach(function (btn) {
      var isActive = btn.dataset.lang === _lang;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
  }

  /* ───────────────────────────────────────────
     PUBLIC API
  ─────────────────────────────────────────── */
  function setLang(lang) {
    if (!STRINGS[lang]) return;
    _lang = lang;
    _store.set('whaley-lang', lang);
    applyToDOM();
  }

  function getLang() { return _lang; }

  /**
   * init() — call once on DOMContentLoaded.
   * Applies strings immediately. Web fonts are loaded by the Adobe Fonts
   * (Typekit) snippet in index.html <head>, so no font loading happens here.
   */
  function init() {
    _lang = detectLang();
    applyToDOM();
  }

  /* ───────────────────────────────────────────
     LANG SWITCHER INJECTION
  ─────────────────────────────────────────── */
  function injectSwitcher() {
    if (document.getElementById('lang-switcher')) return;

    var sw = document.createElement('div');
    sw.id = 'lang-switcher';
    // role="group" + aria-label makes the switcher announced as a unit
    sw.setAttribute('role', 'group');
    sw.setAttribute('aria-label', 'Language / 语言');

    function makeLangBtn(code, text, label, langTag) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lang-btn';
      btn.dataset.lang = code;
      btn.setAttribute('lang', langTag);
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = text;
      return btn;
    }

    var sep = document.createElement('span');
    sep.className = 'lang-sep';
    sep.setAttribute('aria-hidden', 'true');

    sw.append(
      makeLangBtn('zh', '中', '切换到中文', 'zh-CN'),
      sep,
      makeLangBtn('en', 'EN', 'Switch to English', 'en')
    );

    sw.addEventListener('click', function (e) {
      var btn = e.target.closest('.lang-btn');
      if (btn) setLang(btn.dataset.lang);
    });

    var overlay = document.getElementById('ui-overlay');
    if (overlay) overlay.appendChild(sw);

    // Sync pressed state immediately
    applyToDOM();
  }

  /* ───────────────────────────────────────────
     EARLY LANG SNIPPET
     Paste this as a plain <script> in <head> BEFORE
     any other scripts. Prevents flash of wrong lang.
  ─────────────────────────────────────────── */
  var EARLY_LANG_SNIPPET = [
    '(function(){',
    '  try{',
    '    var s=localStorage.getItem("whaley-lang");',
    '    var l=(s==="zh"||s==="en")?s:',
    '          (navigator.language||"zh").toLowerCase().startsWith("zh")?"zh":"en";',
    '    document.documentElement.lang=l==="zh"?"zh-CN":"en";',
    '  }catch(_){}',
    '})();',
  ].join('\n');

  /* expose */
  global.WhaleyI18n = {
    init:             init,
    setLang:          setLang,
    getLang:          getLang,
    t:                t,
    injectSwitcher:   injectSwitcher,
    EARLY_LANG_SNIPPET: EARLY_LANG_SNIPPET,
  };

}(window));
