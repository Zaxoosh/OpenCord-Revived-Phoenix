# Security

OpenCord Revived Phoenix is an unsigned preview that runs third-party code (Sunbird) inside Discord Phoenix, an alpha client. This page explains what we checked, what changed as a result, and what is still unverified.

## Security review (30 November 2026)

We reviewed the exact Sunbird Windows build used by the OpenCord Phoenix preview at the time, upstream commit `23fa1ac`. The unsigned launcher and `phoenix.dll` matched the [upstream GitHub Actions build](https://github.com/sunbird-tools/sunbird/actions/runs/46197436009) byte for byte.

### VirusTotal results

At the time of review, VirusTotal flagged the OpenCord installer on **1/67** engines, the Sunbird launcher on **24/68**, and the Sunbird DLL on **13/67**. The OpenCord scan covers the installer itself. It downloads Sunbird separately.

- [OpenCord installer](https://www.virustotal.com/gui/file/55103053b22d5826814f81079a02accffae6e26b1f1da3e6754ade7fec46b66a)
- [Sunbird launcher](https://www.virustotal.com/gui/file/3badced1c032ae8a87b005c10a3bcb5602b9f9e12f162fc975a3fc7f77a02c52)
- [Sunbird DLL](https://www.virustotal.com/gui/file/ab5bd240088c4c284c237ca6d393ac4004e579e5a644ba6d0c6fabf77052bea7)

### Sandbox results

In a five-minute Windows 11 run, Discord loaded the audited DLL. Triage scored the full run **8/10**, including the Discord installation and our manual test steps. The signed Discord installer alone scored **6/10**. We saw no evidence of credential theft in the observed activity. Testing stopped at sign-in, and Sunbird's UI patch failed to render, so signed-in and plugin behavior remain unverified. We observed no certificate-store value writes in the new trace. The original certificate alert remains unresolved.

- [Sunbird run](https://tria.ge/261130-bf8kpswt7j/behavioral1)
- [Discord control](https://tria.ge/261130-a4mgpshw3w/behavioral1)
- [Registry trace](https://tria.ge/261130-bf8kpswt7j/behavioral1/analog?q=SystemCertificates&main_event=Registry)

### Finding

At the time, OpenCord pinned only the Sunbird launcher's SHA-256. The launcher downloaded the runtime DLL and checked its Windows file header and a version marker, and its self-update path used CRC-32, which detects corruption but cannot authenticate the publisher. The review recommended verifying the launcher and runtime against a trusted signature or independently pinned cryptographic hashes before running them. See the [launcher and update source](https://github.com/sunbird-tools/sunbird/blob/23fa1ac34cf53e6f8e7d27172c230091d7a161cd/crates/inject/src/main.rs#L596-L763).

## What changed

- **v0.3.0** acted on the finding. Setup downloads the Sunbird launcher and `phoenix.dll` itself and checks each against a pinned SHA-256. The launcher checks both again before every launch, starts Sunbird in its fixed-DLL mode, and turns off Sunbird's own auto-update. If a file doesn't match, OpenCord stops and asks you to rerun setup. The pins live in [`installer/Bootstrap.cs`](installer/Bootstrap.cs).
- **v0.3.0** also added OpenCord's own update check. It only accepts installers from this repository's releases and checks them against the SHA-256 that GitHub lists for the file.
- A daily GitHub Action watches for new Sunbird and Discord Phoenix builds and opens a pull request with the new hashes, so each upgrade is reviewed before it ships.
- **v0.4.2** moved the pins to Sunbird `2026.11.30.1711-a501a6b` and Discord Phoenix `g5557ec4`.
- **v0.4.3** moves the pins to Sunbird `2026.12.03.1034-4a903ae` (Sunbird 0.6.6) and Discord Phoenix `gef01fa9`. This Sunbird adds a WebAssembly plugin runtime next to the JavaScript one and splits plugin permissions more finely; older permission names still grant the same access. It can also replace its own runtime from its settings page when it finds a launcher's `version.txt` beside `phoenix.dll`, so OpenCord no longer writes that file and removes it before each launch. That keeps the pinned runtime in place.
- **v0.4.4** moves the pins to Sunbird `2026.12.07.1821-8cc24e8` (Sunbird 0.7.2). Sunbird now serves its Windows launcher from its GitHub releases, so OpenCord downloads it from the matching release tag and checks it against both the pinned SHA-256 and the CRC-32 Sunbird publishes. Sunbird 0.7 can also update Discord Phoenix itself, using Discord's own packages checked against a pinned SHA-256. OpenCord's installer still sets up build 2383 on a fresh install, and Sunbird offers the newer build from there.
- **v0.4.5** moves the pins to Sunbird `2026.12.10.1147-771cf46b9` (Sunbird 0.8.1). Sunbird's site only serves its newest runtime, so each OpenCord release now also carries the exact launcher and `phoenix.dll` it pins. Setup downloads them from the OpenCord release first and falls back to Sunbird's own downloads, and the files must match the pinned SHA-256 either way. Sunbird is licensed under the EUPL-1.2, and its source is at https://github.com/sunbird-tools/sunbird.
- **v0.4.6** moves the pins to Sunbird `2026.12.17.1810-f215d3acb` (Sunbird 0.8.5). This Sunbird installs and updates its official plugins from its plugin registry (https://plugins.sunbird.tools/index.json) and checks each download against the SHA-256 that index lists. Those plugins are Sunbird's own and sit outside OpenCord's pins, as before. It also keeps plugin request hooks off Discord's sign-in endpoints, hides access tokens from its traffic capture and removes secret plugin settings from its logs.
- **v0.4.7** moves the pins to Sunbird `2026.12.21.2130-8e0c24c29` (Sunbird 0.8.7). This Sunbird lets WebAssembly plugins that have been granted file access save new files on desktop. A plugin writes through a save dialog or into a fresh export folder, cannot overwrite existing files and is never given the path.
- **v0.4.8** moves the pins to Sunbird `2026.12.26.0103-836e0fd0b` (Sunbird 0.8.8). It also fixes Sunbird replacing the pinned runtime when it was started outside OpenCord, for example by a `discord://` link: OpenCord now leaves `version.txt` in place once Discord has started, and removes it only while starting Discord itself. If a pinned file has changed anyway, the launcher restores it from a copy kept beside it, checked against the same SHA-256.
- For each update we read the upstream source changes and tested install and launch on Windows. The VirusTotal and sandbox results above apply to the earlier `23fa1ac` build and have not been repeated for the newer ones.

## Still open

- The OpenCord installer and Sunbird are unsigned, so some antivirus engines flag them.
- Signed-in and plugin behavior has not been verified in a sandbox.
- The certificate alert from the original sandbox run has not been explained.

## Reporting a problem

If you find a security issue, please don't post details publicly. Tell a moderator privately in the [OpenCord Discord server](https://discord.gg/Bmsp5DG4Fx), or use GitHub's private vulnerability reporting on this repository if it's enabled. For anything else, open an issue.
