// @description Check for a new OpenCord Revived release from this plugin's settings. Works when Discord was opened from the OpenCord Revived (Phoenix) shortcut.
// @version 0.1.0
// @author OpenCord contributors
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// The OpenCord launcher watches this plugin's storage file while Discord is open. Pressing the
// button writes a new request time there, and the launcher runs its update check straight away.
phoenix.settings.define({
    checkNow: {
        type: "button",
        title: "Check for updates",
        description: "Looks for a newer OpenCord Revived release now. A window opens with the result. OpenCord also checks on its own once a day.",
        onPress() {
            phoenix.storage.set("checkRequested", Date.now());
            phoenix.ui.toast("Checking for OpenCord updates. A window will open with the result.");
        }
    }
});
