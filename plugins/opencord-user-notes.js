// @description Keep private notes and short tags about people. Tags show next to their name in chat and the member list; notes live on a "My Notes" profile tab. Saved only on this PC.
// @version 0.1.0
// @author OpenCord contributors
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const colours = {
        blurple: 0xFF5865F2, green: 0xFF23A55A, yellow: 0xFFF0B232, red: 0xFFF23F43, pink: 0xFFEB459E, grey: 0xFF949BA4
    };

    const settings = phoenix.settings.define({
        tagColour: {
            type: "select",
            title: "Tag colour",
            options: Object.keys(colours).map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) })),
            default: "blurple",
            onChange: () => redrawAll()
        },
        showInChat: {
            type: "switch",
            title: "Show tags next to names in chat",
            default: true,
            onChange: () => redrawAll()
        },
        showInMemberList: {
            type: "switch",
            title: "Show tags in the member and DM lists",
            default: true,
            onChange: () => redrawAll()
        },
        export: {
            type: "button",
            title: "Copy all notes and tags",
            description: "Copies everything as JSON, for a backup.",
            onPress() {
                const all = {};
                for (const key of phoenix.storage.keys()) {
                    if (key.startsWith("user:")) all[key.slice(5)] = phoenix.storage.get(key);
                }
                phoenix.ui.copy(JSON.stringify(all, null, 2));
                phoenix.ui.toast(`Copied notes for ${Object.keys(all).length} people.`);
            }
        }
    });

    const maxTagLength = 24;
    const maxNoteLength = 1000;

    const read = userId => phoenix.storage.get(`user:${userId}`) ?? {};

    function write(userId, changes) {
        const next = { ...read(userId), ...changes };
        for (const key of Object.keys(next)) if (!next[key]) delete next[key];
        if (Object.keys(next).length) phoenix.storage.set(`user:${userId}`, next);
        else phoenix.storage.delete(`user:${userId}`);
        redraw(userId);
    }

    let tab, chatTags, memberTags;

    function redraw(userId) {
        tab?.update?.(userId);
        chatTags?.update?.(redrawsByUser ? userId : undefined);
        memberTags?.update?.(userId);
    }

    function redrawAll() {
        chatTags?.update?.();
        memberTags?.update?.();
    }

    function tagFor(userId, enabled) {
        const tag = enabled ? read(userId).tag : null;
        return tag ? { text: tag, color: colours[settings.tagColour] ?? colours.blurple } : null;
    }

    tab = phoenix.ui.addProfileTab({
        title: "My Notes",
        render({ userId }) {
            if (!userId) return [{ type: "text", text: "Notes need a user id, and this profile has none." }];
            const { note, tag } = read(userId);
            const blocks = [
                { type: "text", title: "TAG", text: tag ? tag : "No tag yet. A tag is a short label shown next to their name." },
                {
                    type: "input",
                    placeholder: tag ? "Change the tag" : `Add a tag (up to ${maxTagLength} characters)`,
                    sendButton: true,
                    onSubmit(text) {
                        const value = text.trim();
                        if (value.length > maxTagLength) {
                            phoenix.ui.toast(`Keep tags to ${maxTagLength} characters.`);
                            return;
                        }
                        write(userId, { tag: value });
                    }
                },
                { type: "text", title: "NOTE", text: note ? note : "No note yet. Only you can see it." },
                {
                    type: "input",
                    placeholder: note ? "Add to the note" : "Write a note",
                    sendButton: true,
                    onSubmit(text) {
                        const value = text.trim();
                        if (!value) return;
                        const combined = note ? `${note}\n${value}` : value;
                        if (combined.length > maxNoteLength) {
                            phoenix.ui.toast(`Notes are limited to ${maxNoteLength} characters.`);
                            return;
                        }
                        write(userId, { note: combined, updated: Date.now() });
                    }
                }
            ];

            const buttons = [];
            if (tag) buttons.push({ label: "Remove tag", danger: true, onPress: () => write(userId, { tag: "" }) });
            if (note) {
                buttons.push({ label: "Copy note", onPress: () => { phoenix.ui.copy(note); phoenix.ui.toast("Note copied."); } });
                buttons.push({ label: "Clear note", danger: true, onPress: () => write(userId, { note: "", updated: 0 }) });
            }
            if (buttons.length) blocks.push({ type: "buttons", buttons });
            return blocks;
        }
    });

    // Desktop Phoenix has no name decorations yet, so there the tag goes after the message time.
    chatTags = phoenix.ui.addMessageHeaderDecoration
        ? phoenix.ui.addMessageHeaderDecoration({
            priority: 5,
            render: ({ userId }) => tagFor(userId, settings.showInChat)
        })
        : phoenix.ui.addMessageAccessory({
            placement: "header",
            priority: 5,
            render: ({ message }) => message?.author?.id ? tagFor(message.author.id, settings.showInChat) : null
        });
    const redrawsByUser = Boolean(phoenix.ui.addMessageHeaderDecoration);

    memberTags = phoenix.ui.addMemberDecoration?.({
        priority: 5,
        render: ({ userId }) => tagFor(userId, settings.showInMemberList)
    });

    phoenix.onUnload(() => [tab, chatTags, memberTags].forEach(remove => remove?.()));
})();
