(function () {
  // DÁN LINK FIREBASE REALTIME DATABASE CỦA BẠN VÀO DÒNG DƯỚI ĐÂY
  // Ví dụ: "https://hanh-trinh-30-nam-default-rtdb.asia-southeast1.firebasedatabase.app"
  const FIREBASE_DB_URL =
    "https://player-72fe5-default-rtdb.asia-southeast1.firebasedatabase.app";

  const PLAYERS_KEY = "ht30_registered_players_v1";
  const LEADERBOARD_KEY = "ht30_leaderboard_100_v1";
  const CURRENT_PLAYER_KEY = "ht30_current_player_v1";

  const channel =
    typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel("ht30_realtime_sync")
      : null;

  function normalizeName(name) {
    return String(name || "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
  }

  function cleanDisplayName(name) {
    return String(name || "")
      .trim()
      .replace(/\s+/g, " ");
  }

  function toFirebaseKey(name) {
    return encodeURIComponent(normalizeName(name)).replace(/\./g, "%2E");
  }

  function getBaseUrl() {
    return FIREBASE_DB_URL ? FIREBASE_DB_URL.trim().replace(/\/$/, "") : "";
  }

  function isCloudEnabled() {
    return Boolean(getBaseUrl());
  }

  function getLocalList(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function setLocalList(key, list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch (e) {}
  }

  function getCurrentPlayer() {
    try {
      return sessionStorage.getItem(CURRENT_PLAYER_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function setCurrentPlayer(name) {
    try {
      if (name) {
        sessionStorage.setItem(CURRENT_PLAYER_KEY, cleanDisplayName(name));
      } else {
        sessionStorage.removeItem(CURRENT_PLAYER_KEY);
      }
    } catch (e) {}
  }

  // Sắp xếp: 1. Số câu đúng cao hơn -> 2. Thời gian hoàn thành ngắn hơn
  function sortLeaderboard(entries) {
    return [...entries].sort((a, b) => {
      if (b.correct !== a.correct) {
        return b.correct - a.correct;
      }
      return a.durationMs - b.durationMs;
    });
  }

  async function registerUniquePlayer(rawName) {
    const displayName = cleanDisplayName(rawName);
    const norm = normalizeName(displayName);

    if (!displayName || displayName.length < 2) {
      return { ok: false, error: "Vui lòng nhập tên (tối thiểu 2 ký tự)." };
    }
    if (displayName.length > 40) {
      return { ok: false, error: "Tên không được vượt quá 40 ký tự." };
    }

    const base = getBaseUrl();
    const safeKey = toFirebaseKey(displayName);

    if (base) {
      try {
        const checkRes = await fetch(`${base}/players/${safeKey}.json`);
        const existing = await checkRes.json();
        if (existing !== null) {
          return {
            ok: false,
            error: `Tên "${displayName}" đã có người sử dụng! Vui lòng nhập tên khác (ví dụ thêm tên lớp).`,
          };
        }

        const putRes = await fetch(`${base}/players/${safeKey}.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: displayName, createdAt: Date.now() }),
        });
        if (!putRes.ok) {
          return {
            ok: false,
            error: "Không thể kết nối máy chủ đồng bộ. Vui lòng thử lại.",
          };
        }
      } catch (e) {
        return {
          ok: false,
          error: "Lỗi kết nối mạng khi kiểm tra tên người chơi.",
        };
      }
    } else {
      const localPlayers = getLocalList(PLAYERS_KEY);
      const localBoard = getLocalList(LEADERBOARD_KEY).map((x) => x.name);
      const usedSet = new Set(
        [...localPlayers, ...localBoard].map(normalizeName).filter(Boolean),
      );
      if (usedSet.has(norm)) {
        return {
          ok: false,
          error: `Tên "${displayName}" đã tồn tại! Vui lòng nhập tên khác.`,
        };
      }
      localPlayers.push(displayName);
      setLocalList(PLAYERS_KEY, localPlayers);
    }

    setCurrentPlayer(displayName);
    return { ok: true, name: displayName };
  }

  async function getLeaderboard() {
    const base = getBaseUrl();
    let entries = getLocalList(LEADERBOARD_KEY);

    if (base) {
      try {
        const res = await fetch(`${base}/leaderboard100.json`);
        const data = await res.json();
        if (data && typeof data === "object") {
          entries = Object.values(data).filter(Boolean);
          setLocalList(LEADERBOARD_KEY, entries);
        } else if (data === null) {
          entries = [];
          setLocalList(LEADERBOARD_KEY, []);
        }
      } catch (e) {}
    }

    return sortLeaderboard(entries);
  }

  async function saveScore100({ name, correct, total, durationMs }) {
    const displayName = cleanDisplayName(name);
    if (!displayName) return [];

    const norm = normalizeName(displayName);
    const safeKey = toFirebaseKey(displayName);
    const newEntry = {
      name: displayName,
      correct: Number(correct) || 0,
      total: Number(total) || 100,
      durationMs: Math.max(1, Math.round(Number(durationMs) || 0)),
      updatedAt: Date.now(),
    };

    const base = getBaseUrl();
    if (base) {
      try {
        const res = await fetch(`${base}/leaderboard100/${safeKey}.json`);
        const old = await res.json();
        let bestToSave = newEntry;

        if (old && typeof old === "object") {
          const isBetter =
            newEntry.correct > old.correct ||
            (newEntry.correct === old.correct &&
              newEntry.durationMs < old.durationMs);
          if (!isBetter) {
            bestToSave = old;
          }
        }

        await fetch(`${base}/leaderboard100/${safeKey}.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bestToSave),
        });
      } catch (e) {}
    }

    // Cập nhật bộ nhớ cục bộ
    const entries = getLocalList(LEADERBOARD_KEY);
    const idx = entries.findIndex((x) => normalizeName(x.name) === norm);
    if (idx >= 0) {
      const old = entries[idx];
      const isBetter =
        newEntry.correct > old.correct ||
        (newEntry.correct === old.correct &&
          newEntry.durationMs < old.durationMs);
      if (isBetter) entries[idx] = newEntry;
    } else {
      entries.push(newEntry);
    }
    setLocalList(LEADERBOARD_KEY, entries);

    if (channel) {
      channel.postMessage({ type: "leaderboard_updated" });
    }

    return getLeaderboard();
  }

  // Lắng nghe thay đổi bảng xếp hạng theo thời gian thực
  function subscribeLeaderboard(onUpdate) {
    let closed = false;
    let eventSource = null;
    let fallbackTimer = null;
    const recordsMap = new Map();

    function emitSorted() {
      if (closed) return;
      const list = sortLeaderboard(Array.from(recordsMap.values()));
      setLocalList(LEADERBOARD_KEY, list);
      onUpdate(list);
    }

    // Hiển thị ngay dữ liệu hiện có
    getLocalList(LEADERBOARD_KEY).forEach((item) => {
      if (item && item.name) recordsMap.set(toFirebaseKey(item.name), item);
    });
    emitSorted();

    const base = getBaseUrl();
    if (base && typeof EventSource !== "undefined") {
      const connectStream = () => {
        if (closed) return;
        eventSource = new EventSource(`${base}/leaderboard100.json`);

        eventSource.addEventListener("put", (evt) => {
          try {
            const payload = JSON.parse(evt.data);
            if (payload.path === "/") {
              recordsMap.clear();
              if (payload.data && typeof payload.data === "object") {
                Object.entries(payload.data).forEach(([k, v]) => {
                  if (v && v.name) recordsMap.set(k, v);
                });
              }
            } else {
              const key = payload.path.replace(/^\//, "");
              if (payload.data === null) {
                recordsMap.delete(key);
              } else if (payload.data && payload.data.name) {
                recordsMap.set(key, payload.data);
              }
            }
            emitSorted();
          } catch (e) {}
        });

        eventSource.addEventListener("patch", (evt) => {
          try {
            const payload = JSON.parse(evt.data);
            if (payload.data && typeof payload.data === "object") {
              Object.entries(payload.data).forEach(([k, v]) => {
                if (v === null) recordsMap.delete(k);
                else if (v && v.name) recordsMap.set(k, v);
              });
              emitSorted();
            }
          } catch (e) {}
        });

        eventSource.onerror = () => {
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          if (!closed) {
            setTimeout(connectStream, 3000);
          }
        };
      };

      connectStream();
    } else if (base) {
      fallbackTimer = setInterval(async () => {
        const list = await getLeaderboard();
        if (!closed) onUpdate(list);
      }, 3000);
    }

    const onLocalSync = async () => {
      const list = await getLeaderboard();
      if (!closed) onUpdate(list);
    };
    window.addEventListener("storage", onLocalSync);
    if (channel) channel.addEventListener("message", onLocalSync);

    return function unsubscribe() {
      closed = true;
      if (eventSource) eventSource.close();
      if (fallbackTimer) clearInterval(fallbackTimer);
      window.removeEventListener("storage", onLocalSync);
      if (channel) channel.removeEventListener("message", onLocalSync);
    };
  }

  function formatDuration(ms) {
    const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const mm = String(mins).padStart(2, "0");
    const ss = String(secs).padStart(2, "0");
    return hrs > 0
      ? `${String(hrs).padStart(2, "0")}:${mm}:${ss}`
      : `${mm}:${ss}`;
  }

  window.PlayerSync = {
    isCloudEnabled,
    getCurrentPlayer,
    setCurrentPlayer,
    registerUniquePlayer,
    getLeaderboard,
    saveScore100,
    subscribeLeaderboard,
    formatDuration,
  };
})();
