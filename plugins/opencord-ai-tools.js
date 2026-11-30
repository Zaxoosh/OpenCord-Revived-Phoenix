// @description AI helpers using your own API key: /oc-summarize recent chat, /oc-ai-rewrite to polish a message before sending, and /oc-ai-translate to send a message in another language. Text you use them on is sent to the AI service you choose.
// @version 0.1.0
// @author OpenCord contributors
// @permissions http discord
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const settings = phoenix.settings.define({
        endpoint: {
            type: "text",
            title: "API address",
            description: "Any OpenAI-compatible chat API, such as https://api.openai.com/v1, OpenRouter, or a local Ollama at http://localhost:11434/v1.",
            default: "https://api.openai.com/v1"
        },
        apiKey: {
            type: "secret",
            title: "API key",
            description: "Kept on this PC and only sent to the API address above. Leave empty for local models that don't need one.",
            default: ""
        },
        model: {
            type: "text",
            title: "Model",
            default: "gpt-4o-mini"
        },
        summaryLength: {
            type: "number",
            title: "Messages to summarise",
            description: "How many recent messages /oc-summarize reads, up to 100.",
            default: 50
        }
    });

    async function complete(system, user) {
        const base = settings.endpoint.trim().replace(/\/+$/, "");
        if (!/^https?:\/\//.test(base)) throw new Error("Set the API address in the plugin's settings first.");
        const headers = { "Content-Type": "application/json" };
        if (settings.apiKey.trim()) headers.Authorization = `Bearer ${settings.apiKey.trim()}`;

        const response = await phoenix.fetch(`${base}/chat/completions`, {
            method: "POST",
            headers,
            body: {
                model: settings.model.trim() || "gpt-4o-mini",
                temperature: 0.3,
                messages: [{ role: "system", content: system }, { role: "user", content: user }]
            }
        });
        if (response.status === 401) throw new Error("The AI service rejected the API key.");
        if (!response.ok) throw new Error(`The AI service answered ${response.status}.`);
        const text = response.json().choices?.[0]?.message?.content?.trim();
        if (!text) throw new Error("The AI service sent back an empty answer.");
        return text;
    }

    const clamp = text => text.length > 2000 ? text.slice(0, 2000) : text;

    // Commands that finish later can't hand text back to the message box, so send it directly.
    async function send(ctx, text) {
        if (!ctx.channelId) throw new Error("Open a channel first.");
        const response = await phoenix.discord.post(`/channels/${ctx.channelId}/messages`, { content: clamp(text) });
        if (!response.ok) throw new Error(`Discord didn't send it (${response.status}).`);
    }

    async function summarize(args, ctx) {
        if (!ctx.channelId) throw new Error("Open a channel first.");
        const limit = Math.min(100, Math.max(5, Math.round(Number(args.trim()) || settings.summaryLength)));
        const response = await phoenix.discord.get(`/channels/${ctx.channelId}/messages?limit=${limit}`);
        if (!response.ok) throw new Error(`Couldn't load messages (${response.status}).`);
        const transcript = response.json().reverse()
            .filter(message => message.content)
            .map(message => `${message.author?.global_name || message.author?.username}: ${message.content}`)
            .join("\n");
        if (!transcript) throw new Error("There's no text to summarise here.");

        phoenix.ui.toast("Summarising…");
        const summary = await complete(
            "Summarise this Discord conversation in a few short bullet points. Mention who said what when it matters. Plain language, no preamble.",
            transcript
        );
        const choice = await phoenix.ui.showSheet({ title: `Summary of the last ${limit} messages`, text: summary, options: ["Copy"] });
        if (choice === 0) {
            phoenix.ui.copy(summary);
            phoenix.ui.toast("Summary copied.");
        }
    }

    function command(name, description, action) {
        return phoenix.commands.register({
            name,
            description,
            async execute(args, ctx) {
                try {
                    await action(args, ctx);
                } catch (error) {
                    phoenix.log.warn(`${name} failed`, error);
                    phoenix.ui.toast(error.message || "The AI request failed.");
                }
            }
        });
    }

    const removers = [
        command("oc-summarize", "Summarise recent messages here, only for you: /oc-summarize 50", summarize),
        command("oc-ai-rewrite", "Polish your message before it sends: /oc-ai-rewrite your text", async (args, ctx) => {
            const text = args.trim();
            if (!text) throw new Error("Click \"args\" after /oc-ai-rewrite and type your message.");
            await send(ctx, await complete(
                "Rewrite the user's chat message so it is clear, friendly and correctly spelt. Keep the meaning, language, emoji, mentions like <@123> and links exactly. Reply with only the rewritten message.",
                text
            ));
        }),
        command("oc-ai-translate", "Send a message in another language: /oc-ai-translate Spanish | your text", async (args, ctx) => {
            const [language, ...rest] = args.split("|");
            const text = rest.join("|").trim();
            if (!language.trim() || !text) throw new Error("Click \"args\" after /oc-ai-translate and type: Spanish | your text.");
            await send(ctx, await complete(
                `Translate the user's chat message into ${language.trim()}. Sound natural and casual like a native speaker. Keep emoji, mentions like <@123> and links exactly. Reply with only the translation.`,
                text
            ));
        })
    ];

    phoenix.onUnload(() => removers.forEach(remove => remove()));
})();
