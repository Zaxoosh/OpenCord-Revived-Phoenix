// @description Copy a message author's Discord profile link from the message menu.
// @version 0.1.0
// @author castdrian, OpenCord contributors
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const remove = phoenix.ui.addMessageAction({
        label: "Copy Author Profile Link",
        visible: ({ message }) => Boolean(message?.author?.id && !message.webhook_id),
        onPress({ message }) {
            if (!message?.author?.id || message.webhook_id) return;
            phoenix.ui.copy(`<https://discord.com/users/${message.author.id}>`);
            phoenix.ui.toast("Profile link copied.");
        }
    });

    phoenix.onUnload(remove);
})();
