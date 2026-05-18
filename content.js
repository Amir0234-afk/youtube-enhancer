'use strict';

// =============================================================================
// DEFAULTS — mirrors background.js DEFAULTS exactly
// =============================================================================
const DEFAULTS = {
  blockAds: true,
  scrollVolume: true,
  volumeBooster: false,
  customSpeed: true,
  forceMaxQuality: false,
  backgroundPlayback: true,
  widePlayer: false,
  miniPlayer: true,
  popoutPlayer: false,
  cinemaMode: false,
  showDislikes: true,
  showRatioBar: true,
  hideShorts: true,
  hideNews: false,
  hideEndScreens: false,
  hideInfoCards: false,
  hideRecommendations: false,
  hideComments: false,
  hideChat: false,
  removeUpsellPopups: true,
  sponsorBlock: true,
  sponsorBlockCategories: {
    sponsor: true, selfPromo: true, interaction: true,
    intro: false, outro: false, preview: false, musicOfftopic: false, filler: false,
  },
  darkTheme: false,
  blueLight: false,
  customBrightness: false,
  customContrast: false,
  customSaturation: false,
  brightnessValue: 100,
  contrastValue: 100,
  saturationValue: 100,
  autoExpandDescription: true,
  autoShowTranscript: false,
  autoShowChapters: true,
  screenshotButton: true,
  customKeyboardShortcuts: true,
  timestampBookmarks: true,
  reversePlaylist: false,
  perChannelSettings: false,
  volumeBoostLevel: 2,
  blueLightWarmth: 30,
  keymap: {
    speedUp: 'ArrowUp', speedDown: 'ArrowDown',
    skipForward5: 'l', skipBack5: 'j',
    skipForward30: 'L', skipBack30: 'J',
    volumeUp: 'ArrowRight', volumeDown: 'ArrowLeft',
    toggleCinema: 'c', screenshot: 's', bookmark: 'b', toggleLoop: 'o',
  },
};

// =============================================================================
// SELECTORS — all CSS selectors in one place for easy patching
// =============================================================================
const SELECTORS = {
  player: '#movie_player',
  video: 'video',
  adSkipButton: '.ytp-ad-skip-button, .ytp-ad-skip-button-modern',
  adContainer: '.ad-showing',
  adBanner: 'ytd-banner-promo-renderer, #masthead-ad, ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer',
  playerControls: '.ytp-right-controls',
  progressBar: '.ytp-progress-bar',
  speedButton: '.ytp-playback-rate-button',
  likeButton: '#segmented-like-button button, #like-button button',
  dislikeButton: '#segmented-dislike-button, #dislike-button',
  description: '#description, ytd-text-inline-expander',
  showMoreBtn: '#description-inline-expander #expand, ytd-text-inline-expander tp-yt-paper-button[class*="more"]',
  comments: '#comments',
  chat: '#chat',
  shorts: 'ytd-rich-shelf-renderer[is-shorts], ytd-reel-shelf-renderer, a[href^="/shorts"]',
  shortsNav: 'ytd-guide-entry-renderer a[href="/shorts"], ytd-mini-guide-entry-renderer a[href="/shorts"]',
  endScreens: '.ytp-ce-element',
  infoCards: '.ytp-iv-card-content',
  secondary: '#secondary',
  news: 'ytd-rich-shelf-renderer:has(ytd-news-teaser-renderer), ytd-news-teaser-renderer',
  upsellDialogs: 'ytd-mealbar-promo-renderer, tp-yt-paper-dialog[has-data], yt-confirm-dialog-renderer',
  pageManager: '#page-manager',
  playlistPanel: 'ytd-playlist-panel-renderer #items',
  playlistItems: 'ytd-playlist-panel-video-renderer',
  transcriptBtn: 'ytd-video-description-transcript-section-renderer button',
  chaptersBtn: '.ytp-chapters-container',
};

// =============================================================================
// STATE
// =============================================================================
let settings = JSON.parse(JSON.stringify(DEFAULTS));
const cleanups = [];
let currentVideoId = null;

// =============================================================================
// EARLY OVERRIDE — Background Playback (must run before YouTube's listeners)
// =============================================================================
let _bgPlaybackEnabled = true;

Object.defineProperty(document, 'hidden', {
  get: () => (_bgPlaybackEnabled ? false : document.visibilityState === 'hidden'),
  configurable: true,
});
Object.defineProperty(document, 'visibilityState', {
  get: () => (_bgPlaybackEnabled ? 'visible' : (document.hasFocus() ? 'visible' : 'hidden')),
  configurable: true,
});

// Also intercept pagehide / beforeunload-based pauses
const _origAEL = EventTarget.prototype.addEventListener;
const _suppressedHandlers = new WeakMap();
EventTarget.prototype.addEventListener = function (type, fn, opts) {
  if (_bgPlaybackEnabled && this === window && type === 'pagehide') {
    const noop = () => {};
    _suppressedHandlers.set(noop, fn);
    return _origAEL.call(this, type, noop, opts);
  }
  return _origAEL.call(this, type, fn, opts);
};

// =============================================================================
// CSS HELPERS
// =============================================================================
function injectCSS(id, css) {
  const styleId = `yhe-style-${id}`;
  let el = document.getElementById(styleId);
  if (!el) {
    el = document.createElement('style');
    el.id = styleId;
    document.head.appendChild(el);
  }
  el.textContent = css;
}

function removeCSS(id) {
  const el = document.getElementById(`yhe-style-${id}`);
  if (el) el.remove();
}

// =============================================================================
// SETTINGS
// =============================================================================
function loadSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(null, (stored) => {
      settings = deepMerge(DEFAULTS, stored || {});
      _bgPlaybackEnabled = settings.backgroundPlayback;
      resolve();
    });
  });
}

function deepMerge(defaults, overrides) {
  const result = { ...defaults };
  for (const key of Object.keys(overrides)) {
    if (
      typeof overrides[key] === 'object' && overrides[key] !== null &&
      !Array.isArray(overrides[key]) &&
      typeof defaults[key] === 'object' && defaults[key] !== null
    ) {
      result[key] = deepMerge(defaults[key], overrides[key]);
    } else {
      result[key] = overrides[key];
    }
  }
  return result;
}

// =============================================================================
// UTILITIES
// =============================================================================
function getVideoId() {
  const params = new URLSearchParams(location.search);
  return params.get('v');
}

function formatCount(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

function waitFor(selector, timeout = 5000) {
  return new Promise((resolve) => {
    const el = document.querySelector(selector);
    if (el) return resolve(el);
    const obs = new MutationObserver(() => {
      const found = document.querySelector(selector);
      if (found) { obs.disconnect(); resolve(found); }
    });
    obs.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => { obs.disconnect(); resolve(null); }, timeout);
  });
}

function showToast(msg) {
  let toast = document.getElementById('yhe-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'yhe-toast';
    toast.style.cssText = [
      'position:fixed', 'bottom:80px', 'left:50%', 'transform:translateX(-50%)',
      'background:rgba(0,0,0,0.8)', 'color:#fff', 'padding:8px 16px',
      'border-radius:4px', 'font-size:14px', 'z-index:99999',
      'pointer-events:none', 'transition:opacity 0.3s',
    ].join(';');
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { toast.style.opacity = '0'; }, 2000);
}

function showVolumeOSD(pct) {
  let osd = document.getElementById('yhe-vol-osd');
  if (!osd) {
    osd = document.createElement('div');
    osd.id = 'yhe-vol-osd';
    osd.style.cssText = [
      'position:absolute', 'top:12px', 'left:50%', 'transform:translateX(-50%)',
      'background:rgba(0,0,0,0.75)', 'color:#fff', 'padding:6px 14px',
      'border-radius:4px', 'font-size:16px', 'font-weight:bold',
      'z-index:9999', 'pointer-events:none', 'transition:opacity 0.3s',
    ].join(';');
    const player = document.querySelector(SELECTORS.player);
    if (player) player.appendChild(osd);
  }
  osd.textContent = `Volume: ${pct}%`;
  osd.style.opacity = '1';
  clearTimeout(osd._timer);
  osd._timer = setTimeout(() => { osd.style.opacity = '0'; }, 1500);
}

// =============================================================================
// FEATURE: UI CLEANUP
// =============================================================================
function applyUICleanup() {
  const rules = [];

  if (settings.hideShorts) {
    rules.push(
      `${SELECTORS.shorts} { display: none !important; }`,
      `${SELECTORS.shortsNav} { display: none !important; }`,
      `ytd-guide-section-renderer:has(a[href="/shorts"]) { display: none !important; }`,
    );
  }
  if (settings.hideNews) rules.push(`${SELECTORS.news} { display: none !important; }`);
  if (settings.hideEndScreens) rules.push(`${SELECTORS.endScreens} { display: none !important; }`);
  if (settings.hideInfoCards) rules.push(`${SELECTORS.infoCards} { display: none !important; }`);
  if (settings.hideRecommendations) rules.push(`${SELECTORS.secondary} { display: none !important; }`);
  if (settings.hideComments) rules.push(`${SELECTORS.comments} { display: none !important; }`);
  if (settings.hideChat) rules.push(`${SELECTORS.chat} { display: none !important; }`);
  if (settings.removeUpsellPopups) {
    rules.push(
      `${SELECTORS.upsellDialogs} { display: none !important; }`,
      `.ytd-popup-container tp-yt-paper-dialog { display: none !important; }`,
      `ytd-enforcement-message-view-model { display: none !important; }`,
    );
  }

  if (rules.length) injectCSS('cleanup', rules.join('\n'));
  else removeCSS('cleanup');
}

// =============================================================================
// FEATURE: APPEARANCE
// =============================================================================
function applyAppearance() {
  // Dark theme
  if (settings.darkTheme) {
    document.documentElement.setAttribute('dark', '');
    injectCSS('dark', `
      html[dark] { --yt-spec-base-background: #0f0f0f !important; }
    `);
  } else {
    document.documentElement.removeAttribute('dark');
    removeCSS('dark');
  }

  // Blue light filter
  if (settings.blueLight) {
    const opacity = settings.blueLightWarmth / 100;
    injectCSS('bluelight', `
      body::after {
        content: '';
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(255, 140, 0, ${opacity});
        pointer-events: none; z-index: 99998;
      }
    `);
  } else {
    removeCSS('bluelight');
  }

  // Video filters
  const parts = [];
  if (settings.customBrightness) parts.push(`brightness(${settings.brightnessValue}%)`);
  if (settings.customContrast) parts.push(`contrast(${settings.contrastValue}%)`);
  if (settings.customSaturation) parts.push(`saturate(${settings.saturationValue}%)`);

  if (parts.length) {
    injectCSS('videofilter', `video { filter: ${parts.join(' ')} !important; }`);
  } else {
    removeCSS('videofilter');
  }
}

// =============================================================================
// FEATURE: AD BLOCKING
// =============================================================================
let adBlockInterval = null;
let adBannerObserver = null;

function enableAdBlock() {
  if (adBlockInterval) return;

  adBlockInterval = setInterval(() => {
    // Click skip button
    const skip = document.querySelector(SELECTORS.adSkipButton);
    if (skip && skip.offsetParent) skip.click();

    // Fast-forward through video ads
    const video = document.querySelector(SELECTORS.video);
    const adShowing = document.querySelector(SELECTORS.adContainer);
    if (video && adShowing && video.duration > 0 && isFinite(video.duration)) {
      video.currentTime = video.duration;
    }
  }, 200);

  // Remove banner ads via MutationObserver
  adBannerObserver = new MutationObserver(() => {
    document.querySelectorAll(SELECTORS.adBanner).forEach((el) => el.remove());
  });
  adBannerObserver.observe(document.body, { childList: true, subtree: true });
  document.querySelectorAll(SELECTORS.adBanner).forEach((el) => el.remove());
}

function disableAdBlock() {
  clearInterval(adBlockInterval);
  adBlockInterval = null;
  if (adBannerObserver) { adBannerObserver.disconnect(); adBannerObserver = null; }
}

// =============================================================================
// FEATURE: SCROLL WHEEL VOLUME
// =============================================================================
let scrollVolumeHandler = null;

function enableScrollVolume() {
  if (scrollVolumeHandler) return;
  scrollVolumeHandler = (e) => {
    const player = document.querySelector(SELECTORS.player);
    if (!player || !player.contains(e.target)) return;
    e.preventDefault();
    const video = document.querySelector(SELECTORS.video);
    if (!video) return;
    const delta = e.deltaY > 0 ? -0.05 : 0.05;
    video.volume = Math.max(0, Math.min(1, video.volume + delta));
    showVolumeOSD(Math.round(video.volume * 100));
  };
  document.addEventListener('wheel', scrollVolumeHandler, { passive: false });
}

function disableScrollVolume() {
  if (scrollVolumeHandler) {
    document.removeEventListener('wheel', scrollVolumeHandler);
    scrollVolumeHandler = null;
  }
}

// =============================================================================
// FEATURE: VOLUME BOOSTER
// =============================================================================
let audioCtx = null;
let gainNode = null;

function enableVolumeBooster() {
  const video = document.querySelector(SELECTORS.video);
  if (!video) return;

  if (!audioCtx) {
    try {
      audioCtx = new AudioContext();
      const source = audioCtx.createMediaElementSource(video);
      gainNode = audioCtx.createGain();
      source.connect(gainNode);
      gainNode.connect(audioCtx.destination);
    } catch (e) {
      audioCtx = null; gainNode = null; return;
    }
  }
  if (gainNode) gainNode.gain.value = settings.volumeBoostLevel;
}

function disableVolumeBooster() {
  if (gainNode) gainNode.gain.value = 1;
}

// =============================================================================
// FEATURE: CUSTOM PLAYBACK SPEED
// =============================================================================
let speedWheelHandler = null;

function applyCustomSpeed() {
  const video = document.querySelector(SELECTORS.video);
  if (!video) return;

  const saved = parseFloat(sessionStorage.getItem('yhe-speed') || '1');
  if (isFinite(saved)) video.playbackRate = saved;

  // Attach wheel handler to speed button (once per element)
  const speedBtn = document.querySelector(SELECTORS.speedButton);
  if (speedBtn && !speedBtn._yheSpeed) {
    speedBtn._yheSpeed = true;
    speedWheelHandler = (e) => {
      if (!settings.customSpeed) return;
      e.preventDefault();
      const v = document.querySelector(SELECTORS.video);
      if (!v) return;
      const newSpeed = Math.max(0.07, Math.min(16, v.playbackRate + (e.deltaY > 0 ? -0.25 : 0.25)));
      v.playbackRate = newSpeed;
      sessionStorage.setItem('yhe-speed', newSpeed);
      showToast(`Speed: ${newSpeed.toFixed(2)}x`);
    };
    speedBtn.addEventListener('wheel', speedWheelHandler, { passive: false });
  }

  // Persist changes made by YouTube's native speed controls
  video.addEventListener('ratechange', () => {
    if (settings.customSpeed) sessionStorage.setItem('yhe-speed', video.playbackRate);
  });
}

// =============================================================================
// FEATURE: FORCE MAX QUALITY
// =============================================================================
function applyForceMaxQuality() {
  const qualities = ['hd2160', 'hd1440', 'hd1080', 'hd720', 'large'];
  const player = document.querySelector(SELECTORS.player);
  if (!player || typeof player.setPlaybackQualityRange !== 'function') return;
  for (const q of qualities) {
    try { player.setPlaybackQualityRange(q, q); break; } catch {}
  }
}

// =============================================================================
// FEATURE: WIDE PLAYER
// =============================================================================
function applyWidePlayer() {
  if (settings.widePlayer) {
    injectCSS('wideplayer', `
      #player-theater-container, #player.ytd-watch-flexy {
        max-width: 100% !important;
        width: 100% !important;
      }
      ytd-watch-flexy[theater] #player-theater-container {
        max-height: none !important;
        height: auto !important;
      }
    `);
  } else {
    removeCSS('wideplayer');
  }
}

// =============================================================================
// FEATURE: CINEMA MODE
// =============================================================================
let cinemaPlayHandler = null;
let cinemaPauseHandler = null;

function enableCinemaMode() {
  injectCSS('cinema', `
    body.yhe-cinema #page-manager { background: #000 !important; }
    body.yhe-cinema ytd-watch-flexy #primary { background: #000 !important; }
    body.yhe-cinema ytd-watch-flexy #columns { background: #000 !important; }
    body.yhe-cinema .ytp-chrome-bottom { opacity: 0; transition: opacity 0.3s; }
    body.yhe-cinema .ytp-chrome-bottom:hover { opacity: 1; }
  `);

  const video = document.querySelector(SELECTORS.video);
  if (!video) return;

  cinemaPlayHandler = () => document.body.classList.add('yhe-cinema');
  cinemaPauseHandler = () => document.body.classList.remove('yhe-cinema');

  video.addEventListener('play', cinemaPlayHandler);
  video.addEventListener('pause', cinemaPauseHandler);

  if (!video.paused) document.body.classList.add('yhe-cinema');
}

function disableCinemaMode() {
  removeCSS('cinema');
  document.body.classList.remove('yhe-cinema');
  const video = document.querySelector(SELECTORS.video);
  if (video) {
    if (cinemaPlayHandler) video.removeEventListener('play', cinemaPlayHandler);
    if (cinemaPauseHandler) video.removeEventListener('pause', cinemaPauseHandler);
  }
  cinemaPlayHandler = cinemaPauseHandler = null;
}

// =============================================================================
// FEATURE: MINI PLAYER
// =============================================================================
let miniPlayerScrollHandler = null;
let miniPlayerEl = null;
let miniStream = null;

function enableMiniPlayer() {
  if (miniPlayerScrollHandler) return;
  miniPlayerScrollHandler = () => {
    const playerEl = document.querySelector(SELECTORS.player);
    if (!playerEl) return;
    const rect = playerEl.getBoundingClientRect();
    if (rect.bottom < 0) {
      if (!miniPlayerEl) createMiniPlayer();
    } else {
      destroyMiniPlayer();
    }
  };
  window.addEventListener('scroll', miniPlayerScrollHandler, { passive: true });
}

function createMiniPlayer() {
  const video = document.querySelector(SELECTORS.video);
  if (!video || miniPlayerEl) return;

  try { miniStream = video.captureStream(); } catch { return; }

  miniPlayerEl = document.createElement('div');
  miniPlayerEl.id = 'yhe-mini-player';
  miniPlayerEl.style.cssText = [
    'position:fixed', 'bottom:20px', 'right:20px', 'width:320px', 'height:180px',
    'z-index:99999', 'background:#000', 'border-radius:8px', 'overflow:hidden',
    'box-shadow:0 4px 24px rgba(0,0,0,0.6)', 'cursor:pointer',
  ].join(';');

  const miniVideo = document.createElement('video');
  miniVideo.srcObject = miniStream;
  miniVideo.muted = true;
  miniVideo.style.cssText = 'width:100%;height:100%;object-fit:contain;';
  miniVideo.play().catch(() => {});

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.style.cssText = [
    'position:absolute', 'top:4px', 'right:6px', 'background:rgba(0,0,0,0.6)',
    'color:#fff', 'border:none', 'cursor:pointer', 'font-size:12px',
    'border-radius:3px', 'padding:2px 5px', 'z-index:1',
  ].join(';');
  closeBtn.addEventListener('click', (e) => { e.stopPropagation(); destroyMiniPlayer(); });

  miniPlayerEl.appendChild(miniVideo);
  miniPlayerEl.appendChild(closeBtn);
  document.body.appendChild(miniPlayerEl);
}

function destroyMiniPlayer() {
  if (miniPlayerEl) { miniPlayerEl.remove(); miniPlayerEl = null; }
  if (miniStream) { miniStream.getTracks().forEach((t) => t.stop()); miniStream = null; }
}

function disableMiniPlayer() {
  if (miniPlayerScrollHandler) {
    window.removeEventListener('scroll', miniPlayerScrollHandler);
    miniPlayerScrollHandler = null;
  }
  destroyMiniPlayer();
}

// =============================================================================
// FEATURE: POP-OUT PLAYER
// =============================================================================
let popoutBtnAdded = false;

function enablePopoutPlayer() {
  if (popoutBtnAdded) return;
  waitFor(SELECTORS.playerControls).then((controls) => {
    if (!controls || popoutBtnAdded) return;
    popoutBtnAdded = true;

    const btn = document.createElement('button');
    btn.id = 'yhe-popout-btn';
    btn.title = 'Pop-out player';
    btn.style.cssText = [
      'background:none', 'border:none', 'cursor:pointer',
      'color:#fff', 'font-size:18px', 'padding:0 6px',
      'display:inline-flex', 'align-items:center', 'opacity:0.9',
    ].join(';');
    btn.innerHTML = '⧉';
    btn.addEventListener('click', () => {
      const vid = getVideoId();
      if (vid) chrome.runtime.sendMessage({ action: 'openPopout', videoId: vid });
    });
    controls.insertBefore(btn, controls.firstChild);
  });
}

function disablePopoutPlayer() {
  const btn = document.getElementById('yhe-popout-btn');
  if (btn) btn.remove();
  popoutBtnAdded = false;
}

// =============================================================================
// FEATURE: SPONSORBLOCK
// =============================================================================
let sbSegments = [];
let sbTimeHandler = null;
let sbLastSkip = -1;

async function fetchSponsorSegments(videoId) {
  const cacheKey = `yhe-sb-${videoId}`;
  const raw = sessionStorage.getItem(cacheKey);
  if (raw) {
    const { data, ts } = JSON.parse(raw);
    if (Date.now() - ts < 600000) return data;
  }

  const categories = Object.entries(settings.sponsorBlockCategories)
    .filter(([, v]) => v)
    .map(([k]) => {
      const map = { selfPromo: 'selfpromo', musicOfftopic: 'music_offtopic' };
      return map[k] || k;
    });

  if (!categories.length) return [];

  try {
    const url = `https://sponsor.ajay.app/api/skipSegments?videoID=${videoId}&categories=${JSON.stringify(categories)}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    sessionStorage.setItem(cacheKey, JSON.stringify({ data, ts: Date.now() }));
    return data;
  } catch {
    return [];
  }
}

async function enableSponsorBlock(videoId) {
  if (!videoId) return;
  sbSegments = await fetchSponsorSegments(videoId);
  sbLastSkip = -1;
  if (!sbSegments.length) return;

  const video = document.querySelector(SELECTORS.video);
  if (!video) return;

  sbTimeHandler = () => {
    const t = video.currentTime;
    for (const seg of sbSegments) {
      const [start, end] = seg.segment;
      if (t >= start && t < end && Math.abs(sbLastSkip - start) > 1) {
        sbLastSkip = start;
        video.currentTime = end;
        showToast(`Skipped: ${seg.category}`);
        break;
      }
    }
  };
  video.addEventListener('timeupdate', sbTimeHandler);
}

function disableSponsorBlock() {
  const video = document.querySelector(SELECTORS.video);
  if (video && sbTimeHandler) video.removeEventListener('timeupdate', sbTimeHandler);
  sbTimeHandler = null;
  sbSegments = [];
}

// =============================================================================
// FEATURE: DISLIKE COUNT + RATIO BAR
// =============================================================================
async function fetchDislikeData(videoId) {
  const cacheKey = `yhe-ryd-${videoId}`;
  const raw = sessionStorage.getItem(cacheKey);
  if (raw) {
    const { data, ts } = JSON.parse(raw);
    if (Date.now() - ts < 600000) return data;
  }
  try {
    const res = await fetch(`https://returnyoutubedislikeapi.com/votes?videoId=${videoId}`);
    if (!res.ok) return null;
    const data = await res.json();
    sessionStorage.setItem(cacheKey, JSON.stringify({ data, ts: Date.now() }));
    return data;
  } catch {
    return null;
  }
}

async function enableDislikes(videoId) {
  if (!videoId) return;
  const data = await fetchDislikeData(videoId);
  if (!data || data.deleted) return;

  await waitFor(SELECTORS.dislikeButton, 8000);
  const dislikeArea = document.querySelector(SELECTORS.dislikeButton);
  if (!dislikeArea) return;

  // Post-November 2021: YouTube removed exact dislike API, RYD estimates
  const postCutoff = new Date('2021-11-10');
  const isEstimate = true; // All RYD data for public videos is estimated
  const countStr = isEstimate ? `~${formatCount(data.dislikes)}` : formatCount(data.dislikes);

  let countEl = document.getElementById('yhe-dislike-count');
  if (!countEl) {
    countEl = document.createElement('span');
    countEl.id = 'yhe-dislike-count';
    countEl.style.cssText = 'font-size:14px;color:inherit;margin-left:6px;vertical-align:middle;';
    dislikeArea.style.position = 'relative';
    dislikeArea.appendChild(countEl);
  }
  countEl.textContent = countStr;

  if (settings.showRatioBar) {
    renderRatioBar(data.likes, data.dislikes);
  }
}

function renderRatioBar(likes, dislikes) {
  const total = likes + dislikes;
  if (!total) return;
  const likeRatio = likes / total;

  let bar = document.getElementById('yhe-ratio-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'yhe-ratio-bar';
    bar.style.cssText = [
      'width:100%', 'height:4px', 'border-radius:2px',
      'margin-top:4px', 'overflow:hidden', 'background:#f00',
    ].join(';');
    const inner = document.createElement('div');
    inner.id = 'yhe-ratio-inner';
    inner.style.cssText = 'height:100%;background:#0f0;transition:width 0.3s;';
    bar.appendChild(inner);

    const dislikeArea = document.querySelector(SELECTORS.dislikeButton);
    if (dislikeArea && dislikeArea.parentElement) {
      dislikeArea.parentElement.insertAdjacentElement('afterend', bar);
    }
  }

  const inner = document.getElementById('yhe-ratio-inner');
  if (inner) inner.style.width = `${likeRatio * 100}%`;
}

function disableDislikes() {
  document.getElementById('yhe-dislike-count')?.remove();
  document.getElementById('yhe-ratio-bar')?.remove();
}

// =============================================================================
// FEATURE: CONTENT HELPERS
// =============================================================================
function applyAutoExpandDescription() {
  const tryExpand = () => {
    const btn = document.querySelector(SELECTORS.showMoreBtn);
    if (btn && btn.offsetParent) btn.click();
  };
  tryExpand();
  // Retry after SPA hydration settles
  setTimeout(tryExpand, 1500);
}

async function applyAutoShowTranscript() {
  const btn = await waitFor(SELECTORS.transcriptBtn, 5000);
  if (btn) btn.click();
}

// =============================================================================
// FEATURE: SCREENSHOT BUTTON
// =============================================================================
let screenshotBtnAdded = false;

function enableScreenshotButton() {
  if (screenshotBtnAdded) return;
  waitFor(SELECTORS.playerControls).then((controls) => {
    if (!controls || screenshotBtnAdded) return;
    screenshotBtnAdded = true;
    const btn = document.createElement('button');
    btn.id = 'yhe-screenshot-btn';
    btn.title = 'Screenshot';
    btn.style.cssText = [
      'background:none', 'border:none', 'cursor:pointer',
      'color:#fff', 'font-size:18px', 'padding:0 6px',
      'display:inline-flex', 'align-items:center', 'opacity:0.9',
    ].join(';');
    btn.innerHTML = '📷';
    btn.addEventListener('click', takeScreenshot);
    controls.insertBefore(btn, controls.firstChild);
  });
}

function disableScreenshotButton() {
  document.getElementById('yhe-screenshot-btn')?.remove();
  screenshotBtnAdded = false;
}

function takeScreenshot() {
  const video = document.querySelector(SELECTORS.video);
  if (!video) return;
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth || 1280;
  canvas.height = video.videoHeight || 720;
  canvas.getContext('2d').drawImage(video, 0, 0);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yt-screenshot-${Date.now()}.png`;
    a.click();
    URL.revokeObjectURL(url);
    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).catch(() => {});
    showToast('Screenshot saved!');
  }, 'image/png');
}

// =============================================================================
// FEATURE: TIMESTAMP BOOKMARKS
// =============================================================================
let bookmarkKeyHandler = null;

async function getBookmarks(videoId) {
  return new Promise((resolve) => {
    chrome.storage.local.get(`yhe-bm-${videoId}`, (r) => {
      resolve(r[`yhe-bm-${videoId}`] || []);
    });
  });
}

async function saveBookmark(videoId, time) {
  const list = await getBookmarks(videoId);
  list.push({ time, note: '', createdAt: Date.now() });
  chrome.storage.local.set({ [`yhe-bm-${videoId}`]: list });
  showToast(`Bookmarked: ${formatTime(time)}`);
  renderBookmarkMarkers(videoId);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

async function renderBookmarkMarkers(videoId) {
  const progressBar = document.querySelector(SELECTORS.progressBar);
  const video = document.querySelector(SELECTORS.video);
  if (!progressBar || !video) return;

  document.querySelectorAll('.yhe-bm-marker').forEach((el) => el.remove());

  const bookmarks = await getBookmarks(videoId);
  const duration = video.duration;
  if (!duration || !isFinite(duration)) return;

  for (const bm of bookmarks) {
    const pct = (bm.time / duration) * 100;
    const marker = document.createElement('div');
    marker.className = 'yhe-bm-marker';
    marker.style.cssText = [
      `left:${pct}%`, 'position:absolute', 'top:0', 'bottom:0',
      'width:3px', 'background:#ff0', 'z-index:10', 'cursor:pointer',
      'transform:translateX(-50%)',
    ].join(';');
    marker.title = `Bookmark: ${formatTime(bm.time)}`;
    marker.addEventListener('click', () => { video.currentTime = bm.time; });
    progressBar.style.position = 'relative';
    progressBar.appendChild(marker);
  }
}

function enableTimestampBookmarks(videoId) {
  if (bookmarkKeyHandler) return;
  bookmarkKeyHandler = (e) => {
    if (!settings.timestampBookmarks) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const bookmarkKey = (settings.keymap && settings.keymap.bookmark) || 'b';
    if (e.key === bookmarkKey) {
      const video = document.querySelector(SELECTORS.video);
      const vid = getVideoId();
      if (video && vid) saveBookmark(vid, video.currentTime);
    }
  };
  document.addEventListener('keydown', bookmarkKeyHandler);
  if (videoId) renderBookmarkMarkers(videoId);
}

function disableTimestampBookmarks() {
  if (bookmarkKeyHandler) {
    document.removeEventListener('keydown', bookmarkKeyHandler);
    bookmarkKeyHandler = null;
  }
  document.querySelectorAll('.yhe-bm-marker').forEach((el) => el.remove());
}

// =============================================================================
// FEATURE: CUSTOM KEYBOARD SHORTCUTS
// =============================================================================
let kbHandler = null;

function enableKeyboardShortcuts() {
  if (kbHandler) return;
  kbHandler = (e) => {
    if (!settings.customKeyboardShortcuts) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const km = settings.keymap || {};
    const video = document.querySelector(SELECTORS.video);
    if (!video) return;

    if (e.key === km.speedUp) { video.playbackRate = Math.min(16, video.playbackRate + 0.25); sessionStorage.setItem('yhe-speed', video.playbackRate); showToast(`${video.playbackRate.toFixed(2)}x`); }
    else if (e.key === km.speedDown) { video.playbackRate = Math.max(0.07, video.playbackRate - 0.25); sessionStorage.setItem('yhe-speed', video.playbackRate); showToast(`${video.playbackRate.toFixed(2)}x`); }
    else if (e.key === km.skipForward5) { video.currentTime += 5; }
    else if (e.key === km.skipBack5) { video.currentTime -= 5; }
    else if (e.key === km.skipForward30) { video.currentTime += 30; }
    else if (e.key === km.skipBack30) { video.currentTime -= 30; }
    else if (e.key === km.volumeUp) { video.volume = Math.min(1, video.volume + 0.1); showVolumeOSD(Math.round(video.volume * 100)); }
    else if (e.key === km.volumeDown) { video.volume = Math.max(0, video.volume - 0.1); showVolumeOSD(Math.round(video.volume * 100)); }
    else if (e.key === km.toggleCinema) {
      settings.cinemaMode = !settings.cinemaMode;
      chrome.storage.sync.set({ cinemaMode: settings.cinemaMode });
      settings.cinemaMode ? enableCinemaMode() : disableCinemaMode();
    }
    else if (e.key === km.screenshot) { takeScreenshot(); }
    else if (e.key === km.toggleLoop) { video.loop = !video.loop; showToast(video.loop ? 'Loop ON' : 'Loop OFF'); }
    else return;
    // Prevent YouTube's own shortcut for handled keys
    e.stopImmediatePropagation();
  };
  document.addEventListener('keydown', kbHandler, true);
}

function disableKeyboardShortcuts() {
  if (kbHandler) {
    document.removeEventListener('keydown', kbHandler, true);
    kbHandler = null;
  }
}

// =============================================================================
// FEATURE: REVERSE PLAYLIST
// =============================================================================
let reverseBtnAdded = false;

function enableReversePlaylist() {
  if (reverseBtnAdded) return;
  waitFor(SELECTORS.playlistPanel).then((panel) => {
    if (!panel || reverseBtnAdded) return;
    reverseBtnAdded = true;

    const btn = document.createElement('button');
    btn.id = 'yhe-reverse-btn';
    btn.textContent = '▲ Reverse';
    btn.style.cssText = [
      'display:block', 'width:100%', 'padding:6px', 'cursor:pointer',
      'background:#333', 'color:#fff', 'border:none', 'font-size:13px',
      'margin-bottom:6px', 'border-radius:4px',
    ].join(';');
    btn.addEventListener('click', () => {
      const items = [...panel.querySelectorAll(SELECTORS.playlistItems)];
      items.reverse().forEach((item) => panel.appendChild(item));
      showToast('Playlist reversed');
    });
    panel.insertAdjacentElement('beforebegin', btn);
  });
}

function disableReversePlaylist() {
  document.getElementById('yhe-reverse-btn')?.remove();
  reverseBtnAdded = false;
}

// =============================================================================
// FEATURE: PER-CHANNEL SETTINGS
// =============================================================================
function getChannelId() {
  const m = location.pathname.match(/\/channel\/(UC[^/]+)/);
  if (m) return m[1];
  const h = location.pathname.match(/\/@([^/]+)/);
  if (h) return `@${h[1]}`;
  const link = document.querySelector('ytd-video-owner-renderer a[href*="/channel/"]');
  if (link) {
    const lm = link.href.match(/\/channel\/(UC[^/]+)/);
    if (lm) return lm[1];
  }
  return null;
}

async function applyPerChannelSettings() {
  if (!settings.perChannelSettings) return;
  // Wait a moment for owner renderer to appear
  await waitFor('ytd-video-owner-renderer', 4000);
  const channelId = getChannelId();
  if (!channelId) return;

  return new Promise((resolve) => {
    chrome.storage.local.get(`yhe-channel-${channelId}`, (r) => {
      const ch = r[`yhe-channel-${channelId}`];
      if (!ch) return resolve();
      const video = document.querySelector(SELECTORS.video);
      if (video) {
        if (ch.speed) video.playbackRate = ch.speed;
        if (ch.volume !== undefined) video.volume = ch.volume;
      }
      if (ch.cinema !== undefined) {
        if (ch.cinema) enableCinemaMode(); else disableCinemaMode();
      }
      resolve();
    });
  });
}

// Save per-channel settings when user changes speed/volume
function watchPerChannelChanges() {
  if (!settings.perChannelSettings) return;
  const video = document.querySelector(SELECTORS.video);
  if (!video) return;

  const save = () => {
    waitFor('ytd-video-owner-renderer', 2000).then(() => {
      const channelId = getChannelId();
      if (!channelId) return;
      const key = `yhe-channel-${channelId}`;
      chrome.storage.local.get(key, (r) => {
        const ch = r[key] || {};
        ch.speed = video.playbackRate;
        ch.volume = video.volume;
        chrome.storage.local.set({ [key]: ch });
      });
    });
  };

  video.addEventListener('ratechange', save);
  video.addEventListener('volumechange', save);
}

// =============================================================================
// MASTER APPLY FUNCTION
// =============================================================================
async function applyFeatures() {
  // Run all teardowns from previous apply
  while (cleanups.length) cleanups.pop()();

  const videoId = getVideoId();
  currentVideoId = videoId;

  // --- Background playback (flag used in early override) ---
  _bgPlaybackEnabled = settings.backgroundPlayback;

  // --- UI Cleanup ---
  applyUICleanup();

  // --- Appearance ---
  applyAppearance();

  // --- Wide player ---
  applyWidePlayer();

  // --- Ad Blocking ---
  if (settings.blockAds) {
    enableAdBlock();
    cleanups.push(disableAdBlock);
  } else {
    disableAdBlock();
  }

  // --- Scroll Volume ---
  if (settings.scrollVolume) {
    enableScrollVolume();
    cleanups.push(disableScrollVolume);
  } else {
    disableScrollVolume();
  }

  // --- Volume Booster ---
  if (settings.volumeBooster) enableVolumeBooster();
  else disableVolumeBooster();

  // --- Custom Speed ---
  if (settings.customSpeed) applyCustomSpeed();

  // --- Force Max Quality ---
  if (settings.forceMaxQuality) applyForceMaxQuality();

  // --- Cinema Mode ---
  if (settings.cinemaMode) {
    enableCinemaMode();
    cleanups.push(disableCinemaMode);
  } else {
    disableCinemaMode();
  }

  // --- Mini Player ---
  if (settings.miniPlayer) {
    enableMiniPlayer();
    cleanups.push(disableMiniPlayer);
  } else {
    disableMiniPlayer();
  }

  // --- Pop-out Player ---
  if (settings.popoutPlayer) {
    enablePopoutPlayer();
    cleanups.push(disablePopoutPlayer);
  } else {
    disablePopoutPlayer();
  }

  // --- SponsorBlock ---
  if (settings.sponsorBlock) {
    enableSponsorBlock(videoId);
    cleanups.push(disableSponsorBlock);
  } else {
    disableSponsorBlock();
  }

  // --- Dislikes ---
  if (settings.showDislikes) {
    enableDislikes(videoId);
    cleanups.push(disableDislikes);
  } else {
    disableDislikes();
  }

  // --- Content helpers ---
  if (settings.autoExpandDescription) applyAutoExpandDescription();
  if (settings.autoShowTranscript) applyAutoShowTranscript();

  // --- Screenshot button ---
  if (settings.screenshotButton) {
    enableScreenshotButton();
    cleanups.push(disableScreenshotButton);
  } else {
    disableScreenshotButton();
  }

  // --- Timestamp bookmarks ---
  if (settings.timestampBookmarks) {
    enableTimestampBookmarks(videoId);
    cleanups.push(disableTimestampBookmarks);
  } else {
    disableTimestampBookmarks();
  }

  // --- Keyboard shortcuts ---
  if (settings.customKeyboardShortcuts) {
    enableKeyboardShortcuts();
    cleanups.push(disableKeyboardShortcuts);
  } else {
    disableKeyboardShortcuts();
  }

  // --- Reverse playlist ---
  if (settings.reversePlaylist) {
    enableReversePlaylist();
    cleanups.push(disableReversePlaylist);
  } else {
    disableReversePlaylist();
  }

  // --- Per-channel settings ---
  applyPerChannelSettings();
  watchPerChannelChanges();
}

// =============================================================================
// SPA NAVIGATION
// =============================================================================
document.addEventListener('yt-navigate-finish', () => {
  loadSettings().then(applyFeatures);
});

// =============================================================================
// MESSAGE LISTENER (from popup or background relay)
// =============================================================================
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'settingsChanged') {
    // Update the specific key in settings
    if (msg.key && msg.key.includes('.')) {
      const [parent, child] = msg.key.split('.');
      if (settings[parent] && typeof settings[parent] === 'object') {
        settings[parent][child] = msg.value;
      }
    } else if (msg.key) {
      settings[msg.key] = msg.value;
    }
    _bgPlaybackEnabled = settings.backgroundPlayback;
    applyFeatures();
  }
});

// =============================================================================
// INIT
// =============================================================================
async function init() {
  await loadSettings();
  await applyFeatures();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
