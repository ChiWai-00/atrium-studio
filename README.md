# Atrium Studio

English | [简体中文](README.zh-CN.md)

**Atrium Studio** is a customizable workbench homepage plugin for Obsidian. It adds a hero banner that can display a still image or a looping video, a row of status portals, a bookshelf for your top-level folders, a goal tracker, recent notes, and attachment maintenance tools.

The plugin interface is currently in Chinese; this guide explains each section and setting in English.

> Author: 池外 ChiWai · Version: 1.0.2 · Requires Obsidian desktop 1.5.0 or newer.

![Atrium Studio home preview](assets/home-preview.png)

## Features

- **Hero banner**: a default gradient sky that can be replaced with a local image or looping video, with cropping. Light or dark title text can be chosen.
- **Status portals**: configurable shortcuts that list notes whose `状态` (status) frontmatter property matches a given value. You can pick an icon, display name, and order in settings.
- **Bookshelf**: cards for top-level folders in your vault. Click a card to browse its contents; system and hidden folders are skipped.
- **Goals**: add, complete, reorder, and schedule goals directly on the homepage, with optional reminders.
- **Recent work**: a list of recently modified notes.
- **Attachment maintenance**: scan attachment usage, review and clean orphan or empty files, open the vault trash, and rehouse misplaced attachments.
- **Automatic attachment naming**: pasted or dropped files are saved as `attachment root / top-level folder / note name / timestamp-label.ext`.
- **New note types**: define homepage "New" cards with a name, optional template file, destination folder, and icon.
- **Theme aware**: accent elements follow Obsidian's accent color from **Settings → Appearance → Accent color**.
- **Local only**: no network requests, no telemetry, no ads.

## Requirements

- Obsidian desktop **1.5.0** or newer (Windows, macOS, or Linux).
- No other plugins or build tools are required.
- Mobile is not supported.

## Installation

### From the Community plugins directory

1. Open Obsidian **Settings → Third-party plugins**.
2. Disable Restricted mode if prompted.
3. Click **Browse**, search for **Atrium Studio**, and install it.
4. Enable the plugin.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release (or from this repository root).
2. Create `<your vault>/.obsidian/plugins/atrium-studio/` and copy the three files into it.
3. Restart Obsidian, then enable **Atrium Studio** in **Settings → Third-party plugins**.

The plugin folder name must be `atrium-studio`.

## First launch

On first enable, Atrium Studio creates two files:

- `00-工作室/Home.md`, containing a single `atrium` code block.
- `00-工作室/怎么用.md`, a short built-in guide.

It also scans your vault for notes with a `状态` property to prepare the initial status portals. Nothing else is created automatically.

The default workbench folder is `00-工作室` and the default attachment root is `▷附件`. Both are only defaults and can be changed in **Settings → Atrium Studio → Paths**.

![Default folders after first launch](assets/default-folders.png)

Auxiliary files such as `今日目标.md`, `怎么用.md`, and `附件清理报告.md` live in `00-工作室`, but the plugin hides them from Obsidian's file explorer while leaving the workbench folder clean. They are not deleted.

To open the workbench:

- Run **打开工作台** (Open workbench) from the command palette (`Ctrl/Cmd + P`), or
- Open `00-工作室/Home.md` and switch to **Reading view**. The code block only renders the workbench in Reading view.

If the workbench note was not created automatically, copy `starter/Home.md` into your vault (or create a note with a ```` ```atrium ```` block) and open it in Reading view.

## Background

The background applies only to the hero banner at the top of the workbench.

1. **Right-click** the hero banner and choose **更换背景** (Change background).
2. Pick a local image or video:
   - Images: `png`, `jpeg/jpg`, `webp`, `gif`
   - Videos: `mp4`, `webm`, `mov`
3. Adjust the crop selection in the dialog.
4. Click **使用这个区域** (Use this area).
   - Images are cropped to the banner ratio and saved as a new `.jpg` file.
   - Videos remember the crop position and fill the banner during playback.
   - The new file is saved under `▷附件/00-工作室/Home/` and named with a `Home-Background-` prefix and timestamp.
   - Previous `Home-Background-*` files in that folder are moved to Obsidian's trash.
5. Clicking **取消** (Cancel) leaves the existing background and files unchanged.

The same context menu also offers **浅色文字** (Light text) and **深色文字** (Dark text), which only change title/date text color without replacing the background file.

## Homepage sections

### Status portals

Each portal shows a status name and a note count. Clicking it opens a list of notes whose frontmatter `状态` matches that value.

- The property is matched exactly after trimming leading and trailing whitespace.
- Portals are read from notes in normal folders; notes inside system folders (`00-工作室`, the template folder, the attachment root) are excluded.
- The initial portal list is generated once on first enable and then kept as your saved configuration.

### Bookshelf

Top-level folders in your vault appear as cards. Clicking a card browses its contents level by level.

The following folders never appear in the bookshelf:

- `00-工作室` (the workbench's own folder)
- The template folder (default `模板`)
- The attachment root (default `▷附件`)
- System folders such as `_导出`, `_模块导出`, and `_保留的共享附件`
- Any folder whose name starts with `.` (for example `.obsidian` and `.trash`)

Other top-level folders can be hidden in **Settings → Atrium Studio → 书架隐藏文件夹** (Bookshelf hidden folders).

### Goals

Goals are stored in `00-工作室/今日目标.md` (readable mirror) and `.obsidian/plugins/atrium-studio/today-targets.json`. You can add, complete, reorder, or delete goals directly on the homepage. Optional system notifications and reminder sounds are configured in the plugin settings.

### Recent work

Lists recently modified regular notes.

### Attachment maintenance

- **立即扫描** (Scan now): counts attachments, orphan attachments, blank files, and broken references, and updates usage statistics.
- **检查清理** (Review and clean): opens a dialog with categories; orphan attachments, zero-byte files, and empty folders can be moved to the vault trash. Blank files and empty folders are never deleted automatically.
- **回收站** (Trash): opens the vault's `.trash` folder in your system file manager.
- **归位整理** (Rehouse): moves misplaced attachments back to the expected `attachment root / top-level folder / note name` location. Background files, Canvas references, shared attachments, and files with unclear ownership are skipped. Enable Obsidian's "Always update internal links" before using it.

### Attachment naming rules

- The default attachment root is `▷附件`, which is hidden from the bookshelf by default.
- Pasting or dropping an image, PDF, audio, or video into a normal note saves it to:

  ```
  <attachment root>/<top-level folder of the note>/<note name>/<timestamp>-<label>.<ext>
  ```

  For example, pasting a screenshot into `项目/示例笔记.md` saves it as `▷附件/项目/示例笔记/20261217-101500-截图.png` and inserts the corresponding link.
- Notes placed directly in the vault root, or inside system folders such as the template folder or attachment root, are not handled by Atrium Studio; Obsidian's native behavior is used and a notice is shown.
- Attachments referenced by multiple notes are placed in `▷附件/_共享/` when rehoused.
- When a note is deleted, its attachments are moved to the trash only when ownership is clear and there are no remaining references or protections.

## Settings

Open **Settings → Third-party plugins → Atrium Studio**. All customization happens inside Obsidian's built-in settings window; the workbench itself has no settings button. Changes refresh any open workbench immediately.

### 1. Name

| Setting | Default | Purpose |
| --- | --- | --- |
| 页眉小字 (Kicker) | `ATRIUM` | Small text above the hero title, e.g. `ALEX'S ATRIUM` |
| 页眉大标题 (Title) | `工作台` | Main title on the hero banner |

### 2. Status portals

The settings page lists the portals currently added to the homepage:

- **Icon button** (left of the display name): click to open an icon picker; the selection is saved and the popover closes.
- **Display name**: the text shown on the portal (defaults to the status value).
- **Top-right buttons**: `↑` / `↓` reorder portals; the trash icon removes the portal from the homepage without modifying any notes.
- **Status info**: shows the matching frontmatter property `状态：xxx` and how many notes in the vault use it.
- **Add status**: enter a status value and click Add (or press Enter). Existing statuses found in the vault are shown as quick-add chips.

If no portals are configured, the homepage hides the status portal section entirely.

### 3. Bookshelf hidden folders

- Lists top-level folders in the vault in a compact grid.
- System folders such as `00-工作室`, the template folder, and the attachment root are marked as built-in hidden and cannot be toggled off.
- Other folders can be toggled to hide them from the bookshelf cards. This only affects bookshelf display.

### 4. New note types

Each card represents an entry in the homepage **New** dialog:

| Field | Description | Example |
| --- | --- | --- |
| 名称 (Name) | Label on the card and in the dialog | `灵感`, `文章` |
| 模板文件 (Template, optional) | Vault-relative path to a Markdown template; leave empty for a blank note | `模板/文章模板.md` |
| 落点文件夹 (Destination folder) | Vault-relative destination folder; it must already exist | `03 产出文章` |
| 图标 (Icon) | Click the icon at the top-left to pick from built-in icons | `sparkles`, `book-open` |

If the destination folder is empty, Atrium Studio falls back to the `落点` property inside the template's frontmatter. Templates without a destination never create a file; a notice explains what to configure.

Card actions: `↑` / `↓` reorder, the trash icon deletes the card, and **添加类型** (Add type) appends a new card. If no note types are configured, the plugin attempts to discover existing `xxx模板.md` files in the template folder and infer their destination folder from frontmatter.

Icons are chosen from a built-in popover picker, so there is no need to type Lucide icon names.

### 5. Paths

Enter vault-relative paths directly; leave a field empty to restore its default. Nested paths such as `我的/模板` are supported.

| Setting | Default | Purpose |
| --- | --- | --- |
| 工作台笔记 (Workbench note) | `00-工作室/Home.md` | Note that displays the homepage |
| 模板文件夹 (Template folder) | `模板` | Folder containing Markdown templates |
| 日记文件夹 (Daily note folder) | `日记` | Folder for `YYYY-MM-DD.md` daily notes |
| 附件根目录 (Attachment root) | `▷附件` | Root folder for archived attachments |

### 6. Behavior

- **启动时打开工作台** (Open workbench on startup): opens the homepage when Obsidian starts (enabled by default).
- **自动归档新附件** (Auto-file new attachments): renames and archives pasted or dropped attachments (enabled by default).

If a required path is missing, clicking **今日日记** (Today's note) or **新建** (New) shows a notice instead of writing files. The notice includes a button that opens the relevant settings page.

## Customization

### Accent color

Icons, buttons, switches, highlights, progress bars, tags, and the default hero gradient use Obsidian's `--interactive-accent` variable (and colors mixed from it) rather than hard-coded colors.

- Obsidian's default accent is purple, so the controls start out purple.
- Change it in **Settings → Appearance → Accent color**. The workbench, settings UI, and native Obsidian controls update together without editing code or restarting.
- Light, dark, and third-party themes supply their own accent and text colors; the plugin adapts automatically.
- To use a different accent only inside the workbench, override `--interactive-accent` within the `.atrium` scope in `styles.css` or in a CSS snippet.

### Using AI to customize the code

Only two files contain source code: `main.js` (logic) and `styles.css` (styles). There is no build step. After editing, reload the plugin (toggle it off and on, or restart Obsidian).

Useful locations:

- Defaults and paths: `defaults` and `PATHS` in `onload`
- Homepage layout: `renderHomeLayer`
- Status portal statistics and rendering: `fillStatusPortals` and `filesWithStatus`
- Attachment archiving: `handleAttachmentInput` / `noteAttachmentFolder`
- Background selection and cleanup: `pickHomeBackground` and `sweepOldBackgrounds`

Back up the entire `.obsidian/plugins/atrium-studio/` folder before making changes.

## Data and privacy

Plugin runtime data is stored under `.obsidian/plugins/atrium-studio/`:

- `data.json`: settings (titles, portals, hidden folders, paths, background path, etc.)
- `today-targets.json` / `today-targets.backup.json`: goal data

This repository does **not** include `data.json`, `today-targets*.json`, personal notes, background images, or preset folder trees.

The plugin does not make network requests and does not collect telemetry.

## Troubleshooting

**The workbench is blank**
Make sure the note is in **Reading view** and the code block language is `atrium`.

**The homepage note was not created**
Verify that `main.js`, `manifest.json`, and `styles.css` exist in `.obsidian/plugins/atrium-studio/`, that the plugin is enabled, and that "Open workbench on startup" is on. You can also run **打开工作台** from the command palette or copy `starter/Home.md` into your vault.

**A folder is missing from the bookshelf**
It may be a system folder, hidden via **Bookshelf hidden folders**, or start with `.`. Unhide it in settings if needed.

**Pasted images are not archived**
The note is probably in the vault root or inside a system folder. Move it into a normal top-level folder first.

**A status is missing from the portals**
Open **Settings → Atrium Studio → Status portals**. If the status is not listed, add it manually and make sure the note's frontmatter uses `状态: your-value` with an ASCII colon.

**An old background disappeared**
Previous `Home-Background-*` files are intentionally moved to Obsidian's trash. You can restore them from `.trash`. Canceling the crop dialog changes nothing.

**A background video does not play**
Check that the file is `mp4`, `webm`, or `mov` and that the codec is supported by Electron (H.264 MP4 is the safest choice).

**Uninstalling**
Disable and remove the plugin in Obsidian settings. Optionally delete `00-工作室/` and any background files you no longer need under `▷附件/00-工作室/Home/`.

## Repository structure

```
atrium-studio/
├── main.js              Plugin logic (loaded directly by Obsidian)
├── styles.css           Styles
├── manifest.json        Plugin manifest (id: atrium-studio, name: Atrium Studio)
├── versions.json        Version to minimum Obsidian version map
├── .gitignore           Git ignore rules (excludes personal data and test vaults)
├── starter/
│   └── Home.md          Starter note containing only the atrium code block
├── assets/
│   ├── default-folders.png  Default folders after first launch
│   └── home-preview.png     Workbench homepage preview
├── LICENSE              PolyForm Noncommercial License 1.0.0
├── README.md            English documentation (this file)
└── README.zh-CN.md      Chinese documentation
```

## License

- Author: **池外 ChiWai**
- License: **PolyForm Noncommercial License 1.0.0** (full text in [`LICENSE`](LICENSE))
- Permitted: free use, modification, and sharing for personal purposes, and noncommercial use by noncommercial organizations (educational, charitable, public-interest, government, etc.).
- Not permitted: selling the software or modified versions, paid distribution, or any commercial use.
- Keep the `LICENSE` file and copyright/license notices in source headers when redistributing.
