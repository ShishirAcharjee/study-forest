# Study Forest

A Chrome extension with a to-do list and a study timer. A tree grows while you study, and every tree you finish stays, until you have a forest.

[![Download Study Forest](docs/download.svg)](https://github.com/ShishirAcharjee/study-forest/raw/main/study-forest.zip)

![A forest at dusk with the study timer and to-do list](docs/dusk.jpg)

## Install

Works in Chrome 111 or newer, on a computer.

1. Click the **Download** button above.
2. Unzip the file. Keep the `study-forest` folder somewhere permanent, because Chrome runs the extension from it.
3. Open `chrome://extensions` in Chrome.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and choose the `study-forest` folder.
6. Click the puzzle-piece icon in the toolbar and pin **Study Forest**.

## How to use it

<img src="docs/popup.jpg" alt="The Study Forest popup" width="300" align="right">

1. **Add your tasks.** Click the Study Forest icon, type what you want to study and press **Add task**.
2. **Start the timer.** Press **Study** next to a task, or **Start studying** to time without one. You can close the popup; the timer keeps running and the icon shows your minutes.
3. **Watch the tree grow.** The arc around the sun or moon shows how far along it is. You get a notification when the tree is grown, and the next one starts by itself.
4. **Take a break.** Press **Pause**. Your half-grown tree waits for you.
5. **Finish.** Press **End session** to reset the clock. Your study time and tree progress are kept.
6. **Visit your forest.** Click **Open full forest**, then point at a tree to see when you grew it and for which task.

To see a whole tree quickly, set **One tree every** to 5 minutes.

<br clear="right">

## Features

- To-do list that records the time spent on each task
- Today's time, last 7 days, daily streak and tree count
- Six kinds of tree: oak, birch, cherry, maple, pine and willow
- One tree every 5, 15, 25, 45 or 60 minutes
- A sky that follows your clock, or stays at dawn, day, dusk or night
- Honest tracking: if your computer sleeps or Chrome is closed for more than 3 minutes, the timer pauses and that time is not counted

| Dawn | Night |
| --- | --- |
| ![A young forest at dawn](docs/dawn.jpg) | ![A forest under the moon](docs/night.jpg) |

The screenshots use sample data.

## Privacy

There is no account and no tracking, and the extension makes no network requests. Your tasks, times and trees are stored only in your browser. Removing the extension deletes them.

## For developers

Plain JavaScript with no build step or dependencies. Load this repository folder with **Load unpacked** to work on it.

| File | Purpose |
| --- | --- |
| `study-forest.zip` | The packaged copy behind the download button; rebuild it after changing the code |
| `core.js` | Timer, task and streak rules |
| `background.js` | Saves state, runs alarms, sends notifications |
| `trees.js` | Draws trees at any stage of growth |
| `scene.js` | Draws the landscape and animation |
| `app.html`, `app.css`, `app.js`, `view.js` | Popup and full-page interface |

The font is Bricolage Grotesque, under the [SIL Open Font License](fonts/OFL.txt).
