// @description Restyle a message before sending it: /oc-bold, /oc-smallcaps, /oc-vaporwave, /oc-leet, /oc-clap, /oc-spaceout, /oc-starify and /oc-reverse.
// @version 0.1.0
// @author OpenCord contributors
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    // Mentions, custom emoji, timestamps, links and :emoji: names are left as they are.
    const protectedPattern = /(<[^<>\s]+>|https?:\/\/\S+|:[\w~-]+:)/;

    function mapPlain(text, mapper) {
        return text.split(protectedPattern)
            .map((part, index) => index % 2 ? part : mapper(part))
            .join("");
    }

    function mapChars(text, mapChar) {
        return mapPlain(text, part => Array.from(part, mapChar).join(""));
    }

    function offset(char, ranges) {
        const code = char.codePointAt(0);
        for (const [from, to, target] of ranges) {
            if (code >= from && code <= to) return String.fromCodePoint(target + code - from);
        }
        return char;
    }

    const boldRanges = [
        [0x41, 0x5A, 0x1D400],
        [0x61, 0x7A, 0x1D41A],
        [0x30, 0x39, 0x1D7CE]
    ];

    const smallCaps = {
        a: "ᴀ", b: "ʙ", c: "ᴄ", d: "ᴅ", e: "ᴇ", f: "ꜰ", g: "ɢ", h: "ʜ", i: "ɪ", j: "ᴊ", k: "ᴋ", l: "ʟ", m: "ᴍ",
        n: "ɴ", o: "ᴏ", p: "ᴘ", q: "ǫ", r: "ʀ", s: "ꜱ", t: "ᴛ", u: "ᴜ", v: "ᴠ", w: "ᴡ", x: "x", y: "ʏ", z: "ᴢ"
    };

    const leet = { a: "4", e: "3", i: "1", o: "0", s: "5", t: "7", l: "1", g: "9", b: "8" };

    function splitTokens(text) {
        return text.split(/(<[^<>\s]+>|https?:\/\/\S+|:[\w~-]+:|\s+)/).filter(Boolean);
    }

    const styles = {
        "oc-bold": {
            description: "Send your message in unicode bold",
            apply: text => mapChars(text, char => offset(char, boldRanges))
        },
        "oc-smallcaps": {
            description: "Send your message in small caps",
            apply: text => mapChars(text, char => smallCaps[char.toLowerCase()] ?? char)
        },
        "oc-vaporwave": {
            description: "Send your message in full-width letters",
            apply: text => mapChars(text, char => {
                if (char === " ") return "　";
                const code = char.codePointAt(0);
                return code >= 0x21 && code <= 0x7E ? String.fromCodePoint(code + 0xFEE0) : char;
            })
        },
        "oc-leet": {
            description: "Send your message in leet speak",
            apply: text => mapChars(text, char => leet[char.toLowerCase()] ?? char)
        },
        "oc-clap": {
            description: "Put a clap between every word",
            apply: text => splitTokens(text).filter(token => !/^\s+$/.test(token)).join(" 👏 ")
        },
        "oc-spaceout": {
            description: "Put a space between every letter",
            apply: text => mapPlain(text, part => Array.from(part).join(" "))
        },
        "oc-starify": {
            description: "Wrap your message in sparkles",
            apply: text => `｡ﾟ☆ ${text} ☆ﾟ｡`
        },
        "oc-reverse": {
            description: "Send your message backwards",
            apply: text => {
                const parts = text.split(protectedPattern);
                return parts.reverse()
                    .map((part, index) => (parts.length - 1 - index) % 2 ? part : Array.from(part).reverse().join(""))
                    .join("");
            }
        }
    };

    const removers = Object.entries(styles).map(([name, style]) => phoenix.commands.register({
        name,
        description: style.description,
        execute(args) {
            const text = args.trim();
            if (!text) {
                phoenix.ui.toast(`Click "args" after /${name} and type your message there.`);
                return;
            }
            const styled = style.apply(text);
            if (styled.length > 2000) {
                phoenix.ui.toast("That message is too long once styled.");
                return;
            }
            return styled;
        }
    }));

    phoenix.onUnload(() => removers.forEach(remove => remove()));
})();
