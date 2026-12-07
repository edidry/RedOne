/**
 * ============================================================================
 * REDONE V5.0 — RENDERIZADORES VISUALES DEL COTIZADOR (MXN)
 * Archivo: js/modules/cotizador/renderizadoresCotizador.js
 * ============================================================================
 * - Contiene los estilos del acordeón del cotizador y las funciones encargadas
 *   de dibujar las tarjetas de categoría, plataforma/gamas, servicios rápidos,
 *   lista dinámica de extras e historial de presupuestos guardados.
 */

import { formatMXN } from '../../services/orderService.js';
import {
  CATEGORIAS_EQUIPO,
  CHIPS_EXTRAS_RAPIDOS,
  SERVICIOS_LAPTOP_PC,
  SERVICIOS_IMPRESORAS,
  SERVICIOS_OTROS_EQUIPOS
} from './catalogoCotizador.js';
import { redondearMXN } from './calculosCotizador.js';

const COT_STYLE_ID = 'redone-cotizador-accordion-styles-v2';

export function asegurarEstilosCotizador() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(COT_STYLE_ID)) return;

  const styleEl = document.createElement('style');
  styleEl.id = COT_STYLE_ID;
  styleEl.textContent = `
    .cot-section-box {
      padding: 0;
      overflow: hidden;
    }
    .cot-section-toggle {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.65rem;
      padding: 0.9rem 1rem;
      background: transparent;
      border: none;
      color: var(--text-primary);
      cursor: pointer;
      text-align: left;
    }
    .cot-section-toggle:hover {
      background: var(--theme-accent-soft);
    }
    .cot-section-body {
      padding: 0.25rem 1rem 1rem 1rem;
    }
    .cot-section-box.is-collapsed .cot-section-body {
      display: none;
    }
    .cot-section-box.is-collapsed .cot-section-chevron {
      transform: rotate(-90deg);
    }
    .cot-section-summary {
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 10.5rem;
    }
  `;
  document.head.appendChild(styleEl);
}

export function escaparHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderizarTarjetasCategoria({
  container,
  activeCategory,
  onSelectCategory
}) {
  const catGrid = container.querySelector('#cot-category-cards');
  if (!catGrid) return;

  catGrid.innerHTML = CATEGORIAS_EQUIPO.map((cat) => {
    const isSelected = cat.id === activeCategory;
    return `
      <button
        type="button"
        data-select-category="${cat.id}"
        class="rounded-2xl border p-3 text-left transition-all"
        style="
          cursor:pointer;
          background:${isSelected ? 'var(--theme-accent-soft)' : 'var(--bg-input)'};
          border-color:${isSelected ? 'var(--theme-accent)' : 'var(--border-subtle)'};
        "
      >
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2">
            <span
              class="flex items-center justify-center rounded-xl shrink-0"
              style="
                width:2.15rem;
                height:2.15rem;
                background:${isSelected ? 'var(--theme-accent)' : 'var(--bg-card)'};
                color:${isSelected ? '#ffffff' : 'var(--text-primary)'};
                border:1px solid ${isSelected ? 'var(--theme-accent)' : 'var(--border-subtle)'};
                font-size:1rem;
              "
            >
              <i class="${cat.icon}" aria-hidden="true"></i>
            </span>
            <div>
              <strong class="text-xs font-black block" style="color:var(--text-primary);">${escaparHtml(cat.title)}</strong>
              <span class="text-[10px] leading-snug block" style="color:var(--text-muted);">${escaparHtml(cat.subtitle)}</span>
            </div>
          </div>
          <i
            class="fa-solid ${isSelected ? 'fa-circle-check theme-text' : 'fa-circle'} mt-0.5"
            style="${isSelected ? '' : 'color:var(--border-strong);'}"
            aria-hidden="true"
          ></i>
        </div>
      </button>
    `;
  }).join('');

  catGrid.querySelectorAll('[data-select-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextCat = btn.getAttribute('data-select-category');
      if (!nextCat || nextCat === activeCategory) return;
      onSelectCategory?.(nextCat);
    });
  });
}

export function renderizarChipsServicioGeneral({
  container,
  activeCategory,
  fundPctGeneral,
  onAfterApplyPreset
}) {
  const chipsBox = container.querySelector('#cot-gen-quick-chips');
  const titleEl = container.querySelector('#cot-gen-section-title');
  if (!chipsBox) return;

  let presets = SERVICIOS_OTROS_EQUIPOS;
  let headingText = 'Servicio para Control, Cámara, Consola u Otro Equipo';

  if (activeCategory === 'LAPTOPS_PC') {
    presets = SERVICIOS_LAPTOP_PC;
    headingText = 'Servicio de Cómputo (Mantenimiento, Piezas, SO y Software)';
  } else if (activeCategory === 'IMPRESORAS') {
    presets = SERVICIOS_IMPRESORAS;
    headingText = 'Servicio de Impresoras (Almohadillas, Mangueras, Cabezal y Tinta)';
  }

  if (titleEl) titleEl.textContent = headingText;

  chipsBox.innerHTML = presets
    .map((item, idx) => {
      const previewFondo = redondearMXN(item.costo * (fundPctGeneral / 100));
      const previewSubtotal = redondearMXN(item.costo + previewFondo + item.manoObra);
      return `
        <button
          type="button"
          data-gen-preset="${idx}"
          class="chip-btn chip-btn-sm"
        >
          <i class="fa-solid fa-bolt text-amber-400" aria-hidden="true"></i>
          <span>${escaparHtml(item.label)} (${escaparHtml(formatMXN(previewSubtotal))})</span>
        </button>
      `;
    })
    .join('');

  chipsBox.querySelectorAll('[data-gen-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-gen-preset'));
      const chosen = presets[idx];
      if (!chosen) return;

      const serviceInp = container.querySelector('#cot-gen-service');
      const costInp = container.querySelector('#cot-gen-cost');
      const laborInp = container.querySelector('#cot-gen-labor');

      if (serviceInp) serviceInp.value = chosen.label;
      if (costInp) costInp.value = chosen.costo;
      if (laborInp) laborInp.value = chosen.manoObra;

      chipsBox.querySelectorAll('[data-gen-preset]').forEach((b) => {
        b.classList.toggle('is-selected', b === btn);
      });

      onAfterApplyPreset?.();
    });
  });
}

export function renderizarPlataformasYGamas({
  container,
  platformCatalog,
  selectedPlatform,
  selectedTierId,
  onSelectPlatform,
  onSelectTier
}) {
  const platformWrap = container.querySelector('#cot-platform-cards');
  const tiersWrap = container.querySelector('#cot-tier-cards');

  if (platformWrap) {
    platformWrap.innerHTML = Object.values(platformCatalog)
      .map((plat) => {
        const isSelected = plat.id === selectedPlatform;
        return `
          <button
            type="button"
            data-select-platform="${plat.id}"
            class="rounded-2xl border p-3.5 text-left transition-all"
            style="
              cursor:pointer;
              background:${isSelected ? 'var(--theme-accent-soft)' : 'var(--bg-input)'};
              border-color:${isSelected ? 'var(--theme-accent)' : 'var(--border-subtle)'};
            "
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <span
                  class="flex items-center justify-center rounded-xl"
                  style="
                    width:2.35rem;
                    height:2.35rem;
                    background:${isSelected ? 'var(--theme-accent)' : 'var(--bg-card)'};
                    color:${isSelected ? '#ffffff' : 'var(--text-primary)'};
                    border:1px solid ${isSelected ? 'var(--theme-accent)' : 'var(--border-subtle)'};
                    font-size:1.1rem;
                  "
                >
                  <i class="${plat.icon}" aria-hidden="true"></i>
                </span>
                <div>
                  <strong class="text-sm font-black block" style="color:var(--text-primary);">${escaparHtml(plat.title)}</strong>
                  <span class="text-[11px] block" style="color:var(--text-muted);">${escaparHtml(plat.subtitle)}</span>
                </div>
              </div>
              <i
                class="fa-solid ${isSelected ? 'fa-circle-check theme-text' : 'fa-circle'}"
                style="${isSelected ? '' : 'color:var(--border-strong);'}"
                aria-hidden="true"
              ></i>
            </div>
          </button>
        `;
      })
      .join('');

    platformWrap.querySelectorAll('[data-select-platform]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const newPlat = btn.getAttribute('data-select-platform');
        if (!newPlat || newPlat === selectedPlatform) return;
        onSelectPlatform?.(newPlat);
      });
    });
  }

  if (tiersWrap) {
    const currentPlatObj = platformCatalog[selectedPlatform] || platformCatalog.ANDROID;
    tiersWrap.innerHTML = currentPlatObj.tiers
      .map((tier) => {
        const isSelected = tier.id === selectedTierId;
        return `
          <button
            type="button"
            data-select-tier="${tier.id}"
            class="rounded-2xl border p-3 text-left flex flex-col justify-between gap-2 transition-all"
            style="
              cursor:pointer;
              background:${isSelected ? 'var(--theme-accent-soft)' : 'var(--bg-input)'};
              border-color:${isSelected ? 'var(--theme-accent)' : 'var(--border-subtle)'};
            "
          >
            <div class="flex items-start justify-between gap-2">
              <strong class="text-xs font-black leading-snug" style="color:var(--text-primary);">${escaparHtml(tier.name)}</strong>
              <span class="badge badge-folio font-mono shrink-0" style="border-color:${isSelected ? 'var(--theme-accent)' : 'var(--border-subtle)'};">
                ${escaparHtml(formatMXN(tier.labor))}
              </span>
            </div>
            <span class="text-[11px] leading-snug block" style="color:var(--text-muted);">${escaparHtml(tier.examples)}</span>
          </button>
        `;
      })
      .join('');

    tiersWrap.querySelectorAll('[data-select-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const newTierId = btn.getAttribute('data-select-tier');
        if (!newTierId) return;
        onSelectTier?.(newTierId);
      });
    });
  }
}

export function renderizarListaExtras({
  container,
  extrasList,
  showInternalCosts,
  onChange
}) {
  const extrasWrap = container.querySelector('#cot-unlimited-extras-list');
  const addBtnCount = container.querySelector('#cot-add-extra-count');
  if (addBtnCount) {
    addBtnCount.textContent = `(${extrasList.length})`;
  }
  if (!extrasWrap) return;

  if (extrasList.length === 0) {
    extrasWrap.innerHTML = `
      <div class="rounded-xl border p-4 text-center" style="background:var(--bg-input);border-color:var(--border-subtle);border-style:dashed;">
        <p class="text-xs" style="margin:0;color:var(--text-muted);">
          Sin extras agregados. Pulsa <strong style="color:var(--text-primary);">+ Agregar Otro Extra (0)</strong> para añadir piezas, software o servicios adicionales.
        </p>
      </div>
    `;
    return;
  }

  extrasWrap.innerHTML = extrasList
    .map((item, idx) => {
      const itemTotalBruto = redondearMXN(
        redondearMXN(item.costoRefaccion) + redondearMXN(item.manoObra)
      );
      return `
        <div class="rounded-2xl border p-3.5 space-y-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
          <div class="flex items-center justify-between gap-2 border-b pb-2" style="border-color:var(--border-subtle);">
            <div class="flex items-center gap-2">
              <span class="badge badge-folio font-mono" style="border-color:var(--theme-accent);color:var(--text-primary);">
                Extra #${idx + 1}
              </span>
              <span class="text-xs font-mono font-bold text-sky-400">
                Subtotal: ${escaparHtml(formatMXN(itemTotalBruto))}
              </span>
            </div>
            <button
              type="button"
              data-extra-remove="${idx}"
              class="btn btn-danger btn-sm"
            >
              <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
              <span>Quitar</span>
            </button>
          </div>

          <div class="chip-group">
            ${CHIPS_EXTRAS_RAPIDOS.map(
              (chipLabel) => `
              <button
                type="button"
                data-extra-chip="${idx}"
                data-chip-value="${escaparHtml(chipLabel)}"
                class="chip-btn chip-btn-sm ${item.concepto === chipLabel ? 'is-selected' : ''}"
              >
                ${escaparHtml(chipLabel)}
              </button>
            `
            ).join('')}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div class="${showInternalCosts ? 'sm:col-span-6' : 'sm:col-span-8'} form-group">
              <label class="form-label" for="extra-concept-${idx}">
                <span>Concepto / Servicio *</span>
              </label>
              <input
                type="text"
                id="extra-concept-${idx}"
                data-extra-input="concepto"
                data-extra-idx="${idx}"
                value="${escaparHtml(item.concepto)}"
                placeholder="Ej. Centro carga, Tapa trasera, Office..."
                class="form-input text-xs"
              />
            </div>

            ${
              showInternalCosts
                ? `
                <div class="sm:col-span-3 form-group">
                  <label class="form-label" for="extra-cost-${idx}">
                    <span>Costo Refacción / Insumo (MXN)</span>
                  </label>
                  <input
                    type="number"
                    id="extra-cost-${idx}"
                    data-extra-input="costoRefaccion"
                    data-extra-idx="${idx}"
                    min="0"
                    step="1"
                    value="${item.costoRefaccion}"
                    placeholder="0.00"
                    class="form-input form-input-mono text-xs"
                  />
                </div>
              `
                : ''
            }

            <div class="${showInternalCosts ? 'sm:col-span-3' : 'sm:col-span-4'} form-group">
              <label class="form-label" for="extra-labor-${idx}">
                <span>Mano de Obra (MXN)</span>
              </label>
              <input
                type="number"
                id="extra-labor-${idx}"
                data-extra-input="manoObra"
                data-extra-idx="${idx}"
                min="0"
                step="1"
                value="${item.manoObra}"
                placeholder="0.00"
                class="form-input form-input-mono text-xs font-bold"
              />
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  extrasWrap.querySelectorAll('[data-extra-chip]').forEach((chipBtn) => {
    chipBtn.addEventListener('click', () => {
      const idx = Number(chipBtn.getAttribute('data-extra-chip'));
      const val = chipBtn.getAttribute('data-chip-value') || '';
      if (!extrasList[idx]) return;
      extrasList[idx].concepto = val;
      onChange?.({ rerender: true });
    });
  });

  extrasWrap.querySelectorAll('[data-extra-input]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const idx = Number(e.target.getAttribute('data-extra-idx'));
      const field = e.target.getAttribute('data-extra-input');
      if (!extrasList[idx]) return;
      extrasList[idx][field] =
        field === 'concepto' ? e.target.value : Math.max(0, Number(e.target.value) || 0);
      onChange?.({ rerender: false });
    });
  });

  extrasWrap.querySelectorAll('[data-extra-remove]').forEach((rmBtn) => {
    rmBtn.addEventListener('click', () => {
      const idx = Number(rmBtn.getAttribute('data-extra-remove'));
      extrasList.splice(idx, 1);
      onChange?.({ rerender: true });
    });
  });
}

export function renderizarHistorialPresupuestos({
  container,
  savedQuotes,
  onPrintQuote,
  onConvertQuote
}) {
  const listEl = container.querySelector('#cot-history-list');
  if (!listEl) return;

  if (savedQuotes.length === 0) {
    listEl.innerHTML = `
      <p class="text-xs text-center py-6" style="margin:0;color:var(--text-muted);">
        Aún no hay presupuestos guardados en el historial.
      </p>
    `;
    return;
  }

  listEl.innerHTML = savedQuotes
    .slice(0, 12)
    .map((q) => {
      const isMobile = !q.categoria || q.categoria === 'CELULARES';
      const parts = [];

      if (isMobile) {
        if (Number(q.totalIncell) > 0) parts.push(`INCELL: ${formatMXN(q.totalIncell)}`);
        if (Number(q.totalOled) > 0) parts.push(`OLED: ${formatMXN(q.totalOled)}`);
        if (Number(q.totalExtras) > 0) parts.push(`Extras: ${formatMXN(q.totalExtras)}`);
      } else {
        parts.push(
          `${q.servicioPrincipal || 'Servicio'}: ${formatMXN(
            q.totalGeneralServicio || q.totalServicioPrincipal || 0
          )}`
        );
      }

      const summaryLine = parts.length > 0 ? parts.join(' · ') : formatMXN(q.totalUnico || 0);
      const displayEquipo =
        q.equipo && String(q.equipo).trim() && String(q.equipo).trim().toLowerCase() !== 'equipo por confirmar'
          ? String(q.equipo).trim()
          : q.servicioPrincipal || 'Cotización sin equipo especificado';
      const catBadgeLabel =
        q.categoria === 'LAPTOPS_PC'
          ? 'Laptop / PC'
          : q.categoria === 'IMPRESORAS'
            ? 'Impresora'
            : q.categoria === 'OTROS'
              ? 'Otros'
              : 'Celular';

      return `
        <div class="rounded-xl border p-3 space-y-2" style="background:var(--bg-input);border-color:var(--border-subtle);">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="flex items-center gap-1.5">
                <span class="badge badge-folio font-mono">${escaparHtml(q.folio)}</span>
                <span class="badge" style="background:var(--bg-card);border:1px solid var(--border-subtle);color:var(--text-secondary);">${escaparHtml(catBadgeLabel)}</span>
              </div>
              <strong class="text-sm block mt-1" style="color:var(--text-primary);">${escaparHtml(displayEquipo)}</strong>
              <span class="text-xs" style="color:var(--text-muted);">${escaparHtml(q.clienteNombre)}</span>
            </div>
            <button
              type="button"
              data-quote-print="${escaparHtml(q.id)}"
              class="btn btn-secondary btn-sm btn-icon-only"
              title="Imprimir ticket de cotización"
            >
              <i class="fa-solid fa-print" aria-hidden="true"></i>
            </button>
          </div>

          <div class="text-xs font-mono font-bold text-emerald-400">
            ${escaparHtml(summaryLine)}
          </div>

          <div class="text-[11px]" style="color:var(--text-secondary);">
            <i class="fa-solid fa-shield-halved text-emerald-400" aria-hidden="true"></i>
            ${escaparHtml(q.garantiaTexto || 'Garantía completa al 100% incluida')}
          </div>

          <div class="flex flex-wrap gap-1.5 pt-1">
            ${
              isMobile
                ? `
                  ${
                    Number(q.totalIncell) > 0
                      ? `<button type="button" data-hist-convert="${escaparHtml(q.id)}" data-mode="INCELL" class="btn btn-secondary btn-sm">A Recepción INCELL</button>`
                      : ''
                  }
                  ${
                    Number(q.totalOled) > 0
                      ? `<button type="button" data-hist-convert="${escaparHtml(q.id)}" data-mode="OLED" class="btn btn-primary btn-sm">A Recepción OLED</button>`
                      : ''
                  }
                  ${
                    Number(q.totalExtras) > 0
                      ? `<button type="button" data-hist-convert="${escaparHtml(q.id)}" data-mode="EXTRAS" class="btn btn-secondary btn-sm">A Recepción Extras</button>`
                      : ''
                  }
                  ${
                    Number(q.totalComboOledExtras) > 0 && Number(q.totalExtras) > 0
                      ? `<button type="button" data-hist-convert="${escaparHtml(q.id)}" data-mode="COMBO_OLED" class="btn btn-success btn-sm">Combo OLED + Extras</button>`
                      : ''
                  }
                `
                : `
                  <button type="button" data-hist-convert="${escaparHtml(q.id)}" data-mode="GENERAL" class="btn btn-primary btn-sm">
                    Pasar a Recepción
                  </button>
                `
            }
          </div>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-quote-print]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-quote-print');
      const q = savedQuotes.find((item) => item.id === id);
      if (q) onPrintQuote?.(q);
    });
  });

  listEl.querySelectorAll('[data-hist-convert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-hist-convert');
      const mode = btn.getAttribute('data-mode');
      const q = savedQuotes.find((item) => item.id === id);
      if (q && mode) onConvertQuote?.(q, mode);
    });
  });
}
