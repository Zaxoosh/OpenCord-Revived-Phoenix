/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

/// Checks this repository's GitHub releases for a newer OpenCord installer, at most once a day,
/// after Discord has opened. It asks before downloading, checks the download against the SHA-256
/// GitHub records for the release asset, then opens the new installer for the user to run.
internal static class Updater
{
    internal const string Repository = "Zaxoosh/OpenCord-Revived-Phoenix";
    private const string Asset = "OpenCord-Revived-Phoenix-Setup-x64.exe";
    private const long MaxSize = 32 * 1024 * 1024;
    private static readonly TimeSpan Interval = TimeSpan.FromHours(20);
    private static readonly string Stamp = Path.Combine(Bootstrap.InstallDir, "last-update-check.txt");

    internal sealed class Release
    {
        internal Version Version;
        internal string Tag, Url, Sha256;
        internal long Size;
    }

    /// Starts the check in its own process so a slow network never holds up the launch.
    internal static void Start()
    {
        if (!File.Exists(Bootstrap.Launcher) || !Due()) return;
        try
        {
            using (Process.Start(new ProcessStartInfo(Bootstrap.Launcher, "--check-update")
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                WorkingDirectory = Bootstrap.InstallDir
            })) { }
        }
        catch (System.ComponentModel.Win32Exception) { }
    }

    internal static void Run()
    {
        bool owns;
        using (var mutex = new Mutex(true, "Local\\OpenCord.UpdateCheck", out owns))
        {
            if (!owns || !Due()) return;
            Release release;
            try
            {
                File.WriteAllText(Stamp, DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture));
                using (HttpClient client = MakeClient())
                    release = FindNewer(client, Assembly.GetExecutingAssembly().GetName().Version);
                if (release == null) return;
            }
            catch (Exception) { return; } // No network or GitHub is down: try again next launch.

            Application.EnableVisualStyles();
            string question = String.Format(
                "OpenCord Revived {0} is available. You have {1}.\n\nDownload and open the new installer now?",
                release.Tag, Current());
            if (MessageBox.Show(question, Bootstrap.Title, MessageBoxButtons.YesNo, MessageBoxIcon.Information) != DialogResult.Yes)
                return;

            try
            {
                string installer;
                using (HttpClient client = MakeClient()) installer = Download(client, release);
                using (Process.Start(new ProcessStartInfo(installer) { UseShellExecute = true })) { }
            }
            catch (Exception error)
            {
                Setup.ShowError("The update could not be downloaded or verified. " + error.Message +
                    "\n\nYou can download it from github.com/" + Repository + "/releases.");
            }
        }
    }

    private static bool Due()
    {
        try
        {
            DateTime last;
            return !File.Exists(Stamp) ||
                !DateTime.TryParse(File.ReadAllText(Stamp), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out last) ||
                DateTime.UtcNow - last >= Interval || last > DateTime.UtcNow;
        }
        catch (IOException) { return false; }
        catch (UnauthorizedAccessException) { return false; }
    }

    private static string Current()
    {
        Version version = Assembly.GetExecutingAssembly().GetName().Version;
        return "v" + version.ToString(3);
    }

    private static HttpClient MakeClient()
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        var client = new HttpClient { Timeout = TimeSpan.FromMinutes(2) };
        client.DefaultRequestHeaders.UserAgent.ParseAdd("OpenCord-Revived-Phoenix-Updater");
        client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
        return client;
    }

    /// The newest published release (previews included) whose version is above <paramref name="current"/>
    /// and which carries the installer with a GitHub SHA-256 digest.
    internal static Release FindNewer(HttpClient client, Version current)
    {
        string json = client.GetStringAsync("https://api.github.com/repos/" + Repository + "/releases?per_page=20")
            .GetAwaiter().GetResult();
        return Pick(json, current);
    }

    internal static Release Pick(string json, Version current)
    {
        var serializer = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };
        var releases = serializer.Deserialize<ArrayList>(json);
        Release best = null;
        foreach (object item in releases)
        {
            var release = item as Dictionary<string, object>;
            if (release == null || true.Equals(Get(release, "draft"))) continue;
            string tag = Get(release, "tag_name") as string;
            Version version;
            if (tag == null || !Version.TryParse(tag.TrimStart('v', 'V'), out version)) continue;
            version = Normalize(version);
            if (version <= Normalize(current) || (best != null && version <= best.Version)) continue;

            var assets = Get(release, "assets") as ArrayList;
            if (assets == null) continue;
            foreach (object entry in assets)
            {
                var asset = entry as Dictionary<string, object>;
                if (asset == null || (Get(asset, "name") as string) != Asset) continue;
                string digest = Get(asset, "digest") as string;
                string url = Get(asset, "browser_download_url") as string;
                long size = Convert.ToInt64(Get(asset, "size") ?? 0L, CultureInfo.InvariantCulture);
                if (digest == null || !digest.StartsWith("sha256:", StringComparison.Ordinal) || url == null) continue;
                Uri uri;
                if (!Uri.TryCreate(url, UriKind.Absolute, out uri) || uri.Scheme != Uri.UriSchemeHttps || uri.Host != "github.com" ||
                    !uri.AbsolutePath.StartsWith("/" + Repository + "/releases/download/", StringComparison.Ordinal)) continue;
                if (size <= 0 || size > MaxSize) continue;
                best = new Release { Version = version, Tag = tag, Url = url, Sha256 = digest.Substring(7), Size = size };
            }
        }
        return best;
    }

    private static object Get(Dictionary<string, object> map, string key)
    {
        object value;
        return map.TryGetValue(key, out value) ? value : null;
    }

    private static Version Normalize(Version version)
    {
        return new Version(version.Major, version.Minor, Math.Max(version.Build, 0));
    }

    internal static string Download(HttpClient client, Release release)
    {
        string folder = Path.Combine(Path.GetTempPath(), "OpenCordUpdate-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);
        string destination = Path.Combine(folder, Asset);
        using (var response = client.GetAsync(release.Url, HttpCompletionOption.ResponseHeadersRead).GetAwaiter().GetResult())
        {
            response.EnsureSuccessStatusCode();
            if (response.RequestMessage.RequestUri.Scheme != Uri.UriSchemeHttps)
                throw new IOException("The download server redirected away from HTTPS.");
            using (Stream input = response.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
            using (Stream output = File.Open(destination, FileMode.CreateNew, FileAccess.Write))
            {
                var buffer = new byte[65536];
                long received = 0;
                int read;
                while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
                {
                    received += read;
                    if (received > release.Size) throw new IOException("The download is larger than the release lists.");
                    output.Write(buffer, 0, read);
                }
                if (received != release.Size) throw new IOException("The download is incomplete.");
            }
        }

        using (Stream input = File.OpenRead(destination))
        using (var sha256 = SHA256.Create())
        {
            string actual = BitConverter.ToString(sha256.ComputeHash(input)).Replace("-", "");
            if (!String.Equals(actual, release.Sha256, StringComparison.OrdinalIgnoreCase))
            {
                input.Dispose();
                File.Delete(destination);
                throw new IOException("Its SHA-256 doesn't match the one GitHub lists for the release.");
            }
        }
        return destination;
    }
}
