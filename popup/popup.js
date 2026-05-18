'use strict';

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
};

// Slider display suffixes
const SLIDER_SUFFIX = {
  volumeBoostLevel: 'x',
  blueLightWarmth: '%',
  brightnessValue: '%',
  contrastValue: '%',
  saturationValue: '%',
};

let currentSettings = {};

// ─── Load and populate ────────────────────────────────────────────────────────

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

function getNestedValue(obj, path) {
  return path.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : undefined), obj);
}

function setNestedValue(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]]) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

function populateUI(settings) {
  // Checkboxes
  document.querySelectorAll('input[type="checkbox"][data-key]').forEach((input) => {
    const key = input.dataset.key;
    const val = getNestedValue(settings, key);
    input.checked = val !== undefined ? Boolean(val) : false;
  });

  // Sliders
  document.querySelectorAll('input[type="range"][data-key]').forEach((input) => {
    const key = input.dataset.key;
    const val = getNestedValue(settings, key);
    if (val !== undefined) {
      input.value = val;
      updateSliderLabel(key, val);
    }
  });

  // Restore accordion states from localStorage
  document.querySelectorAll('details[id]').forEach((detail) => {
    const saved = localStorage.getItem(`yhe-open-${detail.id}`);
    if (saved !== null) detail.open = saved === 'true';
  });
}

function updateSliderLabel(key, value) {
  const el = document.getElementById(`val-${key}`);
  if (el) {
    const suffix = SLIDER_SUFFIX[key] || '';
    el.textContent = `${Number(value).toFixed(key === 'volumeBoostLevel' ? 1 : 0)}${suffix}`;
  }
}

// ─── Save and notify ──────────────────────────────────────────────────────────

function saveSetting(key, value) {
  setNestedValue(currentSettings, key, value);

  // Write flat or nested key to storage
  if (key.includes('.')) {
    const [parent] = key.split('.');
    chrome.storage.sync.set({ [parent]: currentSettings[parent] });
    notifyContent(parent, currentSettings[parent]);
  } else {
    chrome.storage.sync.set({ [key]: value });
    notifyContent(key, value);
  }
}

function notifyContent(key, value) {
  chrome.runtime.sendMessage({ action: 'settingsChanged', key, value }).catch(() => {});
}

// ─── Event listeners ──────────────────────────────────────────────────────────

function bindUI() {
  // Checkboxes
  document.querySelectorAll('input[type="checkbox"][data-key]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.dataset.key;
      const value = input.checked;
      saveSetting(key, value);

      // Toggle dependent sub-sections
      toggleSubSections(key, value);
    });
  });

  // Sliders
  document.querySelectorAll('input[type="range"][data-key]').forEach((input) => {
    input.addEventListener('input', () => {
      const key = input.dataset.key;
      const value = parseFloat(input.value);
      updateSliderLabel(key, value);
      saveSetting(key, value);
    });
  });

  // Accordion open/close persistence
  document.querySelectorAll('details[id]').forEach((detail) => {
    detail.addEventListener('toggle', () => {
      localStorage.setItem(`yhe-open-${detail.id}`, detail.open);
    });
  });

  // Reset button
  document.getElementById('reset-btn').addEventListener('click', () => {
    if (!confirm('Reset all settings to defaults?')) return;
    chrome.storage.sync.set(DEFAULTS, () => {
      currentSettings = JSON.parse(JSON.stringify(DEFAULTS));
      populateUI(currentSettings);
      notifyContent('__all__', DEFAULTS);
    });
  });
}

function toggleSubSections(key, value) {
  if (key === 'volumeBooster') {
    document.getElementById('booster-level-row').style.display = value ? 'flex' : 'none';
  }
  if (key === 'blueLight') {
    document.getElementById('bluelight-warmth-row').style.display = value ? 'flex' : 'none';
  }
  if (key === 'customBrightness') {
    document.getElementById('brightness-row').style.display = value ? 'flex' : 'none';
  }
  if (key === 'customContrast') {
    document.getElementById('contrast-row').style.display = value ? 'flex' : 'none';
  }
  if (key === 'customSaturation') {
    document.getElementById('saturation-row').style.display = value ? 'flex' : 'none';
  }
  if (key === 'sponsorBlock') {
    document.getElementById('sb-categories').style.display = value ? 'block' : 'none';
  }
}

function applyInitialSubSectionVisibility(settings) {
  const conditions = {
    volumeBooster: 'booster-level-row',
    blueLight: 'bluelight-warmth-row',
    customBrightness: 'brightness-row',
    customContrast: 'contrast-row',
    customSaturation: 'saturation-row',
  };
  for (const [key, id] of Object.entries(conditions)) {
    const el = document.getElementById(id);
    if (el) el.style.display = getNestedValue(settings, key) ? 'flex' : 'none';
  }
  const sbCats = document.getElementById('sb-categories');
  if (sbCats) sbCats.style.display = settings.sponsorBlock ? 'block' : 'none';
}

// ─── Init ──────────────────────────────────────────────────────────────────────

chrome.storage.sync.get(null, (stored) => {
  currentSettings = deepMerge(DEFAULTS, stored || {});
  populateUI(currentSettings);
  applyInitialSubSectionVisibility(currentSettings);
  bindUI();
});

// Listen for external settings changes (e.g. from content script round-trip)
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  for (const [key, { newValue }] of Object.entries(changes)) {
    setNestedValue(currentSettings, key, newValue);
  }
});
