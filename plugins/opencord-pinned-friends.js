// @description Search and pin friends locally. Open Pinned Friends with Ctrl+Alt+P.
// @version 0.2.0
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

    function pinFriend(owner, { id, label, username }) {
        const pins = readPins(owner);
        if (pins.some(pin => pin.id === id)) return false;
        savePins(owner, [...pins, { id, label, username }]);
        return true;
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

    function showPins(owner, query = "") {
        const pins = filterFriends(readPins(owner), query);
        const sections = [{
            type: "buttons",
            buttons: [
                { label: "Add a friend", onPress: () => run(showPicker) }
            ]
        }];
        if (query) {
            sections[0].buttons.push({ label: "Show all pins", onPress: () => run(showPins) });
            sections.push({ type: "text", text: `Matches for “${query}”` });
        }

        if (!pins.length) {
            sections.push({
                type: "text",
                text: query ? "No pinned friends match that search." : "Pin a friend to keep their profile within reach."
            });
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
                        showPins(owner, query);
                    }) }
                ]
            });
        }
        display("Pinned Friends", sections);
    }

    async function loadFriends(owner) {
        const response = await phoenix.discord.get("/users/@me/relationships");
        if (!response.ok) throw new Error("Could not load relationships.");
        const relationships = response.json();
        const currentOwner = (await phoenix.discord.me())?.id;
        if (!active || currentOwner !== owner) return null;

        return relationships
            .filter(entry => entry.type === 1 && isId(entry.user?.id))
            .map(entry => ({
                id: entry.user.id,
                label: entry.nickname || entry.user.global_name || entry.user.username || entry.user.id,
                username: entry.user.username,
                displayName: entry.user.global_name
            }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }

    function normalize(value) {
        return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
    }

    function filterFriends(friends, query) {
        const terms = normalize(query).split(/\s+/).map(term => term.replace(/^@/, "")).filter(Boolean);
        return friends.filter(friend => {
            const searchable = normalize([friend.label, friend.username, friend.displayName, friend.id].join(" "));
            return terms.every(term => searchable.includes(term));
        });
    }

    async function showPicker(owner, query = "") {
        const friends = await loadFriends(owner);
        if (!friends) return;

        const pinned = new Set(readPins(owner).map(pin => pin.id));
        const matches = filterFriends(friends.filter(friend => !pinned.has(friend.id)), query);
        renderPicker(owner, matches, 0, query.trim());
    }

    function renderPicker(owner, friends, index, query) {
        const nav = [{ label: "Back", onPress: () => run(showPins) }];
        if (index > 0) nav.push({ label: "Previous", onPress: () => renderPicker(owner, friends, index - 1, query) });
        if ((index + 1) * friendsPerPage < friends.length) {
            nav.push({ label: "Next", onPress: () => renderPicker(owner, friends, index + 1, query) });
        }
        const sections = [{ type: "buttons", buttons: nav }];
        if (query) sections.push({ type: "text", text: `Matches for “${query}”` });
        if (!friends.length) {
            sections.push({
                type: "text",
                text: query ? "No unpinned friends match that search." : "There are no unpinned friends to add."
            });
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
                        if (current === owner) pinFriend(owner, friend);
                        showPins(current);
                    })
                }]
            });
        }
        display("Pin a friend", sections);
    }

    const open = () => run(showPins);
    const settings = phoenix.settings.define({
        open: { type: "button", title: "Open Pinned Friends", onPress: open },
        search: {
            type: "text",
            title: "Search friends",
            description: "Enter a display name, nickname, or username.",
            default: ""
        },
        showResults: {
            type: "button",
            title: "Find friends to pin",
            onPress: () => run(owner => showPicker(owner, settings.search))
        },
        showPinnedResults: {
            type: "button",
            title: "Find pinned friends",
            onPress: () => run(owner => showPins(owner, settings.search.trim()))
        }
    });
    const search = phoenix.commands.register({
        name: "oc-friends",
        description: "Search your Discord friends to pin by name or username",
        execute(args) {
            void run(owner => showPicker(owner, args));
        }
    });

    const canPinAuthor = ({ message, currentUserId }) =>
        isId(message?.author?.id) && message.author.id !== currentUserId
        && !message.author.bot && !message.webhook_id;
    const contextAction = phoenix.ui.addMessageAction({
        label: "Pin Author to Pinned Friends",
        visible: canPinAuthor,
        onPress(context) {
            if (!canPinAuthor(context)) return;
            const id = context.message.author.id;
            void run(async owner => {
                if (id === owner) return;
                if (readPins(owner).some(pin => pin.id === id)) {
                    phoenix.ui.toast("This friend is already pinned.");
                    return;
                }
                const friends = await loadFriends(owner);
                if (!friends) return;
                const friend = friends.find(entry => entry.id === id);
                if (!friend) {
                    phoenix.ui.toast("Only existing Discord friends can be pinned.");
                    return;
                }
                if (pinFriend(owner, friend)) phoenix.ui.toast("Friend pinned.");
            });
        }
    });

    const shortcut = phoenix.ui.addShortcut?.({ key: "p", ctrl: true, alt: true, run: open });
    phoenix.onUnload(() => {
        active = false;
        page?.close();
        contextAction();
        search();
        shortcut?.();
    });
})();
