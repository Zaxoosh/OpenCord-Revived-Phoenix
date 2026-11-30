// @description Tidy messages as you send them: clean up Canary and PTB message links, capitalise sentences, and add an optional signature.
// @version 0.1.0
// @author OpenCord contributors
// @permissions messages
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const settings = phoenix.settings.define({
        normalizeLinks: {
            type: "switch",
            title: "Clean up message links",
            description: "Turn canary.discord.com and ptb.discord.com links into discord.com links.",
            default: true
        },
        capitalise: {
            type: "switch",
            title: "Capitalise sentences",
            description: "Start each sentence with a capital letter and capitalise a lone \"i\".",
            default: false
        },
        signature: {
            type: "text",
            title: "Signature",
            description: "Added on a new line at the end of your messages. Leave empty to turn it off.",
            default: ""
        }
    });

    // Code, links, mentions, emoji and timestamps are never changed.
    const protectedPattern = /(```[\s\S]*?```|`[^`\n]*`|<[^<>\s]+>|https?:\/\/\S+|:[\w~-]+:)/;

    function capitalise(text) {
        let sentenceStart = true;
        return text.split(protectedPattern).map((part, index) => {
            if (index % 2) {
                sentenceStart = false;
                return part;
            }
            let result = "";
            for (const char of part) {
                if (sentenceStart && /\p{L}/u.test(char)) {
                    result += char.toUpperCase();
                    sentenceStart = false;
                } else {
                    result += char;
                    if (/[.!?\n]/.test(char)) sentenceStart = true;
                    else if (!/[\s"'“‘(*_~>-]/.test(char)) sentenceStart = false;
                }
            }
            return result.replace(/(^|[\s(])i(?=$|[\s'’.,!?)])/g, "$1I");
        }).join("");
    }

    const remove = phoenix.messages.onSend(text => {
        let result = text;

        if (settings.normalizeLinks) {
            result = result.replace(/https:\/\/(?:canary\.|ptb\.)discord(?:app)?\.com\//g, "https://discord.com/");
        }

        if (settings.capitalise) result = capitalise(result);

        const signature = settings.signature.trim();
        if (signature && result.trim() && result.length + signature.length + 1 <= 2000) {
            result = `${result}\n${signature}`;
        }

        return result === text ? undefined : result;
    });

    phoenix.onUnload(remove);
})();
