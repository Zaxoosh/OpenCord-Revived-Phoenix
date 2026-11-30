// @description Save messages to a private bookmark list from the message menu, then open them with /oc-bookmarks or the toolbar button. Saved only on this PC.
// @version 0.1.0
// @author OpenCord contributors
// @permissions gateway
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const maxBookmarks = 200;
    const json = path => `json_extract(CAST(v AS TEXT), '$.${path}')`;
    const pad = id => String(id).padStart(20, "0");
    const plain = value => {
        const text = String(value ?? "").split(":").pop();
        return /^\d{1,20}$/.test(text) ? BigInt(text).toString() : null;
    };

    const settings = phoenix.settings.define({
        toolbarButton: {
            type: "switch",
            title: "Bookmarks button in the channel toolbar",
            default: true,
            onChange: value => value ? addButton() : removeButton()
        },
        clear: {
            type: "button",
            title: "Delete all bookmarks",
            async onPress() {
                const choice = await phoenix.ui.choose({
                    title: "Delete all bookmarks?",
                    message: "This can't be undone.",
                    options: [{ label: "Delete all", danger: true }, "Keep them"]
                });
                if (choice !== 0) return;
                phoenix.storage.set("bookmarks", []);
                phoenix.ui.toast("All bookmarks deleted.");
            }
        }
    });

    const list = () => phoenix.storage.get("bookmarks") ?? [];
    const save = bookmarks => phoenix.storage.set("bookmarks", bookmarks);
    const isSaved = messageId => list().some(bookmark => bookmark.id === messageId);

    async function guildOf(channelId) {
        try {
            const [row] = await phoenix.stores.sql(
                `SELECT k, ${json("guild_id")} AS g FROM channels WHERE k LIKE ? LIMIT 1`,
                `%${pad(channelId)}`
            );
            if (!row) return null;
            const keyParts = String(row.k).split(":");
            return plain(row.g) ?? (keyParts.length > 1 ? plain(keyParts[0]) : null);
        } catch (error) {
            phoenix.log.warn("Couldn't read the channel cache", error);
            return null;
        }
    }

    const link = bookmark => `https://discord.com/channels/${bookmark.guildId ?? "@me"}/${bookmark.channelId}/${bookmark.id}`;

    function preview(message) {
        const parts = [];
        if (message.content) parts.push(message.content);
        for (const attachment of message.attachments ?? []) parts.push(`📎 ${attachment.filename}`);
        if (!parts.length && message.sticker_items?.length) parts.push(`Sticker: ${message.sticker_items[0].name}`);
        if (!parts.length && message.embeds?.length) parts.push(message.embeds[0].title ?? "Embed");
        const text = parts.join("\n") || "(no text)";
        return text.length > 500 ? `${text.slice(0, 499)}…` : text;
    }

    function openList() {
        const bookmarks = list();
        if (!bookmarks.length) {
            phoenix.ui.toast("No bookmarks yet. Use Bookmark Message in a message's menu.");
            return;
        }

        let page;
        const sections = [];
        for (const bookmark of [...bookmarks].reverse()) {
            const when = new Date(bookmark.timestamp || bookmark.savedAt);
            const date = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, "0")}-${String(when.getDate()).padStart(2, "0")} ${String(when.getHours()).padStart(2, "0")}:${String(when.getMinutes()).padStart(2, "0")}`;
            sections.push({ type: "text", title: `${bookmark.author} · ${date}`, text: bookmark.preview });
            sections.push({
                type: "buttons",
                buttons: [
                    { label: "Open", onPress: () => { page?.close(); phoenix.ui.openUrl?.(link(bookmark)); } },
                    { label: "Copy link", onPress: () => { phoenix.ui.copy(link(bookmark)); phoenix.ui.toast("Link copied."); } },
                    {
                        label: "Remove",
                        danger: true,
                        onPress() {
                            save(list().filter(saved => saved.id !== bookmark.id));
                            page?.close();
                            phoenix.ui.toast("Bookmark removed.");
                            if (list().length) openList();
                        }
                    }
                ]
            });
        }
        page = phoenix.ui.openPage({ title: `Bookmarks (${bookmarks.length})`, sections });
    }

    const removers = [
        phoenix.ui.addMessageAction({
            label: "Bookmark Message",
            visible: ({ messageId }) => !isSaved(messageId),
            async onPress({ message, messageId, channelId }) {
                if (!message || isSaved(messageId)) return;
                const bookmarks = list();
                if (bookmarks.length >= maxBookmarks) {
                    phoenix.ui.toast(`You have ${maxBookmarks} bookmarks. Remove some first.`);
                    return;
                }
                const targetChannel = message.channel_id ?? channelId;
                bookmarks.push({
                    id: messageId,
                    channelId: targetChannel,
                    guildId: message.guild_id ?? await guildOf(targetChannel),
                    author: message.author?.global_name || message.author?.username || "Someone",
                    preview: preview(message),
                    timestamp: message.timestamp,
                    savedAt: Date.now()
                });
                save(bookmarks);
                phoenix.ui.toast("Bookmarked.");
            }
        }),
        phoenix.ui.addMessageAction({
            label: "Remove Bookmark",
            visible: ({ messageId }) => isSaved(messageId),
            onPress({ messageId }) {
                save(list().filter(bookmark => bookmark.id !== messageId));
                phoenix.ui.toast("Bookmark removed.");
            }
        }),
        phoenix.commands.register({
            name: "oc-bookmarks",
            description: "Open your saved messages",
            execute: () => { openList(); }
        })
    ];

    let button;
    function addButton() {
        if (button) return;
        button = phoenix.ui.addHeaderButton({ icon: "res://ic_mana_bookmark", label: "Bookmarks", onPress: openList });
    }
    function removeButton() {
        button?.();
        button = null;
    }
    if (settings.toolbarButton) addButton();

    phoenix.onUnload(() => {
        removers.forEach(remove => remove());
        removeButton();
    });
})();
