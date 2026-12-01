/* The usable page shell must not depend on any AR or font CDN. */
(function () {
  'use strict';
  WhaleyI18n.init();
  WhaleyI18n.injectSwitcher();
  const t = key => WhaleyI18n.t(key);
  const overlay = document.getElementById('ui-overlay');
  const mascot = document.getElementById('whaley-mascot');
  const normalInterface = document.getElementById('normal-interface');
  const button = document.getElementById('start-button');
  const loading = document.getElementById('loading-indicator');
  const progress = document.getElementById('loading-progress');
  const stage = document.getElementById('loading-stage');
  const cancelStartButton = document.getElementById('cancel-start');
  const errorBox = document.getElementById('error-message');
  const errorTitle = document.getElementById('error-title');
  const errorHint = document.getElementById('error-hint');
  const cameraNote = document.querySelector('.camera-note');
  const hud = document.getElementById('ar-hud');
  const arStatus = document.getElementById('ar-status');
  const exitButton = document.getElementById('exit-ar');
  const cardPeekButton = document.getElementById('ar-card-peek');
  const cardStrip = document.getElementById('ar-card-strip');
  const greetButton = document.getElementById('greet-whaley');
  let inAR = false, lostTimer, arTrackingState = '', startToken = 0;
  const CAMERA_SEEN_KEY = 'whaley-camera-granted';
  let isFirstCamera = true;
  try { isFirstCamera = localStorage.getItem(CAMERA_SEEN_KEY) !== '1'; } catch (_) {}
  const markCameraGranted = () => {
    isFirstCamera = false;
    try { localStorage.setItem(CAMERA_SEEN_KEY, '1'); } catch (_) {}
  };
  const translate = (element, key) => {
    element.dataset.i18n = key;
    element.textContent = t(key);
  };
  const syncCameraNote = () => translate(cameraNote, isFirstCamera ? 'cameraFirstHint' : 'cameraHint');
  syncCameraNote();
  if (isFirstCamera && navigator.permissions && typeof navigator.permissions.query === 'function') {
    navigator.permissions.query({ name: 'camera' }).then(status => {
      if (status.state === 'granted') {
        markCameraGranted();
        if (!inAR && cameraNote.dataset.i18n === 'cameraFirstHint') syncCameraNote();
      }
    }).catch(() => {});
  }
  const makeError = (key, requiresReload = false, hintKey = '') =>
    Object.assign(new Error(key), { key, requiresReload, hintKey });
  const setButton = (key, busy, state = '') => {
    translate(button, key);
    button.disabled = busy;
    button.setAttribute('aria-disabled', String(busy));
    button.setAttribute('aria-busy', String(busy));
    if (state) button.dataset.state = state;
    else delete button.dataset.state;
  };
  const setStage = (key, step = 1, total = 3) => {
    translate(stage, key);
    progress.max = total;
    progress.value = step;
    loading.hidden = false;
    cancelStartButton.hidden = false;
  };
  const clearError = () => {
    normalInterface.classList.remove('has-error');
    errorBox.hidden = true;
    errorHint.hidden = true;
    delete errorTitle.dataset.i18n;
    delete errorHint.dataset.i18n;
    errorTitle.textContent = '';
    errorHint.textContent = '';
  };

  const drawer = document.getElementById('copyright-drawer');
  const drawerBackdrop = document.getElementById('drawer-backdrop');
  const tab = document.getElementById('copyright-tab');
  const drawerContent = document.getElementById('copyright-content');
  function toggleDrawer(open) {
    if (open) toggleCardPeek(false);
    if (!open && drawerContent.contains(document.activeElement)) tab.focus();
    drawer.classList.toggle('expanded', open);
    drawerBackdrop.hidden = !open;
    tab.setAttribute('aria-expanded', String(open));
    drawerContent.inert = !open;
    drawerContent.setAttribute('aria-hidden', String(!open));
    // Keep background views non-interactive while the bottom sheet overlays them.
    const activeBackdropTarget = inAR ? hud : overlay;
    activeBackdropTarget.inert = open;
    activeBackdropTarget.setAttribute('aria-hidden', String(open));
  }
  tab.addEventListener('click', () => toggleDrawer(!drawer.classList.contains('expanded')));
  drawerBackdrop.addEventListener('click', () => toggleDrawer(false));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (drawer.classList.contains('expanded')) {
      toggleDrawer(false);
      tab.focus();
    } else if (starting) {
      cancelStartup();
    } else if (inAR) {
      if (!cardStrip.hidden) {
        toggleCardPeek(false);
        cardPeekButton.focus();
      } else {
        exitAR();
      }
    }
  });
  // Measure only the collapsed tab so expanding the bottom sheet overlays the
  // splash cleanly instead of shrinking or clipping <main>.
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--drawer-height', tab.offsetHeight + 'px');
  }).observe(tab);
  if (mascot) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let pokeTimer;
    mascot.addEventListener('click', () => {
      overlay.classList.remove('is-resting');
      if (reducedMotion.matches) {
        clearTimeout(pokeTimer);
        mascot.classList.add('is-poked');
        pokeTimer = setTimeout(() => mascot.classList.remove('is-poked'), 420);
        return;
      }
      mascot.classList.remove('is-waving');
      void mascot.offsetWidth;
      mascot.classList.add('is-waving');
      const spark = document.createElement('span');
      spark.className = 'whaley-spark';
      spark.setAttribute('aria-hidden', 'true');
      mascot.parentElement.appendChild(spark);
      spark.addEventListener('animationend', () => spark.remove(), { once: true });
    });
    mascot.addEventListener('animationend', () => mascot.classList.remove('is-waving'));
  }

  document.getElementById('card-guide').addEventListener('toggle', event => {
    if (event.target.open) event.target.querySelectorAll('img[data-src]').forEach(image => {
      if (!image.getAttribute('src')) image.src = image.dataset.src;
    });
  });

  function toggleCardPeek(open) {
    if (open) toggleDrawer(false);
    cardStrip.hidden = !open;
    cardPeekButton.setAttribute('aria-expanded', String(open));
    translate(cardPeekButton, open ? 'hideCards' : 'peekCards');
    if (open) {
      cardStrip.querySelectorAll('img[data-src]').forEach(image => {
        if (!image.getAttribute('src')) image.src = image.dataset.src;
      });
    }
  }
  cardPeekButton.addEventListener('click', () => toggleCardPeek(cardStrip.hidden));

  const AR_STATUS_KEYS = {
    searching: 'arStatusSearching',
    found: 'arStatusFound',
    ready: 'arStatusReady',
    greeting: 'arStatusGreeting',
  };
  function setTrackingState(state) {
    if (arTrackingState === state) return;
    arTrackingState = state;
    hud.dataset.tracking = state;
    if (arStatus && AR_STATUS_KEYS[state]) translate(arStatus, AR_STATUS_KEYS[state]);
  }
  function trackingChanged({ visible, interactive, greeting }) {
    clearTimeout(lostTimer);
    greetButton.disabled = !interactive;
    greetButton.setAttribute('aria-disabled', String(!interactive));
    greetButton.setAttribute('aria-busy', String(greeting));
    greetButton.hidden = !(visible && (interactive || greeting));
    cardPeekButton.hidden = visible;
    if (visible) {
      toggleCardPeek(false);
      setTrackingState(greeting ? 'greeting' : interactive ? 'ready' : 'found');
    } else {
      // Small tracking flickers should not immediately flash the scan reticle back on.
      lostTimer = setTimeout(() => setTrackingState('searching'), 650);
    }
  }
  function showAR(active, focus = true) {
    inAR = active;
    toggleDrawer(false);
    toggleCardPeek(false);
    if (active) {
      greetButton.hidden = true;
      greetButton.disabled = true;
      greetButton.setAttribute('aria-disabled', 'true');
      cardPeekButton.hidden = false;
      hud.hidden = false;
      hud.inert = false;
      hud.setAttribute('aria-hidden', 'false');
      exitButton.focus({ preventScroll: true });
      overlay.inert = true;
      overlay.setAttribute('aria-hidden', 'true');
      overlay.classList.add('hidden');
    } else {
      clearTimeout(lostTimer);
      overlay.inert = false;
      overlay.setAttribute('aria-hidden', 'false');
      overlay.classList.remove('hidden');
      if (focus) button.focus({ preventScroll: true });
      else if (hud.contains(document.activeElement)) document.activeElement.blur();
      hud.inert = true;
      hud.setAttribute('aria-hidden', 'true');
      hud.hidden = true;
    }
  }

  let helpers, loadAssets, forceReloadAssets = false, preparation, runtime, starting = false, reload = false;
  const arStage = document.getElementById('ar-stage');
  const fail = error => {
    console.error('Whaley startup:', error, error?.cause || '');
    reload = Boolean(error.requiresReload);
    translate(errorTitle, error.key || 'errRuntime');
    if (error.hintKey) {
      translate(errorHint, error.hintKey);
      errorHint.hidden = false;
    } else {
      delete errorHint.dataset.i18n;
      errorHint.textContent = '';
      errorHint.hidden = true;
    }
    normalInterface.classList.add('has-error');
    errorBox.hidden = false;
    loading.hidden = true;
    cancelStartButton.hidden = true;
    setButton(reload ? 'btnReload' : 'btnRetry', false, reload ? 'reload' : 'retry');
    showAR(false, inAR);
  };

  function cancelStartup() {
    if (!starting) return;
    startToken++;
    starting = false;
    loading.hidden = true;
    cancelStartButton.hidden = true;
    clearError();
    translate(cameraNote, 'startupCancelled');
    setButton('btnReady', false);
    button.focus({ preventScroll: true });
  }
  cancelStartButton.addEventListener('click', cancelStartup);

  async function prepare() {
    if (runtime) return runtime;
    if (preparation) return preparation;
    preparation = (async () => {
      setStage('runtimeLoading', 1, 3);
      // Catch failed or stalled module imports here so the shell stays usable.
      // Imports cannot be cancelled safely; a timed-out import requires reload.
      let timer;
      try {
        helpers = helpers || await Promise.race([
          import('./startup.js?v=8'),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(makeError('errRuntimeTimeout', true)), 30000);
          }),
        ]);
      } catch (error) {
        throw error.key ? error : makeError('errRuntimeReload', true);
      } finally { clearTimeout(timer); }
      loadAssets = loadAssets || helpers.createAssetLoader(forceReloadAssets ? { cacheMode: 'reload' } : undefined);
      const assetsPromise = loadAssets();
      const modulePromise = helpers.withTimeout(import('./ar.js?v=8'), 30000,
        helpers.startupError('errRuntimeTimeout', true)).catch(error => {
          throw error.key ? error : helpers.startupError('errRuntimeReload', true);
        });
      // Observe every branch immediately, including downloads that finish after
      // another branch fails. A retry never overlaps a previous preparation.
      const results = await Promise.allSettled([modulePromise, assetsPromise]);
      const failures = results.filter(result => result.status === 'rejected');
      if (failures.length) {
        throw (failures.find(result => result.reason.requiresReload) || failures[0]).reason;
      }
      const ar = results[0].value;
      const assets = results[1].value;
      if (starting) setStage('modelPreparing', 2, 3);
      const onVideoBlocked = blocked => {
        if (!starting) return;
        setStage(blocked ? 'videoPlayBlocked' : (isFirstCamera ? 'arLoadingFirst' : 'arLoading'), 3, 3);
      };
      try { runtime = await ar.createExperience(arStage, assets, fail, trackingChanged, onVideoBlocked); }
      catch (error) {
        // A successful HTTP response can still contain a corrupt image/atlas.
        // Do not make Retry reuse bytes that failed decoding or model validation.
        loadAssets = undefined;
        forceReloadAssets = true;
        throw error;
      }
      forceReloadAssets = false;
      return runtime;
    })();
    try { return await preparation; }
    finally { preparation = undefined; }
  }

  button.addEventListener('click', async () => {
    if (reload) { location.reload(); return; }
    if (starting) return;
    if (!window.isSecureContext) {
      fail(makeError('errSecureContext'));
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      fail(makeError('errUnsupportedCamera'));
      return;
    }
    const token = ++startToken;
    starting = true;
    overlay.classList.remove('is-resting');
    clearError();
    syncCameraNote();
    setButton('btnLoading', true);
    try {
      const experience = await prepare();
      if (token !== startToken) return;
      setStage(isFirstCamera ? 'arLoadingFirst' : 'arLoading', 3, 3);
      await experience.start();
      if (token !== startToken) {
        experience.stop();
        return;
      }
      markCameraGranted();
      loading.hidden = true;
      cancelStartButton.hidden = true;
      arTrackingState = '';
      setTrackingState('searching');
      showAR(true);
    } catch (error) {
      if (token !== startToken) return;
      fail(error);
    } finally {
      if (token === startToken) starting = false;
    }
  });

  greetButton.addEventListener('click', () => runtime?.greet());
  function exitAR(focus = true) {
    if (!inAR) return;
    runtime.stop();
    clearError();
    overlay.classList.add('is-resting');
    translate(cameraNote, 'cameraStopped');
    setButton('btnReady', false);
    showAR(false, focus);
  }
  exitButton.addEventListener('click', () => exitAR());
  document.addEventListener('visibilitychange', () => { if (document.hidden) exitAR(false); });
  window.addEventListener('pagehide', () => exitAR(false));

  // Opt-in startup: Start is immediately actionable and nothing downloads until tapped.
  setButton('btnReady', false);

  // Register lightweight runtime-only Service Worker so repeat card scans use
  // local cache (~0 VPS bandwidth) without pre-downloading any AR assets.
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }, { once: true });
  }
}());
