// @description Reminders and send-later: /oc-remindme 20m stretch, /oc-schedule 2h See you all soon!, and /oc-scheduled to see or cancel them. Runs while Discord is open.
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
        lateLimit: {
            type: "number",
            title: "Skip scheduled messages late by more than (minutes)",
            description: "If Discord was closed when a message was due, it's only sent if it's no later than this. Reminders always show.",
            default: 10
        }
    });

    const tickMs = 15000;
    const maxItems = 100;
    const maxDelayMs = 30 * 86400000;
    let running = true;

    const items = () => phoenix.storage.get("items") ?? [];
    const save = list => phoenix.storage.set("items", list);

    function parseDelay(text) {
        const match = /^(?:in\s+)?((?:\d+(?:\.\d+)?\s*(?:s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hrs|hours?|d|days?)\s*)+)\s+([\s\S]+)$/i.exec(text.trim());
        if (!match) return null;
        let ms = 0;
        for (const [, amount, unit] of match[1].matchAll(/(\d+(?:\.\d+)?)\s*([a-z]+)/gi)) {
            const first = unit[0].toLowerCase();
            ms += Number(amount) * (first === "s" ? 1000 : first === "m" ? 60000 : first === "h" ? 3600000 : 86400000);
        }
        return { ms, rest: match[2].trim() };
    }

    function describeWhen(time) {
        const date = new Date(time);
        const pad = value => String(value).padStart(2, "0");
        const sameDay = new Date().toDateString() === date.toDateString();
        return `${sameDay ? "today" : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`} at ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }

    function add(item) {
        const list = items();
        if (list.length >= maxItems) throw new Error(`You already have ${maxItems} pending. Cancel some with /oc-scheduled.`);
        list.push({ ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` });
        save(list);
    }

    async function fire(item) {
        const late = Date.now() - item.due;
        if (item.kind === "reminder") {
            phoenix.ui.notify({ title: "⏰ Reminder", body: item.text, durationMs: 0 });
            return;
        }
        if (late > Math.max(0, settings.lateLimit) * 60000) {
            phoenix.ui.notify({ title: "Scheduled message skipped", body: `It was due ${describeWhen(item.due)} while Discord was closed: ${item.text}`, durationMs: 0 });
            return;
        }
        const response = await phoenix.discord.post(`/channels/${item.channelId}/messages`, { content: item.text });
        if (!response.ok) {
            phoenix.ui.notify({ title: "Scheduled message failed", body: `Discord answered ${response.status}: ${item.text}`, durationMs: 0 });
        }
    }

    async function loop() {
        while (running) {
            const now = Date.now();
            const list = items();
            const due = list.filter(item => item.due <= now);
            if (due.length) {
                save(list.filter(item => item.due > now));
                for (const item of due) {
                    try {
                        await fire(item);
                    } catch (error) {
                        phoenix.log.warn("A scheduled item failed", error);
                    }
                }
            }
            await phoenix.sleep(tickMs);
        }
    }

    function schedule(kind) {
        return (args, ctx) => {
            const parsed = parseDelay(args);
            const [command, example] = kind === "reminder" ? ["/oc-remindme", "20m stretch"] : ["/oc-schedule", "2h See you all soon!"];
            if (!parsed || !parsed.rest || parsed.ms < 1000) {
                phoenix.ui.toast(`Click "args" after ${command} and type a time then text, like ${example}.`);
                return;
            }
            if (parsed.ms > maxDelayMs) {
                phoenix.ui.toast("Keep it within 30 days.");
                return;
            }
            if (kind === "message" && !ctx.channelId) {
                phoenix.ui.toast("Open the channel to schedule the message in first.");
                return;
            }
            if (parsed.rest.length > 2000) {
                phoenix.ui.toast("That message is over 2000 characters.");
                return;
            }
            const due = Date.now() + parsed.ms;
            try {
                add({ kind, text: parsed.rest, due, channelId: ctx.channelId });
                phoenix.ui.toast(kind === "reminder" ? `I'll remind you ${describeWhen(due)}.` : `Message scheduled for ${describeWhen(due)}.`);
            } catch (error) {
                phoenix.ui.toast(error.message);
            }
        };
    }

    const removers = [
        phoenix.commands.register({ name: "oc-remindme", description: "Remind yourself later: /oc-remindme 20m stretch", execute: schedule("reminder") }),
        phoenix.commands.register({ name: "oc-schedule", description: "Send a message here later: /oc-schedule 2h See you soon!", execute: schedule("message") }),
        phoenix.commands.register({
            name: "oc-scheduled",
            description: "See and cancel your reminders and scheduled messages",
            async execute() {
                const list = items().sort((a, b) => a.due - b.due);
                if (!list.length) {
                    phoenix.ui.toast("Nothing scheduled.");
                    return;
                }
                const index = await phoenix.ui.choose({
                    title: "Pick one to cancel",
                    options: list.map(item => `${item.kind === "reminder" ? "⏰" : "✉️"} ${describeWhen(item.due)}: ${item.text.slice(0, 60)}`)
                });
                const chosen = list[index];
                if (!chosen) return;
                save(items().filter(item => item.id !== chosen.id));
                phoenix.ui.toast("Cancelled.");
            }
        })
    ];

    loop();

    phoenix.onUnload(() => {
        running = false;
        removers.forEach(remove => remove());
    });
})();
