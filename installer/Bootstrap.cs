/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading;

internal static class Bootstrap
{
    internal const string Title = "OpenCord Revived (Phoenix)";
    internal const string BrandResource = "OpenCord.Brand.";
    internal static readonly string Local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    internal static readonly string PhoenixApp = Path.Combine(Local, "DiscordPhoenix", "app");
    // Discord Phoenix's executable. Package 2.0.2 (build 2498) renamed Discord.exe to
    // DiscordDevelopment.exe, and Sunbird's in-app Discord update deletes the old name, so follow
    // discord-packaging.json, then the newest of the known names, as Sunbird's launcher does.
    internal static string Phoenix { get { return FindPhoenixExe() ?? Path.Combine(PhoenixApp, "Discord.exe"); } }
    private static readonly string[] PhoenixNames = { "Discord.exe", "DiscordDevelopment.exe", "DiscordCanary.exe", "DiscordPTB.exe" };
    internal static readonly string Sunbird = Path.Combine(Local, "Sunbird", "sunbird.exe");
    internal static readonly string Loader = Path.Combine(Local, "Sunbird", "phoenix.dll");
    internal static readonly string InstallDir = Path.Combine(Local, "OpenCordRevivedPhoenix");
    internal static readonly string Launcher = Path.Combine(InstallDir, "OpenCord-Revived-Phoenix.exe");
    internal static readonly string Icon = Path.Combine(InstallDir, "phoenix-taskbar.ico");

    internal static readonly Dependency PhoenixSetup = new Dependency(
        "Discord Phoenix", "DiscordPhoenixSetup.exe",
        "https://dl.redeem.saarland/desktop/gef01fa9/windows-x64-setup.exe",
        "8765fe3c1d44fa799063a2567d0f2209de42be78e48563ac92ed56d8b47ee62b", 224055456);
    // The Discord Phoenix build that installer provides. Setup reinstalls Phoenix when an older one is found.
    internal const string PhoenixBuild = "0.1.0.2383";
    // The Sunbird build reviewed for this release. OpenCord installs
    // these exact files, checks them before every launch, and starts Sunbird in its fixed-DLL
    // mode so Sunbird never swaps in an unreviewed launcher or runtime on its own.
    internal const string SunbirdVersion = "2026.12.31.0135-b0b1c56af";
    internal static readonly Dependency SunbirdSetup = new Dependency(
        "the Sunbird launcher", "sunbird.exe",
        "https://github.com/sunbird-tools/sunbird/releases/download/v0.9.0/sunbird-windows-x86_64.exe",
        "0ef82530cb78d9d13fd763953b5c5f5361745d9be46142de61b1f2e59d61fb8c", 1073664);
    internal static readonly Dependency SunbirdRuntime = new Dependency(
        "the Sunbird runtime", "phoenix.dll",
        "https://assets.sunbird.tools/plugins/phoenix-windows-x86_64.dll",
        "df47b0241e05fdc45742d16813b04de9bcdb66730fb7ac21a43bf08e7f7cd631", 42680832);
    internal static readonly string SunbirdHome = Path.GetDirectoryName(Sunbird);
    internal static readonly string SunbirdConfig = Path.Combine(Local, "DiscordPhoenix", "sunbird", "launcher.conf");
    internal const string RepairMessage =
        "Sunbird's files don't match the version OpenCord Revived was tested with. " +
        "Quit Discord Phoenix, then run the OpenCord Revived installer again to restore them.";

    internal sealed class Dependency
    {
        internal readonly string Name, Filename, Url, Sha256;
        internal readonly int Size;

        internal Dependency(string name, string filename, string url, string sha256, int size)
        {
            Name = name;
            Filename = filename;
            Url = url;
            Sha256 = sha256;
            Size = size;
        }
    }

    internal static bool PhoenixMissing { get { return !File.Exists(Phoenix); } }

    private static string FindPhoenixExe()
    {
        try
        {
            string packaging = Path.Combine(PhoenixApp, "discord-packaging.json");
            if (File.Exists(packaging))
            {
                Match named = Regex.Match(File.ReadAllText(packaging), @"""runtime_executable""\s*:\s*""([^""\\/]+)""");
                if (named.Success && Path.GetFileName(named.Groups[1].Value) == named.Groups[1].Value)
                {
                    string exe = Path.Combine(PhoenixApp, named.Groups[1].Value);
                    if (File.Exists(exe)) return exe;
                }
            }
            return PhoenixNames
                .Select(name => Path.Combine(PhoenixApp, name))
                .Where(File.Exists)
                .OrderByDescending(exe => ParseVersion(FileVersionInfo.GetVersionInfo(exe).FileVersion))
                .FirstOrDefault();
        }
        catch (IOException) { return null; }
        catch (UnauthorizedAccessException) { return null; }
    }

    private static Version ParseVersion(string text)
    {
        Version version;
        return text != null && Version.TryParse(text.Trim(), out version) ? version : new Version(0, 0);
    }
    internal static bool NeedPhoenix { get { return PhoenixMissing || PhoenixOutdated; } }

    internal static bool PhoenixOutdated
    {
        get
        {
            try
            {
                Version installed;
                string text = FileVersionInfo.GetVersionInfo(Phoenix).FileVersion;
                return text != null && Version.TryParse(text.Trim(), out installed) && installed < new Version(PhoenixBuild);
            }
            catch (IOException) { return false; }
        }
    }
    internal static bool NeedSunbird { get { return !IsVerified(Sunbird, SunbirdSetup) || !IsVerified(Loader, SunbirdRuntime); } }

    internal static bool IsVerified(string path, Dependency dependency)
    {
        try
        {
            using (FileStream stream = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read))
                return Matches(stream, dependency);
        }
        catch (IOException) { return false; }
        catch (UnauthorizedAccessException) { return false; }
    }

    /// Opens a pinned file so nothing can rewrite, rename, or delete it while the handle is held,
    /// then checks its size and SHA-256 through that same handle.
    internal static FileStream OpenVerified(string path, Dependency dependency)
    {
        FileStream stream;
        try { stream = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read); }
        catch (Exception error)
        {
            if (error is IOException || error is UnauthorizedAccessException) throw new IOException(RepairMessage, error);
            throw;
        }
        if (Matches(stream, dependency)) return stream;
        stream.Dispose();
        throw new IOException(RepairMessage);
    }

    private static bool Matches(Stream stream, Dependency dependency)
    {
        if (stream.Length != dependency.Size) return false;
        stream.Position = 0;
        using (var sha256 = SHA256.Create())
        {
            string actual = BitConverter.ToString(sha256.ComputeHash(stream)).Replace("-", "");
            stream.Position = 0;
            return String.Equals(actual, dependency.Sha256, StringComparison.OrdinalIgnoreCase);
        }
    }

    internal static int Install(Action<string, int> status)
    {
        string staging = Path.Combine(Path.GetTempPath(), "OpenCordPhoenix-" + Guid.NewGuid().ToString("N"));
        bool needPhoenix = NeedPhoenix;
        bool needLauncher = !IsVerified(Sunbird, SunbirdSetup);
        bool needRuntime = !IsVerified(Loader, SunbirdRuntime);
        bool needSunbird = needLauncher || needRuntime;
        if (needPhoenix || needSunbird) Directory.CreateDirectory(staging);

        try
        {
            using (var client = new HttpClient())
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                if (needPhoenix) Download(client, PhoenixSetup, staging, value => status("Downloading Discord Phoenix", 5 + value * 48 / 100));
                if (needLauncher) Download(client, SunbirdSetup, staging, value => status("Downloading Sunbird", 53 + value * 3 / 100));
                if (needRuntime) Download(client, SunbirdRuntime, staging, value => status("Downloading Sunbird", 56 + value * 10 / 100));
            }

            DateTime installationStarted = DateTime.Now;
            if (needPhoenix)
            {
                status("Installing Discord Phoenix", 68);
                RunSetup(PhoenixSetup, staging);
                if (PhoenixMissing) throw new IOException("Discord Phoenix setup finished without installing the client.");
            }
            status(needSunbird ? "Installing Sunbird" : "Checking Sunbird", 80);
            Directory.CreateDirectory(SunbirdHome);
            if (needLauncher) PlaceVerified(Path.Combine(staging, SunbirdSetup.Filename), Sunbird);
            if (needRuntime) PlaceVerified(Path.Combine(staging, SunbirdRuntime.Filename), Loader);
            DisableSunbirdAutoUpdate();
            if (NeedSunbird) throw new IOException("Sunbird could not be installed. Quit Discord Phoenix and run setup again.");
            WriteSunbirdStamp();
            CachePinned(Sunbird, SunbirdSetup);
            CachePinned(Loader, SunbirdRuntime);

            status("Installing OpenCord plugins and shortcut", 92);
            int count = InstallPlugins(Path.Combine(Local, "DiscordPhoenix", "sunbird", "plugins"));
            Directory.CreateDirectory(InstallDir);
            using (Stream source = Assembly.GetExecutingAssembly().GetManifestResourceStream(BrandResource + "phoenix-taskbar.ico"))
                WriteFile(source, Icon);

            string sourceExe = Assembly.GetExecutingAssembly().Location;
            if (!String.Equals(sourceExe, Launcher, StringComparison.OrdinalIgnoreCase))
            {
                using (Stream source = File.OpenRead(sourceExe)) WriteFile(source, Launcher);
            }
            ShellBranding.CreateShortcut(Launcher, Icon);
            if (needPhoenix)
            {
                foreach (Process process in ShellBranding.FindPhoenix())
                {
                    using (process)
                    {
                        try
                        {
                            if (process.StartTime < installationStarted || ShellBranding.HasSunbird(process)) continue;
                            process.CloseMainWindow();
                            if (!process.WaitForExit(1500))
                            {
                                process.Kill();
                                process.WaitForExit(3000);
                            }
                        }
                        catch (InvalidOperationException) { }
                    }
                }
            }
            status("Ready to launch", 100);
            return count;
        }
        finally
        {
            if (needPhoenix || needSunbird)
            {
                try
                {
                    File.Delete(Path.Combine(staging, PhoenixSetup.Filename));
                    File.Delete(Path.Combine(staging, SunbirdSetup.Filename));
                    File.Delete(Path.Combine(staging, SunbirdRuntime.Filename));
                    if (!Directory.EnumerateFileSystemEntries(staging).Any()) Directory.Delete(staging);
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }
    }

    // A copy of the pinned files stays beside the launcher, so a replaced file can be put back
    // without a download, even after Sunbird's site has moved to a newer build.
    private static string Cached(Dependency dependency)
    {
        return Path.Combine(InstallDir, "pinned", dependency.Filename);
    }

    private static void CachePinned(string installed, Dependency dependency)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(Cached(dependency)));
        if (!IsVerified(Cached(dependency), dependency)) File.Copy(installed, Cached(dependency), true);
    }

    /// Puts the pinned launcher and runtime back if something replaced them. A file that can't be
    /// restored is left alone, and the check before launch then refuses to run it.
    internal static void RestoreSunbird()
    {
        Restore(Sunbird, SunbirdSetup);
        Restore(Loader, SunbirdRuntime);
    }

    private static void Restore(string installed, Dependency dependency)
    {
        if (IsVerified(installed, dependency)) return;
        string staging = Path.Combine(Path.GetTempPath(), "OpenCordPhoenix-" + Guid.NewGuid().ToString("N"));
        try
        {
            string source = Cached(dependency);
            if (!IsVerified(source, dependency))
            {
                Directory.CreateDirectory(staging);
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                using (var client = new HttpClient()) Download(client, dependency, staging, value => { });
                source = Path.Combine(staging, dependency.Filename);
            }
            Directory.CreateDirectory(SunbirdHome);
            PlaceVerified(source, installed);
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        finally
        {
            try { if (Directory.Exists(staging)) Directory.Delete(staging, true); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    // Each OpenCord release also carries the exact Sunbird files it pins, because Sunbird's site
    // only serves its newest runtime. Setup tries that copy first and falls back to upstream;
    // either way the file must match the pinned SHA-256 and size.
    internal static readonly string ReleaseMirror =
        "https://github.com/Zaxoosh/OpenCord-Revived-Phoenix/releases/download/v" +
        Assembly.GetExecutingAssembly().GetName().Version.ToString(3) + "/";

    internal static void Download(HttpClient client, Dependency dependency, string staging, Action<int> progress)
    {
        string destination = Path.Combine(staging, dependency.Filename);
        string[] urls = dependency == PhoenixSetup
            ? new[] { dependency.Url }
            : new[] { ReleaseMirror + Path.GetFileName(new Uri(dependency.Url).AbsolutePath), dependency.Url };
        IOException failure = null;
        foreach (string url in urls)
        {
            try
            {
                DownloadFrom(client, dependency, url, destination, progress);
                return;
            }
            catch (IOException error)
            {
                failure = error;
                try { File.Delete(destination); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            }
        }
        throw failure;
    }

    private static void DownloadFrom(HttpClient client, Dependency dependency, string url, string destination, Action<int> progress)
    {
        using (var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(10)))
        {
            try
            {
                using (var response = client.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, timeout.Token).GetAwaiter().GetResult())
                {
                    response.EnsureSuccessStatusCode();
                    if (response.RequestMessage.RequestUri.Scheme != Uri.UriSchemeHttps)
                        throw new IOException("The download server redirected away from HTTPS.");
                    using (Stream input = response.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                    using (Stream output = File.Open(destination, FileMode.CreateNew, FileAccess.Write))
                    {
                        var buffer = new byte[65536];
                        int received = 0, lastProgress = -1;
                        int read;
                        while ((read = input.ReadAsync(buffer, 0, buffer.Length, timeout.Token).GetAwaiter().GetResult()) > 0)
                        {
                            received += read;
                            if (received > dependency.Size) throw new IOException("The file exceeds the verified release size.");
                            output.Write(buffer, 0, read);
                            int current = (int)((long)received * 100 / dependency.Size);
                            if (current != lastProgress)
                            {
                                progress(current);
                                lastProgress = current;
                            }
                        }
                    }
                }

                using (Stream input = File.OpenRead(destination))
                using (var sha256 = SHA256.Create())
                {
                    string actual = BitConverter.ToString(sha256.ComputeHash(input)).Replace("-", "");
                    if (!String.Equals(actual, dependency.Sha256, StringComparison.OrdinalIgnoreCase))
                        throw new IOException("The SHA-256 differs from the dependency tested with this release. Check for a newer OpenCord installer.");
                }
            }
            catch (Exception error)
            {
                throw new IOException("Could not verify or download " + dependency.Name + ". " + error.Message, error);
            }
        }
    }

    /// Swaps a verified download into place. A running Discord keeps phoenix.dll mapped, and
    /// Windows lets a mapped file be renamed but not overwritten, so the old copy moves aside.
    private static void PlaceVerified(string verified, string destination)
    {
        string fresh = destination + ".opencord-" + Guid.NewGuid().ToString("N") + ".new";
        string aside = destination + ".opencord-" + Guid.NewGuid().ToString("N") + ".old";
        File.Copy(verified, fresh);
        try
        {
            bool moved = File.Exists(destination);
            if (moved) File.Move(destination, aside);
            try { File.Move(fresh, destination); }
            catch
            {
                if (moved) File.Move(aside, destination);
                throw;
            }
        }
        finally
        {
            try { File.Delete(fresh); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        foreach (string old in Directory.EnumerateFiles(Path.GetDirectoryName(destination), Path.GetFileName(destination) + ".opencord-*.old"))
        {
            // Still mapped by a running Discord; a later setup run removes it.
            try { File.Delete(old); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }

    /// Sunbird's own shortcuts and sign-in launch fetch the newest launcher and runtime whenever
    /// auto_update is on. Turning it off keeps the reviewed build in place on every launch path.
    // Sunbird reads version.txt next to phoenix.dll in two places. A running Discord that finds it
    // offers to replace the DLL from its settings page, so OpenCord removes it before starting.
    // sunbird.exe started on its own (a discord:// link, the Discord Phoenix shortcut) replaces the
    // DLL when the file is missing, even with auto_update off, so OpenCord writes it back once
    // Discord has started.
    internal static void WriteSunbirdStamp()
    {
        if (!IsVerified(Loader, SunbirdRuntime)) return;
        try { File.WriteAllText(Path.Combine(SunbirdHome, "version.txt"), SunbirdVersion); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    internal static void RemoveSunbirdStamp()
    {
        try { File.Delete(Path.Combine(SunbirdHome, "version.txt")); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    private static void DisableSunbirdAutoUpdate()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(SunbirdConfig));
        string[] lines = File.Exists(SunbirdConfig) ? File.ReadAllLines(SunbirdConfig) : new string[0];
        string[] kept = lines.Where(line =>
        {
            int split = line.IndexOf('=');
            return split < 0 || line.Substring(0, split).Trim() != "auto_update";
        }).ToArray();
        string[] updated = kept.Concat(new[] { "auto_update=false" }).ToArray();
        if (!lines.SequenceEqual(updated)) File.WriteAllText(SunbirdConfig, String.Join("\n", updated) + "\n");
    }

    private static void RunSetup(Dependency dependency, string staging)
    {
        string setup = Path.Combine(staging, dependency.Filename);
        using (Process process = Process.Start(new ProcessStartInfo(setup) { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = staging }))
        {
            if (!process.WaitForExit(600000)) throw new IOException(dependency.Name + " setup did not finish in ten minutes.");
            if (process.ExitCode != 0) throw new IOException(dependency.Name + " setup exited with code " + process.ExitCode + ".");
        }
    }

    internal static int InstallPlugins(string directory)
    {
        const string prefix = "OpenCord.Plugins.";
        Assembly assembly = Assembly.GetExecutingAssembly();
        string[] resources = assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith(prefix, StringComparison.Ordinal))
            .OrderBy(name => name, StringComparer.Ordinal)
            .ToArray();
        if (resources.Length == 0) throw new InvalidOperationException("The installer contains no plugin files.");
        Directory.CreateDirectory(directory);

        foreach (string resource in resources)
        {
            using (Stream source = assembly.GetManifestResourceStream(resource))
                WriteFile(source, Path.Combine(directory, resource.Substring(prefix.Length)));
        }
        return resources.Length;
    }

    private static void WriteFile(Stream source, string destination)
    {
        string staged = destination + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            using (FileStream output = File.Open(staged, FileMode.CreateNew, FileAccess.Write)) source.CopyTo(output);
            if (File.Exists(destination)) File.Replace(staged, destination, null);
            else File.Move(staged, destination);
        }
        finally
        {
            File.Delete(staged);
        }
    }
}
