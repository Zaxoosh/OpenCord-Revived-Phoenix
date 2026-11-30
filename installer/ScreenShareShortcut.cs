/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

using System;
using System.Runtime.InteropServices;
using System.Windows.Automation;

internal sealed class ScreenShareShortcut : IDisposable
{
    internal const string Plugin = "opencord-screenshare-shortcut";
    private const int ShortcutId = 1;
    private const uint HotkeyMessage = 0x0312;
    private const uint RemoveMessage = 1;
    private const uint AltControlShiftNoRepeat = 0x4007;
    private const string ShareLabel = "Share Your Screen";
    private static readonly Condition ShareButton = new AndCondition(
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Button),
        new PropertyCondition(AutomationElement.AutomationIdProperty, "rtc-stream"),
        new PropertyCondition(AutomationElement.IsEnabledProperty, true),
        new PropertyCondition(AutomationElement.IsOffscreenProperty, false));

    [StructLayout(LayoutKind.Sequential)]
    private struct Message
    {
        internal IntPtr Window;
        internal uint Type;
        internal UIntPtr WParam;
        internal IntPtr LParam;
        internal uint Time;
        internal int X, Y;
        internal uint Private;
    }

    [DllImport("user32.dll")]
    private static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);

    [DllImport("user32.dll")]
    private static extern bool UnregisterHotKey(IntPtr window, int id);

    [DllImport("user32.dll")]
    private static extern bool PeekMessage(out Message message, IntPtr window, uint first, uint last, uint remove);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    private readonly IntPtr window;
    private bool registered;
    private DateTime nextSettingsCheck;

    internal ScreenShareShortcut(IntPtr window)
    {
        this.window = window;
    }

    internal void Poll(bool foreground)
    {
        if (!foreground)
        {
            Unregister();
            nextSettingsCheck = DateTime.MinValue;
        }
        else if (DateTime.UtcNow >= nextSettingsCheck)
        {
            nextSettingsCheck = DateTime.UtcNow.AddSeconds(1);
            if (!JumpToLatest.IsEnabled(Plugin)) Unregister();
            else if (!registered && GetForegroundWindow() == window)
                registered = RegisterHotKey(IntPtr.Zero, ShortcutId, AltControlShiftNoRepeat, 'S');
        }

        Message message;
        while (PeekMessage(out message, new IntPtr(-1), HotkeyMessage, HotkeyMessage, RemoveMessage))
        {
            if (registered && message.WParam.ToUInt64() == ShortcutId && GetForegroundWindow() == window &&
                JumpToLatest.IsEnabled(Plugin))
                OpenPicker();
        }
    }

    private void OpenPicker()
    {
        try
        {
            var root = AutomationElement.FromHandle(window);
            var buttons = root.FindAll(TreeScope.Descendants, ShareButton);
            if (buttons.Count != 1) return;

            var button = buttons[0];
            object pattern;
            if (IsPickerAction(button) && button.TryGetCurrentPattern(InvokePattern.Pattern, out pattern) &&
                GetForegroundWindow() == window)
                ((InvokePattern)pattern).Invoke();
        }
        catch (ElementNotAvailableException) { }
        catch (InvalidOperationException) { }
        catch (COMException) { }
    }

    private static bool IsPickerAction(AutomationElement button)
    {
        if (String.Equals(button.Current.Name, ShareLabel, StringComparison.OrdinalIgnoreCase) ||
            String.Equals(button.Current.HelpText, ShareLabel, StringComparison.OrdinalIgnoreCase))
            return true;

        var label = TreeWalker.ControlViewWalker.GetNextSibling(button);
        return label != null && label.Current.ControlType == ControlType.Text &&
            String.Equals(label.Current.Name, ShareLabel, StringComparison.OrdinalIgnoreCase);
    }

    private void Unregister()
    {
        if (!registered) return;
        UnregisterHotKey(IntPtr.Zero, ShortcutId);
        registered = false;
    }

    public void Dispose()
    {
        Unregister();
    }
}
