/**
 * ============================================================================
 * REDONE V5.0 — BUSCADOR FLOTANTE RÁPIDO DE INVENTARIO (COTIZAR / RECEPCIÓN / POS)
 * Archivo: js/services/inventoryQuickPicker.js
 * ============================================================================
 * - Botón flotante reubicable por arrastre (guarda posición en localStorage) y
 *   ubicado más arriba por defecto para no tapar la barra inferior en móvil.
 * - Se mantiene persistente al navegar entre rutas (#cotizador, #recepcion, #pos)
 *   y se muestra automáticamente cuando la ruta actual está habilitada.
 * - Búsqueda en vivo por palabras en cualquier orden (código, nombre, categoría
 *   o compatibilidad), mostrando precio público y existencias en MXN.
 */

import { storageAdapter, STORES } from './storageAdapter.js';
import { formatMXN } from './orderService.js';

const PICKER_STYLE_ID = 'redone-inv-quick-picker-styles-v2';
const PICKER_ROOT_ID = 'redone-inv-quick-picker-root';
const STORAGE_POS_KEY = 'redone_inv_quick_picker_pos_v1';

let activeConfig = null;
let cachedItems = [];
let currentQuery = '';
let isVisibleOnCurrentRoute = false;
let globalListenersAttached = false;

function ensurePickerStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(PICKER_STYLE_ID)) return;

  const styleEl = document.createElement('style');
  styleEl.id = PICKER_STYLE_ID;
  styleEl.textContent = `
    #${PICKER_ROOT_ID} {
      position: fixed;
      right: 1rem;
      bottom: 6.25rem;
      z-index: 9980;
      touch-action: none;
    }
    #${PICKER_ROOT_ID}.is-hidden-route {
      display: none;
    }
    .inv-qp-fab {
      width: 3.15rem;
      height: 3.15rem;
      border-radius: 0.95rem;
      border: 1px solid var(--theme-accent);
      background: var(--theme-accent);
      color: #ffffff;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.38);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1.15rem;
      cursor: grab;
      user-select: none;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
    }
    .inv-qp-fab.is-dragging {
      cursor: grabbing;
      transform: scale(1.05);
      box-shadow: 0 18px 36px rgba(0, 0, 0, 0.52);
    }
    .inv-qp-fab:hover {
      box-shadow: 0 16px 34px rgba(0, 0, 0, 0.45);
    }
    .inv-qp-backdrop {
      position: fixed;
      inset: 0;
      z-index: 9995;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
      background: rgba(0, 0, 0, 0.78);
      backdrop-filter: blur(4px);
      touch-action: auto;
    }
    .inv-qp-backdrop.hidden {
      display: none;
    }
    .inv-qp-card {
      width: 100%;
      max-width: 34rem;
      max-height: 86vh;
      border-radius: 1.15rem;
      background: var(--bg-card);
      border: 1px solid var(--border-subtle);
      color: var(--text-primary);
      padding: 0.95rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
    }
    .inv-qp-list {
      overflow-y: auto;
      max-height: 55vh;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding-right: 0.15rem;
    }
    .inv-qp-item {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.65rem;
      padding: 0.65rem 0.75rem;
      border-radius: 0.8rem;
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      color: var(--text-primary);
      text-align: left;
      cursor: pointer;
    }
    .inv-qp-item:hover:not(:disabled) {
      border-color: var(--theme-accent);
      background: var(--theme-accent-soft);
    }
    .inv-qp-item:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .inv-qp-tag {
      display: inline-flex;
      align-items: center;
      padding: 0.1rem 0.45rem;
      border-radius: 9999px;
      font-size: 0.65rem;
      font-weight: 800;
      background: var(--theme-accent-soft);
      color: var(--theme-accent);
    }
  `;
  document.head.appendChild(styleEl);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function classifyPartKind(item = {}) {
  const text = `${item.categoria || ''} ${item.nombre || ''}`.toUpperCase();
  if (text.includes('OLED') || text.includes('AMOLED')) {
    return { kind: 'OLED', label: 'Pantalla OLED' };
  }
  if (text.includes('INCELL') || text.includes('INCEL') || text.includes('LCD') || text.includes('DISPLAY')) {
    return { kind: 'INCELL', label: 'Pantalla INCELL / Display' };
  }
  if (text.includes('CENTRO DE CARGA') || text.includes('PIN DE CARGA') || text.includes('CARGA')) {
    return { kind: 'CARGA', label: 'Centro de Carga' };
  }
  return { kind: 'EXTRA', label: 'Pieza / Accesorio / Extra' };
}

function normalizeRow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const codigo = String(raw.codigoNumerico || raw.codigo || raw.sku || '').trim();
  const nombre = String(raw.nombre || raw.name || raw.titulo || raw.pieza || '').trim();
  if (!id && !nombre) return null;

  const stock = Math.max(
    0,
    Number(raw.stock ?? raw.cantidad ?? raw.existencia ?? raw.qty ?? 0) || 0
  );
  const precioPublico = Math.max(
    0,
    Number(raw.precioPublico ?? raw.precioVenta ?? raw.precio ?? 0) || 0
  );
  const costoCompra = Math.max(
    0,
    Number(raw.costoCompra ?? raw.costo ?? precioPublico) || 0
  );

  return {
    id: id || codigo || nombre,
    codigo,
    nombre: nombre || codigo || id,
    stock,
    precioPublico: precioPublico > 0 ? precioPublico : costoCompra,
    costoCompra,
    categoria: String(raw.categoria || raw.category || '').trim(),
    compatibilidad: String(raw.compatibilidad || raw.modelo || '').trim()
  };
}

async function refreshInventoryCache() {
  try {
    const rows = await storageAdapter.getAll(STORES.INVENTORY);
    cachedItems = (Array.isArray(rows) ? rows : []).map(normalizeRow).filter(Boolean);
  } catch (_) {
    cachedItems = [];
  }
  return cachedItems;
}

export async function adjustInventoryStockById(inventoryId, delta) {
  const cleanId = String(inventoryId || '').trim();
  const numericDelta = Number(delta) || 0;
  if (!cleanId || numericDelta === 0) return;

  const rows = await storageAdapter.getAll(STORES.INVENTORY);
  if (!Array.isArray(rows)) return;

  const idx = rows.findIndex((r) => String(r?.id || '').trim() === cleanId);
  if (idx === -1) return;

  const target = { ...rows[idx] };
  const current = Math.max(
    0,
    Number(target.stock ?? target.cantidad ?? target.existencia ?? 0) || 0
  );
  const next = Math.max(0, current + numericDelta);

  if ('stock' in target || target.cantidad === undefined) target.stock = next;
  if ('cantidad' in target) target.cantidad = next;
  if ('existencia' in target) target.existencia = next;

  await storageAdapter.saveItem(STORES.INVENTORY, target);
}

function getRootContainer() {
  if (typeof document === 'undefined') return null;
  let root = document.getElementById(PICKER_ROOT_ID);
  if (!root) {
    root = document.createElement('div');
    root.id = PICKER_ROOT_ID;
    document.body.appendChild(root);
  }
  return root;
}

function applySavedOrDefaultPosition(root) {
  if (!root) return;
  try {
    const rawPos = localStorage.getItem(STORAGE_POS_KEY);
    if (rawPos) {
      const parsed = JSON.parse(rawPos);
      if (typeof parsed?.left === 'number' && typeof parsed?.top === 'number') {
        const maxLeft = Math.max(8, window.innerWidth - 62);
        const maxTop = Math.max(8, window.innerHeight - 62);
        const clampedLeft = Math.min(maxLeft, Math.max(8, parsed.left));
        const clampedTop = Math.min(maxTop, Math.max(8, parsed.top));
        root.style.left = `${clampedLeft}px`;
        root.style.top = `${clampedTop}px`;
        root.style.right = 'auto';
        root.style.bottom = 'auto';
        return;
      }
    }
  } catch (_) {}

  root.style.left = 'auto';
  root.style.top = 'auto';
  root.style.right = '1rem';
  root.style.bottom = '6.25rem';
}

function savePosition(left, top) {
  try {
    localStorage.setItem(
      STORAGE_POS_KEY,
      JSON.stringify({ left: Math.round(left), top: Math.round(top) })
    );
  } catch (_) {}
}

function syncVisibilityWithHash() {
  const root = document.getElementById(PICKER_ROOT_ID);
  if (!root) return;

  const hash = String(window.location.hash || '').toLowerCase();
  const routeName = hash.replace(/^#/, '').split('?')[0];
  const allowedRoutes = ['cotizador', 'recepcion', 'pos'];

  if (allowedRoutes.includes(routeName)) {
    isVisibleOnCurrentRoute = true;
    root.classList.remove('is-hidden-route');
    applySavedOrDefaultPosition(root);
  } else {
    isVisibleOnCurrentRoute = false;
    root.classList.add('is-hidden-route');
    closeInventoryQuickPicker();
  }
}

function attachGlobalNavigationListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  window.addEventListener('hashchange', () => {
    setTimeout(syncVisibilityWithHash, 30);
  });

  window.addEventListener('resize', () => {
    const root = document.getElementById(PICKER_ROOT_ID);
    if (root && isVisibleOnCurrentRoute) {
      applySavedOrDefaultPosition(root);
    }
  });
}

function attachDragBehavior(root, fab) {
  if (!root || !fab) return;

  let dragging = false;
  let movedEnough = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  fab.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const rect = root.getBoundingClientRect();
    dragging = true;
    movedEnough = false;
    startX = e.clientX;
    startY = e.clientY;
    origLeft = rect.left;
    origTop = rect.top;
    fab.classList.add('is-dragging');
    try {
      fab.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  fab.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.hypot(dx, dy) > 6) {
      movedEnough = true;
    }
    if (!movedEnough) return;

    const maxLeft = Math.max(8, window.innerWidth - rectWidth(root) - 8);
    const maxTop = Math.max(8, window.innerHeight - rectHeight(root) - 8);
    const nextLeft = Math.min(maxLeft, Math.max(8, origLeft + dx));
    const nextTop = Math.min(maxTop, Math.max(8, origTop + dy));

    root.style.left = `${nextLeft}px`;
    root.style.top = `${nextTop}px`;
    root.style.right = 'auto';
    root.style.bottom = 'auto';
  });

  const finishDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    fab.classList.remove('is-dragging');
    try {
      fab.releasePointerCapture(e.pointerId);
    } catch (_) {}

    if (movedEnough) {
      const rect = root.getBoundingClientRect();
      savePosition(rect.left, rect.top);
      fab.dataset.suppressClick = '1';
      setTimeout(() => {
        delete fab.dataset.suppressClick;
      }, 60);
    }
  };

  fab.addEventListener('pointerup', finishDrag);
  fab.addEventListener('pointercancel', finishDrag);

  fab.addEventListener('click', (e) => {
    if (fab.dataset.suppressClick === '1') {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    openInventoryQuickPicker();
  });
}

function rectWidth(el) {
  return el?.getBoundingClientRect()?.width || 52;
}

function rectHeight(el) {
  return el?.getBoundingClientRect()?.height || 52;
}

function renderResults() {
  const root = getRootContainer();
  const listEl = root?.querySelector('#inv-qp-results');
  if (!listEl) return;

  const terms = currentQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const filtered = cachedItems.filter((it) => {
    if (terms.length === 0) return true;
    const hay = [it.codigo, it.nombre, it.categoria, it.compatibilidad]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return terms.every((term) => hay.includes(term));
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="rounded-xl border p-4 text-center text-xs" style="background:var(--bg-input);border-color:var(--border-subtle);color:var(--text-muted);">
        Sin artículos coincidentes en inventario.
      </div>
    `;
    return;
  }

  const requireStock = Boolean(activeConfig?.requireStock);

  listEl.innerHTML = filtered
    .slice(0, 40)
    .map((it) => {
      const cls = classifyPartKind(it);
      const outOfStock = requireStock && it.stock <= 0;
      const actionLabel = activeConfig?.actionLabel || '+ Agregar';

      return `
        <button
          type="button"
          class="inv-qp-item"
          data-qp-pick="${escapeHtml(it.id)}"
          ${outOfStock ? 'disabled' : ''}
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              ${it.codigo ? `<span class="badge badge-folio font-mono text-[10px]">#${escapeHtml(it.codigo)}</span>` : ''}
              <span class="inv-qp-tag">${escapeHtml(cls.label)}</span>
              <span class="text-[11px] font-mono font-bold ${it.stock > 0 ? 'text-emerald-500' : 'text-amber-500'}">
                Stock: ${it.stock}
              </span>
            </div>
            <div class="text-xs font-black mt-1 truncate" style="color:var(--text-primary);">
              ${escapeHtml(it.nombre)}
            </div>
            ${
              it.compatibilidad
                ? `<div class="text-[11px] truncate" style="color:var(--text-muted);">${escapeHtml(it.compatibilidad)}</div>`
                : ''
            }
          </div>

          <div class="text-right shrink-0">
            <div class="text-xs font-black font-mono text-emerald-500">
              ${escapeHtml(formatMXN(it.precioPublico))}
            </div>
            <div class="text-[11px] font-extrabold theme-text mt-0.5">
              ${outOfStock ? 'Sin stock' : escapeHtml(actionLabel)}
            </div>
          </div>
        </button>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-qp-pick]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-qp-pick');
      const picked = cachedItems.find((x) => x.id === id);
      if (!picked || !activeConfig?.onSelect) return;

      const cls = classifyPartKind(picked);
      await activeConfig.onSelect({
        ...picked,
        kind: cls.kind,
        kindLabel: cls.label
      });
      closeInventoryQuickPicker();
    });
  });
}

export async function openInventoryQuickPicker() {
  if (!activeConfig) return;
  await refreshInventoryCache();
  currentQuery = '';

  const root = getRootContainer();
  const modal = root?.querySelector('#inv-qp-modal');
  const sub = root?.querySelector('#inv-qp-sub');
  const input = root?.querySelector('#inv-qp-input');

  if (sub) sub.textContent = activeConfig.subtitle || 'Buscar pieza o accesorio y agregar';
  if (modal) modal.classList.remove('hidden');
  if (input) {
    input.value = '';
    renderResults();
    setTimeout(() => input.focus(), 40);
  }
}

export function closeInventoryQuickPicker() {
  const root = getRootContainer();
  const modal = root?.querySelector('#inv-qp-modal');
  if (modal) modal.classList.add('hidden');
  currentQuery = '';
}

export function mountInventoryQuickPicker(config = {}) {
  ensurePickerStyles();
  attachGlobalNavigationListeners();
  activeConfig = config;

  const root = getRootContainer();
  if (!root) return;

  root.innerHTML = `
    <button
      type="button"
      id="inv-qp-fab"
      class="inv-qp-fab"
      title="${escapeHtml(config.fabTitle || 'Buscar en Inventario (arrastra para mover)')}"
      aria-label="${escapeHtml(config.fabTitle || 'Buscar en Inventario')}"
    >
      <i class="fa-solid fa-boxes-stacked" aria-hidden="true"></i>
    </button>

    <div id="inv-qp-modal" class="inv-qp-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="inv-qp-title">
      <div class="inv-qp-card">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <h3 id="inv-qp-title" class="text-sm font-black truncate" style="margin:0;color:var(--text-primary);">
              <i class="fa-solid fa-magnifying-glass theme-text mr-1" aria-hidden="true"></i>
              Inventario Rápido
            </h3>
            <p id="inv-qp-sub" class="text-xs truncate" style="margin:0.1rem 0 0;color:var(--text-muted);"></p>
          </div>
          <button type="button" id="inv-qp-close" class="btn btn-secondary btn-sm shrink-0">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            <span>Cerrar</span>
          </button>
        </div>

        <input
          type="search"
          id="inv-qp-input"
          class="form-input text-xs font-bold"
          placeholder="Buscar por código, case, cargador, cable, audífonos, OLED..."
          autocomplete="off"
        />

        <div id="inv-qp-results" class="inv-qp-list"></div>
      </div>
    </div>
  `;

  const fab = root.querySelector('#inv-qp-fab');
  attachDragBehavior(root, fab);
  applySavedOrDefaultPosition(root);
  syncVisibilityWithHash();

  root.querySelector('#inv-qp-close')?.addEventListener('click', closeInventoryQuickPicker);
  root.querySelector('#inv-qp-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeInventoryQuickPicker();
  });
  root.querySelector('#inv-qp-input')?.addEventListener('input', (e) => {
    currentQuery = e.target.value || '';
    renderResults();
  });
}

export function unmountInventoryQuickPicker() {
  const root = document.getElementById(PICKER_ROOT_ID);
  if (root) {
    root.classList.add('is-hidden-route');
    closeInventoryQuickPicker();
  }
}
