(function () {
  if (window.__BG_MUSIC_READY__) return;
  window.__BG_MUSIC_READY__ = true;

  const AUDIO_PREF_KEY = "hanh_trinh_30_nam_audio_enabled_v1";
  const AUDIO_TIME_KEY = "hanh_trinh_30_nam_audio_time_v1";

  // 1. Tự tạo thẻ <audio> nếu trang hiện tại chưa có
  let bgMusicEl = document.getElementById("bg-music");
  if (!bgMusicEl) {
    bgMusicEl = document.createElement("audio");
    bgMusicEl.id = "bg-music";
    bgMusicEl.src = "nhac-nen.mp3";
    bgMusicEl.loop = true;
    bgMusicEl.preload = "auto";
    document.body.appendChild(bgMusicEl);
  }
  bgMusicEl.volume = 0.2;

  // 2. Tự tạo nút Bật/Tắt nhạc ở góc dưới bên trái nếu trang chưa có
  let toggleBtn = document.getElementById("audio-toggle-btn");
  if (!toggleBtn) {
    const style = document.createElement("style");
    style.textContent = `
      .shared-audio-fab {
        position: fixed;
        left: 20px;
        bottom: 20px;
        z-index: 95;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        background-color: #ffffff;
        color: #152b3c;
        border: 1.5px solid #152b3c;
        border-radius: 999px;
        padding: 10px 16px;
        font-family: inherit;
        font-size: 0.86rem;
        font-weight: 600;
        cursor: pointer;
        box-shadow: 0 6px 18px rgba(21, 43, 60, 0.14);
        transition: transform 0.2s ease, background-color 0.2s ease;
      }
      .shared-audio-fab:hover {
        transform: translateY(-2px);
        background-color: #f1f5f9;
      }
      .shared-audio-fab.is-muted {
        border-color: #94a3b8;
        color: #64748b;
      }
      @media (max-width: 520px) {
        .shared-audio-fab {
          left: 12px;
          bottom: 14px;
          padding: 9px 13px;
          font-size: 0.8rem;
        }
      }
    `;
    document.head.appendChild(style);

    toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.id = "audio-toggle-btn";
    toggleBtn.className = "shared-audio-fab";
    toggleBtn.innerHTML =
      '<span id="audio-toggle-icon">🔊</span><span id="audio-toggle-label">Nhạc nền</span>';
    document.body.appendChild(toggleBtn);
  }

  const iconEl = document.getElementById("audio-toggle-icon");
  const labelEl = document.getElementById("audio-toggle-label");

  let isAudioEnabled = true;
  try {
    const saved = localStorage.getItem(AUDIO_PREF_KEY);
    if (saved !== null) isAudioEnabled = saved === "true";
  } catch (e) {}

  function updateButtonUI() {
    if (!toggleBtn) return;
    if (isAudioEnabled) {
      toggleBtn.classList.remove("is-muted");
      if (iconEl) iconEl.textContent = "🔊";
      if (labelEl) labelEl.textContent = "Nhạc nền";
    } else {
      toggleBtn.classList.add("is-muted");
      if (iconEl) iconEl.textContent = "🔇";
      if (labelEl) labelEl.textContent = "Đã tắt nhạc";
    }
  }

  // 3. Khôi phục đúng giây đang phát từ trang trước
  const savedTime = parseFloat(sessionStorage.getItem(AUDIO_TIME_KEY) || "0");
  if (!Number.isNaN(savedTime) && savedTime > 0) {
    const restoreTime = () => {
      if (bgMusicEl.duration && savedTime < bgMusicEl.duration) {
        bgMusicEl.currentTime = savedTime;
      }
    };
    if (bgMusicEl.readyState >= 1) {
      restoreTime();
    } else {
      bgMusicEl.addEventListener("loadedmetadata", restoreTime, { once: true });
    }
  }

  // 4. Liên tục lưu mốc thời gian mỗi 250ms và trước khi rời trang
  function saveTimestamp() {
    if (bgMusicEl && !bgMusicEl.paused) {
      try {
        sessionStorage.setItem(AUDIO_TIME_KEY, String(bgMusicEl.currentTime));
      } catch (e) {}
    }
  }
  setInterval(saveTimestamp, 250);
  window.addEventListener("pagehide", saveTimestamp);
  window.addEventListener("beforeunload", saveTimestamp);

  // 5. Tự động phát tiếp (và mở khóa ngay nếu trình duyệt chặn autoplay)
  const UNLOCK_EVENTS = ["click", "touchend", "keydown"];
  function removeUnlockListeners() {
    UNLOCK_EVENTS.forEach((evt) => {
      document.removeEventListener(evt, tryPlay, true);
    });
  }

  function tryPlay() {
    if (!isAudioEnabled) return;
    if (!bgMusicEl.paused) {
      removeUnlockListeners();
      return;
    }
    const p = bgMusicEl.play();
    if (p !== undefined) {
      p.then(removeUnlockListeners).catch(() => {});
    }
  }

  toggleBtn.addEventListener("click", function () {
    isAudioEnabled = !isAudioEnabled;
    try {
      localStorage.setItem(AUDIO_PREF_KEY, String(isAudioEnabled));
    } catch (e) {}
    updateButtonUI();
    if (isAudioEnabled) {
      tryPlay();
    } else {
      bgMusicEl.pause();
    }
  });

  UNLOCK_EVENTS.forEach((evt) => {
    document.addEventListener(evt, tryPlay, true);
  });

  updateButtonUI();
  tryPlay();
})();
