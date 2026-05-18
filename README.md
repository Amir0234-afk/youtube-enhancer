# YouTube Enhancer

A Brave/Chrome extension (Manifest V3) that enhances YouTube with ~30 individually toggleable features.

## Features

| Category | Features |
|---|---|
| **Ad Blocking** | Auto-skip pre-roll/mid-roll ads, remove banner ads |
| **Playback** | Scroll-wheel volume, volume booster (Web Audio API), custom speed (0.07–16×), force max quality, background playback |
| **Player Layout** | Wide player, mini player on scroll, pop-out player window, cinema mode |
| **Dislike Count** | Return YouTube Dislike API integration, like/dislike ratio bar |
| **UI Cleanup** | Hide Shorts, Hide News, hide end screens, info cards, recommendations, comments, live chat, upsell popups |
| **SponsorBlock** | Auto-skip sponsor segments with per-category control (sponsor, self-promo, interaction, intro, outro, preview, music off-topic, filler) |
| **Appearance** | Force dark theme, blue light filter, custom brightness/contrast/saturation |
| **Content** | Auto-expand description, auto-show transcript, auto-show chapters |
| **Utility** | Screenshot button, custom keyboard shortcuts, timestamp bookmarks, reverse playlist |
| **Per-Channel** | Save speed/volume/cinema mode per channel |

## Installation

> The extension is not on the Chrome Web Store. Load it manually as an unpacked extension.

1. Clone the repo:
   ```bash
   git clone https://github.com/Amir0234-afk/youtube-enhancer.git
   ```
2. Generate the icons (one-time, requires Node.js):
   ```bash
   node create-icons.js
   ```
3. Open **Brave** or **Chrome** and go to `chrome://extensions`
4. Enable **Developer mode** (top-right toggle)
5. Click **Load unpacked** and select the cloned folder

## Usage

Click the extension icon in the toolbar to open the settings popup. Every feature is a toggle — changes apply instantly to the current tab without a reload.

**Default keyboard shortcuts** (when Custom Shortcuts is enabled):

| Key | Action |
|---|---|
| `↑` / `↓` | Speed +/− 0.25× |
| `l` / `j` | Skip +5s / −5s |
| `L` / `J` | Skip +30s / −30s |
| `→` / `←` | Volume +/− 10% |
| `c` | Toggle cinema mode |
| `s` | Screenshot |
| `b` | Bookmark timestamp |
| `o` | Toggle loop |

## External APIs

| API | Purpose | Auth | Cost |
|---|---|---|---|
| [Return YouTube Dislike](https://returnyoutubedislikeapi.com) | Dislike counts | None | Free |
| [SponsorBlock](https://sponsor.ajay.app) | Sponsor segment timestamps | None | Free |

## Architecture

```
youtube-enhancer/
├── manifest.json       MV3 manifest
├── background.js       Service worker (storage defaults, pop-out relay)
├── content.js          All feature logic, injected into youtube.com
├── create-icons.js     Icon generator (Node.js, no deps)
├── icons/              PNG icons (16, 48, 128 px)
└── popup/
    ├── popup.html      Settings UI (accordion sections)
    ├── popup.js        Storage read/write, live updates
    └── popup.css       Dark theme styling
```

All feature DOM selectors are grouped in a single `SELECTORS` object at the top of `content.js` for easy maintenance when YouTube updates its DOM.

## License

[MIT](LICENSE)
