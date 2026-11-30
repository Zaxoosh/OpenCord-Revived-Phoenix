"""Checks Sunbird's published build against the one pinned in installer/Bootstrap.cs.

When Sunbird has shipped a new build, this downloads its Windows launcher and runtime,
rewrites the pinned version, sizes and SHA-256 values in Bootstrap.cs, and writes a
pull-request body to the file named by the PR_BODY environment variable. It prints
the new version, or nothing when the pin is current.
"""

import hashlib
import json
import os
import re
import sys
import urllib.request

SITE = "https://assets.sunbird.tools"
BOOTSTRAP = os.path.join(os.path.dirname(__file__), "..", "..", "installer", "Bootstrap.cs")
FILES = {
    "SunbirdSetup": "sunbird-windows-x86_64.exe",
    "SunbirdRuntime": "phoenix-windows-x86_64.dll",
}


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "OpenCord-Revived-Phoenix-sunbird-watch"})
    with urllib.request.urlopen(request, timeout=120) as response:
        return response.read()


def main():
    manifest = json.loads(fetch(SITE + "/version.json"))
    latest = manifest["loader"]
    source = open(BOOTSTRAP, encoding="utf-8").read()
    pinned = re.search(r'SunbirdVersion = "([^"]+)"', source).group(1)
    if latest == pinned:
        return

    rows = []
    for field, asset in FILES.items():
        data = fetch(SITE + "/plugins/" + asset)
        if not data.startswith(b"MZ"):
            sys.exit(asset + " is not a Windows executable")
        digest = hashlib.sha256(data).hexdigest()
        pattern = re.compile(
            r'(Dependency ' + field + r' = new Dependency\(\s*"[^"]*", "[^"]*",\s*"[^"]*",\s*)"[0-9a-f]{64}", \d+\)'
        )
        source, count = pattern.subn(lambda m: m.group(1) + '"' + digest + '", ' + str(len(data)) + ")", source)
        if count != 1:
            sys.exit("could not find the " + field + " pin in Bootstrap.cs")
        rows.append("| `%s` | %d | `%s` |" % (asset, len(data), digest))

    source = source.replace('SunbirdVersion = "' + pinned + '"', 'SunbirdVersion = "' + latest + '"')
    open(BOOTSTRAP, "w", encoding="utf-8", newline="\n").write(source)

    old_commit, new_commit = pinned.rsplit("-", 1)[-1], latest.rsplit("-", 1)[-1]
    body = "\n".join([
        "Sunbird has published a new build. This updates the pinned launcher and runtime that OpenCord installs and checks on every launch.",
        "",
        "- Pinned now: `%s`" % pinned,
        "- New build: `%s`" % latest,
        "- Upstream changes: https://github.com/sunbird-tools/sunbird/compare/%s...%s" % (old_commit, new_commit),
        "",
        "| File | Size | SHA-256 |",
        "| --- | ---: | --- |",
        *rows,
        "",
        "Before merging: read the upstream changes, check the new files on VirusTotal, test install and launch on Windows, then cut a new OpenCord release so users get the new pins.",
    ])
    with open(os.environ.get("PR_BODY", "pr-body.md"), "w", encoding="utf-8") as handle:
        handle.write(body + "\n")
    print(latest)


if __name__ == "__main__":
    main()
