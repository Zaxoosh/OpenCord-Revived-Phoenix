"""Checks the Sunbird and Discord Phoenix builds pinned in installer/Bootstrap.cs.

Sunbird publishes its launcher and runtime in version.json, and sunbird.tools links the
Discord Phoenix Windows installer it supports, with its SHA-256. When either has changed,
this downloads the new files, checks them, rewrites the pinned values in Bootstrap.cs,
writes a pull-request body to the file named by PR_BODY, and prints a short summary
for the pull-request title. It prints nothing when every pin is current.
"""

import hashlib
import json
import os
import re
import subprocess
import sys

SITE = "https://assets.sunbird.tools"
PAGE = "https://sunbird.tools/"
BOOTSTRAP = os.path.join(os.path.dirname(__file__), "..", "..", "installer", "Bootstrap.cs")
SUNBIRD_FILES = {
    "SunbirdSetup": "sunbird-windows-x86_64.exe",
    "SunbirdRuntime": "phoenix-windows-x86_64.dll",
}
MAX_SIZE = 600 * 1024 * 1024


def fetch(url):
    # curl rather than urllib: the Phoenix mirror serves an incomplete certificate chain that
    # Python's TLS stack rejects. curl still verifies the certificate.
    result = subprocess.run(
        ["curl", "-fsSL", "--proto", "=https", "--max-time", "600", "--max-filesize", str(MAX_SIZE),
         "-A", "OpenCord-Revived-Phoenix-sunbird-watch", url],
        capture_output=True,
    )
    if result.returncode != 0:
        sys.exit("could not download " + url + ": " + result.stderr.decode("utf-8", "replace").strip())
    return result.stdout


def pin_pattern(field):
    return re.compile(
        r'(Dependency ' + field + r' = new Dependency\(\s*"[^"]*", "[^"]*",\s*)"([^"]*)",\s*"([0-9a-f]{64})", (\d+)\)'
    )


def read_pin(source, field):
    match = pin_pattern(field).search(source)
    if not match:
        sys.exit("could not find the " + field + " pin in Bootstrap.cs")
    return match.group(2), match.group(3), int(match.group(4))


def write_pin(source, field, url, digest, size):
    replaced, count = pin_pattern(field).subn(
        lambda m: m.group(1) + '"' + url + '",\n        "' + digest + '", ' + str(size) + ")", source
    )
    if count != 1:
        sys.exit("could not update the " + field + " pin in Bootstrap.cs")
    return replaced


def check_sunbird(source, notes):
    manifest = json.loads(fetch(SITE + "/version.json"))
    latest = manifest["loader"]
    pinned = re.search(r'SunbirdVersion = "([^"]+)"', source).group(1)
    if latest == pinned:
        return source, None

    rows = []
    for field, asset in SUNBIRD_FILES.items():
        url = SITE + "/plugins/" + asset
        data = fetch(url)
        if not data.startswith(b"MZ"):
            sys.exit(asset + " is not a Windows executable")
        digest = hashlib.sha256(data).hexdigest()
        source = write_pin(source, field, url, digest, len(data))
        rows.append("| `%s` | %d | `%s` |" % (asset, len(data), digest))
    source = source.replace('SunbirdVersion = "' + pinned + '"', 'SunbirdVersion = "' + latest + '"')

    old_commit, new_commit = pinned.rsplit("-", 1)[-1], latest.rsplit("-", 1)[-1]
    notes += [
        "### Sunbird",
        "",
        "- Pinned now: `%s`" % pinned,
        "- New build: `%s`" % latest,
        "- Upstream changes: https://github.com/sunbird-tools/sunbird/compare/%s...%s" % (old_commit, new_commit),
        "",
        "| File | Size | SHA-256 |",
        "| --- | ---: | --- |",
        *rows,
        "",
    ]
    return source, "Sunbird " + latest


def check_phoenix(source, notes):
    page = fetch(PAGE).decode("utf-8", "replace")
    found = re.search(r'(https://dl\.redeem\.saarland/desktop/[A-Za-z0-9]+/windows-x64-setup\.exe)', page)
    if not found:
        sys.exit("sunbird.tools no longer links a Windows Phoenix installer")
    url = found.group(1)
    listed = re.search(r"[0-9a-f]{64}", page[found.end():found.end() + 2000])
    if not listed:
        sys.exit("sunbird.tools lists no SHA-256 next to the Windows Phoenix installer")
    listed = listed.group(0)

    pinned_url, pinned_digest, _ = read_pin(source, "PhoenixSetup")
    if url == pinned_url and listed == pinned_digest:
        return source, None

    data = fetch(url)
    if not data.startswith(b"MZ"):
        sys.exit("the Windows Phoenix installer is not a Windows executable")
    digest = hashlib.sha256(data).hexdigest()
    if digest != listed:
        sys.exit("the Windows Phoenix installer does not match the SHA-256 sunbird.tools lists")
    source = write_pin(source, "PhoenixSetup", url, digest, len(data))

    supported = json.loads(fetch("https://raw.githubusercontent.com/sunbird-tools/sunbird/main/web/discord.json"))
    build = supported.get("desktop", {}).get("windows")
    if build:
        source = re.sub(r'PhoenixBuild = "[^"]+"', 'PhoenixBuild = "' + build + '"', source)
    notes += [
        "### Discord Phoenix",
        "",
        "sunbird.tools now links a different Windows installer.",
        "",
        "- Pinned now: %s (`%s`)" % (pinned_url, pinned_digest),
        "- New: %s (`%s`, %d bytes)" % (url, digest, len(data)),
        "- Windows build Sunbird lists as supported: `%s` (set as `PhoenixBuild`; check the installer really provides it)" % (build or "unknown"),
        "",
    ]
    return source, "Discord Phoenix " + url.split("/")[-2]


def main():
    source = open(BOOTSTRAP, encoding="utf-8").read()
    notes = []
    source, sunbird = check_sunbird(source, notes)
    source, phoenix = check_phoenix(source, notes)
    changes = [change for change in (sunbird, phoenix) if change]
    if not changes:
        return

    open(BOOTSTRAP, "w", encoding="utf-8", newline="\n").write(source)
    body = "\n".join(
        ["New upstream builds are available. This updates the pins OpenCord installs and checks.", ""]
        + notes
        + [
            "Before merging: read the upstream changes, check the new files on VirusTotal, test install and "
            "launch on Windows, then cut a new OpenCord release so users get the new pins.",
        ]
    )
    with open(os.environ.get("PR_BODY", "pr-body.md"), "w", encoding="utf-8") as handle:
        handle.write(body + "\n")
    print(" and ".join(changes))


if __name__ == "__main__":
    main()
