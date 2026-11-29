<div align="center">
  <img src="./assets/phoenix-mark.svg" width="104" height="104" alt="OpenCord Phoenix logo">
  <h1>OpenCord Revived · Phoenix Edition</h1>
  <p>OpenCord plugins on Discord’s native Rust desktop client.</p>
  <p><strong><a href="https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/releases/download/v0.2.0/OpenCord-Revived-Phoenix-Setup-x64.exe">Download for Windows x64</a></strong> · <a href="https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/releases/tag/v0.2.0">Release notes and checksum</a></p>
</div>

Phoenix Edition is the new native track for OpenCord Revived. It runs on Discord Phoenix through [Sunbird](https://github.com/sunbird-tools/sunbird) and brings OpenCord features into the client through Sunbird’s plugin API. The first Windows preview includes three ports, and we’re actively working through the legacy plugin catalog.

## Faster startup and a smaller memory footprint

Discord’s own desktop demo shows the Rust client opening in under a second, compared with roughly five to six seconds for its Electron client. Startup can vary with the build, machine, and enabled plugins. [Watch Discord’s Project Phoenix demo](https://www.youtube.com/watch?v=zgdPbgWaobQ).

In our Windows preview spot check, **Phoenix used about 79% less private memory** while the clients were idle.

| Windows desktop client | Median private memory | Client processes |
| --- | ---: | ---: |
| Legacy Electron installation | 1,687 MiB | 6 |
| OpenCord Revived Phoenix preview | 349 MiB | 1 |

The memory figures come from five paired samples on one Windows 11 PC with different plugin sets. [See the measurements and method](./PERFORMANCE.md).

## Install the Windows preview

1. Download **OpenCord-Revived-Phoenix-Setup-x64.exe** from the [v0.2.0 preview release](https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/releases/tag/v0.2.0) and open it from File Explorer.
2. Select **Install**. Setup downloads and verifies any missing Discord Phoenix and Sunbird installers, then adds the OpenCord plugins and Start menu shortcut. An internet connection is needed for missing components.
3. Select **Open OpenCord** or launch **OpenCord Revived (Phoenix)** from Start. OpenCord’s phoenix logo appears in the taskbar when you use that entry point. Manage the ports in **User Settings → Sunbird → Plugins**.

Setup uses the current Windows profile and can also refresh an existing installation. The preview EXE is unsigned. Its SHA-256 is listed with the release assets. Phoenix is an alpha, and Discord updates can temporarily affect compatibility.

## Plugins we’re porting

| Available in this preview | Where to use it |
| --- | --- |
| **CopyUserURLs** | Choose **Copy Author Profile Link** in a message’s menu. |
| **CopyStickerLinks** | Choose **Copy Sticker Link** in the menu of a message with a sticker. |
| **SendTimestamps** | Run `/oc-timestamp now R` or `/oc-timestamp 2026-12-01 18:30 F` to copy timestamp markup. Times are local. |

Development builds add **Jump to Latest**, inspired by the legacy **JumpTo** plugin. Open Discord through the **OpenCord Revived (Phoenix)** Start shortcut. When a text channel opens, the Windows launcher moves its message list to the newest messages. Turn it off under **User Settings → Sunbird → Plugins**. You can still scroll back normally after a channel opens.

Development builds also add **Pinned Friends**, inspired by [MathDuck’s PinFriends](https://github.com/MathDuck/PinFriends). Press **Ctrl+Alt+P** or choose **Open Pinned Friends** in the plugin’s settings. Add existing Discord friends, then open or copy their profile links from the pinned panel. Your pins are saved locally for each account.

In the plugin’s settings, enter a name in **Search friends** and choose **Find friends to pin** or **Find pinned friends**. The local **/oc-friends** command also searches friends you can pin. To pin someone from chat, right-click one of their messages and choose **Pin Author to Pinned Friends**. Phoenix currently exposes this action in the message menu.

Clear URLs, No Reply Mention, Silent Typing, Message Latency, No Blocked Messages, Member Count, and Platform Indicators already have equivalents in Sunbird’s plugin catalog. We’re porting more of the legacy collection as Phoenix exposes the APIs they need. [Request a plugin port or report a bug](https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/issues).

Existing Electron plugins and settings require individual migration. If you rely on plugins still awaiting a port, [the legacy OpenCord Revived repository](https://github.com/Zaxoosh/OpenCord-Revived) has the Electron edition.

## Build from source

Run `.\installer\build.ps1` on Windows x64. The script uses the Windows .NET Framework C# compiler and writes the installer and its SHA-256 sidecar to `dist/`. Each file in `plugins/` can also be installed individually through Sunbird’s **Install from File** action.

The bootstrapper pins the tested Windows downloads listed by [Sunbird](https://sunbird.tools/). When updating a dependency, verify the replacement and update its URL, size, and SHA-256 in `installer/Bootstrap.cs`.

OpenCord Revived for Phoenix is community maintained, based on [OpenCord Revived](https://github.com/Zaxoosh/OpenCord-Revived), and distributed under [GPL-3.0-or-later](./LICENSE). Sunbird is a separate upstream project licensed under [EUPL-1.2](https://github.com/sunbird-tools/sunbird/blob/main/LICENSE).
