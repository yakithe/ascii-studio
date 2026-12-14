import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Upload, Camera, Play, Download, Copy, Check, Sparkles, X } from 'lucide-react';

/* ============================================================
   Константы
   ============================================================ */

const CHAR_SETS = {
  detailed: "$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,\"^'. ",
  classic: "@%#*+=-:. ",
  blocks: "█▓▒░ ",
  matrix: "01アイウエオカキクケコ",
};

const CHAR_LABELS = {
  detailed: 'Детальный',
  classic: 'Классика',
  blocks: 'Блоки',
  matrix: 'Матрица',
};

const COLOR_MODES = [
  { id: 'original', label: 'Оригинал', swatch: 'linear-gradient(135deg, #ff6b6b 0%, #4ecdc4 50%, #45b7d1 100%)' },
  { id: 'matrix', label: 'Матрица', swatch: '#00ff41' },
  { id: 'cyberpunk', label: 'Киберпанк', swatch: 'linear-gradient(135deg, #ff007f 0%, #00f0ff 100%)' },
  { id: 'amber', label: 'Янтарный терминал', swatch: '#ffb000' },
  { id: 'white', label: 'Чистый белый', swatch: '#ffffff' },
];

const FONT_FAMILY = '"Courier New", "Consolas", "Menlo", "Monaco", monospace';
const CHAR_ASPECT = 0.55;

/* ============================================================
   Утилиты
   ============================================================ */

function hslToRgb(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  s /= 100;
  l /= 100;
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function applyBC(v, brightness, contrast) {
  let val = v + brightness / 100;
  const cf = 1 + contrast / 100;
  val = (val - 0.5) * cf + 0.5;
  return Math.max(0, Math.min(1, val));
}

function getCharColor(mode, r, g, b, brightness) {
  switch (mode) {
    case 'matrix':
      return '#00ff41';
    case 'amber':
      return '#ffb000';
    case 'white':
      return '#ffffff';
    case 'cyberpunk': {
      const c1 = [255, 0, 127];
      const c2 = [0, 240, 255];
      const rr = Math.round(c1[0] + (c2[0] - c1[0]) * brightness);
      const gg = Math.round(c1[1] + (c2[1] - c1[1]) * brightness);
      const bb = Math.round(c1[2] + (c2[2] - c1[2]) * brightness);
      return `rgb(${rr},${gg},${bb})`;
    }
    default:
      return `rgb(${r},${g},${b})`;
  }
}

/* ============================================================
   Демо-плазма (живая анимация)
   ============================================================ */

function demoPixel(x, y, cols, rows, t) {
  const nx = (x / cols - 0.5) * 2;
  const ny = (y / rows - 0.5) * 2;
  const r = Math.sqrt(nx * nx + ny * ny);

  const v =
    Math.sin(nx * 3.5 + t * 1.3 + Math.sin(ny * 2.5 + t * 0.7) * 1.5) +
    Math.sin(ny * 3.5 + t * 1.1 + Math.sin(nx * 2.5 - t * 0.9) * 1.5) +
    Math.sin(r * 6 - t * 1.4) * 0.7 +
    Math.sin((nx + ny) * 2.8 + t * 0.6) * 0.7;

  const brightness = Math.max(0, Math.min(1, (v + 3.4) / 6.8));
  const angle = Math.atan2(ny, nx);
  const hue = ((angle * 180) / Math.PI + t * 25 + 360) % 360;
  const [cr, cg, cb] = hslToRgb(hue, 85, brightness * 55 + 15);
  return [cr, cg, cb];
}

/* ============================================================
   Отрисовка ASCII на canvas
   ============================================================ */

function drawAscii(ctx, imageData, cols, rows, cellW, cellH, canvasW, canvasH, s) {
  const nChars = s.charSet.length;
  if (nChars === 0) return '';

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvasW, canvasH);

  const drawFontSize = s.fontSize * 0.9;
  ctx.font = `${drawFontSize}px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Фон под символами (отдельный проход, без shadow)
  if (s.showBg) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        ctx.fillStyle = `rgba(${imageData[i]},${imageData[i + 1]},${imageData[i + 2]},0.18)`;
        ctx.fillRect(x * cellW, y * cellH, cellW + 1, cellH + 1);
      }
    }
  }

  // Свечение для матрицы
  if (s.colorMode === 'matrix') {
    ctx.shadowColor = '#00ff41';
    ctx.shadowBlur = drawFontSize * 0.35;
  }

  const lines = new Array(rows);
  for (let y = 0; y < rows; y++) {
    let line = '';
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const r = imageData[i];
      const g = imageData[i + 1];
      const b = imageData[i + 2];

      const rawB = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const adjB = applyBC(rawB, s.brightness, s.contrast);

      let idx;
      if (s.invert) {
        idx = Math.floor(adjB * (nChars - 1));
      } else {
        idx = Math.floor((1 - adjB) * (nChars - 1));
      }
      if (idx < 0) idx = 0;
      if (idx > nChars - 1) idx = nChars - 1;
      const char = s.charSet[idx];

      line += char;

      ctx.fillStyle = getCharColor(s.colorMode, r, g, b, adjB);
      ctx.fillText(char, x * cellW + cellW / 2, y * cellH + cellH / 2);
    }
    lines[y] = line;
  }

  ctx.shadowBlur = 0;

  return lines.join('\n');
}

/* ============================================================
   UI-компоненты
   ============================================================ */

function SourceBtn({ active, onClick, icon: Icon, label }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '8px 14px',
        borderRadius: 8,
        border: active
          ? '1px solid rgba(0,240,255,0.55)'
          : '1px solid rgba(255,255,255,0.08)',
        background: active ? 'rgba(0,240,255,0.12)' : 'rgba(255,255,255,0.04)',
        color: active ? '#00f0ff' : 'rgba(255,255,255,0.85)',
        fontSize: 12.5,
        fontWeight: 600,
        cursor: 'pointer',
        fontFamily: 'inherit',
        transition: 'all 0.15s',
        whiteSpace: 'nowrap',
      }}
    >
      <Icon size={15} />
      {label}
    </button>
  );
}

function PanelSection({ title, children }) {
  return (
    <div>
      <h3
        style={{
          margin: '0 0 10px 0',
          fontSize: 10.5,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.12em',
          color: 'rgba(255,255,255,0.45)',
        }}
      >
        {title}
      </h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {children}
      </div>
    </div>
  );
}

function SliderRow({ label, value, min, max, step = 1, unit = '', onChange }) {
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>{label}</span>
        <span style={{ fontSize: 12, color: '#00f0ff', fontFamily: 'monospace', fontWeight: 600 }}>
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{
          width: '100%',
          height: 4,
          borderRadius: 2,
          appearance: 'none',
          WebkitAppearance: 'none',
          background: `linear-gradient(to right, #00f0ff 0%, #00f0ff ${percent}%, rgba(255,255,255,0.1) ${percent}%, rgba(255,255,255,0.1) 100%)`,
          outline: 'none',
          cursor: 'pointer',
          display: 'block',
        }}
      />
    </div>
  );
}

function ToggleRow({ label, value, onChange }) {
  return (
    <button
      onClick={() => onChange(!value)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '9px 11px',
        borderRadius: 8,
        border: '1px solid rgba(255,255,255,0.08)',
        background: 'rgba(255,255,255,0.03)',
        color: 'rgba(255,255,255,0.85)',
        fontSize: 12.5,
        cursor: 'pointer',
        fontFamily: 'inherit',
        textAlign: 'left',
      }}
    >
      <span>{label}</span>
      <span
        style={{
          width: 36,
          height: 20,
          borderRadius: 10,
          background: value ? 'rgba(0,240,255,0.4)' : 'rgba(255,255,255,0.1)',
          position: 'relative',
          transition: 'background 0.2s',
          flexShrink: 0,
          marginLeft: 12,
          display: 'inline-block',
        }}
      >
        <span
          style={{
            position: 'absolute',
            top: 2,
            left: value ? 18 : 2,
            width: 16,
            height: 16,
            borderRadius: '50%',
            background: value ? '#00f0ff' : 'rgba(255,255,255,0.7)',
            transition: 'left 0.2s',
            boxShadow: value ? '0 0 8px #00f0ff' : 'none',
            display: 'block',
          }}
        />
      </span>
    </button>
  );
}

/* ============================================================
   Основной компонент
   ============================================================ */

export default function App() {
  const [sourceType, setSourceType] = useState('demo');
  const [fontSize, setFontSize] = useState(12);
  const [contrast, setContrast] = useState(0);
  const [brightness, setBrightness] = useState(0);
  const [charSetKey, setCharSetKey] = useState('detailed');
  const [customChars, setCustomChars] = useState('');
  const [colorMode, setColorMode] = useState('original');
  const [invert, setInvert] = useState(false);
  const [showBg, setShowBg] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [mediaIsVideo, setMediaIsVideo] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [resizeTick, setResizeTick] = useState(0);

  const mainCanvasRef = useRef(null);
  const hiddenCanvasRef = useRef(null);
  const videoRef = useRef(null);
  const mediaRef = useRef(null);
  const animRef = useRef(null);
  const timeRef = useRef(0);
  const lastTextRef = useRef('');
  const lastImageDataRef = useRef(null);
  const lastGridRef = useRef(null);
  const webcamStreamRef = useRef(null);
  const fileInputRef = useRef(null);

  const charSet = customChars.length > 0 ? customChars : CHAR_SETS[charSetKey];

  const settingsRef = useRef({
    fontSize,
    contrast,
    brightness,
    charSet,
    colorMode,
    invert,
    showBg,
  });

  /* ---------- Обновление settingsRef ---------- */
  useEffect(() => {
    settingsRef.current = {
      fontSize,
      contrast,
      brightness,
      charSet,
      colorMode,
      invert,
      showBg,
    };
  }, [fontSize, contrast, brightness, charSet, colorMode, invert, showBg]);

  /* ---------- ResizeObserver ---------- */
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas || !canvas.parentElement) return;

    const updateSize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        setResizeTick((t) => t + 1);
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas.parentElement);
    return () => ro.disconnect();
  }, []);

  /* ---------- Загрузка медиа ---------- */
  const stopWebcam = useCallback(() => {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch (e) {
        // ignore
      }
    }
  }, []);

  const loadMediaFile = useCallback(
    (file) => {
      if (!file) return;
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
        setError('Поддерживаются только изображения и видео');
        return;
      }
      const url = URL.createObjectURL(file);
      const isVid = file.type.startsWith('video/');
      setMediaIsVideo(isVid);
      setError('');

      if (isVid) {
        const video = document.createElement('video');
        video.src = url;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.crossOrigin = 'anonymous';
        video.onloadeddata = () => {
          video.play().catch(() => {});
          mediaRef.current = video;
          stopWebcam();
          setSourceType('media');
        };
        video.onerror = () => setError('Не удалось загрузить видео');
      } else {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          mediaRef.current = img;
          stopWebcam();
          setSourceType('media');
        };
        img.onerror = () => setError('Не удалось загрузить изображение');
        img.src = url;
      }
    },
    [stopWebcam]
  );

  /* ---------- Веб-камера ---------- */
  const startWebcam = useCallback(async () => {
    setError('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('API веб-камеры недоступно в этом браузере');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      webcamStreamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        webcamStreamRef.current = null;
        return;
      }
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      setSourceType('webcam');
    } catch (err) {
      console.error('Webcam error:', err);
      const msg = err && err.message ? err.message : 'проверьте разрешения';
      setError('Веб-камера недоступна: ' + msg);
      setSourceType('demo');
    }
  }, []);

  /* ---------- Обработчик переключения источников ---------- */
  const handleSource = (type) => {
    if (type === 'demo') {
      stopWebcam();
      setSourceType('demo');
      setError('');
    } else if (type === 'media') {
      fileInputRef.current?.click();
    } else if (type === 'webcam') {
      startWebcam();
    }
  };

  /* ---------- Drag & Drop ---------- */
  useEffect(() => {
    const handleDragEnter = (e) => {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
        setDragOver(true);
      }
    };
    const handleDragOver = (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const handleDragLeave = (e) => {
      if (e.relatedTarget === null) setDragOver(false);
    };
    const handleDrop = (e) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) loadMediaFile(file);
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [loadMediaFile]);

  /* ---------- Очистка вебкамеры при размонтировании ---------- */
  useEffect(() => {
    return () => {
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  /* ---------- Основной рендер ---------- */
  const renderFrame = useCallback(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;

    const s = settingsRef.current;
    const canvasW = canvas.width;
    const canvasH = canvas.height;
    if (canvasW < 2 || canvasH < 2) return;

    const currentCharSet = s.charSet;
    if (!currentCharSet || currentCharSet.length === 0) return;

    const hasWideChars = /[\u3000-\u9FFF\uFF00-\uFFEF]/.test(currentCharSet);
    const cellW = s.fontSize * (hasWideChars ? 1.0 : CHAR_ASPECT);
    const cellH = s.fontSize;
    const cols = Math.max(1, Math.floor(canvasW / cellW));
    const rows = Math.max(1, Math.floor(canvasH / cellH));

    let imageData = null;

    if (sourceType === 'demo') {
      imageData = new Uint8ClampedArray(cols * rows * 4);
      const t = timeRef.current;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const [r, g, b] = demoPixel(x, y, cols, rows, t);
          const i = (y * cols + x) * 4;
          imageData[i] = r;
          imageData[i + 1] = g;
          imageData[i + 2] = b;
          imageData[i + 3] = 255;
        }
      }
    } else {
      const source = sourceType === 'webcam' ? videoRef.current : mediaRef.current;
      if (!source) return;
      if (source instanceof HTMLVideoElement && source.readyState < 2) return;

      const hidden = hiddenCanvasRef.current;
      if (!hidden) return;

      if (hidden.width !== cols) hidden.width = cols;
      if (hidden.height !== rows) hidden.height = rows;

      const hctx = hidden.getContext('2d', { willReadFrequently: true });
      if (!hctx) return;

      hctx.fillStyle = '#000000';
      hctx.fillRect(0, 0, cols, rows);

      try {
        hctx.drawImage(source, 0, 0, cols, rows);
      } catch (e) {
        return;
      }

      try {
        imageData = hctx.getImageData(0, 0, cols, rows).data;
      } catch (e) {
        return;
      }
    }

    if (!imageData) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const text = drawAscii(ctx, imageData, cols, rows, cellW, cellH, canvasW, canvasH, s);

    lastTextRef.current = text;
    lastImageDataRef.current = imageData;
    lastGridRef.current = { cols, rows };
  }, [sourceType]);

  /* ---------- Цикл анимации для живых источников ---------- */
  useEffect(() => {
    const isAnimated =
      sourceType === 'demo' ||
      sourceType === 'webcam' ||
      (sourceType === 'media' && mediaIsVideo);

    if (!isAnimated) return;

    let lastTime = performance.now();
    const loop = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      timeRef.current += dt;
      renderFrame();
      animRef.current = requestAnimationFrame(loop);
    };

    animRef.current = requestAnimationFrame(loop);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [renderFrame, sourceType, mediaIsVideo]);

  /* ---------- Ререндер статичных источников ---------- */
  useEffect(() => {
    const isAnimated =
      sourceType === 'demo' ||
      sourceType === 'webcam' ||
      (sourceType === 'media' && mediaIsVideo);
    if (!isAnimated) {
      renderFrame();
    }
  }, [
    resizeTick,
    renderFrame,
    sourceType,
    mediaIsVideo,
    fontSize,
    contrast,
    brightness,
    charSet,
    colorMode,
    invert,
    showBg,
  ]);

  /* ---------- Экспорт PNG ---------- */
  const exportPNG = () => {
    const imageData = lastImageDataRef.current;
    const grid = lastGridRef.current;
    if (!imageData || !grid) return;

    const s = settingsRef.current;
    const { cols, rows } = grid;

    const hasWideChars = /[\u3000-\u9FFF\uFF00-\uFFEF]/.test(s.charSet);
    let scale = 2;
    const estW = cols * s.fontSize * (hasWideChars ? 1.0 : CHAR_ASPECT) * scale;
    const estH = rows * s.fontSize * scale;
    const maxDim = 4096;
    if (estW > maxDim || estH > maxDim) {
      scale = Math.min(
        maxDim / (cols * s.fontSize * (hasWideChars ? 1.0 : CHAR_ASPECT)),
        maxDim / (rows * s.fontSize)
      );
    }

    const exportFontSize = s.fontSize * scale;
    const cellW = exportFontSize * (hasWideChars ? 1.0 : CHAR_ASPECT);
    const cellH = exportFontSize;
    const canvasW = Math.max(1, Math.round(cols * cellW));
    const canvasH = Math.max(1, Math.round(rows * cellH));

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvasW;
    exportCanvas.height = canvasH;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    drawAscii(ctx, imageData, cols, rows, cellW, cellH, canvasW, canvasH, {
      ...s,
      fontSize: exportFontSize,
    });

    exportCanvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ascii-studio-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  };

  /* ---------- Копирование текста ---------- */
  const copyText = async () => {
    const text = lastTextRef.current || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('no clipboard api');
      }
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch (err) {
        // ignore
      }
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const isMediaMode = sourceType === 'media';

  /* ============================================================
     JSX
     ============================================================ */

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100vh',
        background: '#050508',
        overflow: 'hidden',
        fontFamily: '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif',
        color: '#fff',
      }}
    >
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; overflow: hidden; background: #050508; }
        input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #00f0ff;
          cursor: pointer;
          box-shadow: 0 0 8px rgba(0,240,255,0.6);
          border: none;
          margin-top: -5px;
        }
        input[type="range"]::-moz-range-thumb {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #00f0ff;
          cursor: pointer;
          border: none;
          box-shadow: 0 0 8px rgba(0,240,255,0.6);
        }
        input[type="range"]::-webkit-slider-runnable-track {
          height: 4px;
          border-radius: 2px;
        }
        input[type="range"]::-moz-range-track {
          height: 4px;
          border-radius: 2px;
          background: transparent;
        }
        aside::-webkit-scrollbar { width: 6px; }
        aside::-webkit-scrollbar-track { background: transparent; }
        aside::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.12);
          border-radius: 3px;
        }
        aside::-webkit-scrollbar-thumb:hover {
          background: rgba(255,255,255,0.2);
        }
      `}</style>

      {/* ========== HEADER ========== */}
      <header
        style={{
          height: 56,
          padding: '0 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: 'rgba(10,10,15,0.85)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          zIndex: 10,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Sparkles size={20} style={{ color: '#00f0ff' }} />
          <h1
            style={{
              margin: 0,
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: '0.2em',
              color: '#fff',
              fontFamily: FONT_FAMILY,
            }}
          >
            ASCII STUDIO
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <SourceBtn
            active={sourceType === 'demo'}
            onClick={() => handleSource('demo')}
            icon={Play}
            label="Демо 3D"
          />
          <SourceBtn
            active={isMediaMode}
            onClick={() => handleSource('media')}
            icon={Upload}
            label={isMediaMode ? 'Заменить файл' : 'Фото / Видео'}
          />
          <SourceBtn
            active={sourceType === 'webcam'}
            onClick={() => handleSource('webcam')}
            icon={Camera}
            label="Веб-камера"
          />
        </div>
      </header>

      {/* ========== BODY ========== */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          overflow: 'hidden',
          position: 'relative',
          minHeight: 0,
        }}
      >
        {/* ----- Canvas Area ----- */}
        <div
          style={{
            flex: 1,
            position: 'relative',
            background: '#000',
            overflow: 'hidden',
            minWidth: 0,
          }}
        >
          <canvas
            ref={mainCanvasRef}
            style={{
              display: 'block',
              width: '100%',
              height: '100%',
            }}
          />

          {/* Скрытые элементы */}
          <video
            ref={videoRef}
            style={{ display: 'none' }}
            playsInline
            muted
          />
          <canvas
            ref={hiddenCanvasRef}
            style={{ display: 'none' }}
            width={64}
            height={64}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) loadMediaFile(file);
              e.target.value = '';
            }}
          />

          {/* Ошибка */}
          {error && (
            <div
              style={{
                position: 'absolute',
                bottom: 16,
                left: 16,
                padding: '10px 14px',
                background: 'rgba(255, 60, 60, 0.15)',
                border: '1px solid rgba(255, 60, 60, 0.4)',
                borderRadius: 8,
                color: '#ffb3b3',
                fontSize: 12,
                maxWidth: 420,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
              }}
            >
              <span style={{ flex: 1 }}>{error}</span>
              <button
                onClick={() => setError('')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Подсказка Drag & Drop */}
          {dragOver && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 100,
                background: 'rgba(0, 240, 255, 0.08)',
                border: '2px dashed rgba(0, 240, 255, 0.6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                fontSize: 20,
                fontWeight: 700,
                color: '#00f0ff',
                textShadow: '0 0 20px rgba(0, 240, 255, 0.8)',
                letterSpacing: '0.05em',
              }}
            >
              Отпустите файл для загрузки
            </div>
          )}
        </div>

        {/* ----- Panel ----- */}
        <aside
          style={{
            width: 340,
            background: 'rgba(10, 12, 20, 0.75)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderLeft: '1px solid rgba(255,255,255,0.08)',
            padding: '20px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            flexShrink: 0,
          }}
        >
          {/* Детализация */}
          <PanelSection title="Детализация">
            <SliderRow
              label="Размер шрифта"
              value={fontSize}
              min={6}
              max={24}
              step={1}
              unit="px"
              onChange={setFontSize}
            />
          </PanelSection>

          {/* Коррекция */}
          <PanelSection title="Коррекция">
            <SliderRow
              label="Яркость"
              value={brightness}
              min={-100}
              max={100}
              step={1}
              onChange={setBrightness}
            />
            <SliderRow
              label="Контраст"
              value={contrast}
              min={-100}
              max={100}
              step={1}
              onChange={setContrast}
            />
          </PanelSection>

          {/* Набор символов */}
          <PanelSection title="Набор символов">
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 6,
                marginBottom: 8,
              }}
            >
              {Object.entries(CHAR_LABELS).map(([key, label]) => {
                const active = charSetKey === key && !customChars;
                return (
                  <button
                    key={key}
                    onClick={() => {
                      setCharSetKey(key);
                      setCustomChars('');
                    }}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: active
                        ? '1px solid rgba(0,240,255,0.6)'
                        : '1px solid rgba(255,255,255,0.08)',
                      background: active
                        ? 'rgba(0,240,255,0.12)'
                        : 'rgba(255,255,255,0.04)',
                      color: active ? '#00f0ff' : 'rgba(255,255,255,0.8)',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      transition: 'all 0.15s',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={customChars}
              onChange={(e) => setCustomChars(e.target.value)}
              placeholder="Свой набор символов..."
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.1)',
                background: 'rgba(255,255,255,0.04)',
                color: '#fff',
                fontSize: 13,
                outline: 'none',
                fontFamily: FONT_FAMILY,
              }}
            />
          </PanelSection>

          {/* Цветовой режим */}
          <PanelSection title="Цветовой режим">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {COLOR_MODES.map((m) => {
                const active = colorMode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setColorMode(m.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '9px 11px',
                      borderRadius: 8,
                      border: active
                        ? '1px solid rgba(0,240,255,0.5)'
                        : '1px solid rgba(255,255,255,0.06)',
                      background: active
                        ? 'rgba(0,240,255,0.08)'
                        : 'rgba(255,255,255,0.03)',
                      color: active ? '#00f0ff' : 'rgba(255,255,255,0.85)',
                      fontSize: 13,
                      fontWeight: 500,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      textAlign: 'left',
                      transition: 'all 0.15s',
                    }}
                  >
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        background: m.swatch,
                        border: '1px solid rgba(255,255,255,0.2)',
                        flexShrink: 0,
                      }}
                    />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </PanelSection>

          {/* Эффекты */}
          <PanelSection title="Эффекты">
            <ToggleRow
              label="Инверсия яркости"
              value={invert}
              onChange={setInvert}
            />
            <ToggleRow
              label="Фон под символами"
              value={showBg}
              onChange={setShowBg}
            />
          </PanelSection>

          {/* Экспорт */}
          <div
            style={{
              marginTop: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              paddingTop: 8,
            }}
          >
            <button
              onClick={exportPNG}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '12px 16px',
                borderRadius: 10,
                border: '1px solid rgba(0,240,255,0.4)',
                background:
                  'linear-gradient(135deg, rgba(0,240,255,0.15), rgba(255,0,127,0.15))',
                color: '#fff',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: 'inherit',
                transition: 'all 0.15s',
              }}
            >
              <Download size={16} /> Скачать PNG
            </button>
            <button
              onClick={copyText}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '12px 16px',
                borderRadius: 10,
                border: copied
                  ? '1px solid rgba(74,222,128,0.6)'
                  : '1px solid rgba(255,255,255,0.15)',
                background: copied
                  ? 'rgba(74,222,128,0.15)'
                  : 'rgba(255,255,255,0.05)',
                color: copied ? '#4ade80' : '#fff',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: 'inherit',
                transition: 'all 0.2s',
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Скопировано!' : 'Копировать текст'}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}