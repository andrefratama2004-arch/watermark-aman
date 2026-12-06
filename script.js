/* =====================================================
   WATERMARK AMAN — script.js
   100% Client-Side Canvas Engine (Zero Upload)
   ===================================================== */

document.addEventListener("DOMContentLoaded", () => {
  // Elemen DOM
  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("fileInput");
  const browseBtn = document.getElementById("browseBtn");
  const uploadEmpty = document.getElementById("uploadEmpty");
  const canvasHolder = document.getElementById("canvasHolder");
  const canvas = document.getElementById("previewCanvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const fileMeta = document.getElementById("fileMeta");

  const censorModeBtn = document.getElementById("censorModeBtn");
  const undoCensorBtn = document.getElementById("undoCensorBtn");
  const clearMemBtn = document.getElementById("clearMemBtn");
  const censorHint = document.getElementById("censorHint");
  const changePhotoBtn = document.getElementById("changePhotoBtn");
  const downloadBtn = document.getElementById("downloadBtn");
  const exportFormat = document.getElementById("exportFormat");

  const presetBtns = document.querySelectorAll(".preset-btn");
  const wmText = document.getElementById("wmText");
  const wmSubText = document.getElementById("wmSubText");
  const autoDateCheck = document.getElementById("autoDateCheck");
  const segBtns = document.querySelectorAll("#modeSegment .seg-btn");
  const colorSwatches = document.querySelectorAll(".color-swatch");
  const customColor = document.getElementById("customColor");

  const antiAiCard = document.getElementById("antiAiCard");
  const antiAiToggle = document.getElementById("antiAiToggle");
  const antiAiOptions = document.getElementById("antiAiOptions");
  const antiAiLevelBtns = document.querySelectorAll("#antiAiLevelSegment .seg-btn");
  const shuffleSeedBtn = document.getElementById("shuffleSeedBtn");
  const optGuilloche = document.getElementById("optGuilloche");
  const optBlend = document.getElementById("optBlend");
  const optJitter = document.getElementById("optJitter");
  const optNoise = document.getElementById("optNoise");

  const wmOpacity = document.getElementById("wmOpacity");
  const wmSize = document.getElementById("wmSize");
  const wmAngle = document.getElementById("wmAngle");
  const wmGap = document.getElementById("wmGap");
  const densityGroup = document.getElementById("densityGroup");

  const opacityVal = document.getElementById("opacityVal");
  const sizeVal = document.getElementById("sizeVal");
  const angleVal = document.getElementById("angleVal");
  const gapVal = document.getElementById("gapVal");

  // Format tanggal Indonesia
  const getTodayIndo = () => {
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const d = new Date();
    const day = String(d.getDate()).padStart(2, "0");
    return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  wmSubText.value = getTodayIndo();

  // State aplikasi (hanya di RAM browser)
  const state = {
    img: null,
    fileName: "",
    mode: "tiled", // "tiled" | "center"
    color: "#ffffff",
    censorMode: false,
    censorBoxes: [], // { x, y, w, h } dalam koordinat piksel asli canvas
    drawingBox: null,
    antiAi: false,
    antiAiLevel: "medium", // "light" | "medium" | "extreme"
    antiAiSeed: Math.floor(Math.random() * 1000000),
  };

  // Konfigurasi level Anti-AI
  const antiAiConfig = {
    light: {
      guillocheLines: 14,
      guillocheAlpha: 0.16,
      noiseAlpha: 0.14,
      jitterAngle: 8,
      jitterScale: 0.1,
      jitterPos: 0.16,
    },
    medium: {
      guillocheLines: 22,
      guillocheAlpha: 0.24,
      noiseAlpha: 0.22,
      jitterAngle: 14,
      jitterScale: 0.16,
      jitterPos: 0.24,
    },
    extreme: {
      guillocheLines: 32,
      guillocheAlpha: 0.34,
      noiseAlpha: 0.32,
      jitterAngle: 20,
      jitterScale: 0.22,
      jitterPos: 0.32,
    },
  };

  const antiAiPalette = [
    "#ffffff",
    "#38bdf8",
    "#f43f5e",
    "#facc15",
    "#34d399",
    "#c084fc",
    "#fb923c",
  ];

  // PRNG deterministik (Mulberry32) agar pola tidak melompat saat geser slider
  const createRng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Cache tile micro-noise (256x256) agar render tetap instan
  let cachedNoiseKey = "";
  let cachedNoiseTile = null;

  const getNoiseTile = (seed, level) => {
    const key = `${seed}-${level}`;
    if (cachedNoiseKey === key && cachedNoiseTile) return cachedNoiseTile;

    const tileSize = 256;
    const tile = document.createElement("canvas");
    tile.width = tileSize;
    tile.height = tileSize;
    const tCtx = tile.getContext("2d");
    const imgData = tCtx.createImageData(tileSize, tileSize);
    const data = imgData.data;
    const rng = createRng(seed ^ 0x9e3779b9);

    for (let i = 0; i < data.length; i += 4) {
      // Campuran luminance & chromatic noise halus
      const base = Math.floor(rng() * 255);
      data[i] = Math.min(255, Math.max(0, base + Math.floor((rng() - 0.5) * 60)));
      data[i + 1] = Math.min(255, Math.max(0, base + Math.floor((rng() - 0.5) * 60)));
      data[i + 2] = Math.min(255, Math.max(0, base + Math.floor((rng() - 0.5) * 60)));
      data[i + 3] = 255;
    }

    tCtx.putImageData(imgData, 0, 0);
    cachedNoiseKey = key;
    cachedNoiseTile = tile;
    return tile;
  };

  // Layer 1 Anti-AI: Garis gelombang Guilloche (seperti pola pengaman uang kertas)
  const drawGuilloche = (angleRad, rng, cfg) => {
    const diag = Math.hypot(canvas.width, canvas.height);
    const step = (diag * 2) / cfg.guillocheLines;
    const lineWidth = Math.max(1, canvas.width * 0.0014);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.globalCompositeOperation = optBlend.checked ? "difference" : "source-over";
    ctx.lineWidth = lineWidth;

    const drawWaveSet = (rot, count, alphaScale) => {
      ctx.save();
      ctx.rotate(rot);
      for (let i = 0; i < count; i++) {
        const baseY = -diag + i * step + (rng() - 0.5) * step * 0.35;
        const amp = (10 + rng() * 22) * (canvas.width / 900);
        const freq = 0.006 + rng() * 0.007;
        const phase = rng() * Math.PI * 2;
        const harmAmp = amp * (0.25 + rng() * 0.3);

        ctx.strokeStyle = optBlend.checked
          ? antiAiPalette[Math.floor(rng() * antiAiPalette.length)]
          : state.color;
        ctx.globalAlpha = cfg.guillocheAlpha * alphaScale * (0.75 + rng() * 0.5);

        ctx.beginPath();
        const segStep = Math.max(12, Math.round(diag / 80));
        for (let x = -diag; x <= diag; x += segStep) {
          const y =
            baseY +
            Math.sin(x * freq + phase) * amp +
            Math.cos(x * freq * 2.15 - phase) * harmAmp;
          if (x === -diag) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    // Dua arah gelombang saling menyilang
    drawWaveSet(angleRad, cfg.guillocheLines, 1);
    drawWaveSet(angleRad + Math.PI / 2.6, Math.round(cfg.guillocheLines * 0.7), 0.72);
    ctx.restore();
  };

  // Layer 2 Anti-AI: Micro-Noise (Grain)
  const drawMicroNoise = (cfg) => {
    const tile = getNoiseTile(state.antiAiSeed, state.antiAiLevel);
    const pattern = ctx.createPattern(tile, "repeat");
    if (!pattern) return;

    ctx.save();
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = cfg.noiseAlpha;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  };

  const gapLabels = ["Sangat Rapat", "Rapat", "Sedang", "Renggang", "Sangat Renggang"];
  const gapMultipliers = [0.75, 0.95, 1.2, 1.5, 1.85];

  const updateControlsEnabled = () => {
    const hasImg = Boolean(state.img);
    censorModeBtn.disabled = !hasImg;
    clearMemBtn.disabled = !hasImg;
    changePhotoBtn.disabled = !hasImg;
    downloadBtn.disabled = !hasImg;
    undoCensorBtn.disabled = !hasImg || state.censorBoxes.length === 0;
  };

  // Sensor pikselasi (mosaic) — tidak bisa di-unblur kembali
  const applyPixelate = (box) => {
    const x = Math.max(0, Math.round(box.x));
    const y = Math.max(0, Math.round(box.y));
    const w = Math.min(canvas.width - x, Math.round(box.w));
    const h = Math.min(canvas.height - y, Math.round(box.h));
    if (w < 4 || h < 4) return;

    const blockSize = Math.max(10, Math.round(Math.min(canvas.width, canvas.height) * 0.018));
    const smallW = Math.max(2, Math.ceil(w / blockSize));
    const smallH = Math.max(2, Math.ceil(h / blockSize));

    const off = document.createElement("canvas");
    off.width = smallW;
    off.height = smallH;
    const offCtx = off.getContext("2d");
    offCtx.imageSmoothingEnabled = false;
    offCtx.drawImage(canvas, x, y, w, h, 0, 0, smallW, smallH);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, smallW, smallH, x, y, w, h);
    ctx.restore();
  };

  // Render gambar + sensor + watermark ke canvas
  const renderCanvas = () => {
    if (!state.img) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(state.img, 0, 0, canvas.width, canvas.height);

    // 1. Terapkan semua kotak sensor pikselasi
    state.censorBoxes.forEach(applyPixelate);

    // 2. Jika sedang menarik kotak sensor, tampilkan pratinjau kotak
    if (state.drawingBox) {
      const b = state.drawingBox;
      ctx.save();
      ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = Math.max(2, canvas.width * 0.0025);
      ctx.setLineDash([8, 6]);
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
    }

    // 3. Layer Anti-AI: Garis Guilloche (di bawah teks watermark)
    const antiAiCfg = antiAiConfig[state.antiAiLevel] || antiAiConfig.medium;
    const rng = createRng(state.antiAiSeed);
    const angleRad = (Number(wmAngle.value) * Math.PI) / 180;

    if (state.antiAi && optGuilloche.checked) {
      drawGuilloche(angleRad, rng, antiAiCfg);
    }

    // 4. Gambar Watermark
    const mainStr = wmText.value.trim();
    const subStr = wmSubText.value.trim();
    if (mainStr || subStr) {
      const scaleFactor = canvas.width / 900;
      const baseSize = Number(wmSize.value) * Math.max(0.65, scaleFactor);
      const subSize = Math.round(baseSize * 0.68);
      const opacity = Number(wmOpacity.value) / 100;
      const useBlend = state.antiAi && optBlend.checked;
      const useJitter = state.antiAi && optJitter.checked;

      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.fillStyle = state.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = state.color === "#0f172a" ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.45)";
      ctx.shadowBlur = Math.max(3, baseSize * 0.14);

      const drawStamp = (cx, cy, jitterScale = 1, jitterRot = 0) => {
        ctx.save();
        ctx.translate(cx, cy);
        if (jitterRot !== 0) ctx.rotate(jitterRot);
        if (jitterScale !== 1) ctx.scale(jitterScale, jitterScale);

        if (useBlend) {
          // Campuran blend mode (difference / exclusion) + warna kontras acak
          const blendModes = ["difference", "exclusion", "difference", "overlay"];
          ctx.globalCompositeOperation = blendModes[Math.floor(rng() * blendModes.length)];
          ctx.fillStyle = antiAiPalette[Math.floor(rng() * antiAiPalette.length)];
          ctx.strokeStyle = antiAiPalette[Math.floor(rng() * antiAiPalette.length)];
          ctx.lineWidth = Math.max(0.9, baseSize * 0.032);
          ctx.shadowBlur = 0;
        }

        if (useJitter) {
          ctx.globalAlpha = Math.min(0.95, Math.max(0.12, opacity * (0.76 + rng() * 0.48)));
        }

        ctx.font = `800 ${baseSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
        if (mainStr && subStr) {
          ctx.fillText(mainStr, 0, -subSize * 0.65);
          if (useBlend) ctx.strokeText(mainStr, 0, -subSize * 0.65);
          ctx.font = `600 ${subSize}px "JetBrains Mono", monospace`;
          ctx.fillText(subStr, 0, baseSize * 0.62);
          if (useBlend) ctx.strokeText(subStr, 0, baseSize * 0.62);
        } else {
          ctx.fillText(mainStr || subStr, 0, 0);
          if (useBlend) ctx.strokeText(mainStr || subStr, 0, 0);
        }
        ctx.restore();
      };

      if (state.mode === "center") {
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(angleRad);
        const jRot = useJitter ? ((rng() - 0.5) * 2 * antiAiCfg.jitterAngle * Math.PI) / 180 : 0;
        drawStamp(0, 0, 1, jRot);
        if (useJitter) {
          // Tambah jejak halus menyilang di mode Tengah Besar agar sulit di-inpaint
          drawStamp(-baseSize * 1.4, -baseSize * 2.1, 0.58, jRot + 0.14);
          drawStamp(baseSize * 1.4, baseSize * 2.1, 0.58, jRot - 0.14);
        }
      } else {
        // Mode Pola Ulang (Anti-Crop)
        ctx.font = `800 ${baseSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
        const textWidth = Math.max(
          ctx.measureText(mainStr || subStr).width,
          baseSize * 6
        );
        const mult = gapMultipliers[Number(wmGap.value) - 1] || 1.2;
        const stepX = textWidth * mult + baseSize * 2.2;
        const stepY = baseSize * (subStr ? 4.2 : 3.2) * mult;

        const diag = Math.hypot(canvas.width, canvas.height);
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(angleRad);

        let row = 0;
        for (let y = -diag; y <= diag; y += stepY) {
          const offsetX = row % 2 === 0 ? 0 : stepX / 2;
          for (let x = -diag; x <= diag; x += stepX) {
            if (useJitter) {
              const jx = (rng() - 0.5) * stepX * antiAiCfg.jitterPos;
              const jy = (rng() - 0.5) * stepY * antiAiCfg.jitterPos;
              const jScale = 1 + (rng() - 0.5) * 2 * antiAiCfg.jitterScale;
              const jRot = ((rng() - 0.5) * 2 * antiAiCfg.jitterAngle * Math.PI) / 180;
              drawStamp(x + offsetX + jx, y + jy, jScale, jRot);
            } else {
              drawStamp(x + offsetX, y);
            }
          }
          row++;
        }
      }

      ctx.restore();
    }

    // 5. Layer Anti-AI: Micro-Noise di lapisan paling atas
    if (state.antiAi && optNoise.checked) {
      drawMicroNoise(antiAiCfg);
    }
  };

  // Muat gambar secara aman di browser (maks 2000px agar ringan & tajam)
  const loadImageFile = (file) => {
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      alert("Format file harus JPG, PNG, atau WebP.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      const maxDim = 2000;
      let targetW = img.naturalWidth;
      let targetH = img.naturalHeight;
      if (targetW > maxDim || targetH > maxDim) {
        const ratio = Math.min(maxDim / targetW, maxDim / targetH);
        targetW = Math.round(targetW * ratio);
        targetH = Math.round(targetH * ratio);
      }

      canvas.width = targetW;
      canvas.height = targetH;

      state.img = img;
      state.fileName = file.name.replace(/\.[^.]+$/, "");
      state.censorBoxes = [];
      state.drawingBox = null;

      uploadEmpty.classList.add("hidden");
      canvasHolder.classList.remove("hidden");
      fileMeta.textContent = `${targetW} × ${targetH}px • Diproses lokal`;

      updateControlsEnabled();
      renderCanvas();
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      alert("Gagal membaca file gambar. Coba pilih gambar lain.");
    };

    img.src = objectUrl;
  };

  // Bersihkan seluruh memori gambar & canvas
  const clearMemory = () => {
    state.img = null;
    state.fileName = "";
    state.censorBoxes = [];
    state.drawingBox = null;
    state.censorMode = false;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.width = 1;
    canvas.height = 1;
    fileInput.value = "";

    censorModeBtn.classList.remove("active");
    censorModeBtn.innerHTML = '<span class="tool-dot"></span> Mode Sensor: OFF';
    canvas.classList.remove("censor-active");
    censorHint.classList.add("hidden");

    canvasHolder.classList.add("hidden");
    uploadEmpty.classList.remove("hidden");
    fileMeta.textContent = "Memori dibersihkan — belum ada gambar";
    updateControlsEnabled();
  };

  // Event Upload & Drag-Drop
  browseBtn.addEventListener("click", () => fileInput.click());
  changePhotoBtn.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      loadImageFile(e.target.files[0]);
    }
  });

  ["dragenter", "dragover"].forEach((ev) => {
    dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.add("dragover");
    });
  });

  ["dragleave", "drop"].forEach((ev) => {
    dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.remove("dragover");
    });
  });

  dropZone.addEventListener("drop", (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) loadImageFile(file);
  });

  // Mode Sensor (Drag kotak di canvas)
  const getCanvasCoords = (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  censorModeBtn.addEventListener("click", () => {
    if (!state.img) return;
    state.censorMode = !state.censorMode;
    censorModeBtn.classList.toggle("active", state.censorMode);
    censorModeBtn.innerHTML = `<span class="tool-dot"></span> Mode Sensor: ${state.censorMode ? "ON" : "OFF"}`;
    canvas.classList.toggle("censor-active", state.censorMode);
    censorHint.classList.toggle("hidden", !state.censorMode);
  });

  let startPt = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!state.censorMode || !state.img) return;
    e.preventDefault();
    startPt = getCanvasCoords(e);
    state.drawingBox = { x: startPt.x, y: startPt.y, w: 0, h: 0 };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!startPt || !state.censorMode) return;
    const pt = getCanvasCoords(e);
    state.drawingBox = {
      x: Math.min(startPt.x, pt.x),
      y: Math.min(startPt.y, pt.y),
      w: Math.abs(pt.x - startPt.x),
      h: Math.abs(pt.y - startPt.y),
    };
    renderCanvas();
  });

  const finishCensorBox = () => {
    if (!startPt || !state.drawingBox) return;
    if (state.drawingBox.w > 8 && state.drawingBox.h > 8) {
      state.censorBoxes.push({ ...state.drawingBox });
    }
    startPt = null;
    state.drawingBox = null;
    updateControlsEnabled();
    renderCanvas();
  };

  canvas.addEventListener("pointerup", finishCensorBox);
  canvas.addEventListener("pointercancel", finishCensorBox);

  undoCensorBtn.addEventListener("click", () => {
    if (state.censorBoxes.length === 0) return;
    state.censorBoxes.pop();
    updateControlsEnabled();
    renderCanvas();
  });

  clearMemBtn.addEventListener("click", clearMemory);
  window.addEventListener("pagehide", clearMemory);

  // Preset Cepat
  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      presetBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      wmText.value = btn.dataset.text || "";
      renderCanvas();
    });
  });

  // Input Teks & Tanggal
  wmText.addEventListener("input", () => {
    presetBtns.forEach((b) => b.classList.remove("active"));
    renderCanvas();
  });

  wmSubText.addEventListener("input", renderCanvas);

  autoDateCheck.addEventListener("change", () => {
    wmSubText.value = autoDateCheck.checked ? getTodayIndo() : "";
    renderCanvas();
  });

  // Mode Penempatan
  segBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      segBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.mode = btn.dataset.mode;
      densityGroup.classList.toggle("hidden", state.mode === "center");
      renderCanvas();
    });
  });

  // Warna Watermark
  colorSwatches.forEach((sw) => {
    sw.addEventListener("click", () => {
      colorSwatches.forEach((s) => s.classList.remove("active"));
      sw.classList.add("active");
      state.color = sw.dataset.color;
      customColor.value = state.color;
      renderCanvas();
    });
  });

  customColor.addEventListener("input", () => {
    colorSwatches.forEach((s) => s.classList.remove("active"));
    state.color = customColor.value;
    renderCanvas();
  });

  // Sliders
  wmOpacity.addEventListener("input", () => {
    opacityVal.textContent = `${wmOpacity.value}%`;
    renderCanvas();
  });

  wmSize.addEventListener("input", () => {
    sizeVal.textContent = `${wmSize.value}px`;
    renderCanvas();
  });

  wmAngle.addEventListener("input", () => {
    angleVal.textContent = `${wmAngle.value}°`;
    renderCanvas();
  });

  wmGap.addEventListener("input", () => {
    gapVal.textContent = gapLabels[Number(wmGap.value) - 1] || "Sedang";
    renderCanvas();
  });

  // Kontrol Mode Anti-AI
  antiAiToggle.addEventListener("change", () => {
    state.antiAi = antiAiToggle.checked;
    antiAiCard.classList.toggle("active", state.antiAi);
    antiAiOptions.classList.toggle("hidden", !state.antiAi);
    renderCanvas();
  });

  antiAiLevelBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      antiAiLevelBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.antiAiLevel = btn.dataset.level;
      renderCanvas();
    });
  });

  shuffleSeedBtn.addEventListener("click", () => {
    state.antiAiSeed = Math.floor(Math.random() * 1000000);
    renderCanvas();
  });

  [optGuilloche, optBlend, optJitter, optNoise].forEach((el) => {
    el.addEventListener("change", renderCanvas);
  });

  // Unduh hasil (EXIF otomatis terhapus karena dirender ulang lewat Canvas)
  downloadBtn.addEventListener("click", () => {
    if (!state.img) return;
    const mime = exportFormat.value;
    const ext = mime === "image/png" ? "png" : "jpg";
    const quality = mime === "image/jpeg" ? 0.92 : undefined;

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${state.fileName || "dokumen"}-watermark-aman.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      mime,
      quality
    );
  });

  updateControlsEnabled();
});
