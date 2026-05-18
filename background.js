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
    sponsor: true,
    selfPromo: true,
    interaction: true,
    intro: false,
    outro: false,
    preview: false,
    musicOfftopic: false,
    filler: false,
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
    speedUp: 'ArrowUp',
    speedDown: 'ArrowDown',
    skipForward5: 'l',
    skipBack5: 'j',
    skipForward30: 'L',
    skipBack30: 'J',
    volumeUp: 'ArrowRight',
    volumeDown: 'ArrowLeft',
    toggleCinema: 'c',
    screenshot: 's',
    bookmark: 'b',
    toggleLoop: 'o',
  },
};

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(null);
  const merged = deepMerge(DEFAULTS, existing);
  await chrome.storage.sync.set(merged);
});

function deepMerge(defaults, overrides) {
  const result = { ...defaults };
  for (const key of Object.keys(overrides)) {
    if (
      typeof overrides[key] === 'object' &&
      overrides[key] !== null &&
      !Array.isArray(overrides[key]) &&
      typeof defaults[key] === 'object' &&
      defaults[key] !== null
    ) {
      result[key] = deepMerge(defaults[key], overrides[key]);
    } else {
      result[key] = overrides[key];
    }
  }
  return result;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'openPopout') {
    const url = `https://www.youtube.com/embed/${msg.videoId}?autoplay=1`;
    chrome.windows.create({
      url,
      type: 'popup',
      width: 854,
      height: 480,
    });
    sendResponse({ ok: true });
    return true;
  }

  if (msg.action === 'settingsChanged') {
    chrome.tabs.query({ url: 'https://www.youtube.com/*' }, (tabs) => {
      for (const tab of tabs) {
        chrome.tabs.sendMessage(tab.id, msg).catch(() => {});
      }
    });
    sendResponse({ ok: true });
    return true;
  }
});
