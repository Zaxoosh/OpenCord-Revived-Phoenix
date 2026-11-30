// @description Extra details at a glance: a pin on pinned messages, server info under invite links, and account age on profiles.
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
        pinIcon: { type: "switch", title: "Pin icon on pinned messages", default: true, onChange: () => pins?.update?.() },
        invites: { type: "switch", title: "Server info under invite links", default: true, onChange: () => invites?.update?.() },
        accountAge: { type: "switch", title: "Account age on profiles", default: true }
    });

    const discordEpoch = 1420070400000n;
    const dayMs = 86400000;
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    // QuickJS has no Intl, so numbers and dates are formatted by hand.
    const formatNumber = value => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

    function createdAt(id) {
        return Number((BigInt(id) >> 22n) + discordEpoch);
    }

    function ago(ms) {
        const days = Math.floor(ms / dayMs);
        if (days < 1) return "today";
        if (days < 60) return `${days} day${days === 1 ? "" : "s"} ago`;
        const monthCount = Math.floor(days / 30.44);
        if (monthCount < 24) return `${monthCount} months ago`;
        const years = Math.floor(days / 365.25);
        const rest = Math.floor((days - years * 365.25) / 30.44);
        return `${years} years${rest ? `, ${rest} months` : ""} ago`;
    }

    function until(iso) {
        const ms = Date.parse(iso) - Date.now();
        if (ms <= 0) return "expired";
        if (ms < 3600000) return `expires in ${Math.ceil(ms / 60000)} min`;
        if (ms < dayMs) return `expires in ${Math.round(ms / 3600000)} h`;
        return `expires in ${Math.round(ms / dayMs)} days`;
    }

    // ---- Invites ------------------------------------------------------------

    const inviteCache = new Map();

    async function invite(code) {
        if (!inviteCache.has(code)) {
            inviteCache.set(code, (async () => {
                const response = await phoenix.discord.get(`/invites/${encodeURIComponent(code)}?with_counts=true&with_expiration=true`);
                return response.ok ? response.json() : { invalid: true };
            })().catch(() => {
                inviteCache.delete(code);
                return null;
            }));
        }
        return inviteCache.get(code);
    }

    function describeInvite(data) {
        if (!data) return null;
        if (data.invalid) return "Invite is invalid or has expired";
        const name = data.guild?.name ?? data.channel?.name ?? "Group DM";
        const parts = [`📨 ${name}`];
        if (data.approximate_member_count) {
            parts.push(`${formatNumber(data.approximate_member_count)} members (${formatNumber(data.approximate_presence_count ?? 0)} online)`);
        }
        if (data.inviter) parts.push(`from ${data.inviter.global_name || data.inviter.username}`);
        parts.push(data.expires_at ? until(data.expires_at) : "never expires");
        return parts.join(" · ");
    }

    const invitePattern = /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([\w-]{2,32})/gi;

    const invites = phoenix.ui.addMessageAccessory({
        placement: "content",
        async render({ message }) {
            if (!settings.invites || !message?.content) return null;
            const codes = [...new Set([...message.content.matchAll(invitePattern)].map(match => match[1]))].slice(0, 3);
            if (!codes.length) return null;
            const lines = (await Promise.all(codes.map(invite))).map(describeInvite).filter(Boolean);
            return lines.length ? lines.join("\n") : null;
        }
    });

    // ---- Pins ---------------------------------------------------------------

    const pins = phoenix.ui.addMessageAccessory({
        placement: "header",
        priority: 10,
        render: ({ message }) => settings.pinIcon && message?.pinned ? "📌" : null
    });

    // ---- Account age ----------------------------------------------------------

    const profile = phoenix.ui.addProfileSection({
        title: "Account Created",
        priority: -5,
        render({ userId }) {
            if (!settings.accountAge || !userId || !/^\d{15,25}$/.test(userId)) return null;
            const created = createdAt(userId);
            const day = new Date(created);
            const date = `${day.getDate()} ${months[day.getMonth()]} ${day.getFullYear()}`;
            return `${date} (${ago(Date.now() - created)})`;
        }
    });

    phoenix.onUnload(() => [invites, pins, profile].forEach(remove => remove()));
})();
