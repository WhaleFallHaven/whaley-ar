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
  const hintToggle = document.getElementById('toggle-hints');
  const hint = document.getElementById('ar-hint');
  const cardPeekButton = document.getElementById('ar-card-peek');
  const cardStrip = document.getElementById('ar-card-strip');
  const greetButton = document.getElementById('greet-whaley');
  let inAR = false, lostTimer, hintState = '', hasSeenWhaley = false;
  const translate = (element, key) => {
    element.dataset.i18n = key;
    element.textContent = t(key);
  };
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

  function setHint(state) {
    if (hintState === state) return;
    hintState = state;
    hud.dataset.tracking = state;
    const keys = { searching: 'hintScan', found: 'hintFound', ready: 'hintTap', greeting: 'hintGreeting', lost: 'hintLost' };
    translate(document.getElementById('ar-hint-title'), keys[state]);
    translate(document.getElementById('ar-hint-detail'), keys[state] + 'Detail');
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
      hasSeenWhaley = true;
      setHint(greeting ? 'greeting' : interactive ? 'ready' : 'found');
    } else {
      // Small tracking flickers should not repeatedly announce "lost".
      lostTimer = setTimeout(() => setHint(hasSeenWhaley ? 'lost' : 'searching'), 650);
    }
  }
  hintToggle.addEventListener('click', () => {
    hint.hidden = !hint.hidden;
    if (hint.hidden) toggleCardPeek(false);
    hud.classList.toggle('hints-hidden', hint.hidden);
    hintToggle.setAttribute('aria-expanded', String(!hint.hidden));
    translate(hintToggle, hint.hidden ? 'showHints' : 'hideHints');
  });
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
      drawer.inert = true;
      drawer.hidden = true;
    } else {
      clearTimeout(lostTimer);
      overlay.inert = false;
      overlay.setAttribute('aria-hidden', 'false');
      overlay.classList.remove('hidden');
      drawer.hidden = false;
      drawer.inert = false;
      if (focus) button.focus({ preventScroll: true });
      else if (hud.contains(document.activeElement)) document.activeElement.blur();
      hud.inert = true;
      hud.setAttribute('aria-hidden', 'true');
      hud.hidden = true;
    }
  }

  let helpers, loadAssets, preparation, runtime, scene, starting = false, reload = false;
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
          import('./startup.js'),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(makeError('errRuntimeTimeout', true)), 30000);
          }),
        ]);
      } catch (error) {
        throw error.key ? error : makeError('errRuntimeReload', true);
      } finally { clearTimeout(timer); }
      loadAssets = loadAssets || helpers.createAssetLoader();
      const assetsPromise = loadAssets();
      const dependenciesPromise = (async () => {
        await helpers.loadScript('https://aframe.io/releases/1.7.0/aframe.min.js', () => Boolean(window.AFRAME));
        await helpers.loadScript('https://cdn.jsdelivr.net/gh/BillyPung/mind-ar-js@8d19153/mindar-image-aframe.prod.js',
          () => Boolean(window.AFRAME.components['mindar-image']));
      })();
      const modulePromise = helpers.withTimeout(import('./ar.js'), 30000,
        helpers.startupError('errRuntimeTimeout', true)).catch(error => {
          throw error.key ? error : helpers.startupError('errRuntimeReload', true);
        });
      // Observe every branch immediately, including downloads that finish after
      // another branch fails. A retry never overlaps a previous preparation.
      const results = await Promise.allSettled([dependenciesPromise, modulePromise, assetsPromise]);
      const failures = results.filter(result => result.status === 'rejected');
      if (failures.length) {
        throw (failures.find(result => result.reason.requiresReload) || failures[0]).reason;
      }
      const ar = results[1].value;
      const assets = results[2].value;
      setStage('modelPreparing', 2, 3);
      if (!scene) {
        const fragment = document.getElementById('ar-scene-template').content.cloneNode(true);
        scene = fragment.querySelector('a-scene');
        document.body.appendChild(fragment);
      }
      await helpers.waitForScene(scene);
      if (!scene.systems['mindar-image-system']) throw helpers.startupError('errRuntimeReload', true);
      const onVideoBlocked = blocked => {
        if (!starting) return;
        setStage(blocked ? 'videoPlayBlocked' : 'arLoading', 3, 3);
      };
      try { runtime = await ar.createExperience(scene, assets, fail, trackingChanged, onVideoBlocked); }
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
    translate(cameraNote, 'cameraHint');
    setButton('btnLoading', true);
    try {
      const experience = await prepare();
      setStage('arLoading', 3, 3);
      await experience.start();
      loading.hidden = true;
      hasSeenWhaley = false;
      setHint('searching');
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
