// @description Copy anyone's full-size avatar link with /oc-avatar or from the message menu.
// @version 0.1.0
// @author OpenCord contributors
// @permissions discord
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    function avatarUrl(user) {
        if (!user?.id) return null;
        if (user.avatar) {
            const extension = user.avatar.startsWith("a_") ? "gif" : "png";
            return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${extension}?size=4096`;
        }
        const index = user.discriminator && user.discriminator !== "0"
            ? Number(user.discriminator) % 5
            : Number((BigInt(user.id) >> 22n) % 6n);
        return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
    }

    function share(url) {
        phoenix.ui.copy(url);
        phoenix.ui.toast("Avatar link copied.");
    }

    const removeAction = phoenix.ui.addMessageAction({
        label: "Copy Author Avatar Link",
        visible: ({ message }) => Boolean(message?.author?.id),
        onPress({ message }) {
            const url = avatarUrl(message?.author);
            if (url) share(url);
        }
    });

    const removeCommand = phoenix.commands.register({
        name: "oc-avatar",
        description: "Copy a full-size avatar link: /oc-avatar @someone, a user id, or nothing for yours",
        async execute(args) {
            const id = /^(?:<@!?)?(\d{15,25})>?$/.exec(args.trim())?.[1];
            try {
                let user;
                if (!args.trim()) {
                    user = await phoenix.discord.me();
                    if (!user) throw new Error("Discord hasn't loaded your account yet. Try again in a moment.");
                } else if (id) {
                    const response = await phoenix.discord.get(`/users/${id}`);
                    if (!response.ok) throw new Error(response.status === 404 ? "No user has that id." : `Discord answered ${response.status}.`);
                    user = response.json();
                } else {
                    phoenix.ui.toast("Click \"args\" after /oc-avatar and paste a user id, or leave it empty for yours.");
                    return;
                }
                const url = avatarUrl(user);
                if (!url) throw new Error("Couldn't find that user.");
                share(url);
            } catch (error) {
                phoenix.ui.toast(error.message || "Couldn't get that avatar.");
            }
        }
    });

    phoenix.onUnload(() => {
        removeAction();
        removeCommand();
    });
})();
