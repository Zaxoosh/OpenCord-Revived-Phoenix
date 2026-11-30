// @description Get a notification when messages mention your keywords, when chosen people post, or when someone pings you and deletes it (ghost ping).
// @version 0.1.0
// @author OpenCord contributors
// @permissions gateway
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const settings = phoenix.settings.define({
        keywords: {
            type: "text",
            multiline: true,
            title: "Keywords",
            description: "One per line. Whole words, not case sensitive. Wrap a line in slashes for a pattern, like /colou?r/.",
            default: ""
        },
        people: {
            type: "text",
            multiline: true,
            title: "People to follow",
            description: "User IDs, one per line. You'll be notified whenever they post where you can see it.",
            default: ""
        },
        ghostPings: {
            type: "switch",
            title: "Ghost ping alerts",
            description: "Tell you when a message that pinged you is deleted.",
            default: true
        },
        ghostEveryone: {
            type: "switch",
            title: "Include @everyone and @here",
            description: "Also count deleted @everyone and @here messages as ghost pings.",
            default: false
        },
        ignoreBots: { type: "switch", title: "Ignore bots", default: true }
    });

    let me = phoenix.storage.get("me") ?? null;
    const recentPings = new Map();
    const maxRemembered = 200;

    const lines = text => text.split("\n").map(line => line.trim()).filter(Boolean);

    let keywordCache = { source: null, patterns: [] };
    function keywordPatterns() {
        if (keywordCache.source === settings.keywords) return keywordCache.patterns;
        const patterns = [];
        for (const line of lines(settings.keywords)) {
            try {
                const custom = /^\/(.+)\/([a-z]*)$/.exec(line);
                patterns.push(custom
                    ? new RegExp(custom[1], custom[2].replace(/[gy]/g, "") || "i")
                    : new RegExp(`(^|[^\\p{L}\\p{N}])${line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^\\p{L}\\p{N}])`, "iu"));
            } catch {
                phoenix.log.warn(`Skipping keyword that isn't a valid pattern: ${line}`);
            }
        }
        keywordCache = { source: settings.keywords, patterns };
        return patterns;
    }

    const name = author => author?.global_name || author?.username || "Someone";
    const link = message => `https://discord.com/channels/${message.guild_id ?? "@me"}/${message.channel_id}/${message.id}`;
    const short = text => {
        const flat = (text || "(no text)").replace(/\s+/g, " ");
        return flat.length > 140 ? `${flat.slice(0, 139)}…` : flat;
    };

    function notify(title, message, body) {
        phoenix.ui.notify({
            title,
            body: short(body ?? message.content),
            durationMs: 8000,
            onPress: () => phoenix.ui.openUrl?.(link(message))
        });
    }

    phoenix.on(phoenix.gateway.ready, ready => {
        if (ready?.user?.id) {
            me = ready.user.id;
            phoenix.storage.set("me", me);
        }
    });

    phoenix.on(phoenix.gateway.messageCreate, message => {
        const author = message?.author;
        if (!author?.id || author.id === me) return;
        if (settings.ignoreBots && author.bot) return;

        const pingsMe = (me && message.mentions?.some(user => user.id === me))
            || (settings.ghostEveryone && message.mention_everyone);
        if (settings.ghostPings && pingsMe) {
            recentPings.set(message.id, { id: message.id, channel_id: message.channel_id, guild_id: message.guild_id, author, content: message.content });
            if (recentPings.size > maxRemembered) recentPings.delete(recentPings.keys().next().value);
        }

        if (lines(settings.people).includes(author.id)) {
            notify(`${name(author)} posted`, message);
            return;
        }

        const content = message.content ?? "";
        const hit = content && keywordPatterns().find(pattern => pattern.test(content));
        if (hit) notify(`Keyword from ${name(author)}`, message);
    });

    phoenix.on(phoenix.gateway.messageDelete, deleted => {
        const ping = recentPings.get(deleted?.id);
        if (!ping) return;
        recentPings.delete(deleted.id);
        notify(`Ghost ping from ${name(ping.author)}`, ping, `They deleted: ${ping.content || "(no text)"}`);
    });

    phoenix.on(phoenix.gateway.messageDeleteBulk, deleted => {
        for (const id of deleted?.ids ?? []) {
            const ping = recentPings.get(id);
            if (!ping) continue;
            recentPings.delete(id);
            notify(`Ghost ping from ${name(ping.author)}`, ping, `Deleted: ${ping.content || "(no text)"}`);
        }
    });
})();
