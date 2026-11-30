// @description Set your status from the chat box: /oc-status for a custom status (with an optional time limit), /oc-presence for online, idle, do not disturb or invisible, and /oc-status-preset to pick a saved one.
// @version 0.1.0
// @author OpenCord contributors
// @permissions discord
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const settings = phoenix.settings.define({
        presets: {
            type: "text",
            multiline: true,
            title: "Saved statuses",
            description: "One per line. Start a line with an emoji to use it as the status emoji, and end it with \"for 2h\" to make it expire.",
            default: "🎮 Gaming\n📚 Studying for 2h\n💤 Sleeping for 8h\n🍕 Eating for 30m"
        }
    });

    const presences = { online: "online", idle: "idle", away: "idle", dnd: "dnd", busy: "dnd", invisible: "invisible", offline: "invisible" };
    const presenceNames = { online: "Online", idle: "Idle", dnd: "Do Not Disturb", invisible: "Invisible" };
    let presenceRevert = 0;

    function parseDuration(text) {
        const match = /\s+for\s+(\d+(?:\.\d+)?)\s*(m|min|mins|minutes?|h|hr|hrs|hours?|d|days?)$/i.exec(text);
        if (!match) return { rest: text, ms: 0 };
        const unit = match[2][0].toLowerCase();
        const ms = Number(match[1]) * (unit === "m" ? 60000 : unit === "h" ? 3600000 : 86400000);
        return { rest: text.slice(0, match.index), ms };
    }

    function describe(ms) {
        if (ms % 86400000 === 0) return `${ms / 86400000} day${ms === 86400000 ? "" : "s"}`;
        if (ms % 3600000 === 0) return `${ms / 3600000} hour${ms === 3600000 ? "" : "s"}`;
        return `${Math.round(ms / 60000)} minutes`;
    }

    async function patchSettings(body) {
        const response = await phoenix.discord.patch("/users/@me/settings", body);
        if (!response.ok) throw new Error(`Discord answered ${response.status}.`);
    }

    async function setCustomStatus(input) {
        const { rest, ms } = parseDuration(input.trim());
        const emoji = /^(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)\s*/u.exec(rest);
        const text = (emoji ? rest.slice(emoji[0].length) : rest).trim().slice(0, 128);
        if (!text && !emoji) throw new Error("Click \"args\" after /oc-status and type a status, like 🎮 Gaming for 2h.");
        await patchSettings({
            custom_status: {
                text: text || null,
                emoji_name: emoji ? emoji[1] : null,
                expires_at: ms ? new Date(Date.now() + ms).toISOString() : null
            }
        });
        phoenix.ui.toast(ms ? `Status set for ${describe(ms)}.` : "Status set.");
    }

    async function setPresence(input) {
        const { rest, ms } = parseDuration(input.trim());
        const status = presences[rest.trim().toLowerCase()];
        if (!status) throw new Error("Click \"args\" after /oc-presence and type online, idle, dnd or invisible, optionally followed by \"for 1h\".");
        if (ms > 86400000) throw new Error("Timed presence changes can last up to a day.");

        let previous = null;
        if (ms) {
            const response = await phoenix.discord.get("/users/@me/settings");
            previous = response.ok ? response.json().status : null;
        }
        await patchSettings({ status });
        const run = ++presenceRevert;
        phoenix.ui.toast(`You're now ${presenceNames[status]}${ms ? ` for ${describe(ms)}` : ""}.`);

        if (!ms || !previous || previous === status) return;
        // Waits in steps because a single wait is capped at an hour. Only runs while Discord is open.
        let remaining = ms;
        while (remaining > 0) {
            const step = Math.min(remaining, 3600000);
            await phoenix.sleep(step);
            remaining -= step;
            if (run !== presenceRevert) return;
        }
        await patchSettings({ status: previous });
        phoenix.ui.toast(`Back to ${presenceNames[previous] ?? previous}.`);
    }

    const run = action => async args => {
        try {
            await action(args);
        } catch (error) {
            phoenix.ui.toast(error.message || "Couldn't change your status.");
        }
    };

    const presets = () => settings.presets.split("\n").map(line => line.trim()).filter(Boolean);

    const removers = [
        phoenix.commands.register({
            name: "oc-status",
            description: "Set a custom status: /oc-status 🎮 Gaming for 2h, or /oc-status clear",
            execute: run(async args => {
                if (/^(clear|reset|none)$/i.test(args.trim())) {
                    await patchSettings({ custom_status: null });
                    phoenix.ui.toast("Custom status cleared.");
                    return;
                }
                await setCustomStatus(args);
            })
        }),
        phoenix.commands.register({
            name: "oc-presence",
            description: "Go online, idle, dnd or invisible, optionally for a while: /oc-presence dnd for 1h",
            execute: run(setPresence)
        }),
        phoenix.commands.register({
            name: "oc-status-preset",
            description: "Pick one of your saved statuses",
            execute: run(async () => {
                const options = presets();
                if (!options.length) throw new Error("Add some statuses in the plugin's settings first.");
                const index = await phoenix.ui.choose({ title: "Set your status", options: [...options, "Clear status"] });
                if (index < 0) return;
                if (index === options.length) {
                    await patchSettings({ custom_status: null });
                    phoenix.ui.toast("Custom status cleared.");
                    return;
                }
                await setCustomStatus(options[index]);
            })
        })
    ];

    phoenix.onUnload(() => {
        presenceRevert++;
        removers.forEach(remove => remove());
    });
})();
