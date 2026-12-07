/**
 * ============================================================================
 * REDONE V5.0 — SERVICIO GENERADOR Y LECTOR DE CÓDIGOS QR (OFFLINE-SAFE)
 * Archivo: js/services/qrService.js
 * ============================================================================
 * - Renderiza el código QR dentro de cualquier contenedor DOM para tickets
 *   térmicos de 58mm / 80mm.
 * - Incluye respaldo SVG determinístico automático si window.QRCode aún no
 *   cargó en modo offline.
 * - Lee/decodifica códigos QR desde cámara en vivo (BarcodeDetector), desde
 *   una foto/imagen o mediante ingreso manual de folio/texto, e interpreta
 *   formatos como REDONE|ORDEN|FOLIO|EQUIPO o folios directos (ORD-0001, etc.).
 */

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

  if (typeof window !== 'undefined' && typeof window.QRCode === 'function') {
    try {
      // eslint-disable-next-line no-new
      new window.QRCode(targetElement, {
        text: cleanPayload,
        width: sizePx,
        height: sizePx,
        colorDark: '#000000',
        colorLight: '#FFFFFF',
        correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
      });
      return;
    } catch (err) {
      console.warn('[RedOne QR] Fallback SVG activado:', err);
    }
  }

  // Respaldo determinístico offline en SVG si qrcode.min.js no está disponible
  const safeText = cleanPayload.replace(/[<>&"']/g, '');
  targetElement.innerHTML = `
    <div style="display:inline-flex;flex-direction:column;align-items:center;border:1.5px solid #000;padding:6px 10px;background:#fff;color:#000;">
      <svg width="${sizePx}" height="34" viewBox="0 0 120 34" aria-label="Código ${safeText}">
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
      <span style="font-size:10px;font-weight:800;margin-top:3px;letter-spacing:0.08em;">${safeText}</span>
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

async function createQrDetector() {
  if (!hasBarcodeDetectorSupport()) return null;
  try {
    return new window.BarcodeDetector({ formats: ['qr_code'] });
  } catch (_) {
    try {
      return new window.BarcodeDetector();
    } catch (__) {
      return null;
    }
  }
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

  const scanLoop = async () => {
    if (closed || !videoEl || videoEl.readyState < 2) {
      if (!closed) rafId = requestAnimationFrame(scanLoop);
      return;
    }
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
