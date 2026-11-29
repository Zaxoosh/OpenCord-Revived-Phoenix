// @description Copy sticker links from the message menu.
// @version 0.1.0
// @author Ven, Byeoon, OpenCord contributors
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    function stickerUrl({ id, format_type }) {
        const extension = { 1: "png", 2: "png", 3: "json", 4: "gif" }[format_type];
        if (!extension || !/^\d+$/.test(id)) return null;
        const host = extension === "gif" ? "media.discordapp.net" : "cdn.discordapp.com";
        return `https://${host}/stickers/${id}.${extension}?size=512&lossless=true`;
    }

    function stickersIn(message) {
        return (message?.sticker_items ?? message?.stickers ?? []).filter(stickerUrl);
    }

    const remove = phoenix.ui.addMessageAction({
        label: "Copy Sticker Link",
        visible: ({ message }) => stickersIn(message).length > 0,
        async onPress({ message }) {
            const stickers = stickersIn(message);
            if (!stickers.length) return;

            const index = stickers.length === 1 ? 0 : await phoenix.ui.choose({
                title: "Choose a sticker",
                options: stickers.map(sticker => sticker.name)
            });

            const sticker = stickers[index];
            if (!sticker) return;
            phoenix.ui.copy(stickerUrl(sticker));
            phoenix.ui.toast("Sticker link copied.");
        }
    });

    phoenix.onUnload(remove);
})();
