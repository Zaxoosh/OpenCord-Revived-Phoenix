// @description Completes your accepted Discord quests in the background: video quests and play-time quests run while Discord is open. Open the list with /oc-quests. Claim the rewards yourself afterwards.
// @version 0.1.0
// @author OpenCord contributors
// @permissions discord
/*
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Phoenix port of the legacy Questify auto-complete. Questify drove Discord's own
 * web client functions; Phoenix plugins can't reach those, so this talks to the
 * same quest endpoints directly through phoenix.discord.
 */

(() => {
    const kinds = {
        WATCH_VIDEO: "video",
        WATCH_VIDEO_ON_MOBILE: "video",
        PLAY_ON_DESKTOP: "play",
        PLAY_ON_XBOX: "play",
        PLAY_ON_PLAYSTATION: "play",
        PLAY_ACTIVITY: "activity"
    };
    const kindLabels = { video: "Video", play: "Play", activity: "Activity" };
    const questHomeDesktop = 11;
    const videoStepMs = [7000, 9000];
    const heartbeatMs = 60000;
    const refreshMs = 30 * 60000;

    const settings = phoenix.settings.define({
        warning: {
            type: "notice",
            variant: "danger",
            title: "Use at your own risk",
            description: "Discord's rules don't allow automating quests, and since August 2026 Discord has been taking quest access away from some accounts caught doing it. Only runs while Discord is open."
        },
        types: {
            type: "multiselect",
            title: "Quest types to complete",
            options: [
                { value: "video", label: "Watch a video" },
                { value: "play", label: "Play a game (desktop or console)" },
                { value: "activity", label: "Play an Activity" }
            ],
            default: ["video", "play", "activity"]
        },
        autoRun: {
            type: "switch",
            title: "Start on its own",
            description: "Works through your quests when Discord opens, and checks for new ones every 30 minutes. Off means you start them from /oc-quests.",
            default: false,
            onChange: value => { if (value) refreshAndQueue(false); }
        },
        autoAccept: {
            type: "switch",
            title: "Accept new quests too",
            description: "Accepts quests you haven't accepted yet. Off means only quests you accepted yourself are completed.",
            default: false
        },
        fastVideo: {
            type: "switch",
            title: "Count video time from when you accepted",
            description: "A video quest you accepted a while ago finishes almost straight away instead of playing the whole video again.",
            default: true
        },
        notifyDone: {
            type: "switch",
            title: "Notify me when a quest is ready to claim",
            default: true
        },
        open: {
            type: "button",
            title: "Open the quest list",
            onPress: () => openList()
        }
    });

    let alive = true;
    let quests = [];
    let lastFetch = 0;
    const queue = [];
    const jobs = new Map();
    let current = null;
    let page = null;

    const questName = quest => quest.config?.messages?.quest_name || quest.config?.messages?.game_title || quest.config?.application?.name || `Quest ${quest.id}`;
    const status = quest => quest.user_status ?? null;
    const isExpired = quest => quest.config?.expires_at && Date.parse(quest.config.expires_at) <= Date.now();
    const isDone = quest => !!status(quest)?.completed_at;
    const isAccepted = quest => !!status(quest)?.enrolled_at;

    function taskOf(quest) {
        const tasks = quest.config?.task_config_v2?.tasks ?? {};
        for (const type of Object.keys(kinds)) {
            const task = tasks[type];
            if (task) return { ...task, type, kind: kinds[type] };
        }
        return null;
    }

    const storedProgress = (quest, task) => status(quest)?.progress?.[task.type]?.value ?? 0;
    const enabledKind = kind => (settings.types ?? []).includes(kind);
    const sleepJitter = ([min, max]) => min + Math.floor(Math.random() * (max - min));

    function eligible(quest, forManual) {
        const task = taskOf(quest);
        if (!task || quest.preview || isExpired(quest) || isDone(quest)) return false;
        if (!forManual && !enabledKind(task.kind)) return false;
        return isAccepted(quest) || settings.autoAccept || forManual;
    }

    async function fetchQuests() {
        const response = await phoenix.discord.get("/quests/@me");
        if (!response.ok) throw new Error(`Discord answered ${response.status} when listing quests.`);
        const body = response.json();
        quests = Array.isArray(body?.quests) ? body.quests : [];
        lastFetch = Date.now();
        return body;
    }

    function updateStatus(questId, userStatus) {
        if (!userStatus) return;
        const quest = quests.find(item => item.id === questId);
        if (quest) quest.user_status = { ...(quest.user_status ?? {}), ...userStatus };
    }

    // Sleeps in short steps so Stop takes effect within a second.
    async function wait(ms, job) {
        const end = Date.now() + ms;
        while (alive && !job.cancelled && Date.now() < end) {
            await phoenix.sleep(Math.min(1000, end - Date.now()));
        }
        return alive && !job.cancelled;
    }

    async function accept(quest, job) {
        if (isAccepted(quest)) return true;
        job.state = "Accepting";
        const response = await phoenix.discord.post(`/quests/${quest.id}/enroll`, { location: questHomeDesktop });
        if (!response.ok) {
            let reason = `Discord answered ${response.status}`;
            try {
                const body = response.json();
                if (body?.captcha_key || body?.captcha_sitekey) reason = "Discord wants a captcha. Accept this one yourself in the Quests page";
                else if (body?.message) reason = body.message;
            } catch { }
            throw new Error(reason);
        }
        try { updateStatus(quest.id, response.json()); } catch { }
        if (!isAccepted(quest)) updateStatus(quest.id, { enrolled_at: new Date().toISOString() });
        return true;
    }

    async function runVideo(quest, task, job) {
        const target = task.target;
        const acceptedAt = Date.parse(status(quest).enrolled_at);
        const startedAt = Date.now();
        const startFrom = storedProgress(quest, task);
        let sent = startFrom;

        while (alive && !job.cancelled) {
            // Discord only credits as much video as has really passed since the quest was accepted.
            const sinceAccepted = Math.floor((Date.now() - acceptedAt) / 1000);
            const sinceStart = startFrom + Math.floor((Date.now() - startedAt) / 1000);
            const next = Math.min(target, sinceAccepted, settings.fastVideo ? sinceAccepted : sinceStart);
            if (next > sent || next >= target) {
                const response = await phoenix.discord.post(`/quests/${quest.id}/video-progress`, { timestamp: next });
                if (!response.ok) throw new Error(`Discord answered ${response.status} to the video progress.`);
                let body = null;
                try { body = response.json(); } catch { }
                updateStatus(quest.id, body);
                sent = Math.max(sent, body?.progress?.[task.type]?.value ?? next);
                job.progress = Math.min(sent, target);
                if (body?.completed_at || sent >= target) return true;
            }
            job.state = "Watching";
            if (!await wait(sleepJitter(videoStepMs), job)) return false;
        }
        return false;
    }

    async function heartbeat(quest, task, terminal) {
        const applicationId = task.applications?.[0]?.id ?? quest.config?.application?.id;
        const response = await phoenix.discord.post(`/quests/${quest.id}/heartbeat`, { application_id: applicationId, terminal });
        if (response.status === 401) throw new Error("Discord didn't accept heartbeats from Phoenix for this quest type (401). Video quests still work.");
        if (!response.ok) throw new Error(`Discord answered ${response.status} to the heartbeat.`);
        let body = null;
        try { body = response.json(); } catch { }
        updateStatus(quest.id, body);
        return { progress: body?.progress?.[task.type]?.value ?? 0, done: !!body?.completed_at };
    }

    async function runPlay(quest, task, job) {
        const target = task.target;
        job.state = "Playing";
        let beat = await heartbeat(quest, task, false);
        job.progress = beat.progress;
        while (alive && !job.cancelled) {
            if (beat.done || beat.progress >= target) {
                try { await heartbeat(quest, task, true); } catch (error) { phoenix.log.warn("The last heartbeat failed", error); }
                return true;
            }
            const remaining = (target - beat.progress) * 1000;
            if (!await wait(Math.min(heartbeatMs, remaining + 1000), job)) break;
            beat = await heartbeat(quest, task, false);
            job.progress = beat.progress;
        }
        // Tell Discord the session ended so the quest isn't left "playing".
        try { await heartbeat(quest, task, true); } catch { }
        return false;
    }

    async function runJob(job) {
        const quest = quests.find(item => item.id === job.questId);
        const task = quest && taskOf(quest);
        if (!quest || !task) throw new Error("That quest is no longer available.");
        if (isDone(quest)) return true;
        await accept(quest, job);
        if (job.cancelled) return false;
        job.target = task.target;
        job.progress = storedProgress(quest, task);
        return task.kind === "video" ? runVideo(quest, task, job) : runPlay(quest, task, job);
    }

    async function worker() {
        while (alive && queue.length) {
            const job = queue.shift();
            if (job.cancelled) {
                jobs.delete(job.questId);
                continue;
            }
            current = job;
            job.state = "Starting";
            const quest = quests.find(item => item.id === job.questId);
            const name = quest ? questName(quest) : job.questId;
            try {
                const finished = await runJob(job);
                if (finished) {
                    job.state = "Ready to claim";
                    if (settings.notifyDone) {
                        phoenix.ui.notify({ title: "Quest complete", body: `${name} is ready to claim in Discord's Quests page.`, durationMs: 0 });
                    }
                } else {
                    job.state = "Stopped";
                }
            } catch (error) {
                job.state = "Failed";
                job.error = error?.message ?? String(error);
                phoenix.log.warn(`Quest ${job.questId} failed`, error);
                phoenix.ui.notify({ title: "Quest couldn't be completed", body: `${name}: ${job.error}`, durationMs: 10000 });
            }
            jobs.delete(job.questId);
            current = null;
        }
    }

    let working = false;
    function kick() {
        if (working) return;
        working = true;
        worker().finally(() => { working = false; });
    }

    function enqueue(questId) {
        if (jobs.has(questId)) return false;
        const job = { questId, state: "Waiting", progress: null, target: null, cancelled: false };
        jobs.set(questId, job);
        queue.push(job);
        kick();
        return true;
    }

    function stop(questId) {
        const job = jobs.get(questId);
        if (!job) return;
        job.cancelled = true;
        jobs.delete(questId);
    }

    function stopAll() {
        for (const job of jobs.values()) job.cancelled = true;
        jobs.clear();
        queue.length = 0;
    }

    async function refreshAndQueue(forManual) {
        try {
            await fetchQuests();
        } catch (error) {
            phoenix.log.warn("Couldn't list quests", error);
            if (forManual) phoenix.ui.toast(error.message);
            return 0;
        }
        let added = 0;
        for (const quest of quests) {
            if (eligible(quest, false) && enqueue(quest.id)) added++;
        }
        return added;
    }

    function describe(quest) {
        const task = taskOf(quest);
        const job = jobs.get(quest.id);
        const kind = task ? kindLabels[task.kind] : "Not supported";
        const target = task?.target ?? 0;
        const progress = job?.progress ?? (task ? storedProgress(quest, task) : 0);
        const minutes = seconds => `${Math.floor(seconds / 60)}m ${String(Math.floor(seconds % 60)).padStart(2, "0")}s`;
        const lines = [`${kind}${target ? ` · ${minutes(Math.min(progress, target))} of ${minutes(target)}` : ""}`];
        if (job) lines.push(job.error ? `${job.state}: ${job.error}` : job.state);
        else if (isDone(quest)) lines.push(status(quest)?.claimed_at ? "Claimed" : "Ready to claim");
        else if (isExpired(quest)) lines.push("Expired");
        else if (!task) lines.push("This quest type can't run in the background on Phoenix.");
        else if (!isAccepted(quest)) lines.push("Not accepted yet");
        else lines.push("Not running");
        const reward = quest.config?.rewards_config?.rewards?.[0]?.messages?.name;
        if (reward) lines.push(`Reward: ${reward}`);
        return lines.join("\n");
    }

    function openList() {
        page?.close();
        const show = () => {
            const visible = quests.filter(quest => !isExpired(quest) && !status(quest)?.claimed_at);
            const sections = [{
                type: "buttons",
                buttons: [
                    { label: "Run all", onPress: async () => { page?.close(); const added = await refreshAndQueue(true); phoenix.ui.toast(added ? `Started ${added} quest${added === 1 ? "" : "s"}.` : "Nothing new to run."); } },
                    { label: "Stop all", danger: true, onPress: () => { stopAll(); page?.close(); phoenix.ui.toast("Stopped."); } },
                    { label: "Refresh", onPress: () => openList() }
                ]
            }];
            if (!visible.length) sections.push({ type: "text", text: "No open quests right now." });
            for (const quest of visible) {
                const task = taskOf(quest);
                sections.push({ type: "text", title: questName(quest), text: describe(quest) });
                if (!task || isDone(quest)) continue;
                sections.push({
                    type: "buttons",
                    buttons: jobs.has(quest.id)
                        ? [{ label: "Stop", danger: true, onPress: () => { stop(quest.id); page?.close(); phoenix.ui.toast("Stopped."); } }]
                        : [{ label: isAccepted(quest) ? "Start" : "Accept and start", onPress: () => { enqueue(quest.id); page?.close(); phoenix.ui.toast(`Started ${questName(quest)}.`); } }]
                });
            }
            page = phoenix.ui.openPage({ title: `Quests (${visible.length})`, sections });
        };
        fetchQuests().then(show, error => {
            phoenix.log.warn("Couldn't list quests", error);
            if (quests.length) show();
            else phoenix.ui.toast(error.message);
        });
    }

    async function autoLoop() {
        // Phoenix's API session appears after the app's own first request.
        await phoenix.sleep(15000);
        while (alive) {
            if (settings.autoRun && Date.now() - lastFetch >= refreshMs - 1000) {
                await refreshAndQueue(false);
            }
            await phoenix.sleep(60000);
        }
    }
    autoLoop();

    const removers = [
        phoenix.commands.register({
            name: "oc-quests",
            description: "See your quests and start or stop completing them",
            execute: () => { openList(); }
        }),
        phoenix.commands.register({
            name: "oc-quests-run",
            description: "Complete every accepted quest in the background",
            execute: async () => {
                const added = await refreshAndQueue(true);
                phoenix.ui.toast(added ? `Started ${added} quest${added === 1 ? "" : "s"}.` : "No quests to run. Accept one first, or turn on Accept new quests in settings.");
            }
        }),
        phoenix.commands.register({
            name: "oc-quests-stop",
            description: "Stop completing quests",
            execute: () => { stopAll(); phoenix.ui.toast("Stopped all quests."); }
        })
    ];

    phoenix.onUnload(() => {
        alive = false;
        stopAll();
        page?.close();
        removers.forEach(remove => remove());
    });
})();
