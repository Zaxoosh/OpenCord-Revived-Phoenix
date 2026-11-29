// @description Keep a local list of pinned friends. Open it from plugin settings or with Ctrl+Alt+P.
// @version 0.1.0
// @author OpenCord contributors
// @permissions discord
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const isId = value => typeof value === "string" && /^\d{17,20}$/.test(value);
    const friendsPerPage = 16;
    let page;
    let active = true;
    let busy = false;

    function readPins(owner) {
        const saved = phoenix.storage.get(`pins:${owner}`);
        return Array.isArray(saved) ? saved : [];
    }

    function savePins(owner, pins) {
        phoenix.storage.set(`pins:${owner}`, pins);
    }

    async function run(action) {
        if (busy || !active) return;
        busy = true;
        try {
            const owner = (await phoenix.discord.me())?.id;
            if (!active) return;
            if (isId(owner)) await action(owner);
            else phoenix.ui.toast("Sign in to Discord before opening Pinned Friends.");
        } catch {
            if (active) phoenix.ui.toast("Pinned Friends couldn’t complete that action. Try again in a moment.");
        } finally {
            busy = false;
        }
    }

    function display(title, sections) {
        if (!active) return;
        page?.close();
        page = phoenix.ui.openPage({ title, sections });
    }

    function copyProfile(id) {
        phoenix.ui.copy(`https://discord.com/users/${id}`);
        phoenix.ui.toast("Profile link copied.");
    }

    function showPins(owner) {
        const pins = readPins(owner);
        const sections = [{
            type: "buttons",
            buttons: [
                { label: "Add a friend", onPress: () => run(showPicker) }
            ]
        }];

        if (!pins.length) {
            sections.push({ type: "text", text: "Pin a friend to keep their profile within reach." });
        }

        for (const { id, label } of pins) {
            sections.push({
                type: "buttons",
                title: label,
                buttons: [
                    { label: "Open profile", onPress() {
                        if (phoenix.ui.openUrl) phoenix.ui.openUrl(`https://discord.com/users/${id}`);
                        else copyProfile(id);
                    } },
                    { label: "Copy link", onPress: () => copyProfile(id) },
                    { label: "Unpin", onPress: () => run(currentOwner => {
                        if (currentOwner !== owner) {
                            showPins(currentOwner);
                            return;
                        }
                        savePins(owner, readPins(owner).filter(pin => pin.id !== id));
                        showPins(owner);
                    }) }
                ]
            });
        }
        display("Pinned Friends", sections);
    }

    async function showPicker(owner) {
        const response = await phoenix.discord.get("/users/@me/relationships");
        if (!response.ok) throw new Error("Could not load relationships.");
        const relationships = response.json();
        const currentOwner = (await phoenix.discord.me())?.id;
        if (!active) return;
        if (currentOwner !== owner) {
            if (isId(currentOwner)) showPins(currentOwner);
            return;
        }

        const existing = new Set(readPins(owner).map(pin => pin.id));
        const friends = relationships
            .filter(entry => entry.type === 1 && isId(entry.user?.id) && !existing.has(entry.user.id))
            .map(entry => ({
                id: entry.user.id,
                label: entry.nickname || entry.user.global_name || entry.user.username || entry.user.id,
                username: entry.user.username
            }))
            .sort((a, b) => a.label.localeCompare(b.label));
        renderPicker(owner, friends, 0);
    }

    function renderPicker(owner, friends, index) {
        const nav = [{ label: "Back", onPress: () => run(showPins) }];
        if (index > 0) nav.push({ label: "Previous", onPress: () => renderPicker(owner, friends, index - 1) });
        if ((index + 1) * friendsPerPage < friends.length) {
            nav.push({ label: "Next", onPress: () => renderPicker(owner, friends, index + 1) });
        }
        const sections = [{ type: "buttons", buttons: nav }];
        if (!friends.length) {
            sections.push({ type: "text", text: "There are no unpinned friends to add." });
        } else {
            const start = index * friendsPerPage;
            sections.push({ type: "text", text: `Friends ${start + 1}–${Math.min(start + friendsPerPage, friends.length)} of ${friends.length}` });
            for (const friend of friends.slice(start, start + friendsPerPage)) sections.push({
                type: "buttons",
                buttons: [{
                    label: friend.username && friend.username !== friend.label
                        ? `${friend.label} (@${friend.username})`
                        : friend.label,
                    onPress: () => run(current => {
                        if (current === owner) {
                            const pins = readPins(owner);
                            if (!pins.some(pin => pin.id === friend.id)) {
                                savePins(owner, [...pins, { id: friend.id, label: friend.label }]);
                            }
                        }
                        showPins(current);
                    })
                }]
            });
        }
        display("Pin a friend", sections);
    }

    const open = () => run(showPins);
    phoenix.settings.define({
        open: { type: "button", title: "Open Pinned Friends", onPress: open }
    });
    const shortcut = phoenix.ui.addShortcut?.({ key: "p", ctrl: true, alt: true, run: open });
    phoenix.onUnload(() => {
        active = false;
        page?.close();
        shortcut?.();
    });
})();
