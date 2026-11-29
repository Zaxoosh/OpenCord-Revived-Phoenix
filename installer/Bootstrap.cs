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
using System.Threading;

internal static class Bootstrap
{
    internal const string Title = "OpenCord Revived (Phoenix)";
    internal const string BrandResource = "OpenCord.Brand.";
    internal static readonly string Local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    internal static readonly string Phoenix = Path.Combine(Local, "DiscordPhoenix", "app", "Discord.exe");
    internal static readonly string Sunbird = Path.Combine(Local, "Sunbird", "sunbird.exe");
    internal static readonly string Loader = Path.Combine(Local, "Sunbird", "phoenix.dll");
    internal static readonly string InstallDir = Path.Combine(Local, "OpenCordRevivedPhoenix");
    internal static readonly string Launcher = Path.Combine(InstallDir, "OpenCord-Revived-Phoenix.exe");
    internal static readonly string Icon = Path.Combine(InstallDir, "phoenix-taskbar.ico");

    internal static readonly Dependency PhoenixSetup = new Dependency(
        "Discord Phoenix", "DiscordPhoenixSetup.exe",
        "https://dl.redeem.saarland/desktop/gb71ec80/windows-x64-setup.exe",
        "981e3d0622fdafd6c58733137d75e7143d1344a6296b695369fb3fca0fae60cc", 222208184);
    internal static readonly Dependency SunbirdSetup = new Dependency(
        "Sunbird", "SunbirdSetup.exe",
        "https://assets.sunbird.tools/plugins/sunbird-windows-x86_64.exe",
        "3badced1c032ae8a87b005c10a3bcb5602b9f9e12f162fc975a3fc7f77a02c52", 503808);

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

    internal static bool NeedPhoenix { get { return !File.Exists(Phoenix); } }
    internal static bool NeedSunbird { get { return !File.Exists(Sunbird) || !File.Exists(Loader); } }

    internal static int Install(Action<string, int> status)
    {
        string staging = Path.Combine(Path.GetTempPath(), "OpenCordPhoenix-" + Guid.NewGuid().ToString("N"));
        bool needPhoenix = NeedPhoenix;
        bool needSunbird = NeedSunbird;
        if (needPhoenix || needSunbird) Directory.CreateDirectory(staging);

        try
        {
            using (var client = new HttpClient())
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                if (needPhoenix) Download(client, PhoenixSetup, staging, value => status("Downloading Discord Phoenix", 5 + value * 48 / 100));
                if (needSunbird) Download(client, SunbirdSetup, staging, value => status("Downloading Sunbird", 53 + value * 13 / 100));
            }

            DateTime installationStarted = DateTime.Now;
            if (needPhoenix)
            {
                status("Installing Discord Phoenix", 68);
                RunSetup(PhoenixSetup, staging);
                if (NeedPhoenix) throw new IOException("Discord Phoenix setup finished without installing the client.");
            }
            if (needSunbird)
            {
                status("Installing Sunbird", 80);
                RunSetup(SunbirdSetup, staging);
                if (NeedSunbird) throw new IOException("Sunbird setup finished without installing its launcher and runtime.");
            }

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
                    if (!Directory.EnumerateFileSystemEntries(staging).Any()) Directory.Delete(staging);
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }
    }

    internal static void Download(HttpClient client, Dependency dependency, string staging, Action<int> progress)
    {
        string destination = Path.Combine(staging, dependency.Filename);
        using (var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(10)))
        {
            try
            {
                using (var response = client.GetAsync(dependency.Url, HttpCompletionOption.ResponseHeadersRead, timeout.Token).GetAwaiter().GetResult())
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
