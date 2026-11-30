// @description Find things faster: see who has a role with /oc-inrole, jump to someone's latest message, and list the replies to a message.
// @version 0.1.0
// @author OpenCord contributors
// @permissions gateway discord
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const json = path => `json_extract(CAST(v AS TEXT), '$.${path}')`;
    const pad = id => String(id).padStart(20, "0");
    const plain = value => {
        const text = String(value ?? "").split(":").pop();
        return /^\d{1,20}$/.test(text) ? BigInt(text).toString() : null;
    };
    const name = user => user?.global_name || user?.username || "Someone";
    const messageLink = (guildId, channelId, messageId) => `https://discord.com/channels/${guildId ?? "@me"}/${channelId}/${messageId}`;
    const short = text => {
        const flat = (text || "(no text)").replace(/\s+/g, " ");
        return flat.length > 80 ? `${flat.slice(0, 79)}…` : flat;
    };

    async function guildOf(channelId) {
        const [row] = await phoenix.stores.sql(`SELECT k, ${json("guild_id")} AS g FROM channels WHERE k LIKE ? LIMIT 1`, `%${pad(channelId)}`);
        if (!row) return null;
        const keyParts = String(row.k).split(":");
        return plain(row.g) ?? (keyParts.length > 1 ? plain(keyParts[0]) : null);
    }

    function open(url) {
        if (phoenix.ui.openUrl) phoenix.ui.openUrl(url);
        else {
            phoenix.ui.copy(url);
            phoenix.ui.toast("Link copied.");
        }
    }

    // ---- Who has a role ---------------------------------------------------------

    async function inRole(args, ctx) {
        const query = args.trim();
        if (!query) throw new Error("Click \"args\" after /oc-inrole and type a role name or id.");
        if (!ctx.channelId) throw new Error("Open a server channel first.");
        const guildId = await guildOf(ctx.channelId);
        if (!guildId) throw new Error("That only works in a server.");

        const rolesResponse = await phoenix.discord.get(`/guilds/${guildId}/roles`);
        if (!rolesResponse.ok) throw new Error(`Couldn't load the server's roles (${rolesResponse.status}).`);
        const roles = rolesResponse.json();
        const id = /^(?:<@&)?(\d{15,25})>?$/.exec(query)?.[1];
        const role = id ? roles.find(candidate => candidate.id === id)
            : roles.find(candidate => candidate.name.toLowerCase() === query.toLowerCase())
            ?? roles.find(candidate => candidate.name.toLowerCase().includes(query.toLowerCase()));
        if (!role) throw new Error(`No role matches "${query}".`);

        const field = (table, path) => `json_extract(CAST(${table}.v AS TEXT), '$.${path}')`;
        const rows = await phoenix.stores.sql(
            `SELECT m.k AS k, ${field("m", "roles")} AS roles, ${field("m", "nick")} AS nick,
                    ${field("u", "username")} AS username, ${field("u", "global_name")} AS global_name
             FROM members m LEFT JOIN users u ON u.k = substr(m.k, 22)
             WHERE m.k LIKE ?`,
            `${pad(guildId)}:%`
        );
        const people = [];
        for (const row of rows) {
            let memberRoles = [];
            try {
                memberRoles = JSON.parse(row.roles ?? "[]").map(String);
            } catch {
                continue;
            }
            const everyone = role.id === guildId;
            if (everyone || memberRoles.some(value => plain(value) === role.id)) {
                people.push(row.nick || row.global_name || row.username || `user ${plain(row.k)}`);
            }
        }
        people.sort((a, b) => a.localeCompare(b));

        phoenix.ui.openPage({
            title: `${role.name} (${people.length})`,
            sections: [
                { type: "text", text: "Only members Discord has loaded on this device are listed, so big servers may show fewer people than really have the role." },
                { type: "code", title: "Members", text: people.join("\n") || "Nobody loaded has this role.", monospace: false },
                { type: "buttons", buttons: [{ label: "Copy list", onPress: () => { phoenix.ui.copy(people.join("\n")); phoenix.ui.toast("List copied."); } }] }
            ]
        });
    }

    // ---- Someone's latest message --------------------------------------------------

    async function latestBy(userId, channelId) {
        const guildId = await guildOf(channelId);
        const path = guildId
            ? `/guilds/${guildId}/messages/search?author_id=${userId}&sort_by=timestamp&sort_order=desc`
            : `/channels/${channelId}/messages/search?author_id=${userId}&sort_by=timestamp&sort_order=desc`;
        // Discord answers 202 while it is still indexing, so try a few times.
        for (let attempt = 0; attempt < 3; attempt++) {
            const response = await phoenix.discord.get(path);
            if (response.status === 202) {
                await phoenix.sleep(2000);
                continue;
            }
            if (!response.ok) throw new Error(`Search failed (${response.status}).`);
            const found = response.json().messages?.[0]?.[0];
            if (!found) throw new Error(guildId ? "No messages from them in this server." : "No messages from them here.");
            return { message: found, guildId };
        }
        throw new Error("Discord is still indexing this place. Try again in a moment.");
    }

    async function jumpToLatest(userId, channelId) {
        const { message, guildId } = await latestBy(userId, channelId);
        const when = new Date(message.timestamp);
        phoenix.ui.toast(`${name(message.author)} last posted ${when.toDateString()}.`);
        open(messageLink(guildId, message.channel_id, message.id));
    }

    // ---- Replies to a message ----------------------------------------------------------

    async function repliesTo(messageId, channelId) {
        const rows = await phoenix.stores.sql(
            `SELECT CAST(v AS TEXT) AS v FROM messages WHERE ${json("message_reference.message_id")} = ? LIMIT 50`,
            messageId
        );
        return rows.map(row => {
            try {
                return JSON.parse(row.v);
            } catch {
                return null;
            }
        }).filter(message => message && (!channelId || message.channel_id === channelId))
            .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    }

    const run = action => async (...args) => {
        try {
            await action(...args);
        } catch (error) {
            phoenix.ui.toast(error.message || "That didn't work.");
        }
    };

    const removers = [
        phoenix.commands.register({
            name: "oc-inrole",
            description: "List who has a role in this server: /oc-inrole Moderator",
            execute: run(inRole)
        }),
        phoenix.commands.register({
            name: "oc-lastactive",
            description: "Jump to someone's latest message here: /oc-lastactive @someone",
            execute: run(async (args, ctx) => {
                const id = /^(?:<@!?)?(\d{15,25})>?$/.exec(args.trim())?.[1];
                if (!id) throw new Error("Click \"args\" after /oc-lastactive and paste a user id.");
                if (!ctx.channelId) throw new Error("Open a channel first.");
                await jumpToLatest(id, ctx.channelId);
            })
        }),
        phoenix.ui.addMessageAction({
            label: "Jump to Their Latest Message",
            visible: ({ message }) => Boolean(message?.author?.id && !message.webhook_id),
            onPress: run(async ({ message, channelId }) => jumpToLatest(message.author.id, message.channel_id ?? channelId))
        }),
        phoenix.ui.addMessageAction({
            label: "Find Replies",
            visible: ({ message }) => Boolean(message?.id),
            onPress: run(async ({ message, messageId, channelId }) => {
                const target = message?.channel_id ?? channelId;
                const replies = await repliesTo(message?.id ?? messageId, target);
                if (!replies.length) throw new Error("No loaded replies to this message.");
                const index = await phoenix.ui.choose({
                    title: `${replies.length} ${replies.length === 1 ? "reply" : "replies"}`,
                    options: replies.map(reply => `${name(reply.author)}: ${short(reply.content)}`)
                });
                const reply = replies[index];
                if (reply) open(messageLink(await guildOf(target), target, reply.id));
            })
        })
    ];

    phoenix.onUnload(() => removers.forEach(remove => remove()));
})();
