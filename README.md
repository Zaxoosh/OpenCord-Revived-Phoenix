<div align="center">
  <img src="./assets/phoenix-mark.svg" width="104" height="104" alt="OpenCord Phoenix logo">
  <h1>OpenCord Revived · Phoenix Edition</h1>
  <p>OpenCord plugins on Discord’s native Rust desktop client.</p>
  <p>
    <a href="https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/stargazers"><img src="https://img.shields.io/github/stars/Zaxoosh/OpenCord-Revived-Phoenix?style=flat&amp;color=ffb07c" alt="GitHub stars"></a>
    <a href="https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/releases"><img src="https://img.shields.io/github/downloads/Zaxoosh/OpenCord-Revived-Phoenix/OpenCord-Revived-Phoenix-Setup-x64.exe?displayAssetName=false&amp;label=total%20installer%20downloads&amp;color=ff895c" alt="Total Windows installer downloads"></a>
    <a href="https://github.com/sponsors/Zaxoosh"><img src="https://img.shields.io/badge/Sponsor%20%40Zaxoosh-BD3482?style=flat&amp;logo=githubsponsors&amp;logoColor=white" alt="Sponsor Zaxoosh on GitHub"></a>
    <a href="https://discord.gg/Bmsp5DG4Fx"><img src="https://img.shields.io/badge/Discord-Join%20the%20testers-5865F2?style=flat&amp;logo=discord&amp;logoColor=white" alt="Join the OpenCord Revived Discord"></a>
  </p>
  <p><strong><a href="https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/releases/download/v0.4.4/OpenCord-Revived-Phoenix-Setup-x64.exe">Download for Windows x64</a></strong> · <a href="https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/releases/tag/v0.4.4">Release notes and checksum</a></p>
</div>

Phoenix Edition is the new native track for OpenCord Revived. It runs on Discord Phoenix through [Sunbird](https://github.com/sunbird-tools/sunbird) and brings OpenCord features into the client through Sunbird’s plugin API. The Windows preview includes 22 OpenCord plugins ported from the legacy catalog, and we’re still working through the rest.

<p align="center">
  <a href="./assets/promo-infographic.webp"><img src="./assets/promo-infographic.webp" width="520" alt="OpenCord Revived Phoenix at a glance: about 79% less idle memory than the old Electron client on one test PC, one installer, Sunbird files checked on every launch, and built-in plugins you can switch off."></a>
</p>

## Faster startup and a smaller memory footprint

Discord’s own desktop demo shows the Rust client opening in under a second, compared with roughly five to six seconds for its Electron client. Startup can vary with the build, machine, and enabled plugins. [Watch Discord’s Project Phoenix demo](https://www.youtube.com/watch?v=zgdPbgWaobQ).

In our Windows preview spot check, **Phoenix used about 79% less private memory** while the clients were idle.

| Windows desktop client | Median private memory | Client processes |
| --- | ---: | ---: |
| Legacy Electron installation | 1,687 MiB | 6 |
| OpenCord Revived Phoenix preview | 349 MiB | 1 |

The memory figures come from five paired samples on one Windows 11 PC with different plugin sets. [See the measurements and method](./PERFORMANCE.md).

## Install the Windows preview

1. Download **OpenCord-Revived-Phoenix-Setup-x64.exe** from the [v0.4.4 preview release](https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/releases/tag/v0.4.4) and open it from File Explorer.
2. Select **Install**. Setup downloads any missing Discord Phoenix and Sunbird files, checks each against its expected SHA-256, then adds the OpenCord plugins and Start menu shortcut. An internet connection is needed for missing components.
3. Select **Open OpenCord** or launch **OpenCord Revived (Phoenix)** from Start. OpenCord’s phoenix logo appears in the taskbar when you use that entry point. Manage the ports in **User Settings → Sunbird → Plugins**.

Setup uses the current Windows profile and can also refresh or repair an existing installation. OpenCord uses one reviewed Sunbird build, checks its files every time it launches Discord, and turns off Sunbird’s own auto-update so nothing swaps them unnoticed. If the check fails, run setup again to restore them. Once a day, the launcher checks this repository’s releases and offers to download a newer installer, which it checks against the SHA-256 GitHub lists before opening it. To check straight away, open **User Settings → Sunbird → Plugins → OpenCord Updates** and select **Check for updates**. The preview EXE is unsigned. Its SHA-256 is listed with the release assets. Phoenix is an alpha, and Discord updates can temporarily affect compatibility.

## Included plugins

Each plugin can be turned on or off under **User Settings → Sunbird → Plugins**. Some ask for permissions, such as reaching Discord’s API or outside websites, when you turn them on.

**Using commands on desktop:** pick the command from the `/` list, then click **args** and type the rest there. Text typed straight after the command name is dropped by Discord.

### Copy and share

| Plugin | How to use it |
| --- | --- |
| **Copy User URLs** | Choose **Copy Author Profile Link** in a message’s menu. |
| **Copy Sticker Links** | Choose **Copy Sticker Link** in the menu of a message with a sticker. |
| **Copy Emoji Markdown** | Choose **Copy Emoji Markdown** in the menu of a message whose text or reactions contain custom emoji. |
| **Avatar Grabber** | Run `/oc-avatar` for yours, or with a user ID for someone else’s, or choose **Copy Author Avatar Link** in a message’s menu. Copies the full-size avatar link. |

### Chat commands

| Plugin | How to use it |
| --- | --- |
| **Send Timestamps** | Run `/oc-timestamp now R` or `/oc-timestamp 2026-12-01 18:30 F` to copy timestamp markup. Times are local. |
| **Text Styles** | `/oc-bold`, `/oc-smallcaps`, `/oc-vaporwave`, `/oc-leet`, `/oc-clap`, `/oc-spaceout`, `/oc-starify` and `/oc-reverse` send your message restyled. Mentions, emoji and links are left alone. |
| **Quick Commands** | `/oc-calc (2+3)*4` works out and copies a sum, `/oc-poll Question \| yes \| no` posts a poll, and `/oc-google cats` sends a search link. |
| **Lookup** | `/oc-define word` and `/oc-wiki topic` show a definition or a short Wikipedia summary in a panel only you see. |
| **Reminders** | `/oc-remindme 20m stretch`, `/oc-schedule 2h See you soon!` to send later, and `/oc-scheduled` to see or cancel them. Runs while Discord is open. |
| **AI Tools** | With your own API key for any OpenAI-compatible service: `/oc-summarize` recent chat, `/oc-ai-rewrite` a message, or `/oc-ai-translate Spanish \| text`. Text you use them on is sent to that service. |

### Message tools

| Plugin | How to use it |
| --- | --- |
| **Message Tools** | **Decode Base64**, **Convert Units** and **Count Words** in a message’s menu. Tone tags like `/j` or `/s` are explained under the message. |
| **Outgoing Tidy** | Turns Canary and PTB message links into normal ones as you send them. Can also capitalise sentences and add a signature. |
| **Info Extras** | A 📌 on pinned messages, server details under invite links, and the account creation date on profiles. |
| **Bookmarks** | Choose **Bookmark Message** in a message’s menu, then open your list with `/oc-bookmarks` or the toolbar button. Saved on this PC. |
| **Search Tools** | `/oc-inrole Moderator` lists who has a role, **Jump to Their Latest Message** finds someone’s newest post, and **Find Replies** lists replies to a message. |

### Friends and people

| Plugin | How to use it |
| --- | --- |
| **Pinned Friends** | Press **Ctrl+Alt+P** or choose **Open Pinned Friends** in the plugin’s settings. Add Discord friends, then open or copy their profile links from the panel. Pins are saved locally for each account. |
| **User Notes** | Open a profile’s **My Notes** tab to keep a private note and a short tag. The tag shows on their messages. Saved on this PC. |
| **Streaks** | Shows 🔥 and a count on messages from friends you’ve swapped DMs with on consecutive days. |
| **Status Presets** | `/oc-status 🎮 Gaming for 2h`, `/oc-presence dnd for 1h`, or `/oc-status-preset` to pick a saved status. |

### Notifications and filters

| Plugin | How to use it |
| --- | --- |
| **Alerts** | Get notified when messages contain your keywords, when chosen people post, or when someone pings you and deletes it. Set it up in the plugin’s settings. |
| **Quiet** | Hide messages with blocked words, stop chosen people from pinging you, or choose **Hide Message** in a message’s menu. Only changes what you see. |

### Navigation

| Plugin | How to use it |
| --- | --- |
| **Jump to Latest** | Open Discord from the **OpenCord Revived (Phoenix)** Start shortcut. When a text channel opens, its message list moves to the newest messages. You can still scroll back normally. |

Jump to Latest is inspired by the legacy **JumpTo** plugin, and Pinned Friends by [MathDuck’s PinFriends](https://github.com/MathDuck/PinFriends). Sunbird already supplies link-based **FakeNitro** for emoji and stickers and **Desktop Themes** for local themes.

Clear URLs, No Reply Mention, Silent Typing, Message Latency, No Blocked Messages, Member Count, and Platform Indicators already have equivalents in Sunbird’s plugin catalog. We’re porting more of the legacy collection as Phoenix exposes the APIs they need. [Request a plugin port or report a bug](https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/issues). You can also [join the OpenCord Revived Discord](https://discord.gg/Bmsp5DG4Fx) to test new builds, get install help, and follow releases.

Existing Electron plugins and settings require individual migration. If you rely on plugins still awaiting a port, [the legacy OpenCord Revived repository](https://github.com/Zaxoosh/OpenCord-Revived) has the Electron edition.

## Build from source

Run `.\installer\build.ps1` on Windows x64. Add `-IncludeDev` to also bundle the in-progress plugins in `plugins/dev/`. The script uses the Windows .NET Framework C# compiler and writes the installer and its SHA-256 sidecar to `dist/`. Each file in `plugins/` can also be installed individually through Sunbird’s **Install from File** action.

The bootstrapper pins the Discord Phoenix installer and one reviewed [Sunbird](https://sunbird.tools/) build: its launcher and `phoenix.dll`. When Sunbird ships a new build, review it, then update `SunbirdVersion` and each file’s URL, size, and SHA-256 in `installer/Bootstrap.cs`. A daily GitHub Action (`.github/workflows/sunbird-watch.yml`) does this automatically and opens a pull request when Sunbird publishes a new build.

OpenCord Revived for Phoenix is community maintained, based on [OpenCord Revived](https://github.com/Zaxoosh/OpenCord-Revived), and distributed under [GPL-3.0-or-later](./LICENSE). Sunbird is a separate upstream project licensed under [EUPL-1.2](https://github.com/sunbird-tools/sunbird/blob/main/LICENSE).
