# GM Dashboard

GM Dashboard is a desktop tool for tabletop game masters. It runs on Tauri v2, React 19, TypeScript, and Vite. It keeps session tools in one window and saves all data locally.

## Features

- **Timer**: Make clock countdown timers or incremental timers for rounds and effects. Incremental timers change by one, stop at zero, and reset to their starting value. Group incremental timers to change all members at once or individually.
- **Health Tracker**: Track HP and other resource pools for multiple targets.
- **Random Table**: Create weighted random tables and roll on them.
- **Creature**: Store creature stat blocks and open them in tabs in the stat block drawer.
- **Sidebar and Search**: Open each feature from the sidebar. Search timers, trackers, tables, and creatures from one query.
- **Resizable Layout**: Drag panel dividers or use arrow keys to resize the sidebar, timer panel, health panel, and creature drawer. Panel sizes are saved with the app data.
- **Workspaces**: Keep separate named workspaces and switch them from the sidebar. Each workspace has its own timers, trackers, active tables, and creature tabs. The random table and creature library is shared.
- **Local Persistence**: The app saves its document as JSON in the app data directory.

## Prerequisites

- [Node.js](https://nodejs.org/) and npm
- [Rust](https://www.rust-lang.org/tools/install) and Cargo
- [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your operating system (for example, Microsoft C++ Build Tools and WebView2 on Windows)

On Windows, Cargo is usually installed at `%USERPROFILE%\.cargo\bin`. Add that directory to `PATH` if `cargo` is not found.

## Commands

Install dependencies:

```sh
npm install
```

Run the desktop app in development:

```sh
npm run tauri dev
```

Run the test suite:

```sh
npm test
```

Build the frontend only:

```sh
npm run build
```

Build the desktop app and release bundle:

```sh
npm run tauri build
```

## App Data

The app saves its data to `app-data.json` in the Tauri app data directory. On Windows, the default path is `%APPDATA%\com.gm.dashboard\app-data.json`.

If the app rejects an unreadable or invalid `app-data.json` file, it moves the file to a backup named `app-data.backup-*.json` in the same directory.

Version 1 app data files migrate to a default workspace automatically on load.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)
