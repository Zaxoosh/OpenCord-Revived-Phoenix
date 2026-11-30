// @description Message tools: decode base64, convert units, count words, and explain tone indicators like /j or /s.
// @version 0.1.0
// @author OpenCord contributors
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const settings = phoenix.settings.define({
        units: {
            type: "select",
            title: "Convert units to",
            options: [
                { value: "metric", label: "Metric (km, kg, °C)" },
                { value: "imperial", label: "Imperial (miles, lb, °F)" }
            ],
            default: "metric"
        },
        wordCountUnderMessages: {
            type: "switch",
            title: "Word count under long messages",
            description: "Show the word count under messages of 50 words or more.",
            default: false,
            onChange: () => redrawAccessory()
        },
        toneIndicators: {
            type: "switch",
            title: "Explain tone indicators",
            description: "Show what tags like /j, /s or /srs mean under the message.",
            default: true,
            onChange: () => redrawAccessory()
        }
    });

    let accessory;
    const redrawAccessory = () => accessory?.update?.();

    // ---- Base64 -------------------------------------------------------------

    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    function base64Bytes(input) {
        const clean = input.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
        if (clean.length % 4 === 1) return null;
        const bytes = [];
        let buffer = 0;
        let bits = 0;
        for (const char of clean) {
            const value = alphabet.indexOf(char);
            if (value < 0) return null;
            buffer = (buffer << 6) | value;
            bits += 6;
            if (bits >= 8) {
                bits -= 8;
                bytes.push((buffer >> bits) & 0xFF);
            }
        }
        return bytes;
    }

    function utf8(bytes) {
        let text = "";
        for (let index = 0; index < bytes.length;) {
            const byte = bytes[index];
            const length = byte < 0x80 ? 1 : byte >> 5 === 6 ? 2 : byte >> 4 === 14 ? 3 : byte >> 3 === 30 ? 4 : 0;
            if (!length || index + length > bytes.length) return null;
            let code = length === 1 ? byte : byte & (0xFF >> (length + 1));
            for (let next = 1; next < length; next++) {
                const continuation = bytes[index + next];
                if (continuation >> 6 !== 2) return null;
                code = (code << 6) | (continuation & 0x3F);
            }
            text += String.fromCodePoint(code);
            index += length;
        }
        return text;
    }

    function decodedParts(content) {
        const results = [];
        for (const candidate of content.match(/[A-Za-z0-9+/_-]{8,}={0,2}/g) ?? []) {
            if (/^\d+$/.test(candidate) || /^[a-z]+$/i.test(candidate)) continue;
            const bytes = base64Bytes(candidate);
            const text = bytes && utf8(bytes);
            // Only keep results that read as text, so ordinary words don't count.
            if (text && text.length >= 4 && !/[\u0000-\u0008\u000E-\u001F�]/.test(text)) results.push(text);
        }
        return results;
    }

    // ---- Units --------------------------------------------------------------

    const unitPattern = /(-?\d+(?:[.,]\d+)?)\s?(km\/h|kph|mph|km|kilometers?|kilometres?|miles?|mi|cm|centimet(?:er|re)s?|inch(?:es)?|in|m|met(?:er|re)s?|ft|feet|foot|kg|kilograms?|lbs?|pounds?|g|grams?|oz|ounces?|°?C|°?F|celsius|fahrenheit|l|litres?|liters?|gal|gallons?)\b/gi;

    const units = [
        { match: /^(km|kilomet)/i, system: "metric", to: "mi", factor: 0.621371 },
        { match: /^(mi|miles?)$/i, system: "imperial", to: "km", factor: 1.609344 },
        { match: /^(cm|centimet)/i, system: "metric", to: "in", factor: 0.393701 },
        { match: /^(in|inch)/i, system: "imperial", to: "cm", factor: 2.54 },
        { match: /^(m|met(er|re)s?)$/i, system: "metric", to: "ft", factor: 3.28084 },
        { match: /^(ft|feet|foot)$/i, system: "imperial", to: "m", factor: 0.3048 },
        { match: /^(kg|kilogram)/i, system: "metric", to: "lb", factor: 2.20462 },
        { match: /^(lbs?|pounds?)$/i, system: "imperial", to: "kg", factor: 0.453592 },
        { match: /^(g|grams?)$/i, system: "metric", to: "oz", factor: 0.035274 },
        { match: /^(oz|ounces?)$/i, system: "imperial", to: "g", factor: 28.3495 },
        { match: /^(°?c|celsius)$/i, system: "metric", to: "°F", convert: value => value * 9 / 5 + 32 },
        { match: /^(°?f|fahrenheit)$/i, system: "imperial", to: "°C", convert: value => (value - 32) * 5 / 9 },
        { match: /^(l|lit(er|re)s?)$/i, system: "metric", to: "gal", factor: 0.264172 },
        { match: /^(gal|gallons?)$/i, system: "imperial", to: "L", factor: 3.78541 },
        { match: /^(km\/h|kph)$/i, system: "metric", to: "mph", factor: 0.621371 },
        { match: /^mph$/i, system: "imperial", to: "km/h", factor: 1.609344 }
    ];

    function conversions(content) {
        const target = settings.units;
        const results = [];
        for (const [whole, rawValue, unit] of content.matchAll(unitPattern)) {
            const rule = units.find(candidate => candidate.match.test(unit));
            if (!rule || rule.system === target) continue;
            const value = Number(rawValue.replace(",", "."));
            const converted = rule.convert ? rule.convert(value) : value * rule.factor;
            results.push(`${whole} ≈ ${Number(converted.toFixed(2))} ${rule.to}`);
        }
        return [...new Set(results)];
    }

    // ---- Words --------------------------------------------------------------

    const toneTags = {
        j: "joking", hj: "half-joking", s: "sarcastic", sarc: "sarcastic", srs: "serious", nsrs: "not serious",
        lh: "light-hearted", g: "genuine", gen: "genuine", gq: "genuine question", pos: "positive", neg: "negative",
        p: "platonic", r: "romantic", t: "teasing", nm: "not mad", nbh: "nobody here", nay: "not at you",
        ay: "at you", nf: "not forced", rt: "rhetorical", rh: "rhetorical", l: "lyrics", ly: "lyrics",
        c: "copypasta", m: "metaphor", li: "literally", lu: "a little upset", ex: "exaggeration", th: "threat",
        cb: "clickbait", f: "fake", ref: "reference", i: "inside joke", ij: "inside joke", mj: "major joke",
        mjk: "major joke", hyp: "hyperbole", npa: "not passive-aggressive", pa: "passive-aggressive",
        q: "quote", ot: "off topic", sx: "sexual intent", nsx: "non-sexual intent", lyr: "lyrics", pc: "platonic crush"
    };

    function toneTagsIn(content) {
        const found = [];
        for (const [, tag] of content.matchAll(/(?:^|\s)\/([a-z]{1,4})(?=$|[\s.,!?)])/gi)) {
            const meaning = toneTags[tag.toLowerCase()];
            if (meaning && !found.includes(`/${tag} ${meaning}`)) found.push(`/${tag} ${meaning}`);
        }
        return found;
    }

    function wordCount(content) {
        return (content.replace(/<[^<>\s]+>/g, " ").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
    }

    const removers = [
        phoenix.ui.addMessageAction({
            label: "Decode Base64",
            visible: ({ message }) => decodedParts(message?.content ?? "").length > 0,
            onPress({ message }) {
                const parts = decodedParts(message?.content ?? "");
                if (!parts.length) return;
                phoenix.ui.showSheet({ title: "Decoded base64", text: parts.join("\n\n"), options: ["Copy"] })
                    .then(choice => {
                        if (choice === 0) {
                            phoenix.ui.copy(parts.join("\n\n"));
                            phoenix.ui.toast("Decoded text copied.");
                        }
                    });
            }
        }),
        phoenix.ui.addMessageAction({
            label: "Convert Units",
            visible: ({ message }) => conversions(message?.content ?? "").length > 0,
            onPress({ message }) {
                const results = conversions(message?.content ?? "");
                if (results.length) phoenix.ui.showSheet({ title: "Unit conversions", text: results.join("\n") });
            }
        }),
        phoenix.ui.addMessageAction({
            label: "Count Words",
            visible: ({ message }) => Boolean(message?.content),
            onPress({ message }) {
                const content = message?.content ?? "";
                const words = wordCount(content);
                phoenix.ui.toast(`${words} ${words === 1 ? "word" : "words"}, ${Array.from(content).length} characters.`);
            }
        }),
        accessory = phoenix.ui.addMessageAccessory({
            placement: "content",
            priority: -10,
            render({ message }) {
                const content = message?.content;
                if (!content) return null;
                const parts = [];
                if (settings.toneIndicators) parts.push(...toneTagsIn(content));
                if (settings.wordCountUnderMessages) {
                    const words = wordCount(content);
                    if (words >= 50) parts.push(`${words} words`);
                }
                return parts.length ? parts.join(" · ") : null;
            }
        })
    ];

    phoenix.onUnload(() => removers.forEach(remove => remove()));
})();
