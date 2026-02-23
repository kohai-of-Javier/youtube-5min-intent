// content.js
// Intercepción precisa: no mostrar botón "Sí, quiero ver" hasta que el temporizador llegue a 0.
// Restaurar texto original cuando temporizador no esté pausado por otra pestaña.

let overlay = null;
let currentState = {
    // "waiting" (counting down), "paused", "finished", null
    status: null
};

function formatMs(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return `${mm}:${String(ss).padStart(2,"0")}`;
}

function createOverlay() {
    removeOverlay();
    overlay = document.createElement("div");
    overlay.id = "y5i-overlay";
    Object.assign(overlay.style, {
        position: "fixed", inset: "0", background: "rgba(0,0,0,0.75)",
                  color: "white", zIndex: 2147483647, display: "flex",
                  flexDirection: "column", alignItems: "center", justifyContent: "center",
                  gap: "12px", padding: "20px", textAlign: "center"
    });

    const txt = document.createElement("div");
    txt.id = "y5i-text";
    txt.style.fontSize = "20px";
    overlay.appendChild(txt);

    const timer = document.createElement("div");
    timer.id = "y5i-timer";
    timer.style.fontSize = "28px";
    overlay.appendChild(timer);

    const controls = document.createElement("div");
    controls.id = "y5i-controls";
    controls.style.display = "flex";
    controls.style.gap = "8px";

    const stillBtn = document.createElement("button");
    stillBtn.id = "y5i-still";
    stillBtn.textContent = "Sí, quiero ver";
    stillBtn.style.padding = "8px 12px";
    stillBtn.style.fontSize = "16px";
    stillBtn.disabled = true; // disabled until finished

    const cancelBtn = document.createElement("button");
    cancelBtn.id = "y5i-cancel";
    cancelBtn.textContent = "No, cerrar pestaña";
    cancelBtn.style.padding = "8px 12px";
    cancelBtn.style.fontSize = "16px";

    controls.appendChild(stillBtn);
    controls.appendChild(cancelBtn);
    overlay.appendChild(controls);

    stillBtn.addEventListener("click", () => {
        // only allowed when finished
        if (currentState.status !== "finished") return;
        // mark video allowed and play
        const video = document.querySelector("video");
        if (video) {
            video.dataset.y5iAllowed = "1";
            video.play().catch(()=>{});
        }
        browser.runtime.sendMessage({ type: "confirm-play" }).catch(()=>{});
        removeOverlay();
    });

    cancelBtn.addEventListener("click", () => {
        browser.runtime.sendMessage({ type: "cancel-play" }).catch(()=>{});
    });

    document.body.appendChild(overlay);
}

function removeOverlay() {
    const ov = document.getElementById("y5i-overlay");
    if (ov) ov.remove();
    overlay = null;
    currentState.status = null;
}

// Update overlay text/timer/controls based on messages
function updateOverlayForWaiting(ms) {
    if (!overlay) createOverlay();
    currentState.status = "waiting";
    const txt = document.getElementById("y5i-text");
    txt.textContent = "Esperando 5:00 — reflexiona si realmente quieres ver este vídeo.";
    const timer = document.getElementById("y5i-timer");
    timer.textContent = formatMs(ms);
    const stillBtn = document.getElementById("y5i-still");
    stillBtn.disabled = true;
}

function updateOverlayForPaused(ms) {
    if (!overlay) createOverlay();
    currentState.status = "paused";
    const txt = document.getElementById("y5i-text");
    txt.textContent = "Temporizador en pausa (otra pestaña activa).";
    const timer = document.getElementById("y5i-timer");
    timer.textContent = formatMs(ms);
    const stillBtn = document.getElementById("y5i-still");
    stillBtn.disabled = true;
}

function updateOverlayForFinished() {
    if (!overlay) createOverlay();
    currentState.status = "finished";
    const txt = document.getElementById("y5i-text");
    txt.textContent = "Se cumplió el tiempo. ¿Aún deseas ver el vídeo?";
    const timer = document.getElementById("y5i-timer");
    timer.textContent = "0:00";
    const stillBtn = document.getElementById("y5i-still");
    stillBtn.disabled = false;
}

function isVideoPage() {
    try {
        return location.hostname.includes("youtube.com") && new URL(location.href).searchParams.get("v");
    } catch { return false; }
}

// Intercept play events and buttons: only block when user tries to start playback.
// If user never tries to play, no timer will start.
function interceptPlayAttempts() {
    // Only intercept actual <video> play events on video watch pages
    document.addEventListener("play", (e) => {
        if (!isVideoPage()) return; // ignore plays on search/results pages
        if (e.target && e.target.tagName === "VIDEO") {
            const video = e.target;
            if (video.dataset.y5iAllowed) return;
            try { video.pause(); } catch {}
            browser.runtime.sendMessage({ type: "request-play" }).catch(()=>{});
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);

    // Intercept user clicks on play controls only when on a video watch page
    document.addEventListener("click", (e) => {
        if (!isVideoPage()) return;
        const target = e.target;
        if (target.closest(".ytp-large-play-button") || target.closest("button.ytp-play-button") || target.closest("#player-play-button")) {
            browser.runtime.sendMessage({ type: "request-play" }).catch(()=>{});
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);
}


// Search interception (unchanged)
function interceptSearches() {
    let lastSearchQuery = null;
    const observer = new MutationObserver(() => {
        const url = location.href;
        if (url.includes("search_query=") || url.includes("/results") || url.includes("search")) {
            const u = new URL(url);
            const q = u.searchParams.get("search_query") || u.searchParams.get("q");
            if (q && q !== lastSearchQuery) {
                lastSearchQuery = q;
                browser.runtime.sendMessage({ type: "search-performed" }).catch(()=>{});
            }
        }
    });
    observer.observe(document, { subtree: true, childList: true });
}

// Click on search result video -> notify background to reset search counter
document.addEventListener("click", (e) => {
    const a = e.target.closest("a#video-title, ytd-thumbnail, a#thumbnail, a.ytd-thumbnail");
    if (a) {
        browser.runtime.sendMessage({ type: "search-opened-video" }).catch(()=>{});
    }
});

// Visibility change: notify background (which will pause/resume as needed)
document.addEventListener("visibilitychange", () => {
    browser.runtime.sendMessage({ type: "tab-visibility", visible: !document.hidden }).catch(()=>{});
});

// Messages from background
browser.runtime.onMessage.addListener((msg) => {
    if (msg.type === "timer-start") {
        createOverlay();
        updateOverlayForWaiting(msg.remainingMs || 5*60*1000);
    } else if (msg.type === "timer-update") {
        if (currentState.status === "waiting") updateOverlayForWaiting(msg.remainingMs);
        else if (currentState.status === "paused") updateOverlayForPaused(msg.remainingMs);
        // if finished, ignore updates
    } else if (msg.type === "timer-paused") {
        updateOverlayForPaused(msg.remainingMs);
    } else if (msg.type === "timer-finished") {
        // Show finished state where "Sí, quiero ver" is enabled.
        updateOverlayForFinished();
    } else if (msg.type === "block-search-results") {
        // existing behavior: show non-interactive overlay and countdown
        const results = document.querySelector("#contents, ytd-section-list-renderer, #items");
        if (results) results.style.filter = "blur(4px)";
        removeOverlay();
        overlay = document.createElement("div");
        overlay.id = "y5i-overlay";
        Object.assign(overlay.style, {
            position: "fixed", inset: "0", background: "rgba(0,0,0,0.75)",
                      color: "white", zIndex: 2147483647, display: "flex",
                      flexDirection: "column", alignItems: "center", justifyContent: "center",
                      gap: "12px", padding: "20px", textAlign: "center"
        });
        const txt = document.createElement("div");
        txt.id = "y5i-text";
        txt.style.fontSize = "20px";
        txt.textContent = "Has realizado varias búsquedas sin abrir vídeos. Espera 3:00 para ver resultados.";
        overlay.appendChild(txt);
        const timer = document.createElement("div");
        timer.id = "y5i-timer";
        timer.style.fontSize = "28px";
        overlay.appendChild(timer);
        document.body.appendChild(overlay);

        let remaining = msg.waitMs || 3*60*1000;
        timer.textContent = formatMs(remaining);
        const iv = setInterval(() => {
            remaining -= 1000;
            if (remaining <= 0) {
                clearInterval(iv);
                removeOverlay();
                if (results) results.style.filter = "";
            } else {
                timer.textContent = formatMs(remaining);
            }
        }, 1000);
    }
});

// initialize handlers
interceptPlayAttempts();
interceptSearches();
