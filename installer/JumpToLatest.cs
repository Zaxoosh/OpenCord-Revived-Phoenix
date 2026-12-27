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
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;

internal static class JumpToLatest
{
    private const string Plugin = "opencord-jump-to-latest";
    private static readonly string Home = Path.Combine(Bootstrap.Local, "DiscordPhoenix", "sunbird");
    private static readonly string Choices = Path.Combine(Home, "plugins.json");
    private static readonly Condition ChatList = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.List);
    private static readonly Condition JumpButton = new AndCondition(
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Button),
        new OrCondition(new PropertyCondition(AutomationElement.AutomationIdProperty, "jump-to-present"),
            new PropertyCondition(AutomationElement.NameProperty, "Jump to Present", PropertyConditionFlags.IgnoreCase)));

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder title, int length);

    [DllImport("user32.dll")]
    private static extern bool IsWindow(IntPtr window);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr window, uint message, IntPtr flags, IntPtr position);

    internal static void Start(IntPtr window)
    {
        if (!IsInstalled(Plugin) && !IsInstalled(ScreenShareShortcut.Plugin) && !IsInstalled(UpdateRequests.Plugin)) return;
        using (Process.Start(new ProcessStartInfo(Bootstrap.Launcher, "--watch-latest " + window.ToInt64())
        {
            UseShellExecute = false,
            CreateNoWindow = true
        })) { }
    }

    internal static void Run(IntPtr window)
    {
        if (window == IntPtr.Zero || window != ShellBranding.FindWindow()) return;
        bool ownsMutex;
        using (var mutex = new Mutex(true, "Local\\OpenCord.JumpToLatest." + window.ToInt64(), out ownsMutex))
        {
            if (!ownsMutex) return;
            try
            {
                using (var screenShare = new ScreenShareShortcut(window)) Watch(window, screenShare);
            }
            finally { mutex.ReleaseMutex(); }
        }
    }

    private static void Watch(IntPtr window, ScreenShareShortcut screenShare)
    {
        string previous = null;
        DateTime ready = DateTime.MinValue;
        DateTime deadline = DateTime.MinValue;
        var buffer = new StringBuilder(512);
        var updateRequests = new UpdateRequests(UpdateRequests.DefaultFile, () =>
        {
            if (IsEnabled(UpdateRequests.Plugin)) Updater.Start(manual: true);
        });
        // By now the runtime has read its version stamp, so putting it back changes nothing in this run.
        DateTime stampAt = DateTime.UtcNow.AddSeconds(30);
        while (IsWindow(window))
        {
            if (DateTime.UtcNow >= stampAt)
            {
                Bootstrap.WriteSunbirdStamp();
                stampAt = DateTime.MaxValue;
            }
            bool foreground = GetForegroundWindow() == window;
            screenShare.Poll(foreground);
            updateRequests.Poll();
            string channel = ReadChannelTitle(window, buffer);
            DateTime now = DateTime.UtcNow;
            if (channel != previous)
            {
                previous = channel;
                ready = now.AddMilliseconds(250);
                deadline = channel != null && IsEnabled(Plugin) ? now.AddSeconds(3) : DateTime.MinValue;
            }
            if (now >= ready && now < deadline && foreground)
            {
                if (GetForegroundWindow() == window && (!IsEnabled(Plugin) || TryJump(window, channel)))
                    deadline = DateTime.MinValue;
                else ready = now.AddMilliseconds(200);
            }
            Thread.Sleep(180);
        }
        Bootstrap.WriteSunbirdStamp();
    }

    private static string ReadChannelTitle(IntPtr window, StringBuilder buffer)
    {
        if (GetWindowText(window, buffer, buffer.Capacity) == 0) return null;
        string title = buffer.ToString();
        int badge = title.IndexOf(") ", StringComparison.Ordinal);
        if (title.StartsWith("(", StringComparison.Ordinal) && badge > 0) title = title.Substring(badge + 2);
        if (!(title.StartsWith("#", StringComparison.Ordinal) || title.StartsWith("@", StringComparison.Ordinal))) return null;
        return title;
    }

    private static bool IsInstalled(string plugin)
    {
        return File.Exists(Path.Combine(Home, "plugins", plugin + ".js"));
    }

    internal static bool IsEnabled(string plugin)
    {
        if (!IsInstalled(plugin)) return false;
        if (!File.Exists(Choices)) return true;

        try
        {
            var settings = new JavaScriptSerializer().DeserializeObject(File.ReadAllText(Choices)) as Dictionary<string, object>;
            object disabled;
            if (settings == null || !settings.TryGetValue("disabled", out disabled)) return settings != null;
            var list = disabled as object[];
            return list != null && Array.IndexOf(list, plugin) < 0;
        }
        catch (IOException) { return false; }
        catch (ArgumentException) { return false; }
        catch (InvalidOperationException) { return false; }
    }

    private static bool TryJump(IntPtr window, string channel)
    {
        try
        {
            AutomationElement root = AutomationElement.FromHandle(window);
            string channelName = channel.Substring(1).Split(new[] { " | " }, 2, StringSplitOptions.None)[0];
            const string suffix = " - Discord";
            if (channelName.EndsWith(suffix, StringComparison.OrdinalIgnoreCase))
                channelName = channelName.Substring(0, channelName.Length - suffix.Length);

            var targetList = root.FindFirst(TreeScope.Descendants,
                new AndCondition(ChatList, new OrCondition(
                    new PropertyCondition(AutomationElement.NameProperty, "Messages in " + channelName, PropertyConditionFlags.IgnoreCase),
                    new PropertyCondition(AutomationElement.NameProperty, "Messages in " + channel[0] + channelName, PropertyConditionFlags.IgnoreCase))));
            if (targetList == null || targetList.Current.IsOffscreen) return false;

            object pattern;
            var button = root.FindFirst(TreeScope.Descendants, JumpButton);
            if (button != null && !button.Current.IsOffscreen && button.Current.IsEnabled
                && button.TryGetCurrentPattern(InvokePattern.Pattern, out pattern))
            {
                ((InvokePattern)pattern).Invoke();
                return true;
            }

            if (targetList.TryGetCurrentPattern(ScrollPattern.Pattern, out pattern))
            {
                var scroll = (ScrollPattern)pattern;
                if (scroll.Current.VerticallyScrollable && scroll.Current.VerticalScrollPercent < 100)
                    scroll.SetScrollPercent(ScrollPattern.NoScroll, 100);
                return true;
            }

            var bounds = targetList.Current.BoundingRectangle;
            if (bounds.IsEmpty || bounds.Width <= 0 || bounds.Height <= 0) return false;
            int x = (int)(bounds.X + bounds.Width / 2);
            int y = (int)(bounds.Y + bounds.Height / 2);
            const int wheel = 0x020A;
            const int delta = -120 * 200;
            int position = (x & 0xffff) | (y << 16);
            if (GetForegroundWindow() != window) return false;
            return PostMessage(window, wheel, new IntPtr(delta << 16), new IntPtr(position));
        }
        catch (ElementNotAvailableException) { return false; }
        catch (InvalidOperationException) { return false; }
        catch (COMException) { return false; }
    }
}
