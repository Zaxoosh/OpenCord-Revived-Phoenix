/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

[assembly: AssemblyTitle("OpenCord Revived (Phoenix) Setup")]
[assembly: AssemblyProduct("OpenCord Revived (Phoenix)")]
[assembly: AssemblyDescription("Installs the OpenCord Revived Phoenix plugin pack")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]

internal static class Setup
{
    private const string Title = "OpenCord Revived (Phoenix)";
    private const string PrerequisitesUrl = "https://sunbird.tools/";

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetCurrentPackageFullName(ref uint length, StringBuilder name);

    [STAThread]
    private static int Main(string[] args)
    {
        bool quiet = args.Length == 1 && args[0].Equals("--quiet", StringComparison.OrdinalIgnoreCase);
        if (!quiet) Application.EnableVisualStyles();

        try
        {
            uint packageNameLength = 0;
            const int noPackage = 15700;
            if (GetCurrentPackageFullName(ref packageNameLength, null) != noPackage)
            {
                if (!quiet) Show("Open this installer from File Explorer so it can install into your Windows profile.", MessageBoxIcon.Warning);
                return 2;
            }

            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string phoenix = Path.Combine(local, "DiscordPhoenix", "app", "Discord.exe");
            string launcher = Path.Combine(local, "Sunbird", "sunbird.exe");
            if (!File.Exists(phoenix) || !File.Exists(launcher))
            {
                if (!quiet && MessageBox.Show(
                    "Install Discord Phoenix and Sunbird first. Open the Windows setup instructions?",
                    Title, MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                {
                    Process.Start(new ProcessStartInfo(PrerequisitesUrl) { UseShellExecute = true });
                }
                return 2;
            }

            if (!quiet && MessageBox.Show(
                "Install the OpenCord Revived plugins and add a Start menu shortcut for Discord Phoenix?",
                Title, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK)
            {
                return 0;
            }

            string plugins = Path.Combine(local, "DiscordPhoenix", "sunbird", "plugins");
            int count = InstallPlugins(plugins);
            CreateShortcut(Environment.GetFolderPath(Environment.SpecialFolder.Programs), launcher, phoenix);
            if (!quiet) Show(
                String.Format("Installed {0} OpenCord plugins. If Discord Phoenix is open, quit it completely, then open OpenCord Revived (Phoenix) from Start.", count),
                MessageBoxIcon.Information);
            return 0;
        }
        catch (Exception error)
        {
            if (!quiet) Show(error.Message, MessageBoxIcon.Error);
            return 1;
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
            string destination = Path.Combine(directory, resource.Substring(prefix.Length));
            string staged = destination + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                using (Stream source = assembly.GetManifestResourceStream(resource))
                using (FileStream output = File.Open(staged, FileMode.CreateNew, FileAccess.Write))
                {
                    source.CopyTo(output);
                }

                if (File.Exists(destination)) File.Replace(staged, destination, null);
                else File.Move(staged, destination);
            }
            finally
            {
                File.Delete(staged);
            }
        }
        return resources.Length;
    }

    private static void CreateShortcut(string programs, string launcher, string phoenix)
    {
        Type shellType = Type.GetTypeFromProgID("WScript.Shell", true);
        dynamic shell = Activator.CreateInstance(shellType);
        dynamic shortcut = null;
        try
        {
            shortcut = shell.CreateShortcut(Path.Combine(programs, Title + ".lnk"));
            shortcut.TargetPath = launcher;
            shortcut.WorkingDirectory = Path.GetDirectoryName(launcher);
            shortcut.IconLocation = phoenix + ",0";
            shortcut.Description = "Launch Discord Phoenix with Sunbird and the OpenCord Revived plugins.";
            shortcut.Save();
        }
        finally
        {
            if (shortcut != null) Marshal.FinalReleaseComObject(shortcut);
            Marshal.FinalReleaseComObject(shell);
        }
    }

    private static void Show(string message, MessageBoxIcon icon)
    {
        MessageBox.Show(message, Title, MessageBoxButtons.OK, icon);
    }
}
