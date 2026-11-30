// @description Copy custom emoji markup from a message or its reactions.
// @version 0.1.0
// @author HappyEnderman, Vishnya, OpenCord contributors
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    function emojiIn(message) {
        const markup = new Set((message?.content ?? "").match(/<a?:[A-Za-z0-9_]{1,32}:\d{17,20}>/g) ?? []);
        for (const reaction of message?.reactions ?? []) {
            const emoji = reaction.emoji;
            if (emoji && /^\d{17,20}$/.test(emoji.id) && /^[A-Za-z0-9_]{1,32}$/.test(emoji.name ?? "")) {
                markup.add(`<${emoji.animated ? "a" : ""}:${emoji.name}:${emoji.id}>`);
            }
        }
        return [...markup];
    }

    const remove = phoenix.ui.addMessageAction({
        label: "Copy Emoji Markdown",
        visible: ({ message }) => emojiIn(message).length > 0,
        async onPress({ message }) {
            const options = emojiIn(message);
            if (!options.length) return;
            const index = options.length === 1 ? 0 : await phoenix.ui.choose({ title: "Choose an emoji", options });
            const selection = options[index];
            if (!selection) return;
            phoenix.ui.copy(selection);
            phoenix.ui.toast("Emoji markdown copied.");
        }
    });

    phoenix.onUnload(remove);
})();
