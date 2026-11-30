// @description Handy commands: /oc-calc for quick maths, /oc-poll to post a simple poll and /oc-google to send a search link.
// @version 0.1.0
// @author OpenCord contributors
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

(() => {
    const functions = {
        sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil,
        sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10
    };
    const constants = { pi: Math.PI, e: Math.E };

    // A small recursive-descent parser, so typed input is never run as code.
    function calculate(input) {
        const tokens = input.toLowerCase().replace(/×/g, "*").replace(/÷/g, "/")
            .match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+|[a-z]+|\*\*|[-+*/%^(),]|\S/g) ?? [];
        let position = 0;

        const peek = () => tokens[position];
        const take = expected => {
            const token = tokens[position];
            if (expected && token !== expected) throw new Error(`Expected "${expected}"`);
            position++;
            return token;
        };

        function expression() {
            let value = term();
            while (peek() === "+" || peek() === "-") value = take() === "+" ? value + term() : value - term();
            return value;
        }

        function term() {
            let value = unary();
            while (["*", "/", "%"].includes(peek())) {
                const operator = take();
                const right = unary();
                value = operator === "*" ? value * right : operator === "/" ? value / right : value % right;
            }
            return value;
        }

        function unary() {
            if (peek() === "-") { take(); return -unary(); }
            if (peek() === "+") { take(); return unary(); }
            return power();
        }

        function power() {
            const base = primary();
            if (peek() === "^" || peek() === "**") { take(); return base ** unary(); }
            return base;
        }

        function primary() {
            const token = take();
            if (token === undefined) throw new Error("The sum ends too early");
            if (token === "(") {
                const value = expression();
                take(")");
                return value;
            }
            if (/^[\d.]/.test(token)) return Number(token);
            if (token in constants) return constants[token];
            if (token in functions) {
                take("(");
                const value = expression();
                take(")");
                return functions[token](value);
            }
            throw new Error(`I don't know "${token}"`);
        }

        if (!tokens.length) throw new Error("Click \"args\" after /oc-calc and type a sum, like (2 + 3) * 4.");
        const result = expression();
        if (position < tokens.length) throw new Error(`Unexpected "${tokens[position]}"`);
        if (!Number.isFinite(result)) throw new Error("The answer isn't a finite number");
        return Number(result.toPrecision(12));
    }

    const numbers = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];

    const removers = [
        phoenix.commands.register({
            name: "oc-calc",
            description: "Work out a sum and show the answer only to you",
            execute(args) {
                try {
                    const result = String(calculate(args.trim()));
                    phoenix.ui.copy(result);
                    phoenix.ui.toast(`${args.trim()} = ${result} (copied)`);
                } catch (error) {
                    phoenix.ui.toast(error.message);
                }
            }
        }),
        phoenix.commands.register({
            name: "oc-poll",
            description: "Post a poll: /oc-poll Question | option | option",
            execute(args) {
                const [question, ...options] = args.split("|").map(part => part.trim()).filter(Boolean);
                if (!question || options.length < 2 || options.length > numbers.length) {
                    phoenix.ui.toast("Click \"args\" after /oc-poll and type: Question | option | option (2 to 10 options).");
                    return;
                }
                return [`📊 **${question}**`, ...options.map((option, index) => `${numbers[index]} ${option}`)].join("\n");
            }
        }),
        phoenix.commands.register({
            name: "oc-google",
            description: "Send a Google search link for some text",
            execute(args) {
                const query = args.trim();
                if (!query) {
                    phoenix.ui.toast("Click \"args\" after /oc-google and type what to search for.");
                    return;
                }
                return `[${query.replace(/[[\]]/g, "")}](<https://www.google.com/search?q=${encodeURIComponent(query)}>)`;
            }
        })
    ];

    phoenix.onUnload(() => removers.forEach(remove => remove()));
})();
