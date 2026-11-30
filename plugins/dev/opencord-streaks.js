// @description Show a 🔥 streak next to friends you've swapped DMs with on consecutive days. Counts only days Discord was open to see the messages.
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
        minimum: {
            type: "number",
            title: "Show streaks from",
            description: "Days in a row before a streak shows.",
            default: 3,
            onChange: () => redrawAll()
        },
        inChat: { type: "switch", title: "Show next to names in chat", default: true, onChange: () => redrawAll() },
        inList: { type: "switch", title: "Show in the DM list", default: true, onChange: () => redrawAll() }
    });

    const dmChannelType = 1;
    let me = phoenix.storage.get("me") ?? null;

    const dayKey = (time = Date.now()) => {
        const date = new Date(time);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    };
    const previousDay = key => {
        const [year, month, day] = key.split("-").map(Number);
        return dayKey(new Date(year, month - 1, day - 1).getTime());
    };

    const read = userId => phoenix.storage.get(`streak:${userId}`) ?? { count: 0 };

    // A day counts once both of you have sent at least one DM that day.
    function record(userId, fromMe, time) {
        const today = dayKey(time);
        const streak = read(userId);
        if (fromMe) streak.mine = today;
        else streak.theirs = today;
        if (streak.mine === today && streak.theirs === today && streak.last !== today) {
            streak.count = streak.last === previousDay(today) ? streak.count + 1 : 1;
            streak.last = today;
        }
        phoenix.storage.set(`streak:${userId}`, streak);
        if (streak.last === today) redraw(userId);
    }

    function current(userId) {
        const streak = read(userId);
        if (!streak.last) return 0;
        const today = dayKey();
        // Still alive today if yesterday counted and today hasn't finished yet.
        return streak.last === today || streak.last === previousDay(today) ? streak.count : 0;
    }

    function render(userId, enabled) {
        if (!enabled || userId === me) return null;
        const count = current(userId);
        return count >= Math.max(1, settings.minimum) ? { text: `🔥 ${count}`, color: 0xFFF0B232 } : null;
    }

    let chat, list;
    const redraw = userId => {
        chat?.update?.(redrawsByUser ? userId : undefined);
        list?.update?.(userId);
    };
    const redrawAll = () => {
        chat?.update?.();
        list?.update?.();
    };

    async function recipientOf(channelId) {
        const known = phoenix.storage.get(`dm:${channelId}`);
        if (known) return known;
        try {
            const [row] = await phoenix.stores.sql(
                "SELECT json_extract(CAST(v AS TEXT), '$.recipient_ids') AS r FROM channels WHERE k LIKE ? LIMIT 1",
                `%${String(channelId).padStart(20, "0")}`
            );
            const ids = JSON.parse(row?.r ?? "[]").map(id => BigInt(id).toString()).filter(id => id !== me);
            if (ids.length !== 1) return null;
            phoenix.storage.set(`dm:${channelId}`, ids[0]);
            return ids[0];
        } catch (error) {
            phoenix.log.warn("Couldn't find who this DM is with", error);
            return null;
        }
    }

    phoenix.on(phoenix.gateway.ready, ready => {
        if (ready?.user?.id) {
            me = ready.user.id;
            phoenix.storage.set("me", me);
        }
    });

    phoenix.on(phoenix.gateway.messageCreate, message => {
        if (message?.channel_type !== dmChannelType || message.guild_id || !message.author?.id || !me) return;
        const time = Date.parse(message.timestamp) || Date.now();
        if (message.author.id === me) {
            recipientOf(message.channel_id).then(other => {
                if (other) record(other, true, time);
            });
        } else {
            phoenix.storage.set(`dm:${message.channel_id}`, message.author.id);
            record(message.author.id, false, time);
        }
    });

    // Desktop Phoenix has no name decorations yet, so there the streak goes after the message time.
    chat = phoenix.ui.addMessageHeaderDecoration
        ? phoenix.ui.addMessageHeaderDecoration({ priority: 3, render: ({ userId }) => render(userId, settings.inChat) })
        : phoenix.ui.addMessageAccessory({
            placement: "header",
            priority: 3,
            render: ({ message }) => message?.author?.id ? render(message.author.id, settings.inChat) : null
        });
    const redrawsByUser = Boolean(phoenix.ui.addMessageHeaderDecoration);
    list = phoenix.ui.addMemberDecoration?.({ priority: 3, render: ({ userId }) => render(userId, settings.inList) });

    phoenix.onUnload(() => [chat, list].forEach(remove => remove?.()));
})();
