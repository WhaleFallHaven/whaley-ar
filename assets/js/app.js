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
  const progressFill = progress.querySelector('.load-fill');
  const stage = loading.querySelector('p');
  const errorBox = document.getElementById('error-message');
  const errorTitle = document.getElementById('error-title');
  const errorHint = document.getElementById('error-hint');
  const cameraNote = document.querySelector('.camera-note');
  const hud = document.getElementById('ar-hud');
  const exitButton = document.getElementById('exit-ar');
  const cardPeekButton = document.getElementById('ar-card-peek');
  const cardStrip = document.getElementById('ar-card-strip');
  const greetButton = document.getElementById('greet-whaley');
  let inAR = false, lostTimer;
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
    progress.setAttribute('aria-valuemax', String(total));
    progress.setAttribute('aria-valuenow', String(step));
    progressFill.style.width = `${Math.round((step / total) * 100)}%`;
    loading.hidden = false;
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
  }
  tab.addEventListener('click', () => toggleDrawer(!drawer.classList.contains('expanded')));
  drawerBackdrop.addEventListener('click', () => toggleDrawer(false));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (drawer.classList.contains('expanded')) {
      toggleDrawer(false);
      tab.focus();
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
    mascot.addEventListener('click', () => {
      overlay.classList.remove('is-resting');
      if (reducedMotion.matches) return;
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

  function trackingChanged({ visible, interactive, greeting }) {
    clearTimeout(lostTimer);
    greetButton.disabled = !interactive;
    greetButton.setAttribute('aria-disabled', String(!interactive));
    greetButton.setAttribute('aria-busy', String(greeting));
    greetButton.hidden = !visible;
    cardPeekButton.hidden = visible;
    if (visible) {
      toggleCardPeek(false);
      hud.dataset.tracking = greeting ? 'greeting' : interactive ? 'ready' : 'found';
    } else {
      // Small tracking flickers should not immediately flash the scan reticle back on.
      lostTimer = setTimeout(() => { hud.dataset.tracking = 'searching'; }, 650);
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

  let helpers, loadAssets, preparation, runtime, starting = false, reload = false;
  const arStage = document.getElementById('ar-stage');
  const fail = error => {
    console.error('Whaley startup:', error);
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
    setButton(reload ? 'btnReload' : 'btnRetry', false, reload ? 'reload' : 'retry');
    showAR(false, inAR);
  };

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
          import('./startup.js?v=3'),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(makeError('errRuntimeTimeout', true)), 30000);
          }),
        ]);
      } catch (error) {
        throw error.key ? error : makeError('errRuntimeReload', true);
      } finally { clearTimeout(timer); }
      loadAssets = loadAssets || helpers.createAssetLoader();
      const assetsPromise = loadAssets();
      const modulePromise = helpers.withTimeout(import('./ar.js?v=3'), 30000,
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
      setStage('modelPreparing', 2, 3);
      const onVideoBlocked = blocked => {
        if (!starting) return;
        setStage(blocked ? 'videoPlayBlocked' : (isFirstCamera ? 'arLoadingFirst' : 'arLoading'), 3, 3);
      };
      try { runtime = await ar.createExperience(arStage, assets, fail, trackingChanged, onVideoBlocked); }
      catch (error) {
        // A successful HTTP response can still contain a corrupt image/atlas.
        // Do not make Retry reuse bytes that failed decoding or model validation.
        loadAssets = undefined;
        throw error;
      }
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
    starting = true;
    overlay.classList.remove('is-resting');
    clearError();
    syncCameraNote();
    setButton('btnLoading', true);
    try {
      const experience = await prepare();
      setStage(isFirstCamera ? 'arLoadingFirst' : 'arLoading', 3, 3);
      await experience.start();
      markCameraGranted();
      loading.hidden = true;
      hud.dataset.tracking = 'searching';
      showAR(true);
    } catch (error) { fail(error); }
    finally { starting = false; }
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
}());
