// Camera video helpers adapted from BillyPung/mind-ar-js@8d19153
// Verified on real iOS Safari and iOS WeChat WKWebView.

const isWeChatBrowser = () => {
  if (typeof navigator === 'undefined') return false;
  return /micromessenger/i.test(navigator.userAgent || '');
};

export function createCameraVideo(container) {
  const video = document.createElement('video');

  // Set both IDL properties and HTML attributes before attaching srcObject.
  // On iOS Safari / WKWebView (including WeChat), setAttribute('muted', '')
  // alone only sets defaultMuted and can leave video.muted === false.
  video.autoplay = true;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;

  video.setAttribute('autoplay', '');
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('x5-playsinline', '');
  video.setAttribute('x5-video-player-type', 'h5');
  video.setAttribute('x5-video-player-fullscreen', 'false');

  video.style.position = 'absolute';
  video.style.top = '0px';
  video.style.left = '0px';
  video.style.zIndex = '-2';
  video.style.pointerEvents = 'none';
  // Promote the camera video to its own hardware layer so iOS WebKit
  // composites it reliably behind a transparent WebGL canvas.
  video.style.transform = 'translate3d(0, 0, 0)';
  video.style.webkitTransform = 'translate3d(0, 0, 0)';

  container.appendChild(video);
  return video;
}

export async function requestCameraStream(constraints) {
  try {
    return await navigator.mediaDevices.getUserMedia(constraints);
  } catch (err) {
    const canFallback =
      constraints &&
      typeof constraints.video === 'object' &&
      !constraints.video.deviceId &&
      (err?.name === 'OverconstrainedError' || err?.name === 'NotFoundError');

    if (canFallback) {
      return await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    }
    throw err;
  }
}

function tryWeChatBridgePlay(video, timeoutMs = 1500) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      document.removeEventListener('WeixinJSBridgeReady', onBridgeReady, false);
      resolve(ok);
    };

    const invokePlay = () => {
      try {
        if (typeof window !== 'undefined' && window.WeixinJSBridge && typeof window.WeixinJSBridge.invoke === 'function') {
          window.WeixinJSBridge.invoke('getNetworkType', {}, () => {
            video.muted = true;
            video.playsInline = true;
            const p = video.play();
            if (p && typeof p.then === 'function') {
              p.then(() => finish(true)).catch(() => finish(false));
            } else {
              finish(!video.paused);
            }
          });
          return;
        }
      } catch (_) {
        // Fall through to finish(false)
      }
      finish(false);
    };

    const onBridgeReady = () => invokePlay();
    const timer = setTimeout(() => finish(false), timeoutMs);

    if (typeof window !== 'undefined' && window.WeixinJSBridge) {
      invokePlay();
    } else {
      document.addEventListener('WeixinJSBridgeReady', onBridgeReady, false);
    }
  });
}

function armTapToResume(video) {
  if (video._mindarCleanupPlayResume) return;

  const cleanup = () => {
    document.removeEventListener('touchstart', resume, true);
    document.removeEventListener('click', resume, true);
    video.removeEventListener('playing', cleanup);
    video._mindarCleanupPlayResume = null;
  };

  const resume = () => {
    if (!video.isConnected || !video.srcObject) {
      cleanup();
      return;
    }
    video.muted = true;
    video.playsInline = true;
    const p = video.play();
    if (p && typeof p.then === 'function') {
      p.then(cleanup).catch(() => {});
    } else if (!video.paused) {
      cleanup();
    }
  };

  video._mindarCleanupPlayResume = cleanup;
  document.addEventListener('touchstart', resume, true);
  document.addEventListener('click', resume, true);
  video.addEventListener('playing', cleanup);
}

export async function playVideoSafely(video, { allowWeChatBridge = true, armFallback = false, onBlocked = null } = {}) {
  if (!video || !video.isConnected) return false;
  video.muted = true;
  video.playsInline = true;

  try {
    const playPromise = video.play();
    if (playPromise && typeof playPromise.then === 'function') {
      await playPromise;
    }
    return true;
  } catch (err) {
    if (allowWeChatBridge && isWeChatBrowser()) {
      const unlocked = await tryWeChatBridgePlay(video);
      if (unlocked) return true;
    }
    if (armFallback) {
      armTapToResume(video);
      if (onBlocked) onBlocked(err);
    }
    return false;
  }
}

export function attachAndStartVideo(video, stream, { onPlayBlocked = null } = {}) {
  return new Promise((resolve) => {
    const isCancelled = () => {
      if (!video || !video.isConnected) return true;
      const tracks = stream.getVideoTracks();
      return tracks.length > 0 && tracks.every((track) => track.readyState === 'ended');
    };

    if (isCancelled()) {
      stream.getTracks().forEach((track) => track.stop());
      resolve(false);
      return;
    }

    let settled = false;
    let finalizing = false;
    const tracks = stream.getVideoTracks();

    const cleanupListeners = () => {
      video.removeEventListener('loadedmetadata', checkReady);
      video.removeEventListener('loadeddata', checkReady);
      video.removeEventListener('canplay', checkReady);
      video.removeEventListener('resize', checkReady);
      tracks.forEach((track) => track.removeEventListener('ended', onTrackEnded));
    };

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      resolve(ok);
    };

    const onTrackEnded = () => {
      if (isCancelled()) finish(false);
    };

    let initialPlayPromise = null;

    const checkReady = async () => {
      if (settled || finalizing) return;
      if (isCancelled()) {
        finish(false);
        return;
      }
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        finalizing = true;
        if (initialPlayPromise) {
          await initialPlayPromise;
        }
        if (isCancelled()) {
          finish(false);
          return;
        }
        if (video.paused) {
          await playVideoSafely(video, {
            allowWeChatBridge: true,
            armFallback: true,
            onBlocked: onPlayBlocked,
          });
        }
        if (isCancelled()) {
          finish(false);
          return;
        }
        video.setAttribute('width', video.videoWidth);
        video.setAttribute('height', video.videoHeight);
        finish(true);
      }
    };

    video.addEventListener('loadedmetadata', checkReady);
    video.addEventListener('loadeddata', checkReady);
    video.addEventListener('canplay', checkReady);
    video.addEventListener('resize', checkReady);
    tracks.forEach((track) => track.addEventListener('ended', onTrackEnded));

    video.srcObject = stream;
    initialPlayPromise = playVideoSafely(video, { allowWeChatBridge: false, armFallback: false });

    if (video.readyState >= 1) {
      checkReady();
    }
  });
}

export function stopCameraVideo(video) {
  if (!video) return;
  if (video._mindarCleanupPlayResume) {
    video._mindarCleanupPlayResume();
    video._mindarCleanupPlayResume = null;
  }
  if (video.srcObject && typeof video.srcObject.getTracks === 'function') {
    video.srcObject.getTracks().forEach((track) => track.stop());
  }
  video.srcObject = null;
  video.remove();
}
