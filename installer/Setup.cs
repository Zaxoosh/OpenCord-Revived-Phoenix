/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: AssemblyTitle("OpenCord Revived (Phoenix) Setup")]
[assembly: AssemblyProduct("OpenCord Revived (Phoenix)")]
[assembly: AssemblyDescription("All-in-one Windows installer for OpenCord Revived Phoenix")]
[assembly: AssemblyVersion("0.4.5.0")]
[assembly: AssemblyFileVersion("0.4.5.0")]

internal static class Setup
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetCurrentPackageFullName(ref uint length, StringBuilder name);

    [STAThread]
    private static int Main(string[] args)
    {
        bool watchLatest = args.Length == 2 && args[0] == "--watch-latest";
        string mode = args.Length == 1 ? args[0] : "";
        bool checkUpdate = mode == "--check-update" || mode == "--check-update-now";
        bool quiet = watchLatest || checkUpdate || mode == "--quiet" || mode == "--launch-quiet";
        bool launch = mode == "--launch" || mode == "--launch-quiet";
        if (!quiet) Application.EnableVisualStyles();

        try
        {
            uint packageNameLength = 0;
            const int noPackage = 15700;
            if (GetCurrentPackageFullName(ref packageNameLength, null) != noPackage)
            {
                if (!quiet) ShowError("Open this file from File Explorer so it can access your Windows profile.");
                return 2;
            }

            if (watchLatest)
            {
                long window;
                if (Int64.TryParse(args[1], out window)) JumpToLatest.Run(new IntPtr(window));
                return 0;
            }
            if (checkUpdate)
            {
                Updater.Run(mode == "--check-update-now");
                return 0;
            }
            if (launch)
            {
                ShellBranding.Launch();
                return 0;
            }
            if (quiet)
            {
                Bootstrap.Install((label, percent) => { });
                return 0;
            }

            using (var window = new SetupWindow())
            {
                Application.Run(window);
                return window.ExitCode;
            }
        }
        catch (Exception error)
        {
            if (!quiet) ShowError(error.Message);
            return 1;
        }
    }

    internal static void ShowError(string message)
    {
        MessageBox.Show(message, Bootstrap.Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
}

internal sealed class SetupWindow : Form
{
    private readonly Label state;
    private readonly ProgressBar progress;
    private readonly Button install;
    private bool busy;
    private bool installed;
    internal int ExitCode { get; private set; }

    internal SetupWindow()
    {
        Text = "OpenCord Revived Phoenix Setup";
        ClientSize = new Size(560, 352);
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = true;
        AutoScaleMode = AutoScaleMode.Dpi;
        Font = new Font("Segoe UI", 10f);
        BackColor = Color.FromArgb(19, 23, 32);
        ForeColor = Color.FromArgb(249, 245, 242);

        var assembly = Assembly.GetExecutingAssembly();
        using (Stream stream = assembly.GetManifestResourceStream(Bootstrap.BrandResource + "phoenix-taskbar.ico"))
        using (var icon = new Icon(stream, 32, 32))
            Icon = (Icon)icon.Clone();

        var mark = new PictureBox
        {
            Location = new Point(31, 32), Size = new Size(76, 76),
            SizeMode = PictureBoxSizeMode.Zoom, TabStop = false
        };
        using (Stream stream = assembly.GetManifestResourceStream(Bootstrap.BrandResource + "phoenix-mark.png"))
        using (Image image = Image.FromStream(stream))
            mark.Image = new Bitmap(image);
        mark.Disposed += (sender, args) => mark.Image.Dispose();

        var heading = MakeLabel("OpenCord Revived", 128, 31, 400, 39, ForeColor);
        heading.Font = new Font("Segoe UI", 23f, FontStyle.Bold);
        var subtitle = MakeLabel("Phoenix Edition", 130, 79, 385, 25, Color.FromArgb(255, 173, 131));
        string summary = Bootstrap.NeedPhoenix || Bootstrap.NeedSunbird
            ? "Setup will download and verify any missing components, then install the OpenCord plugins and shortcut."
            : "Discord Phoenix and Sunbird are already installed. Setup will update the OpenCord plugins and shortcut.";
        var description = MakeLabel(summary, 32, 132, 498, 57, Color.FromArgb(191, 195, 207));
        state = MakeLabel("Ready to install", 32, 200, 498, 27, ForeColor);
        progress = new ProgressBar { Location = new Point(32, 234), Size = new Size(496, 10), Maximum = 100 };
        install = new Button
        {
            Text = "Install", Location = new Point(356, 278), Size = new Size(172, 42),
            BackColor = Color.FromArgb(255, 164, 125), ForeColor = Color.FromArgb(31, 20, 22),
            FlatStyle = FlatStyle.Flat, UseVisualStyleBackColor = false
        };
        install.FlatAppearance.BorderSize = 0;
        install.Font = new Font("Segoe UI", 10f, FontStyle.Bold);
        install.Click += InstallOrLaunch;
        AcceptButton = install;
        Controls.AddRange(new Control[] { mark, heading, subtitle, description, state, progress, install });
    }

    private static Label MakeLabel(string text, int x, int y, int width, int height, Color color)
    {
        return new Label { Text = text, Location = new Point(x, y), Size = new Size(width, height), ForeColor = color };
    }

    private async void InstallOrLaunch(object sender, EventArgs args)
    {
        busy = true;
        install.Enabled = false;
        try
        {
            if (installed)
            {
                state.Text = "Opening OpenCord Revived";
                await Task.Run((Action)ShellBranding.Launch);
                busy = false;
                Close();
                return;
            }

            int count = await Task.Run(() => Bootstrap.Install((label, percent) =>
                BeginInvoke(new Action(() => { state.Text = label; progress.Value = percent; }))));
            installed = true;
            ExitCode = 0;
            state.Text = String.Format("{0} plugins installed", count);
            progress.Value = 100;
            install.Text = "Open OpenCord";
        }
        catch (Exception error)
        {
            ExitCode = 1;
            state.Text = installed ? "Could not open Discord Phoenix" : "Setup could not finish";
            install.Text = installed ? "Try again" : "Retry setup";
            Setup.ShowError(error.Message);
        }
        finally
        {
            busy = false;
            if (!IsDisposed) install.Enabled = true;
        }
    }

    protected override void OnFormClosing(FormClosingEventArgs args)
    {
        if (busy && args.CloseReason == CloseReason.UserClosing) args.Cancel = true;
        base.OnFormClosing(args);
    }
}
