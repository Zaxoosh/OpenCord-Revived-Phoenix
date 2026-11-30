// @description Quieten chat your way: hide messages with blocked words, stop chosen people from pinging you, and hide single messages from the message menu. Only changes what you see.
// @version 0.1.0
// @author OpenCord contributors
// @permissions gateway discord messages
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const settings = phoenix.settings.define({
        blockedWords: {
            type: "text",
            multiline: true,
            title: "Blocked words",
            description: "One per line, whole words, not case sensitive. Messages containing them are hidden.",
            default: ""
        },
        blockOwnMessages: {
            type: "switch",
            title: "Also check your own messages",
            default: false
        },
        silenced: {
            type: "text",
            multiline: true,
            title: "Silenced people",
            description: "User IDs, one per line. Their messages still show, but they can't ping you.",
            default: ""
        },
        unhideAll: {
            type: "button",
            title: "Show hidden messages again",
            description: "Forget every message you hid from the message menu. They come back when the channel reloads.",
            onPress() {
                phoenix.storage.set("hidden", []);
                hidden.clear();
                phoenix.ui.toast("Hidden messages will show again after the channel reloads.");
            }
        }
    });

    let me = phoenix.storage.get("me") ?? null;
    const hidden = new Set(phoenix.storage.get("hidden") ?? []);
    const maxHidden = 1000;

    const lines = text => text.split("\n").map(line => line.trim()).filter(Boolean);

    let wordCache = { source: null, pattern: null };
    function blockedPattern() {
        if (wordCache.source !== settings.blockedWords) {
            const words = lines(settings.blockedWords).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
            wordCache = {
                source: settings.blockedWords,
                pattern: words.length ? new RegExp(`(^|[^\\p{L}\\p{N}])(${words.join("|")})(?=$|[^\\p{L}\\p{N}])`, "iu") : null
            };
        }
        return wordCache.pattern;
    }

    function shouldHide(message) {
        if (!message?.id) return false;
        if (hidden.has(message.id)) return true;
        const pattern = blockedPattern();
        if (!pattern || (!settings.blockOwnMessages && message.author?.id === me)) return false;
        const text = [message.content, ...(message.embeds ?? []).flatMap(embed => [embed.title, embed.description])]
            .filter(Boolean).join("\n");
        return pattern.test(text);
    }

    function silence(message) {
        if (!me || !lines(settings.silenced).includes(message?.author?.id)) return false;
        message.mentions = (message.mentions ?? []).filter(user => user.id !== me);
        message.mention_everyone = false;
        message.mention_roles = [];
        return true;
    }

    phoenix.on(phoenix.gateway.ready, ready => {
        if (ready?.user?.id) {
            me = ready.user.id;
            phoenix.storage.set("me", me);
        }
    });

    for (const signal of [phoenix.gateway.messageCreate, phoenix.gateway.messageUpdate]) {
        phoenix.hook(signal, {
            before(message) {
                if (shouldHide(message)) return false;
                if (silence(message)) return message;
            }
        });
    }

    // Messages loaded from history skip the live events, so filter those replies too.
    const removeHistory = phoenix.discord.onResponse(
        { method: "GET", pathPrefix: "/channels/", pathSuffix: "/messages" },
        response => {
            if (response.status !== 200 || (!hidden.size && !blockedPattern() && !settings.silenced.trim())) return;
            const messages = response.json();
            if (!Array.isArray(messages)) return;
            let changed = false;
            const kept = messages.filter(message => {
                if (shouldHide(message)) {
                    changed = true;
                    return false;
                }
                if (silence(message)) changed = true;
                return true;
            });
            if (changed) return { body: kept };
        }
    );

    const removeAction = phoenix.ui.addMessageAction({
        label: "Hide Message",
        visible: ({ message }) => Boolean(message?.id),
        onPress({ message, messageId, channelId }) {
            const id = message?.id ?? messageId;
            hidden.add(id);
            const list = [...hidden].slice(-maxHidden);
            phoenix.storage.set("hidden", list);
            // Desktop can't remove a message from the open chat yet, so there it hides on the next reload.
            const removedNow = phoenix.messages.deleteLocal?.(message?.channel_id ?? channelId, id);
            phoenix.ui.toast(removedNow
                ? "Message hidden. Undo from the plugin's settings."
                : "Message hidden. It disappears when the channel reloads. Undo from the plugin's settings.");
        }
    });

    phoenix.onUnload(() => {
        removeHistory();
        removeAction();
    });
})();
