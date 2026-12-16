# GM Dashboard

GM Dashboard is a desktop tool for tabletop game masters. It runs on Tauri v2, React 19, TypeScript, and Vite. It keeps session tools in one window and saves all data locally.

## Features

- **Timer**: Make clock countdown timers or incremental timers for rounds and effects. Incremental timers change by one, stop at zero, and reset to their starting value. Group incremental timers to change all members at once or individually.
- **Health Tracker**: Track HP and other resource pools for multiple targets.
- **Random Table**: Create weighted random tables and roll on them.
- **Creature**: Store creature stat blocks and open them in tabs in the stat block drawer.
- **CSV Import**: Upload `.csv` files to create or update random tables and named creature libraries. The filename names the table or library.
- **Sidebar and Search**: Open each feature from the sidebar. Search timers, trackers, tables, and creatures from one query.
- **Resizable Layout**: Drag panel dividers or use arrow keys to resize the sidebar, timer panel, health panel, and creature drawer. Panel sizes are saved with the app data.
- **Workspaces**: Keep separate named workspaces and switch them from the sidebar. Each workspace has its own timers, trackers, active tables, and creature tabs. The random table and creature library is shared.
- **Workspace Themes**: Give each workspace a genre look: Default, Fantasy, Sci-fi, or Modern. Each theme has light and dark variants. The theme is saved with the workspace.
- **Light/Dark Mode**: Switch each workspace between light and dark mode with the sun/moon pill beside the Theme picker. A workspace with no saved choice follows the system setting.
- **Local Persistence**: The app saves its document as JSON in the app data directory.

## CSV Import

The **Import CSV** button in the Random tables panel imports table entries. The filename without `.csv` becomes the table name. A table CSV can have a header or no header:

```csv
text,weight
Goblin,2
Wolf,1
```

```csv
Goblin
Wolf
```

`weight` is optional and defaults to `1`.

Use **Download CSV template** in the Random tables panel to get a header-only template named `My Table.csv`. Rename the file to set the table name, then add one entry per row. The panel shows a confirmation when the download starts.

The **Import CSV** button in the Creature library panel imports creatures. The filename without `.csv` becomes the creature library name. The first row is the header. `name` is required. `system`, `tags`, `maxHp`, and `notes` are optional. Every other column becomes a freeform creature field.

```csv
name,system,tags,maxHp,notes,AC,Speed
Goblin,Generic,"goblinoid, forest",9,Sneaky,15,30 ft
Ogre,Generic,giant,59,Slow,11,40 ft
```

Use **Download CSV template** in the Creature library panel to get a header-only template named `My Creatures.csv`. Rename the file to set the creature library name, then add one row per creature. The panel shows a confirmation when the download starts.

Select one or more `.csv` files at a time. If a filename matches an existing table or creature library, the app asks whether to Replace or Append.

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

## CI Builds

GitHub Actions builds and packages the app on Windows, Linux, and macOS. The build workflow runs on pushes to `main`, on pull requests, and on manual dispatch. Pull requests validate all platforms and upload artifacts without creating a release.

Merging a PR to `main` also runs Release Please. It reads Conventional Commit messages (`fix:` for patch, `feat:` for minor, and `feat!:` or another `!` type for major) and opens or updates a release PR. Merging the release PR updates the version in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`.

The push from the release PR merge triggers the build workflow. The workflow checks the version in `src-tauri/tauri.conf.json`. If no published release exists for `v<version>`, all platform builds upload to a draft release. The workflow publishes the release automatically after every build succeeds, then marks the release PR as tagged. You can still bump the version manually to create a release without a release PR.

Release Please uses `GITHUB_TOKEN` by default. Enable **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests** for that token. If branch protection requires CI checks on the release PR, create a token with `contents`, `issues`, and `pull-requests` write access and add it as the `RELEASE_PLEASE_TOKEN` secret.

## Code Signing

The workflow signs builds when repository secrets exist in **Settings → Secrets and variables → Actions**. Without signing secrets, builds stay unsigned. macOS builds use ad-hoc signing as a fallback.

| Platform | Secrets |
| --- | --- |
| Windows | `WINDOWS_CERTIFICATE` (base64 `.pfx`), `WINDOWS_CERTIFICATE_PASSWORD`. Optional variable: `WINDOWS_TIMESTAMP_URL`. |
| macOS | `APPLE_CERTIFICATE` (base64 `.p12`), `APPLE_CERTIFICATE_PASSWORD`, optional `APPLE_SIGNING_IDENTITY`. Notarization: `APPLE_API_KEY`, `APPLE_API_ISSUER`, `APPLE_API_KEY_P8`; or `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`. |
| Linux | `GPG_PRIVATE_KEY` (ASCII-armored private key), optional `GPG_KEY_ID` and `GPG_PASSPHRASE`. |

Windows imports the `.pfx` certificate into the runner certificate store and creates a temporary Tauri config for signing. macOS imports the `.p12` certificate into a temporary keychain, signs the app, and notarizes it. Linux imports the GPG key to sign AppImage and RPM bundles. The workflow does not sign DEB packages.

## App Data

The app saves its data to `app-data.json` in the Tauri app data directory. On Windows, the default path is `%APPDATA%\com.gm.dashboard\app-data.json`.

If the app rejects an unreadable or invalid `app-data.json` file, it moves the file to a backup named `app-data.backup-*.json` in the same directory.

Version 1 app data files migrate to a default workspace automatically on load.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)
