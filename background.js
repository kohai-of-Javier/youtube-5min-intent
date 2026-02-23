// background.js (MV2, persistente)
// Gestión de timers por pestaña, solo un timer activo a la vez.

const FIVE_MIN_MS = 5 * 60 * 1000;
const THREE_MIN_MS = 3 * 60 * 1000;

const state = {
    // tabId -> { remainingMs, startedAt, paused, intervalId }
    playTimers: {},
    searchCounts: {},
    activePlayTab: null
};

function clearTimerForTab(tabId) {
    const t = state.playTimers[tabId];
    if (!t) return;
    if (t.intervalId) clearInterval(t.intervalId);
    delete state.playTimers[tabId];
    if (state.activePlayTab === tabId) state.activePlayTab = null;
}

function startPlayTimer(tabId) {
    // Pause other timers
    for (const k of Object.keys(state.playTimers)) {
        const id = Number(k);
        if (id !== tabId) pausePlayTimer(id);
    }

    state.activePlayTab = tabId;
    clearTimerForTab(tabId);

    const timer = {
        remainingMs: FIVE_MIN_MS,
        startedAt: Date.now(),
        paused: false,
        intervalId: null
    };
    state.playTimers[tabId] = timer;

    // notify content to show overlay + initial time
    browser.tabs.sendMessage(tabId, { type: "timer-start", remainingMs: timer.remainingMs }).catch(()=>{});

    timer.intervalId = setInterval(() => {
        const cur = state.playTimers[tabId];
        if (!cur || cur.paused) { clearInterval(timer.intervalId); return; }
        const elapsed = Date.now() - cur.startedAt;
        const rem = cur.remainingMs - elapsed;
        if (rem <= 0) {
            clearInterval(timer.intervalId);
            // timer finished: remove stored timer (content will show confirmation)
            delete state.playTimers[tabId];
            if (state.activePlayTab === tabId) state.activePlayTab = null;
            browser.tabs.sendMessage(tabId, { type: "timer-finished" }).catch(()=>{});
        } else {
            browser.tabs.sendMessage(tabId, { type: "timer-update", remainingMs: rem }).catch(()=>{});
        }
    }, 1000);
}

function pausePlayTimer(tabId) {
    const t = state.playTimers[tabId];
    if (!t || t.paused) return;
    // compute remaining
    const elapsed = Date.now() - t.startedAt;
    t.remainingMs = Math.max(0, t.remainingMs - elapsed);
    t.paused = true;
    if (t.intervalId) clearInterval(t.intervalId);
    if (state.activePlayTab === tabId) state.activePlayTab = null;
    browser.tabs.sendMessage(tabId, { type: "timer-paused", remainingMs: t.remainingMs }).catch(()=>{});
}

function resumePlayTimer(tabId) {
    const t = state.playTimers[tabId];
    if (!t || !t.paused) return;
    // pause others
    for (const k of Object.keys(state.playTimers)) {
        const id = Number(k);
        if (id !== tabId) pausePlayTimer(id);
    }
    t.paused = false;
    t.startedAt = Date.now();
    state.activePlayTab = tabId;

    t.intervalId = setInterval(() => {
        const cur = state.playTimers[tabId];
        if (!cur || cur.paused) { clearInterval(t.intervalId); return; }
        const elapsed = Date.now() - cur.startedAt;
        const rem = cur.remainingMs - elapsed;
        if (rem <= 0) {
            clearInterval(t.intervalId);
            delete state.playTimers[tabId];
            if (state.activePlayTab === tabId) state.activePlayTab = null;
            browser.tabs.sendMessage(tabId, { type: "timer-finished" }).catch(()=>{});
        } else {
            browser.tabs.sendMessage(tabId, { type: "timer-update", remainingMs: rem }).catch(()=>{});
        }
    }, 1000);
}

// Messages from content script
browser.runtime.onMessage.addListener((msg, sender) => {
    const tabId = sender.tab && sender.tab.id;
    if (!tabId) return;

    if (msg.type === "request-play") {
        // If a timer already finished previously for this tab (background removed it),
        // content expects to show confirm only when timer reached 0. So here we only
        // start timer if none exists. We must NOT show confirm yet.
        if (state.playTimers[tabId]) {
            // If exists and paused elsewhere, resume it
            if (state.playTimers[tabId].paused) resumePlayTimer(tabId);
        } else {
            // Start a new timer (user attempted to play)
            startPlayTimer(tabId);
        }
        return Promise.resolve({ action: "block" });
    }

    if (msg.type === "confirm-play") {
        // Only allow when background has no running timer for tab and the last timer finished.
        // We assume content calls confirm only after receiving timer-finished message.
        return Promise.resolve({ action: "allow" });
    }

    if (msg.type === "cancel-play") {
        // close the tab
        browser.tabs.remove(tabId).catch(()=>{});
        clearTimerForTab(tabId);
        return Promise.resolve({ action: "closed" });
    }

    if (msg.type === "search-performed") {
        const c = (state.searchCounts[tabId] || 0) + 1;
        state.searchCounts[tabId] = c;
        if (c >= 2) {
            browser.tabs.sendMessage(tabId, { type: "block-search-results", waitMs: THREE_MIN_MS }).catch(()=>{});
        }
        return;
    }

    if (msg.type === "search-opened-video") {
        state.searchCounts[tabId] = 0;
        return;
    }

    if (msg.type === "tab-visibility") {
        if (msg.visible) {
            // resume only if there is a timer for this tab
            if (state.playTimers[tabId] && state.playTimers[tabId].paused) resumePlayTimer(tabId);
        } else {
            // pause this tab's timer if running
            if (state.playTimers[tabId] && !state.playTimers[tabId].paused) pausePlayTimer(tabId);
        }
    }
});

// cleanup on tab close
browser.tabs.onRemoved.addListener((tabId) => {
    clearTimerForTab(tabId);
    delete state.searchCounts[tabId];
});
