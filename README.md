<p align="center"><img src="assets/logo.png" width="112" height="112" alt="BetterTab logo"></p>

<h1 align="center">BetterTab</h1>

<p align="center"><b>A new tab that feels like a quiet place, not another to-do list.</b></p>

<p align="center">
  <a href="https://github.com/rahul-codes-insta/better-tab/releases/latest"><img src="https://img.shields.io/github/v/release/rahul-codes-insta/better-tab?label=release&color=7a86ff" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white" alt="Chrome Manifest V3">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/PRs-welcome-ff7aa8" alt="Pull requests welcome">
</p>

<p align="center"><img src="docs/images/work.webp" width="820" alt="Work mode: widgets for meetings, tasks, a focus timer, weather, GitHub, water, goals, supplements, habits and sleep over a green valley, with a search bar and apps below"></p>

<p align="center">
  <a href="https://github.com/rahul-codes-insta/better-tab/releases/latest/download/BetterTab.zip"><img src="https://img.shields.io/badge/Download-BetterTab-7a86ff?style=for-the-badge&logo=googlechrome&logoColor=white" height="44" alt="Download BetterTab"></a>
</p>

<p align="center"><b>Set up in about a minute:</b></p>

<p align="center">
  1. Unzip the download and keep the <code>BetterTab</code> folder somewhere it can stay<br>
  2. Open <code>chrome://extensions</code> and turn on <b>Developer mode</b> (top right)<br>
  3. Click <b>Load unpacked</b> and choose the <code>BetterTab</code> folder that has <code>manifest.json</code> directly inside it<br>
  4. Open a new tab and choose <b>Keep it</b> if Chrome asks
</p>

<p align="center"><sub>Full steps, other browsers and updating: <a href="#install-in-chrome">Install in Chrome</a> · "Manifest file is missing"? See <a href="#troubleshooting">Troubleshooting</a></sub></p>

---

## A look around

**Chill mode, with Keep watching**

<p align="center"><img src="docs/images/chill.webp" width="820" alt="Chill mode: a large clock behind hills at dusk, three shows to keep watching and a row of apps"></p>

**Planner, in pink and green**

<p align="center"><img src="docs/images/planner-pink.webp" width="820" alt="The planner in its pink theme: a greeting beside cherry blossom, the day, the week, a brain dump, goals, habits, water and a focus timer"></p>

<p align="center"><img src="docs/images/planner-green.webp" width="820" alt="The same planner page in its green theme, with trees and a cloud behind the greeting"></p>

**Plan your content**

<p align="center"><img src="docs/images/planner-content.webp" width="820" alt="The Content page: posts in columns from ideas to posted, with goals for the week on top"></p>

**Vision board**

<p align="center"><img src="docs/images/planner-vision-board.webp" width="820" alt="A vision board with photos, notes, stickers and arrows between them"></p>

---

## Why BetterTab

You open a new tab dozens of times a day. Most of the time it's for a split second, on the way to somewhere else. But that split second sets the mood. A wall of tiles, news headlines and notification counts makes you feel busy before you've even started. A blank white page feels like nothing at all.

BetterTab tries to make that moment feel calm. It's built like the home screen of a good TV: a beautiful picture, a big clock tucked *behind* the landscape so it feels part of the scene, and only the few things you actually reach for, waiting quietly at the bottom. Nothing blinks, nothing asks for your attention, nothing tries to sell you anything.

A few ideas guide every decision:

- **Calm first.** The page should feel like looking out of a window, not at a dashboard. Everything that isn't the picture and the time stays small, soft and out of the way until you need it.
- **Yours, not ours.** Your apps, your wallpapers, your layout. Chill and Work modes let the same browser feel different at 11 pm on a Sunday and 10 am on a Monday.
- **Private by default.** There's no account, no server and no tracking. Your settings, notes, tasks and watch history live in your browser and never leave it. Even the 3D wallpaper engine runs entirely on your own computer.
- **Fast and light.** It's plain HTML, CSS and JavaScript with no framework and no build step, so a new tab opens instantly.

## Features

**The home screen**
- A large clock that sits behind hills, trees and mountains, with a date above it
- Four built-in wallpapers (Dusk, Glen, Mist and Mountains), each with its own clock position and fade
- Clock colours picked from your wallpaper, plus Default, Dark and a colour picker of your own
- Clock size, weight, fade and position, wallpaper blur, small clock in the top bar, 12/24-hour time
- Text turns dark automatically on light wallpapers so it stays readable
- Night mode that dims everything for late evenings
- Minimal look that hides the buttons until you point at them (**Settings → Advanced → Top bar**)
- Choose what sits in the top bar, right on the page (**Settings → Top bar → Edit**). Add and Settings can sit there or in the app bar
- Right-click the wallpaper to add an app or widget, change the wallpaper or open Settings

**3D Wallpaper Engine**
- Turn any photo into a wallpaper with the clock behind the subject
- Uses an on-device depth model (an optional ~27 MB download); your photo never leaves your computer
- Fine-tune the depth, edge softness and clock height, or paint the cut-out by hand

**Apps and search**
- A dock of your own apps: paste a link and the name and icon are found for you
- Bar or Drawer style, drag to reorder, keyboard navigation
- One search box for your apps and the web, with Google, Claude, ChatGPT, Perplexity and more
- Start typing anywhere on the page to search
- Optional: type straight into the search bar when you open a new tab, instead of Chrome's address bar (**Settings → Search → Type in**)
- Save for later: right-click any page or link to keep it for another time
- Tabs & saved, top right: saved pages, open tabs and recently closed tabs in one place

**Modes**
- Chill and Work (and more), each with its own apps, wallpaper and clock
- Optional fully separate setups per mode

**Widgets**
- To-do, Notes, Scripts, Sticky note, Pomodoro, World clock, Weather, Calendar, Events, App folder
- Goals, Countdown, Day ring, Year, Spendings, Focus candle and Breathe
- Water, Supplements, Sleep and Reading: tap or drag to log your day
- Downloadable widgets: **Add → Widgets → Downloadable** has more, each with its own Download button. For now Eye break, Coffee (or tea) and Pinterest
- Gmail accounts: every Gmail account signed in on your browser, one click to each inbox
- App folders that grow with your apps, or stay a compact square with the rest one click away
- GitHub contributions, GitHub repo, GitLab and Jira
- Snap to a grid or move freely, where you can drag a widget's corner to resize it (right-click → Appearance) and stack widgets; several sizes; each has its own small settings menu

**Notes**
- A built-in notes app that opens over the page, with starred notes pinned to the top

**Scripts**
- A built-in app for video scripts, sorted into Ideas and Writing, with a widget that shows the same ones
- Press Posted when a script is out: it moves to Done, folded away at the bottom of the list
- Hold a script and drag it to put them in your own order (or `Option/Alt` + `↑` `↓`)
- Keep several versions of a script, name them and pick the one you'll use
- A brief beside each script for ideas, pictures and links; links turn into bubbles you can click
- Posts in the planner's Content page use the same scripts

**Planner**
- The round button beside the mode switch opens it, and closes it again: your day, calendar, goals, habits, health, focus and journal on one page
- Uses the same data as your widgets and To-do, so a change in one shows in the other
- **Vision board:** pictures, notes, text and stickers you move freely, with connectors between them
- **Content:** posts from idea to posted, as stages or on a month, each with its script, brief, caption, steps and cover
- **Money:** income, spending, budgets, bills and savings, from the same list as the Spendings widget
- **Your week:** a look back at what got done. Press `?` in the planner for its keyboard shortcuts
- Its own calendar works with nothing connected; connect Google Calendar or another one and its events show too
- The bar at the left has its pages, with your apps below. Turn it off in Settings → Advanced → Modes

**To-do**
- A built-in to-do app, with lists, due dates, repeating tasks, steps, priorities and notes
- Type it as you'd say it: `Pay rent tomorrow 5pm !high #Home`
- Today, Upcoming, Starred and Done views, search, sorting and drag to reorder
- Optional reminders when a task's time comes
- The To-do widget shows any of your lists on the new tab

**Keep watching**
- Pick up where you left off on Prime Video, Netflix and JioHotstar
- Finished an episode? The card moves on to the next one
- Only what you watch in this browser, saved only on this computer

## Install in Chrome

BetterTab isn't on the Chrome Web Store yet, so you load it yourself. It takes about a minute.

1. **Download it.** Click **[Download BetterTab](https://github.com/rahul-codes-insta/better-tab/releases/latest/download/BetterTab.zip)**, or get `BetterTab.zip` from the [latest release](https://github.com/rahul-codes-insta/better-tab/releases/latest).
2. **Unzip it** somewhere it can stay, for example your Documents folder. You get a folder called `BetterTab`. Chrome loads the extension from this folder, so don't delete or move it afterwards.
3. **Open the extensions page.** Type `chrome://extensions` in the address bar and press Enter.
4. **Turn on Developer mode** with the switch in the top-right corner.
5. **Click "Load unpacked"** (top left) and choose the folder that has **`manifest.json` directly inside it** (next to the `assets`, `js` and `vendor` folders).
   - Unzipping can make a folder inside a folder, like `BetterTab\BetterTab`. Open them until you see `manifest.json`, and choose **that** folder.
   - Don't choose a folder *inside* it, like `js` or `assets`. Don't choose the outer folder either if `manifest.json` isn't directly in it.
6. **Open a new tab.** If Chrome asks whether to keep the changed new tab page, choose **Keep it**.

That's it. The BetterTab icon now appears in your extensions list.

> **Works in other Chromium browsers too.** Edge (`edge://extensions`), Brave (`brave://extensions`), Arc, Opera and Vivaldi all support "Load unpacked" in the same way.

### Troubleshooting

**"Manifest file is missing or unreadable"** means the folder you chose doesn't have `manifest.json` directly inside it. Look at the path in the error:

- It ends in `\js`, `\assets` or `\vendor` (or `/js`…): you went one folder too deep. Choose the folder **above** it.
- It ends in `BetterTab` but that folder only contains another `BetterTab` folder: choose the **inner** `BetterTab`.

Then click **Load unpacked** again and pick the folder where you can see `manifest.json`. The download location doesn't matter (Downloads, Documents, a download manager's folder), as long as you don't move or delete the folder afterwards.

**BetterTab disappeared, or shows an error after a while:** the folder was moved, renamed or deleted (some download managers clean up their folders). Unzip BetterTab somewhere it can stay, such as Documents, and load it again.

### Updating

BetterTab tells you when a new release is out: a small notice appears in the corner of the new tab.

**One click:** press **Update now**. The first time, your browser asks you to pick your `BetterTab` folder and allow BetterTab to edit it (it remembers the folder after that). BetterTab then downloads the release from GitHub, puts the new files in that folder and restarts itself. You can also start it from **Settings → About → Update now**.

**By hand:** download the new release, unzip it over the old folder, then press the **↻ reload** button on BetterTab's card in `chrome://extensions`.

Either way your settings, notes and wallpapers are kept, because they live in the browser, not in the folder.

If you cloned the repository instead, just `git pull` and press reload.

### Uninstalling

Click **Remove** on BetterTab's card in `chrome://extensions`. This also deletes everything BetterTab saved in your browser. If you want to keep your apps, modes and settings, use **Settings → Advanced → Backup and updates → Export** first (wallpapers you made aren't included in the backup).

## Install in Firefox

Firefox support is experimental. BetterTab is built for Chrome, so the Firefox build uses its own manifest, `manifest.firefox.json`. It needs Firefox 121 or newer.

1. **Download it.** Get `BetterTab.zip` from the [latest release](https://github.com/rahul-codes-insta/better-tab/releases/latest) and unzip it somewhere it can stay.
2. **Use the Firefox manifest.** In the unzipped folder, rename `manifest.json` to `manifest.chrome.json`, then rename `manifest.firefox.json` to `manifest.json`.
3. **Open `about:debugging#/runtime/this-firefox`** and click **Load Temporary Add-on…**.
4. **Choose the `manifest.json` file** in that folder, then open a new tab.
5. **Allow site access** (needed for the Gmail widget): open `about:addons`, click BetterTab, then **Permissions**, and turn on access to all sites.

Good to know:

- Release Firefox only keeps unsigned add-ons until it restarts, so repeat steps 3 and 4 after each restart. For a permanent install, use Firefox Developer Edition, Nightly or ESR, set `xpinstall.signatures.required` to `false` in `about:config`, and install the folder zipped up as an `.xpi`.
- The one-click updater and the "pick your install folder" step rely on Chrome-only features and don't work in Firefox. Update by hand with a new download.
- Icons fall back to Google's favicon service and letter tiles, and Pinterest sign-in may not work.

## Getting started

- **Add an app:** press **Add** (the plus) in the app bar and paste a link. The name and icon fill in by themselves.
- **Edit an app:** right-click it to rename, change its icon, move it to another mode or remove it. Drag to reorder.
- **Switch modes:** use the Chill / Work pills in the top-left corner. The round button beside them opens Planner; click it again to go back.
- **Add a widget:** press **Add** and open the Widgets tab. Each one shows a preview; pick a size and press Add. Right-click a widget, or use its gear, for its settings.
- **Change settings:** **Simple** has the everyday settings on one page: what shows on your page, the app bar, the clock, the top bar and search. **Advanced** has every setting, by section.
- **Connect your calendar:** open **Settings → Calendar**, or press Connect in a calendar widget. You do it once and every calendar widget uses it.
- **Change the wallpaper:** open **Settings**; wallpapers are at the top.
- **Change the clock:** its size, position and 12/24-hour time are in **Settings → Simple**. **Settings → Advanced → Clock** adds colour, fade, weight and more.
- **Make your own 3D wallpaper:** **Settings → Advanced → Wallpaper → 3D Wallpaper Engine → Download**, then **Open**.

### Keyboard shortcuts

| Key | What it does |
| --- | --- |
| `/` or just start typing | Search |
| `Enter` | Open the top match |
| `Shift` + `Enter` | Search the web |
| `←` `→` | Move between apps in the dock |
| `↑` | Open the app drawer (Drawer style) |
| `Esc` | Close the drawer, a menu, Notes, Scripts or To-do |
| `⌘/Ctrl` + `N` | New note (in Notes) |
| `⌘/Ctrl` + `D` | Star the note (in Notes) |
| `N` | New task (in To-do) |
| `Space`, `Enter`, `Delete` | Tick, open or delete the selected task (in To-do) |

## Privacy

BetterTab has no backend. It doesn't collect analytics, doesn't use cookies and doesn't send your data anywhere.

- **Settings, apps, notes, tasks, widgets and wallpapers** are stored in your browser (`chrome.storage` and IndexedDB).
- **Your calendar link** is saved once for all calendar widgets, stays in your browser, and is never part of a backup. BetterTab reads your calendar straight from it.
- **Keep watching** reads only the title, episode, poster and progress from the video player on Prime Video, Netflix and JioHotstar, and saves them on this computer. When you finish an episode on Prime Video or Netflix, it opens that show's page in the background to find the next one. On JioHotstar it uses the episodes you've seen listed there. Turning it off deletes what was saved.
- **Tabs & saved** lists your open and recently closed tabs only while its panel is open, and never stores them. Pages you save for later stay in your browser, and are part of a backup you export.
- **Gmail accounts** reads Gmail's own inbox feed (`mail.google.com/mail/u/0/feed/atom`, `/u/1`, …) with your browser's existing Gmail sign-in, to learn which email is at each number. Nothing else is used, and the list is kept on this computer and left out of backups.
- **Update check:** once a day BetterTab asks GitHub (`api.github.com`) for the latest release, to tell you when a new version is out. It sends nothing about you, and you can turn it off in **Settings → Advanced → Backup and updates**.
- **Downloadable widgets** come from this repository on GitHub (`raw.githubusercontent.com`) and are saved into your BetterTab folder. BetterTab reads the list when you open the Add screen's widgets, and asks before it saves anything into the folder.
- **Network requests** are made only for what you use: app icons (from the sites themselves, the App Store, or Brandfetch if you add a key), weather from [Open-Meteo](https://open-meteo.com/), the depth model from Hugging Face when you choose to download it, and the services you connect in widgets (Google Calendar, GitHub, GitLab, Jira, Pinterest). Tokens for those stay on this computer and are left out of backups. The GitHub repo widget reads a public repository from `api.github.com` with no token. A token is optional, and only so it can show review requests, mentions and failing checks.

### Why it asks for these permissions

| Permission | Why |
| --- | --- |
| `storage`, `unlimitedStorage` | Save your settings, notes, tasks and wallpapers locally |
| `favicon` | Show site icons for your apps |
| `geolocation` | Local weather, only if you allow it (you can type a city instead) |
| `identity` | Sign in to Pinterest for the Pinterest widget |
| `contextMenus` | Add “Save for later” to the right-click menu |
| `alarms` | Know when a to-do reminder is due |
| `notifications` (optional) | Show to-do reminders, only after you switch on **Reminders** in To-do |
| `sessions` (optional) | List recently closed tabs, only after you click **Show** in Tabs & saved |
| Access to all sites | Find app icons from any site you add, read watch progress on streaming sites, and show the names of your open tabs in Tabs & saved |

## Project structure

```
better-tab/
├── manifest.json        Chrome extension manifest (MV3)
├── newtab.html          The new tab page
├── styles.css           Styles for the new tab
├── todo.css             Styles for the To-do app
├── planner.css          Styles for planner mode
├── add-sheet.css        Styles for the Add screen (apps and widgets)
├── widgets/             Every widget, one folder each (code and look). How to change or add one: widgets/README.md
├── engine.html/.css     The 3D Wallpaper Engine page
├── js/
│   ├── app.js           Boot, settings, dock, wallpapers, clock, modes
│   ├── widgets.js       The widget layer: placing, moving, resizing and settings
│   ├── widget-kit.js, list-kit.js  Pieces that widgets share
│   ├── widget-store.js  Downloadable widgets: download, update and delete
│   ├── calendar-link.js, calendar-feed.js  The calendar link all calendar widgets share, and the popup to connect it
│   ├── widget-previews.js  The widget previews in the Add screen
│   ├── notes.js         The Notes app
│   ├── scripts*.js, brief.js, prompter.js  The Scripts app, its briefs, saved data and read aloud view
│   ├── todo*.js         The To-do app and its saved data
│   ├── planner*.js, plan-store.js, journal-kit.js  Planner mode and its saved data
│   ├── tabs-panel.js    Tabs & saved: saved pages, open and recently closed tabs
│   ├── search.js        Search bar and engines
│   ├── type-first.js    Starts a new tab in the search bar, when that's on
│   ├── engine.js        3D Wallpaper Engine (depth model + cut-out)
│   ├── palette.js       Clock colours picked from a picture
│   ├── watch-*.js       Keep watching content scripts
│   ├── watch-next.js    Finds the episode after a finished one
│   └── ...              Storage, weather, motion, dialogs and helpers
├── assets/              Icons, fonts and built-in wallpapers
├── docs/images/         The pictures in this README, left out of release downloads
└── vendor/ort/          ONNX Runtime Web (runs the depth model)
```

There's no build step. Edit a file, press **↻ reload** on the extension card, and open a new tab.

## Contributing

BetterTab is open source, and contributions of every size are welcome: a bug report, a typo fix, a new widget, a wallpaper, or a whole new idea.

1. **Fork** this repository and clone your fork.
2. **Load it in Chrome** with *Load unpacked* (see [Install](#install-in-chrome)).
3. **Create a branch:** `git checkout -b my-change`
4. **Make your change**, then reload the extension and check it in a new tab.
5. **Open a pull request** describing what you changed and why. Screenshots or a short clip help a lot for anything visual.

A few things that keep the project feeling like itself:

- **Keep it calm.** New things should be quiet by default and stay out of the way until needed.
- **Keep it private.** No tracking, no accounts, no sending data to servers unless the user connects a service themselves.
- **Keep it light.** Plain JavaScript modules, no frameworks, no build tools.
- **Respect reduced motion.** Animations should be skipped when the system asks for less motion.

Not sure where to start? Open an [issue](https://github.com/rahul-codes-insta/better-tab/issues) to report a bug, suggest a feature, or ask a question.

## Roadmap

- Publish on the Chrome Web Store
- More built-in wallpapers
- Full Firefox support (an experimental install is described under [Install in Firefox](#install-in-firefox))
- Sync settings across your computers (optional)

Have an idea? [Open an issue](https://github.com/rahul-codes-insta/better-tab/issues/new).

## Acknowledgements

- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT) runs the depth model in the browser
- [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) (Apache-2.0) powers the 3D Wallpaper Engine
- [Open-Meteo](https://open-meteo.com/) for free weather data
- [Oswald](https://fonts.google.com/specimen/Oswald) and [Inter](https://rsms.me/inter/) fonts (SIL Open Font License)

## License

BetterTab is released under the [MIT License](LICENSE). You're free to use, change and share it.

<p align="center">Made with care by <a href="https://github.com/rahul-codes-insta">Rahul</a>. If BetterTab makes your new tab a little nicer, a ⭐ on GitHub means a lot.</p>
