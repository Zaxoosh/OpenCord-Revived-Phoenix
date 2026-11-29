// @description Generate and copy Discord timestamp markup with /oc-timestamp.
// @version 0.1.0
// @author Ven, Tyler, Grzesiek11, OpenCord contributors
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const formats = new Set(["t", "T", "d", "D", "f", "F", "s", "S", "R"]);

    const remove = phoenix.commands.register({
        name: "oc-timestamp",
        description: "Copy a timestamp for now or a local date and time",
        execute(args) {
            const input = args.trim();
            const now = /^(?:now(?:\s+([A-Za-z]))?)?$/.exec(input);
            const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?:\s+([A-Za-z]))?$/.exec(input);
            const format = now?.[1] ?? local?.[6] ?? "f";
            if ((!now && !local) || !formats.has(format)) {
                phoenix.ui.toast("Use /oc-timestamp now R or /oc-timestamp YYYY-MM-DD HH:MM F.");
                return;
            }

            let time = Date.now();
            if (local) {
                const [, year, month, day, hour, minute] = local;
                const date = new Date(0);
                date.setFullYear(Number(year), Number(month) - 1, Number(day));
                date.setHours(Number(hour), Number(minute), 0, 0);
                if (date.getFullYear() !== Number(year) || date.getMonth() + 1 !== Number(month)
                    || date.getDate() !== Number(day) || date.getHours() !== Number(hour)
                    || date.getMinutes() !== Number(minute)) {
                    phoenix.ui.toast("Enter a valid local date and time.");
                    return;
                }
                time = date.getTime();
            }

            phoenix.ui.copy(`<t:${Math.floor(time / 1000)}:${format}>`);
            phoenix.ui.toast("Timestamp copied.");
        }
    });

    phoenix.onUnload(remove);
})();
