import * as THREE from 'three';
import * as spine from 'spine-threejs';
import { Controller } from 'mindar-image';
import { decodeTexture, startupError } from './startup.js?v=7';
import {
  attachAndStartVideo,
  createCameraVideo,
  requestCameraStream,
  stopCameraVideo,
} from './video-helper.js?v=7';

const TARGET_SPECS = [
  { index: 0, mirror: false }, // classic front
  { index: 1, mirror: true  }, // classic back
  { index: 2, mirror: false }, // v4 cube front
  { index: 3, mirror: true  }, // v4 cube back
];

const INVISIBLE_MATRIX = new THREE.Matrix4().set(
  0, 0, 0, 0,
  0, 0, 0, 0,
  0, 0, 0, 0,
  0, 0, 0, 0,
);

// Construct once. Camera retries reuse these decoded assets, renderer, and Spine mesh.
export async function createExperience(container, assets, onError = () => {}, onTracking = () => {}, onVideoBlocked = () => {}) {
  let atlas, skeletonMesh;
  try {
    const image = await decodeTexture(assets.texture);
    atlas = new spine.TextureAtlas(assets.atlas);
    if (atlas.pages.length !== 1 || atlas.pages[0].name !== 'Whaley.png') {
      throw new Error('Unexpected Whaley texture atlas');
    }
    atlas.pages[0].setTexture(new spine.ThreeJsTexture(image, false));
    const reader = new spine.SkeletonJson(new spine.AtlasAttachmentLoader(atlas));
    const skeletonData = reader.readSkeletonData(assets.skeleton);
    skeletonMesh = new spine.SkeletonMesh({
      skeletonData,
      zOffset: 0.00001,
      materialFactory: parameters => new THREE.MeshBasicMaterial({
        ...parameters,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    });
    // Sit flush on the card plane (tiny +Z avoids parallax floating & rotational wobble).
    skeletonMesh.position.set(0, 0, 0.01);
    skeletonMesh.frustumCulled = false;
    // Enable Spine automatic frame blending (crossfade) between animation clips.
    skeletonMesh.state.data.defaultMix = 0.2;
  } catch (error) {
    skeletonMesh?.dispose();
    atlas?.dispose();
    console.error('Whaley model:', error);
    throw error.key ? error : startupError('errSpine');
  }

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.hidden = true;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const anchors = TARGET_SPECS.map(spec => {
    const group = new THREE.Group();
    group.visible = false;
    group.matrixAutoUpdate = false;
    group.matrix.copy(INVISIBLE_MATRIX);
    scene.add(group);
    return {
      ...spec,
      group,
      postMatrix: null,
      poseReady: false,
      curPos: new THREE.Vector3(),
      curQuat: new THREE.Quaternion(),
      curScale: new THREE.Vector3(),
      rawPos: new THREE.Vector3(),
      rawQuat: new THREE.Quaternion(),
      rawScale: new THREE.Vector3(),
    };
  });

  // MindAR consumes the already-downloaded target blob, avoiding a network wait
  // after camera permission is granted. Keep the object URL alive for retries.
  const targetUrl = URL.createObjectURL(assets.target);
  const visible = anchors.map(() => false);
  let controller = null, video = null, rafId = 0, lastFrameTime = 0;
  let activeTarget = null, isAnimating = false, greeting = false, started = false, poisoned = false, pending;
  let session = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tempMatrix = new THREE.Matrix4();

  const report = () => onTracking({
    visible: started && activeTarget !== null,
    interactive: started && activeTarget !== null && !isAnimating,
    greeting,
  });

  const setupMarker = (anchor, [markerWidth, markerHeight]) => {
    const position = new THREE.Vector3(
      markerWidth / 2,
      markerWidth / 2 + (markerHeight - markerWidth) / 2,
      0,
    );
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3(markerWidth, markerWidth, markerWidth);
    anchor.postMatrix = new THREE.Matrix4().compose(position, quaternion, scale);
  };

  const queueIdleTired = () => {
    const entry = skeletonMesh.state.addAnimation(0, 'Idle_tired', true, 0);
    entry.listener = {
      start: () => {
        if (activeTarget === null) return;
        isAnimating = false;
        greeting = false;
        report();
      },
    };
  };

  const idle = (afterGreeting = false) => {
    greeting = afterGreeting;
    if (reducedMotion.matches && !afterGreeting) {
      skeletonMesh.state.setAnimation(0, 'Idle_tired', true);
      skeletonMesh.update(0);
      isAnimating = false;
      report();
      return;
    }
    isAnimating = true;
    skeletonMesh.state.setAnimation(0, 'idle_adv', false);
    queueIdleTired();
    report();
  };

  const selectTarget = () => {
    const nextIndex = visible.indexOf(true);
    const next = nextIndex === -1 ? null : nextIndex;
    if (next === activeTarget) return;
    activeTarget = next;
    skeletonMesh.removeFromParent();
    if (next === null) {
      skeletonMesh.state.clearTracks();
      skeletonMesh.skeleton.setToSetupPose();
      isAnimating = false;
      greeting = false;
      report();
      return;
    }
    anchors[next].group.add(skeletonMesh);
    skeletonMesh.scale.set(anchors[next].mirror ? -0.0005 : 0.0005, 0.0005, 0.0005);
    idle();
  };

  const setTargetVisible = (index, isFound, worldMatrix = null) => {
    const anchor = anchors[index];
    if (!anchor) return;
    anchor.group.visible = isFound;
    if (isFound && worldMatrix && anchor.postMatrix) {
      tempMatrix.fromArray(worldMatrix).multiply(anchor.postMatrix);
      tempMatrix.decompose(anchor.rawPos, anchor.rawQuat, anchor.rawScale);
      if (!anchor.poseReady) {
        anchor.curPos.copy(anchor.rawPos);
        anchor.curQuat.copy(anchor.rawQuat);
        anchor.curScale.copy(anchor.rawScale);
        anchor.poseReady = true;
      } else {
        // Adaptive pose smoothing + stationary deadzone: hold steady on a still card,
        // track smoothly when the user deliberately moves the card or phone.
        const markerUnit = Math.max(anchor.rawScale.x, 1);
        const relPos = anchor.curPos.distanceTo(anchor.rawPos) / markerUnit;
        const rotDelta = anchor.curQuat.angleTo(anchor.rawQuat);
        const scaleDelta = Math.abs(anchor.curScale.x - anchor.rawScale.x) / markerUnit;
        const motion = Math.max(relPos * 12, rotDelta * 4, scaleDelta * 8);
        const alpha = (relPos < 0.005 && rotDelta < 0.01 && scaleDelta < 0.005)
          ? 0.06
          : Math.min(0.65, Math.max(0.16, motion));
        anchor.curPos.lerp(anchor.rawPos, alpha);
        anchor.curQuat.slerp(anchor.rawQuat, alpha);
        anchor.curScale.lerp(anchor.rawScale, alpha);
      }
      anchor.group.matrix.compose(anchor.curPos, anchor.curQuat, anchor.curScale);
    } else if (!isFound) {
      anchor.poseReady = false;
      anchor.group.matrix.copy(INVISIBLE_MATRIX);
    }
    if (visible[index] !== isFound) {
      visible[index] = isFound;
      selectTarget();
    }
  };

  const resize = () => {
    if (!video || !controller || !video.videoWidth || !video.videoHeight) return;
    video.setAttribute('width', video.videoWidth);
    video.setAttribute('height', video.videoHeight);

    const containerWidth = container.clientWidth || window.innerWidth;
    const containerHeight = container.clientHeight || window.innerHeight;
    if (!containerWidth || !containerHeight) return;

    let vw, vh;
    const videoRatio = video.videoWidth / video.videoHeight;
    const containerRatio = containerWidth / containerHeight;
    if (videoRatio > containerRatio) {
      vh = containerHeight;
      vw = vh * videoRatio;
    } else {
      vw = containerWidth;
      vh = vw / videoRatio;
    }

    const proj = controller.getProjectionMatrix();
    const inputRatio = controller.inputWidth / controller.inputHeight;
    const inputAdjust = inputRatio > containerRatio
      ? video.videoWidth / controller.inputWidth
      : video.videoHeight / controller.inputHeight;
    const videoDisplayHeight = inputRatio > containerRatio
      ? containerHeight * inputAdjust
      : (containerWidth / controller.inputWidth * controller.inputHeight) * inputAdjust;
    const fovAdjust = containerHeight / videoDisplayHeight;

    camera.fov = 2 * Math.atan((1 / proj[5]) * fovAdjust) * 180 / Math.PI;
    camera.near = proj[14] / (proj[10] - 1.0);
    camera.far = proj[14] / (proj[10] + 1.0);
    camera.aspect = containerWidth / containerHeight;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(containerWidth, containerHeight, false);

    video.style.top = (-(vh - containerHeight) / 2) + 'px';
    video.style.left = (-(vw - containerWidth) / 2) + 'px';
    video.style.width = vw + 'px';
    video.style.height = vh + 'px';
  };
  window.addEventListener('resize', resize);

  const stepAnimation = deltaMs => {
    if (!started || activeTarget === null) return;
    if (!reducedMotion.matches || greeting) {
      skeletonMesh.update(Math.min(Math.max(deltaMs || 0, 0), 50) / 1000);
      skeletonMesh.traverse(child => { child.frustumCulled = false; });
    }
  };

  const renderFrame = now => {
    if (!started) return;
    rafId = requestAnimationFrame(renderFrame);
    const deltaMs = lastFrameTime ? now - lastFrameTime : 0;
    lastFrameTime = now;
    stepAnimation(deltaMs);
    renderer.render(scene, camera);
  };

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDown;
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', event => {
    pointerDown = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointercancel', () => { pointerDown = null; });

  function greet() {
    if (!started || activeTarget === null || isAnimating) return;
    isAnimating = true;
    greeting = true;
    // Play See -> idle_adv x2 -> Idle_tired with Spine crossfade blending.
    skeletonMesh.state.setAnimation(0, 'See', false);
    skeletonMesh.state.addAnimation(0, 'idle_adv', false, 0);
    skeletonMesh.state.addAnimation(0, 'idle_adv', false, 0);
    queueIdleTired();
    report();
  }

  canvas.addEventListener('pointerup', event => {
    const down = pointerDown;
    pointerDown = null;
    if (!down || down.id !== event.pointerId || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 12) return;
    if (activeTarget === null || isAnimating || (event.pointerType === 'touch' && !event.isPrimary)) return;
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    if (!raycaster.intersectObject(skeletonMesh, true).length) return;
    if (!reducedMotion.matches) {
      const ripple = document.createElement('span');
      ripple.className = 'ar-tap-ripple';
      ripple.setAttribute('aria-hidden', 'true');
      ripple.style.left = event.clientX + 'px';
      ripple.style.top = event.clientY + 'px';
      document.body.appendChild(ripple);
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
    }
    greet();
  });

  function cleanup() {
    session++;
    started = false;
    onVideoBlocked(false);
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameTime = 0;
    visible.fill(false);
    anchors.forEach(anchor => {
      anchor.poseReady = false;
      anchor.group.visible = false;
      anchor.group.matrix.copy(INVISIBLE_MATRIX);
    });
    selectTarget();
    renderer.clear();
    canvas.hidden = true;
    try { controller?.stopProcessVideo(); } catch (_) { /* Already stopped. */ }
    try { controller?.dispose(); } catch (_) { /* Partially initialized. */ }
    controller = null;
    if (video) {
      stopCameraVideo(video);
      video = null;
    }
  }

  function mapError(error) {
    if (controller) {
      poisoned = true;
      return startupError('errArReload', true, '', error);
    }
    if (error?.name === 'NotAllowedError') return startupError('errCameraDenied', false, 'errCameraDeniedHint', error);
    if (error?.name === 'NotFoundError') return startupError('errCameraNotFound', false, 'errCameraNotFoundHint', error);
    if (error?.name === 'NotReadableError' || error?.name === 'AbortError') {
      return startupError('errCameraBusy', false, 'errCameraBusyHint', error);
    }
    return startupError('errArGeneric', false, '', error);
  }

  function start(timeout = 45000) {
    if (poisoned) return Promise.reject(startupError('errStartTimeout', true));
    if (started) return Promise.resolve();
    if (pending) return pending;

    const currentSession = ++session;
    pending = new Promise((resolve, reject) => {
      let settled = false;
      const finish = error => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) { cleanup(); reject(error); }
        else { resolve(); }
      };
      const timer = setTimeout(() => {
        poisoned = true;
        finish(startupError('errStartTimeout', true));
      }, timeout);

      (async () => {
        let localVideo = null;
        try {
          localVideo = createCameraVideo(container);
          video = localVideo;
          const stream = await requestCameraStream({
            audio: false,
            video: { facingMode: 'environment' },
          });
          if (poisoned || currentSession !== session) {
            stream.getTracks().forEach(track => track.stop());
            stopCameraVideo(localVideo);
            return;
          }
          const ready = await attachAndStartVideo(localVideo, stream, {
            onPlayBlocked: () => {
              if (poisoned || currentSession !== session) return;
              onVideoBlocked(true);
              localVideo.addEventListener('playing', () => onVideoBlocked(false), { once: true });
            },
          });
          if (!ready || poisoned || currentSession !== session) {
            if (!settled) finish(startupError('errArGeneric'));
            return;
          }
          onVideoBlocked(false);

          const nextController = new Controller({
            inputWidth: localVideo.videoWidth,
            inputHeight: localVideo.videoHeight,
            maxTrack: 1,
            filterMinCF: 0.00005,
            filterBeta: 0.0005,
            warmupTolerance: 4,
            missTolerance: 8,
            onUpdate: data => {
              if (!started || currentSession !== session || data.type !== 'updateMatrix') return;
              setTargetVisible(data.targetIndex, data.worldMatrix !== null, data.worldMatrix);
            },
          });
          controller = nextController;
          resize();

          const { dimensions } = await nextController.addImageTargets(targetUrl);
          if (poisoned || currentSession !== session) return;
          for (const anchor of anchors) {
            if (anchor.index < dimensions.length) setupMarker(anchor, dimensions[anchor.index]);
          }
          await nextController.dummyRun(localVideo);
          if (poisoned || currentSession !== session) return;

          started = true;
          canvas.hidden = false;
          lastFrameTime = 0;
          rafId = requestAnimationFrame(renderFrame);
          nextController.processVideo(localVideo);
          finish();
        } catch (error) {
          if (currentSession === session) finish(mapError(error));
        }
      })();
    }).finally(() => { pending = undefined; });

    return pending;
  }

  // Lightweight testing hook (mirrors previous A-Frame DOM inspection hooks).
  container._whaley = {
    anchors,
    skeletonMesh,
    setTargetVisible,
    stepAnimation,
    failNextResize: () => {
      const orig = resize;
      window.removeEventListener('resize', orig);
      controller = controller || {};
    },
  };

  return { start, stop: cleanup, greet };
}
