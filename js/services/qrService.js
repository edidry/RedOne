/**
 * ============================================================================
 * REDONE V5.1 — SERVICIO GENERADOR Y LECTOR DE CÓDIGOS QR (OFFLINE-SAFE)
 * Archivo: js/services/qrService.js
 * ============================================================================
 * - Renderiza el código QR dentro de cualquier contenedor DOM para tickets
 *   térmicos de 58mm / 80mm.
 * - El QR se dibuja como SVG vectorial con módulos de tamaño entero y zona
 *   blanca alrededor: sale nítido en impresora térmica y se escanea mejor
 *   (antes se dibujaba como imagen en píxeles y se veía borroso/entrecortado).
 * - Incluye respaldo automático (imagen de la librería, y como último recurso
 *   un recuadro con el folio) si window.QRCode no cargó en modo offline.
 * - Lee/decodifica códigos QR desde cámara en vivo (BarcodeDetector), desde
 *   una foto/imagen o mediante ingreso manual de folio/texto, e interpreta
 *   formatos como REDONE|ORDEN|FOLIO|EQUIPO o folios directos (ORD-0001, etc.).
 */

/**
 * Construye un SVG vectorial a partir de la matriz del QR generado por la
 * librería. Devuelve null si la librería no expone la matriz.
 * @param {object} qrInstance instancia de window.QRCode
 * @param {number} sizePx tamaño deseado en px (se ajusta a múltiplo entero)
 * @returns {string|null}
 */
function buildCrispQrSvg(qrInstance, sizePx) {
  // _oQRCode es la matriz interna de qrcodejs; se valida por si cambia la librería
  const model = qrInstance && qrInstance._oQRCode;
  if (!model || typeof model.getModuleCount !== 'function' || typeof model.isDark !== 'function') {
    return null;
  }

  const count = model.getModuleCount();
  if (!count || count < 1) return null;

  const quiet = 3; // zona blanca (en módulos) alrededor del QR
  const total = count + quiet * 2;
  const pxPerModule = Math.max(3, Math.round(sizePx / total));
  const finalPx = pxPerModule * total;

  let path = '';
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (model.isDark(r, c)) {
        path += `M${c + quiet} ${r + quiet}h1v1h-1z`;
      }
    }
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg"
         width="${finalPx}" height="${finalPx}"
         viewBox="0 0 ${total} ${total}"
         shape-rendering="crispEdges"
         role="img" aria-label="Código QR"
         style="display:block;margin:0 auto;max-width:100%;height:auto;background:#FFFFFF;">
      <rect width="${total}" height="${total}" fill="#FFFFFF"/>
      <path d="${path}" fill="#000000"/>
    </svg>
  `;
}

/**
 * Renderiza un código QR dentro del elemento indicado
 * @param {HTMLElement} targetElement
 * @param {string} payloadText
 * @param {number} sizePx
 */
export function renderQRCodeInto(targetElement, payloadText, sizePx = 112) {
  if (!targetElement) return;
  const cleanPayload = String(payloadText || 'REDONE').trim();
  targetElement.innerHTML = '';
  targetElement.style.lineHeight = '0';

  if (typeof window !== 'undefined' && typeof window.QRCode === 'function') {
    const correctLevel = window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0;

    // 1) Preferido: SVG vectorial nítido (módulos enteros + zona blanca)
    try {
      const tmp = document.createElement('div');
      // eslint-disable-next-line new-cap
      const tmpQr = new window.QRCode(tmp, {
        text: cleanPayload,
        width: 256,
        height: 256,
        colorDark: '#000000',
        colorLight: '#FFFFFF',
        correctLevel
      });
      const svgHtml = buildCrispQrSvg(tmpQr, sizePx);
      if (svgHtml) {
        targetElement.innerHTML = svgHtml;
        return;
      }
    } catch (err) {
      console.warn('[RedOne QR] No se pudo generar SVG vectorial, usando imagen:', err);
    }

    // 2) Respaldo: imagen generada por la librería (con ajustes para impresión)
    try {
      targetElement.innerHTML = '';
      // eslint-disable-next-line no-new
      new window.QRCode(targetElement, {
        text: cleanPayload,
        width: sizePx,
        height: sizePx,
        colorDark: '#000000',
        colorLight: '#FFFFFF',
        correctLevel
      });
      targetElement.style.padding = '6px';
      targetElement.style.background = '#FFFFFF';
      targetElement.querySelectorAll('img').forEach((img) => {
        img.style.imageRendering = 'pixelated';
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
      });
      return;
    } catch (err) {
      console.warn('[RedOne QR] Fallback SVG activado:', err);
    }
  } else {
    console.error(
      '[RedOne QR] window.QRCode no está cargado. El respaldo NO es un QR escaneable; revisa que qrcode.min.js cargue.'
    );
  }

  // Último respaldo offline: recuadro con el folio (NO es un QR real, no se puede escanear)
  const safeText = cleanPayload.replace(/[<>&"']/g, '');
  targetElement.setAttribute('data-qr-fallback', 'true');
  targetElement.innerHTML = `
    <div style="display:inline-flex;flex-direction:column;align-items:center;border:1.5px solid #000;padding:6px 10px;background:#fff;color:#000;max-width:100%;box-sizing:border-box;line-height:1.2;">
      <svg width="${sizePx}" height="34" viewBox="0 0 120 34" style="max-width:100%;" aria-label="Código ${safeText}">
        <rect x="2" y="2" width="4" height="30" fill="#000"/>
        <rect x="9" y="2" width="2" height="30" fill="#000"/>
        <rect x="14" y="2" width="6" height="30" fill="#000"/>
        <rect x="24" y="2" width="2" height="30" fill="#000"/>
        <rect x="30" y="2" width="5" height="30" fill="#000"/>
        <rect x="39" y="2" width="3" height="30" fill="#000"/>
        <rect x="46" y="2" width="6" height="30" fill="#000"/>
        <rect x="56" y="2" width="2" height="30" fill="#000"/>
        <rect x="62" y="2" width="4" height="30" fill="#000"/>
        <rect x="70" y="2" width="6" height="30" fill="#000"/>
        <rect x="80" y="2" width="2" height="30" fill="#000"/>
        <rect x="86" y="2" width="5" height="30" fill="#000"/>
        <rect x="95" y="2" width="3" height="30" fill="#000"/>
        <rect x="102" y="2" width="6" height="30" fill="#000"/>
        <rect x="112" y="2" width="4" height="30" fill="#000"/>
      </svg>
      <span style="font-size:10px;font-weight:800;margin-top:3px;letter-spacing:0.08em;word-break:break-all;">${safeText}</span>
    </div>
  `;
}

/**
 * Interpreta el contenido leído de un código QR o folio escrito manualmente.
 * Soporta formatos tipo "REDONE|ORDEN|ORD-0001|Moto G15", "REDONE|VENTA|VTA-0001|...",
 * "REDONE|COT|COT-0001", URLs con folio o un folio/texto directo.
 * @param {string} rawText
 * @returns {{ raw: string, kind: 'ORDER'|'SALE'|'QUOTE'|'UNKNOWN', folio: string, device: string, extra: string }}
 */
export function parseRedOneQrPayload(rawText) {
  const raw = String(rawText || '').trim();
  if (!raw) {
    return { raw: '', kind: 'UNKNOWN', folio: '', device: '', extra: '' };
  }

  const parts = raw.split('|').map((p) => p.trim());
  if (parts.length >= 3 && parts[0].toUpperCase() === 'REDONE') {
    const tag = parts[1].toUpperCase();
    const folio = parts[2] || '';
    const device = parts[3] || '';
    const extra = parts.slice(4).join(' | ');

    if (tag === 'ORDEN' || tag === 'ORDER') {
      return { raw, kind: 'ORDER', folio, device, extra };
    }
    if (tag === 'VENTA' || tag === 'SALE') {
      return { raw, kind: 'SALE', folio, device, extra };
    }
    if (tag === 'COT' || tag === 'QUOTE') {
      return { raw, kind: 'QUOTE', folio, device, extra };
    }
    return { raw, kind: 'UNKNOWN', folio, device, extra };
  }

  const folioMatch = raw.match(/\b(ORD-\d+|VTA-\d+|COT-\d+)\b/i);
  if (folioMatch) {
    const matched = folioMatch[1].toUpperCase();
    const kind = matched.startsWith('ORD-')
      ? 'ORDER'
      : matched.startsWith('VTA-')
        ? 'SALE'
        : 'QUOTE';
    return { raw, kind, folio: matched, device: '', extra: '' };
  }

  return { raw, kind: 'UNKNOWN', folio: raw, device: '', extra: '' };
}

function hasBarcodeDetectorSupport() {
  return typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function';
}

// Se crea una sola vez y se reutiliza (antes se creaba uno nuevo en cada cuadro de video)
let cachedQrDetector;

async function createQrDetector() {
  if (cachedQrDetector !== undefined) return cachedQrDetector;
  if (!hasBarcodeDetectorSupport()) {
    cachedQrDetector = null;
    return null;
  }
  try {
    cachedQrDetector = new window.BarcodeDetector({ formats: ['qr_code'] });
  } catch (_) {
    try {
      cachedQrDetector = new window.BarcodeDetector();
    } catch (__) {
      cachedQrDetector = null;
    }
  }
  return cachedQrDetector;
}

/**
 * Intenta detectar un código QR dentro de una imagen/canvas/video usando BarcodeDetector.
 * @param {HTMLVideoElement|HTMLImageElement|HTMLCanvasElement|ImageBitmap} source
 * @returns {Promise<string|null>}
 */
export async function detectQrFromElement(source) {
  const detector = await createQrDetector();
  if (!detector || !source) return null;
  try {
    const codes = await detector.detect(source);
    if (Array.isArray(codes) && codes.length > 0) {
      const val = String(codes[0].rawValue || '').trim();
      if (val) return val;
    }
  } catch (_) {
    // Ignora errores transitorios de frame
  }
  return null;
}

/**
 * Lee un código QR desde un archivo de imagen (File/Blob), por ejemplo una foto tomada con cámara.
 * @param {File|Blob} file
 * @returns {Promise<string|null>}
 */
export async function scanQrFromImageFile(file) {
  if (!file) return null;
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      const found = await detectQrFromElement(bitmap);
      if (typeof bitmap.close === 'function') bitmap.close();
      if (found) return found;
    } catch (_) {
      // Intenta con HTMLImageElement como respaldo
    }
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const found = await detectQrFromElement(img);
        resolve(found);
      };
      img.onerror = () => resolve(null);
      img.src = String(reader.result || '');
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function escapeAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Abre un modal lector de QR con cámara en vivo (si está disponible),
 * captura de foto/archivo de imagen y entrada manual por folio/código.
 * @param {{ onDecoded?: (parsed: ReturnType<typeof parseRedOneQrPayload>, raw: string) => void }} [options]
 */
export function openQrScannerModal(options = {}) {
  if (typeof document === 'undefined') return;
  const onDecoded = typeof options.onDecoded === 'function' ? options.onDecoded : null;

  const modalRoot = document.getElementById('ticket-modal-root') || document.body;
  const existing = document.getElementById('redone-qr-scanner-overlay');
  if (existing) existing.remove();

  let stream = null;
  let rafId = null;
  let closed = false;
  let lastScanTs = 0;

  const stopCamera = () => {
    closed = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch (_) {}
      });
      stream = null;
    }
  };

  const overlay = document.createElement('div');
  overlay.id = 'redone-qr-scanner-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Lector de código QR RedOne');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9995;background:rgba(9,12,18,0.86);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;';

  overlay.innerHTML = `
    <div class="card w-full max-w-md space-y-4" style="max-height:92vh;overflow-y:auto;">
      <div class="flex items-center justify-between gap-2 border-b pb-3">
        <div class="flex items-center gap-2">
          <i class="fa-solid fa-qrcode theme-text" aria-hidden="true"></i>
          <h2 class="text-sm font-black" style="margin:0;color:var(--text-primary);">Escanear Código QR</h2>
        </div>
        <button type="button" id="btn-qr-scanner-close" class="btn btn-danger btn-sm btn-icon-only" aria-label="Cerrar lector QR">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </div>

      <div id="qr-camera-box" class="rounded-xl border overflow-hidden relative" style="background:#000;border-color:var(--border-subtle);min-height:210px;display:flex;align-items:center;justify-content:center;">
        <video id="qr-scanner-video" playsinline muted style="width:100%;max-height:260px;object-fit:cover;display:none;"></video>
        <div id="qr-camera-status" class="p-4 text-center space-y-1.5" style="color:#CBD5E1;">
          <i class="fa-solid fa-camera text-xl" aria-hidden="true"></i>
          <p class="text-xs font-bold" style="margin:0;">Preparando cámara...</p>
          <p class="text-[11px]" style="margin:0;color:#94A3B8;">Apunta al código QR del ticket o etiqueta trasera del equipo.</p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label class="btn btn-secondary btn-sm w-full cursor-pointer" style="margin:0;">
          <i class="fa-solid fa-image" aria-hidden="true"></i>
          <span>Tomar / Elegir Foto QR</span>
          <input type="file" id="qr-file-input" accept="image/*" capture="environment" class="hidden" />
        </label>
        <button type="button" id="btn-qr-retry-cam" class="btn btn-secondary btn-sm w-full">
          <i class="fa-solid fa-rotate" aria-hidden="true"></i>
          <span>Reiniciar Cámara</span>
        </button>
      </div>

      <div class="rounded-xl border p-3 space-y-2" style="background:var(--bg-input);border-color:var(--border-subtle);">
        <label for="qr-manual-input" class="form-label">
          <span>Folio o código QR manual</span>
        </label>
        <div class="flex gap-2">
          <input
            type="text"
            id="qr-manual-input"
            placeholder="Ej. ORD-0001 o REDONE|ORDEN|ORD-0001|..."
            class="form-input form-input-mono text-xs font-bold"
            autocomplete="off"
          />
          <button type="button" id="btn-qr-apply-manual" class="btn btn-primary btn-sm shrink-0">
            Buscar
          </button>
        </div>
      </div>
    </div>
  `;

  modalRoot.appendChild(overlay);

  const videoEl = overlay.querySelector('#qr-scanner-video');
  const statusEl = overlay.querySelector('#qr-camera-status');
  const manualInput = overlay.querySelector('#qr-manual-input');
  const fileInput = overlay.querySelector('#qr-file-input');

  const setStatus = (title, sub = '') => {
    if (!statusEl) return;
    statusEl.style.display = 'block';
    statusEl.innerHTML = `
      <p class="text-xs font-bold" style="margin:0;color:#F8FAFC;">${escapeAttr(title)}</p>
      ${sub ? `<p class="text-[11px]" style="margin:0;color:#94A3B8;">${escapeAttr(sub)}</p>` : ''}
    `;
  };

  const emitCode = (rawVal) => {
    const clean = String(rawVal || '').trim();
    if (!clean) return;
    const parsed = parseRedOneQrPayload(clean);
    stopCamera();
    overlay.remove();
    if (onDecoded) {
      onDecoded(parsed, clean);
    } else if (window.RedOne?.toast) {
      window.RedOne.toast(`QR leído: ${parsed.folio || clean}`, 'success');
    }
  };

  const scanLoop = async (ts) => {
    if (closed || !videoEl || videoEl.readyState < 2) {
      if (!closed) rafId = requestAnimationFrame(scanLoop);
      return;
    }
    // Analiza como máximo ~8 veces por segundo para no saturar el teléfono
    const now = typeof ts === 'number' ? ts : performance.now();
    if (now - lastScanTs < 120) {
      rafId = requestAnimationFrame(scanLoop);
      return;
    }
    lastScanTs = now;

    const found = await detectQrFromElement(videoEl);
    if (found) {
      emitCode(found);
      return;
    }
    if (!closed) {
      rafId = requestAnimationFrame(scanLoop);
    }
  };

  const startCamera = async () => {
    if (closed) return;
    stopCamera();
    closed = false;

    const canStream =
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function';

    if (!canStream) {
      setStatus(
        'Cámara en vivo no disponible aquí',
        'Usa "Tomar / Elegir Foto QR" o escribe el folio manualmente.'
      );
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      if (closed) {
        stopCamera();
        return;
      }
      if (videoEl) {
        videoEl.srcObject = stream;
        videoEl.style.display = 'block';
        await videoEl.play().catch(() => {});
      }
      if (!hasBarcodeDetectorSupport()) {
        setStatus(
          'Cámara activa (sin lector automático en este navegador)',
          'Usa "Tomar / Elegir Foto QR" o escribe el folio.'
        );
      } else if (statusEl) {
        statusEl.style.display = 'none';
      }
      rafId = requestAnimationFrame(scanLoop);
    } catch (_) {
      setStatus(
        'No se pudo abrir la cámara',
        'Revisa permisos o usa "Tomar / Elegir Foto QR" / folio manual.'
      );
    }
  };

  const closeModal = () => {
    stopCamera();
    overlay.remove();
  };

  overlay.querySelector('#btn-qr-scanner-close')?.addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });

  overlay.querySelector('#btn-qr-retry-cam')?.addEventListener('click', () => {
    startCamera();
  });

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    setStatus('Analizando imagen...', 'Buscando código QR en la foto.');
    const found = await scanQrFromImageFile(file);
    if (found) {
      emitCode(found);
    } else {
      setStatus(
        'No se detectó un QR en la imagen',
        'Intenta acercar más el QR o escribe el folio manualmente.'
      );
    }
    e.target.value = '';
  });

  overlay.querySelector('#btn-qr-apply-manual')?.addEventListener('click', () => {
    const val = String(manualInput?.value || '').trim();
    if (!val) {
      window.RedOne?.toast?.('Escribe o pega un folio o código QR.', 'warning');
      return;
    }
    emitCode(val);
  });

  manualInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      overlay.querySelector('#btn-qr-apply-manual')?.click();
    }
  });

  startCamera();
}

export default {
  renderQRCodeInto,
  parseRedOneQrPayload,
  detectQrFromElement,
  scanQrFromImageFile,
  openQrScannerModal
};
