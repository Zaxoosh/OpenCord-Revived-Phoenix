/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Threading;

internal static class ShellBranding
{
    internal const string AppId = "OpenCord.Revived.Phoenix";

    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    private struct PropertyKey
    {
        internal Guid Format;
        internal uint Id;
    }

    [StructLayout(LayoutKind.Explicit, Size = 24)]
    private struct PropertyValue
    {
        [FieldOffset(0)] internal ushort Type;
        [FieldOffset(8)] internal IntPtr Text;
    }

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IPropertyStore
    {
        void GetCount(out uint count);
        void GetAt(uint index, out PropertyKey key);
        void GetValue(ref PropertyKey key, out PropertyValue value);
        void SetValue(ref PropertyKey key, ref PropertyValue value);
        void Commit();
    }

    [DllImport("shell32.dll", PreserveSig = false)]
    private static extern void SHGetPropertyStoreForWindow(IntPtr window, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IPropertyStore store);

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern void SHChangeNotify(int eventId, uint flags, string path, IntPtr unused);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);

    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    internal static void CreateShortcut(string launcher, string icon)
    {
        string programs = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
        string path = Path.Combine(programs, Bootstrap.Title + ".lnk");
        Type shellType = Type.GetTypeFromProgID("WScript.Shell", true);
        dynamic shell = Activator.CreateInstance(shellType);
        dynamic shortcut = null;
        try
        {
            shortcut = shell.CreateShortcut(path);
            shortcut.TargetPath = launcher;
            shortcut.Arguments = "--launch";
            shortcut.WorkingDirectory = Path.GetDirectoryName(launcher);
            shortcut.IconLocation = icon + ",0";
            shortcut.Description = "Launch OpenCord Revived on Discord Phoenix.";
            shortcut.Save();
        }
        finally
        {
            if (shortcut != null) Marshal.FinalReleaseComObject(shortcut);
            Marshal.FinalReleaseComObject(shell);
        }

        var shellLinkType = Type.GetTypeFromCLSID(new Guid("00021401-0000-0000-C000-000000000046"), true);
        object shellLink = Activator.CreateInstance(shellLinkType);
        try
        {
            var link = (IPersistFile)shellLink;
            link.Load(path, 2);
            var store = (IPropertyStore)shellLink;
            SetString(store, 5, AppId);
            store.Commit();
            link.Save(path, true);
            SHChangeNotify(0x2000, 5, path, IntPtr.Zero);
        }
        finally
        {
            Marshal.FinalReleaseComObject(shellLink);
        }
    }

    private static void SetString(IPropertyStore store, uint id, string text)
    {
        var key = new PropertyKey { Format = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), Id = id };
        var value = new PropertyValue { Type = 31, Text = Marshal.StringToCoTaskMemUni(text) };
        try { store.SetValue(ref key, ref value); }
        finally { Marshal.FreeCoTaskMem(value.Text); }
    }

    internal static List<Process> FindPhoenix()
    {
        var matches = new List<Process>();
        string phoenix = Bootstrap.Phoenix;
        foreach (Process process in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(phoenix)))
        {
            try
            {
                if (String.Equals(process.MainModule.FileName, phoenix, StringComparison.OrdinalIgnoreCase))
                {
                    matches.Add(process);
                    continue;
                }
            }
            catch (InvalidOperationException) { }
            catch (System.ComponentModel.Win32Exception) { }
            process.Dispose();
        }
        return matches;
    }

    internal static bool HasSunbird(Process process)
    {
        try
        {
            foreach (ProcessModule module in process.Modules)
                if (String.Equals(module.FileName, Bootstrap.Loader, StringComparison.OrdinalIgnoreCase)) return true;
        }
        catch (InvalidOperationException) { }
        catch (System.ComponentModel.Win32Exception) { }
        return false;
    }

    internal static IntPtr FindWindow()
    {
        IntPtr window = IntPtr.Zero;
        foreach (Process process in FindPhoenix())
        {
            using (process)
            {
                IntPtr candidate = process.MainWindowHandle;
                if (candidate == IntPtr.Zero) continue;
                if (process.MainWindowTitle == "Sunbird - Patch Error") continue;
                if (HasSunbird(process)) window = candidate;
            }
        }
        return window;
    }

    internal static void Launch()
    {
        if (Bootstrap.PhoenixMissing)
            throw new IOException("Run the OpenCord Revived installer to restore Discord Phoenix.");

        IntPtr window = FindWindow();
        if (window == IntPtr.Zero)
        {
            Bootstrap.RestoreSunbird();
            Bootstrap.RemoveSunbirdStamp();
            // Held open until Discord has loaded the runtime, so the checked bytes are the ones that run.
            // Passing phoenix.dll explicitly makes Sunbird skip its own self-update and download.
            using (Bootstrap.OpenVerified(Bootstrap.Sunbird, Bootstrap.SunbirdSetup))
            using (Bootstrap.OpenVerified(Bootstrap.Loader, Bootstrap.SunbirdRuntime))
            using (var sunbird = Process.Start(new ProcessStartInfo(Bootstrap.Sunbird, "\"" + Bootstrap.Loader + "\"")
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                WorkingDirectory = Path.GetDirectoryName(Bootstrap.Sunbird)
            }))
            {
                DateTime deadline = DateTime.UtcNow.AddSeconds(25);
                IntPtr candidate = IntPtr.Zero;
                DateTime firstSeen = DateTime.MinValue;
                while (window == IntPtr.Zero && DateTime.UtcNow < deadline)
                {
                    Thread.Sleep(150);
                    IntPtr found = FindWindow();
                    if (found != candidate)
                    {
                        candidate = found;
                        firstSeen = DateTime.UtcNow;
                    }
                    else if (found != IntPtr.Zero && DateTime.UtcNow - firstSeen >= TimeSpan.FromMilliseconds(750))
                    {
                        window = found;
                    }
                }
            }
        }
        if (window == IntPtr.Zero) throw new IOException("Discord Phoenix did not open with Sunbird. Quit any running Discord Phoenix window and try again.");

        Guid iid = typeof(IPropertyStore).GUID;
        IPropertyStore properties;
        SHGetPropertyStoreForWindow(window, ref iid, out properties);
        try
        {
            SetString(properties, 2, "\"" + Bootstrap.Launcher + "\" --launch");
            SetString(properties, 3, Bootstrap.Icon + ",0");
            SetString(properties, 5, AppId);
            properties.Commit();
        }
        finally
        {
            Marshal.FinalReleaseComObject(properties);
        }

        if (IsIconic(window)) ShowWindowAsync(window, 9);
        SetForegroundWindow(window);
        JumpToLatest.Start(window);
        Updater.Start();
    }
}
