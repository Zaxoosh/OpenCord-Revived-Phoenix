// @description Look things up without leaving Discord: /oc-define for word meanings and /oc-wiki for a short Wikipedia summary, shown in a panel only you see.
// @version 0.1.0
// @author OpenCord contributors
// @permissions http
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const settings = phoenix.settings.define({
        wikiLanguage: {
            type: "text",
            title: "Wikipedia language",
            description: "Language code for /oc-wiki, like en, fr or de.",
            default: "en"
        }
    });

    function trim(text, limit) {
        return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
    }

    async function define(word) {
        const response = await phoenix.fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
        if (response.status === 404) return `No definition found for **${word}**.`;
        if (!response.ok) throw new Error(`The dictionary answered ${response.status}.`);

        const [entry] = response.json();
        const lines = [`**${entry.word}**${entry.phonetic ? ` ${entry.phonetic}` : ""}`];
        for (const meaning of (entry.meanings ?? []).slice(0, 3)) {
            const definitions = (meaning.definitions ?? []).slice(0, 2);
            definitions.forEach((definition, index) => {
                lines.push(`*${meaning.partOfSpeech}* ${index + 1}. ${definition.definition}`);
            });
        }
        return trim(lines.join("\n"), 1900);
    }

    async function wiki(query) {
        const language = /^[a-z-]{2,12}$/i.test(settings.wikiLanguage) ? settings.wikiLanguage.toLowerCase() : "en";
        const title = encodeURIComponent(query.replace(/ /g, "_"));
        const response = await phoenix.fetch(`https://${language}.wikipedia.org/api/rest_v1/page/summary/${title}?redirect=true`, {
            headers: { "Api-User-Agent": "OpenCord-Revived-Phoenix" }
        });
        if (response.status === 404) return `No Wikipedia article found for **${query}**.`;
        if (!response.ok) throw new Error(`Wikipedia answered ${response.status}.`);

        const page = response.json();
        const link = page.content_urls?.desktop?.page;
        return trim(`**${page.title}**\n${page.extract ?? ""}${link ? `\n<${link}>` : ""}`, 1900);
    }

    function lookup(name, description, run) {
        return phoenix.commands.register({
            name,
            description,
            async execute(args) {
                const query = args.trim();
                if (!query) {
                    phoenix.ui.toast(`Click "args" after /${name} and type what to look up.`);
                    return;
                }
                try {
                    const answer = await run(query);
                    const choice = await phoenix.ui.showSheet({ title: query, text: answer, options: ["Copy"] });
                    if (choice === 0) {
                        phoenix.ui.copy(answer);
                        phoenix.ui.toast("Copied.");
                    }
                } catch (error) {
                    phoenix.log.warn(`${name} failed`, error);
                    phoenix.ui.toast(error.message || "The lookup failed.");
                }
            }
        });
    }

    const removers = [
        lookup("oc-define", "Look up an English word, shown only to you", define),
        lookup("oc-wiki", "Show a short Wikipedia summary, only to you", wiki)
    ];

    phoenix.onUnload(() => removers.forEach(remove => remove()));
})();
