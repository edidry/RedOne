/**
 * ============================================================================
 * REDONE V5.0 — COTIZADOR MULTICATEGORÍA DE TALLER (MXN)
 * Archivo: js/modules/cotizador/cotizadorView.js
 * ============================================================================
 */

import { registerRoute } from '../../core/router.js';
import { canViewInternalCosts } from '../../core/permissions.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import {
  formatMXN,
  generateNextFolio,
  buildWhatsAppUrl
} from '../../services/orderService.js';
import {
  mountInventoryQuickPicker,
  unmountInventoryQuickPicker
} from '../../services/inventoryQuickPicker.js';

import {
  CATEGORIAS_EQUIPO,
  PORCENTAJES_FONDO_GARANTIA,
  PORCENTAJES_DESCUENTO,
  construirCatalogoPlataformasYGamas
} from './catalogoCotizador.js';

import {
  redondearMXN,
  calcularEstadoCotizacion,
  construirMensajeWhatsAppSeguro
} from './calculosCotizador.js';

import {
  asegurarEstilosCotizador,
  escaparHtml,
  renderizarTarjetasCategoria,
  renderizarChipsServicioGeneral,
  renderizarPlataformasYGamas,
  renderizarListaExtras,
  renderizarHistorialPresupuestos
} from './renderizadoresCotizador.js';

import {
  guardarPresupuestoEnHistorial,
  imprimirTicketCotizacion,
  enviarCotizacionARecepcion
} from './accionesCotizador.js';

function sanitizeModelField(rawModel) {
  const trimmed = String(rawModel || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'equipo por confirmar') {
    return '';
  }
  return trimmed;
}

export async function renderCotizadorView(container, session) {
  asegurarEstilosCotizador();
  const cfg = storageAdapter.getConfig();
  const showInternalCosts = canViewInternalCosts(session?.role);
  const deliveryTimes = cfg.catalogs?.deliveryTimes || ['Mismo día (2 a 4 horas)', '24 horas'];
  const platformCatalog = construirCatalogoPlataformasYGamas(cfg);

  let savedQuotes = await storageAdapter.getAll(STORES.QUOTES);
  savedQuotes.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  let activeCategory = 'CELULARES';
  let selectedPlatform = 'ANDROID';
  let selectedTierId = 'AND_ENTRADA';
  let fundPctIncell = 20;
  let fundPctOled = 20;
  let fundPctGeneral = 20;
  let discountPct = 0;
  let extrasList = [];
  let selectedQuoteInventoryIds = [];

  // Estado persistente de montos y campos para que cambiar entre Modo Mostrador y Admin nunca borre valores
  const quoteValues = {
    clienteNombre: '',
    clienteTelefono: '',
    marca: '',
    modelo: '',
    tiempoEntrega: deliveryTimes[0] || 'Mismo día (2 a 4 horas)',
    manoObraCelular: platformCatalog.ANDROID.tiers[0].labor,
    costoIncell: 0,
    costoOled: 0,
    servicioPrincipal: '',
    costoServicioPrincipal: 0,
    manoObraPrincipal: 0
  };

  const addQuoteInventoryId = (invId) => {
    const cleanId = String(invId || '').trim();
    if (!cleanId) return;
    if (!selectedQuoteInventoryIds.includes(cleanId)) {
      selectedQuoteInventoryIds.push(cleanId);
    }
  };

  const allCotSectionKeys = [
    'tipo',
    'cliente',
    'equipo',
    'plataforma',
    'opciones',
    'extras',
    'descuento',
    'resumen',
    'historial'
  ];

  const collapsedSections = new Set([
    'cliente',
    'equipo',
    'opciones',
    'extras',
    'descuento',
    'historial'
  ]);

  const getSelectedTierObject = () => {
    const plat = platformCatalog[selectedPlatform] || platformCatalog.ANDROID;
    return plat.tiers.find((t) => t.id === selectedTierId) || plat.tiers[0];
  };

  const syncSectionCollapseState = () => {
    container.querySelectorAll('[data-cot-section]').forEach((box) => {
      const secKey = box.getAttribute('data-cot-section');
      const isCollapsed = collapsedSections.has(secKey);
      box.classList.toggle('is-collapsed', isCollapsed);
      const btn = box.querySelector('[data-toggle-cot-section]');
      if (btn) btn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
    });
  };

  const setSectionCollapsed = (secKey, collapsed) => {
    if (!secKey) return;
    if (collapsed) collapsedSections.add(secKey);
    else collapsedSections.delete(secKey);
    syncSectionCollapseState();
  };

  const computeQuoteState = () => {
    const baseState = calcularEstadoCotizacion({
      container,
      activeCategory,
      selectedPlatform,
      platformCatalog,
      getSelectedTierObject,
      fundPctIncell,
      fundPctOled,
      fundPctGeneral,
      discountPct,
      extrasList,
      deliveryTimes,
      quoteValues
    });

    const mappedExtras = baseState.extras.map((ex, idx) => ({
      ...ex,
      inventoryId: extrasList[idx]?.inventoryId ? String(extrasList[idx].inventoryId).trim() : ''
    }));

    return {
      ...baseState,
      modelo: sanitizeModelField(baseState.modelo),
      extras: mappedExtras,
      inventoryPartIds: [...selectedQuoteInventoryIds]
    };
  };

  const applyCategoryWorkspaceVisibility = () => {
    const isCelulares = activeCategory === 'CELULARES';
    const mobilePlatformSection = container.querySelector('#cot-mobile-platform-section');
    const mobileScreensSection = container.querySelector('#cot-mobile-screens-section');
    const generalServiceSection = container.querySelector('#cot-general-service-section');

    const brandInput = container.querySelector('#cot-brand');
    const modelInput = container.querySelector('#cot-model');

    mobilePlatformSection?.classList.toggle('hidden', !isCelulares);
    mobileScreensSection?.classList.toggle('hidden', !isCelulares);
    generalServiceSection?.classList.toggle('hidden', isCelulares);

    if (brandInput && modelInput) {
      if (activeCategory === 'CELULARES') {
        brandInput.placeholder = 'Ej. Samsung, Motorola, Apple';
        modelInput.placeholder = 'Ej. Galaxy A54 / iPhone 14 Pro';
      } else if (activeCategory === 'LAPTOPS_PC') {
        brandInput.placeholder = 'Ej. Lenovo, HP, Dell, ASUS, MacBook';
        modelInput.placeholder = 'Ej. ThinkPad W540 / IdeaPad 3 / PC Escritorio';
      } else if (activeCategory === 'IMPRESORAS') {
        brandInput.placeholder = 'Ej. Epson, Canon, Brother, HP';
        modelInput.placeholder = 'Ej. EcoTank L3210 / L3150 / PIXMA G3110';
      } else {
        brandInput.placeholder = 'Ej. Sony PlayStation, Xbox, Nintendo, Canon';
        modelInput.placeholder = 'Ej. Control DualSense / PS5 / EOS Rebel T7';
      }
    }

    if (!isCelulares) {
      renderizarChipsServicioGeneral({
        container,
        activeCategory,
        fundPctGeneral,
        onAfterApplyPreset: ({ label, costo, manoObra }) => {
          if (label !== undefined) quoteValues.servicioPrincipal = label;
          if (costo !== undefined) quoteValues.costoServicioPrincipal = redondearMXN(costo);
          if (manoObra !== undefined) quoteValues.manoObraPrincipal = redondearMXN(manoObra);
          recalculateUI();
        }
      });
    }
  };

  const refreshCategoryCards = () => {
    renderizarTarjetasCategoria({
      container,
      activeCategory,
      onSelectCategory: (nextCat) => {
        activeCategory = nextCat;
        applyCategoryWorkspaceVisibility();
        refreshCategoryCards();
        recalculateUI();
      }
    });
  };

  const refreshPlatformAndTierCards = () => {
    const laborInput = container.querySelector('#cot-labor');
    renderizarPlataformasYGamas({
      container,
      platformCatalog,
      selectedPlatform,
      selectedTierId,
      onSelectPlatform: (newPlat) => {
        selectedPlatform = newPlat;
        const firstTier = platformCatalog[selectedPlatform].tiers[0];
        selectedTierId = firstTier.id;
        quoteValues.manoObraCelular = redondearMXN(firstTier.labor);
        if (laborInput) laborInput.value = quoteValues.manoObraCelular;
        refreshPlatformAndTierCards();
        recalculateUI();
      },
      onSelectTier: (newTierId) => {
        const currentPlat = platformCatalog[selectedPlatform] || platformCatalog.ANDROID;
        const tierFound = currentPlat.tiers.find((t) => t.id === newTierId);
        if (!tierFound) return;
        selectedTierId = tierFound.id;
        quoteValues.manoObraCelular = redondearMXN(tierFound.labor);
        if (laborInput) laborInput.value = quoteValues.manoObraCelular;
        refreshPlatformAndTierCards();
        recalculateUI();
      }
    });
  };

  const refreshUnlimitedExtrasCards = () => {
    renderizarListaExtras({
      container,
      extrasList,
      showInternalCosts,
      onChange: ({ rerender }) => {
        if (rerender) refreshUnlimitedExtrasCards();
        recalculateUI();
      }
    });
  };

  const refreshSavedQuotesList = () => {
    renderizarHistorialPresupuestos({
      container,
      savedQuotes,
      onPrintQuote: (quoteObj) => imprimirTicketCotizacion(quoteObj),
      onConvertQuote: (quoteObj, mode) => enviarCotizacionARecepcion(quoteObj, mode)
    });
  };

  const recalculateUI = () => {
    const state = computeQuoteState();

    const sumTipo = container.querySelector('#cot-sum-tipo');
    const sumCliente = container.querySelector('#cot-sum-cliente');
    const sumEquipo = container.querySelector('#cot-sum-equipo');
    const sumPlataforma = container.querySelector('#cot-sum-plataforma');
    const sumOpciones = container.querySelector('#cot-sum-opciones');
    const sumExtras = container.querySelector('#cot-sum-extras');
    const sumDescuento = container.querySelector('#cot-sum-descuento');
    const sumResumen = container.querySelector('#cot-sum-resumen');
    const sumHistorial = container.querySelector('#cot-sum-historial');

    if (sumTipo) {
      const catObj = CATEGORIAS_EQUIPO.find((c) => c.id === activeCategory);
      sumTipo.textContent = catObj ? catObj.title : 'Celulares';
    }

    if (sumCliente) {
      const rawName = String(quoteValues.clienteNombre || '').trim();
      const rawPhone = String(quoteValues.clienteTelefono || '').trim();
      sumCliente.textContent = rawName || rawPhone || 'Sin datos';
    }

    if (sumEquipo) {
      sumEquipo.textContent =
        state.equipo !== 'Equipo por confirmar' ? state.equipo : state.tiempoEntrega;
    }

    if (sumPlataforma) {
      if (state.categoria === 'CELULARES') {
        const platLabel = state.plataforma === 'APPLE' ? 'iPhone' : 'Android';
        sumPlataforma.textContent = `${platLabel} · ${formatMXN(state.manoObra)}`;
      } else {
        sumPlataforma.textContent = 'No aplica';
      }
    }

    if (state.categoria === 'CELULARES') {
      const incellTotalEl = container.querySelector('#cot-incell-total-display');
      const incellMetaEl = container.querySelector('#cot-incell-meta-display');
      if (incellTotalEl) incellTotalEl.textContent = formatMXN(state.totalIncell);
      if (incellMetaEl) {
        if (state.costoIncell <= 0) {
          incellMetaEl.textContent = 'Ingresa el costo de refacción para calcular';
        } else if (showInternalCosts) {
          incellMetaEl.innerHTML = `Fondo (${state.fundPctIncell}%): <strong>${escaparHtml(formatMXN(state.fondoIncellMonto))}</strong> · Utilidad: <strong class="text-sky-400">${escaparHtml(formatMXN(state.utilidadIncell))}</strong>`;
        } else {
          incellMetaEl.textContent = 'Incluye instalación profesional en RedOne';
        }
      }

      const oledTotalEl = container.querySelector('#cot-oled-total-display');
      const oledMetaEl = container.querySelector('#cot-oled-meta-display');
      if (oledTotalEl) oledTotalEl.textContent = formatMXN(state.totalOled);
      if (oledMetaEl) {
        if (state.costoOled <= 0) {
          oledMetaEl.textContent = 'Ingresa el costo de refacción para calcular';
        } else if (showInternalCosts) {
          oledMetaEl.innerHTML = `Fondo (${state.fundPctOled}%): <strong>${escaparHtml(formatMXN(state.fondoOledMonto))}</strong> · Utilidad: <strong class="text-sky-400">${escaparHtml(formatMXN(state.utilidadOled))}</strong>`;
        } else {
          oledMetaEl.textContent = 'Incluye instalación profesional en RedOne';
        }
      }

      if (sumOpciones) {
        const parts = [];
        if (state.totalIncell > 0) parts.push(`INCELL ${formatMXN(state.totalIncell)}`);
        if (state.totalOled > 0) parts.push(`OLED ${formatMXN(state.totalOled)}`);
        sumOpciones.textContent = parts.length > 0 ? parts.join(' · ') : 'INCELL / OLED';
      }
    } else {
      const genTotalEl = container.querySelector('#cot-gen-total-display');
      const genMetaEl = container.querySelector('#cot-gen-meta-display');
      if (genTotalEl) genTotalEl.textContent = formatMXN(state.totalServicioPrincipal);
      if (genMetaEl) {
        if (state.totalServicioPrincipal <= 0) {
          genMetaEl.textContent = 'Selecciona un servicio rápido o ingresa mano de obra / insumo';
        } else if (showInternalCosts) {
          genMetaEl.innerHTML = `Pieza/Insumo: <strong>${escaparHtml(formatMXN(state.costoServicioPrincipal))}</strong> · Fondo (${state.fundPctGeneral}%): <strong>${escaparHtml(formatMXN(state.fondoGeneralMonto))}</strong> · Utilidad neta: <strong class="text-sky-400">${escaparHtml(formatMXN(state.utilidadServicioPrincipal))}</strong>`;
        } else {
          genMetaEl.textContent = 'Servicio técnico especializado en RedOne';
        }
      }

      if (sumOpciones) {
        sumOpciones.textContent =
          state.totalServicioPrincipal > 0
            ? formatMXN(state.totalServicioPrincipal)
            : 'Configurar servicio';
      }
    }

    const extrasSubtotalEl = container.querySelector('#cot-extras-subtotal');
    if (extrasSubtotalEl) {
      extrasSubtotalEl.textContent = formatMXN(state.totalExtras);
    }
    if (sumExtras) {
      sumExtras.textContent =
        state.extras.length > 0
          ? `${state.extras.length} extra(s) · ${formatMXN(state.totalExtras)}`
          : '0 extras';
    }

    if (sumDescuento) {
      sumDescuento.textContent =
        state.discountPct > 0
          ? `Desc. ${state.discountPct}% · Garantía ${state.warrantyInfo.level}`
          : 'Sin desc. · Garantía 100%';
    }

    if (sumResumen) {
      if (state.categoria === 'CELULARES') {
        const mainRef =
          state.totalComboOledExtras > 0 && state.totalExtras > 0
            ? state.totalComboOledExtras
            : state.totalOled > 0
              ? state.totalOled
              : state.totalIncell > 0
                ? state.totalIncell
                : state.totalExtras;
        sumResumen.textContent = mainRef > 0 ? formatMXN(mainRef) : '$0.00 MXN';
      } else {
        sumResumen.textContent = formatMXN(state.totalGeneralServicio);
      }
    }

    if (sumHistorial) {
      sumHistorial.textContent = `${savedQuotes.length} guardado(s)`;
    }

    const warrantyBanner = container.querySelector('#cot-warranty-banner');
    if (warrantyBanner) {
      warrantyBanner.style.borderColor = state.warrantyInfo.borderColor;
      warrantyBanner.style.background = state.warrantyInfo.bgColor;
      warrantyBanner.innerHTML = `
        <div class="flex items-start gap-2.5">
          <i class="fa-solid fa-shield-halved ${state.warrantyInfo.badgeColor} mt-0.5" aria-hidden="true"></i>
          <div>
            <span class="text-xs font-black ${state.warrantyInfo.badgeColor} block">
              Garantía Vigente (${escaparHtml(state.warrantyInfo.level)})
            </span>
            <span class="text-xs font-semibold" style="color:var(--text-primary);">${escaparHtml(state.garantiaTexto)}</span>
          </div>
        </div>
      `;
    }

    const summaryEl = container.querySelector('#cot-consolidated-summary');
    const convertMobileRow = container.querySelector('#cot-convert-mobile-buttons');
    const convertGeneralRow = container.querySelector('#cot-convert-general-buttons');

    if (state.categoria === 'CELULARES') {
      convertMobileRow?.classList.remove('hidden');
      convertGeneralRow?.classList.add('hidden');

      if (summaryEl) {
        summaryEl.innerHTML = `
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div class="rounded-xl border p-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <span class="text-[11px] block" style="color:var(--text-muted);">Pantalla INCELL</span>
              <strong class="text-sm font-black font-mono" style="color:var(--text-primary);">${escaparHtml(formatMXN(state.totalIncell))}</strong>
            </div>
            <div class="rounded-xl border p-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <span class="text-[11px] text-emerald-400 block">Pantalla OLED / Orig.</span>
              <strong class="text-sm font-black font-mono text-emerald-400">${escaparHtml(formatMXN(state.totalOled))}</strong>
            </div>
            <div class="rounded-xl border p-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <span class="text-[11px] text-sky-400 block">Extras (${state.extras.length})</span>
              <strong class="text-sm font-black font-mono text-sky-400">${escaparHtml(formatMXN(state.totalExtras))}</strong>
            </div>
            <div class="rounded-xl border p-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <span class="text-[11px] block" style="color:var(--text-secondary);">Combo INCELL + Extras</span>
              <strong class="text-sm font-black font-mono" style="color:var(--text-primary);">${escaparHtml(formatMXN(state.totalComboIncellExtras))}</strong>
            </div>
            <div class="rounded-xl border p-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <span class="text-[11px] text-amber-400 block">Combo OLED + Extras</span>
              <strong class="text-sm font-black font-mono text-amber-400">${escaparHtml(formatMXN(state.totalComboOledExtras))}</strong>
            </div>
          </div>
        `;
      }

      const btnOrderIncell = container.querySelector('#btn-convert-incell');
      const btnOrderOled = container.querySelector('#btn-convert-oled');
      const btnOrderExtras = container.querySelector('#btn-convert-extras');
      const btnOrderComboIncell = container.querySelector('#btn-convert-combo-incell');
      const btnOrderComboOled = container.querySelector('#btn-convert-combo-oled');

      if (btnOrderIncell) btnOrderIncell.disabled = state.totalIncell <= 0;
      if (btnOrderOled) btnOrderOled.disabled = state.totalOled <= 0;
      if (btnOrderExtras) btnOrderExtras.disabled = state.totalExtras <= 0;
      if (btnOrderComboIncell) {
        btnOrderComboIncell.disabled = !(state.totalIncell > 0 && state.totalExtras > 0);
      }
      if (btnOrderComboOled) {
        btnOrderComboOled.disabled = !(state.totalOled > 0 && state.totalExtras > 0);
      }
    } else {
      convertMobileRow?.classList.add('hidden');
      convertGeneralRow?.classList.remove('hidden');

      if (summaryEl) {
        summaryEl.innerHTML = `
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div class="rounded-xl border p-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <span class="text-[11px] block" style="color:var(--text-muted);">Servicio Principal</span>
              <strong class="text-base font-black font-mono" style="color:var(--text-primary);">${escaparHtml(formatMXN(state.totalServicioPrincipal))}</strong>
            </div>
            <div class="rounded-xl border p-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <span class="text-[11px] text-sky-400 block">Extras (${state.extras.length})</span>
              <strong class="text-base font-black font-mono text-sky-400">${escaparHtml(formatMXN(state.totalExtras))}</strong>
            </div>
            <div class="rounded-xl border p-3" style="background:var(--bg-input);border-color:var(--theme-accent);">
              <span class="text-[11px] text-emerald-400 block">Total Presupuesto (MXN)</span>
              <strong class="text-base font-black font-mono text-emerald-400">${escaparHtml(formatMXN(state.totalGeneralServicio))}</strong>
            </div>
          </div>
        `;
      }

      const btnOrderGeneral = container.querySelector('#btn-convert-general-total');
      if (btnOrderGeneral) btnOrderGeneral.disabled = state.totalGeneralServicio <= 0;
    }

    const waAnchor = container.querySelector('#btn-cot-whatsapp');
    if (waAnchor) {
      waAnchor.href = buildWhatsAppUrl(
        state.clienteTelefono,
        construirMensajeWhatsAppSeguro(state, cfg)
      );
    }
  };

  container.innerHTML = `
    <div class="space-y-4">
      <div class="view-header">
        <div>
          <h2 class="view-title">
            <i class="fa-solid fa-calculator theme-text" aria-hidden="true"></i>
            <span>Cotizador Inteligente de Taller</span>
          </h2>
          <p class="view-subtitle">
            Cotización rápida para Celulares, Laptops / PC, Impresoras y Otros equipos · MXN
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="cot-btn-expand-all" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-up-right-and-down-left-from-center" aria-hidden="true"></i>
            <span>Expandir todo</span>
          </button>
          <button type="button" id="cot-btn-collapse-all" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-down-left-and-up-right-to-center" aria-hidden="true"></i>
            <span>Contraer todo</span>
          </button>
          <a href="#control" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-screwdriver-wrench" aria-hidden="true"></i>
            <span>Ver Órdenes</span>
          </a>
        </div>
      </div>

      <div class="card card-accent cot-section-box" data-cot-section="tipo">
        <button type="button" class="cot-section-toggle" data-toggle-cot-section="tipo" aria-expanded="true">
          <span class="card-title" style="margin:0;">
            <i class="fa-solid fa-layer-group theme-text" aria-hidden="true"></i>
            <span>1. Tipo de Equipo</span>
          </span>
          <span class="flex items-center gap-2">
            <span id="cot-sum-tipo" class="cot-section-summary">Celulares</span>
            <i class="fa-solid fa-chevron-down cot-section-chevron" aria-hidden="true"></i>
          </span>
        </button>

        <div class="cot-section-body space-y-2">
          <span class="text-xs font-extrabold block" style="color:var(--text-secondary);">
            Selecciona el Tipo de Equipo o Servicio a Cotizar:
          </span>
          <div id="cot-category-cards" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"></div>
        </div>
      </div>

      <div class="card cot-section-box is-collapsed" data-cot-section="cliente">
        <button type="button" class="cot-section-toggle" data-toggle-cot-section="cliente" aria-expanded="false">
          <span class="card-title" style="margin:0;">
            <i class="fa-solid fa-user theme-text" aria-hidden="true"></i>
            <span>2. Datos del Cliente</span>
          </span>
          <span class="flex items-center gap-2">
            <span id="cot-sum-cliente" class="cot-section-summary">Sin datos</span>
            <i class="fa-solid fa-chevron-down cot-section-chevron" aria-hidden="true"></i>
          </span>
        </button>

        <div class="cot-section-body">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="form-group">
              <label for="cot-client-name" class="form-label"><span>Nombre del Cliente</span></label>
              <input type="text" id="cot-client-name" value="${escaparHtml(quoteValues.clienteNombre)}" placeholder="Ej. Carlos Hernández" class="form-input" />
            </div>

            <div class="form-group">
              <label for="cot-client-phone" class="form-label"><span>WhatsApp (10 dígitos)</span></label>
              <input type="tel" id="cot-client-phone" value="${escaparHtml(quoteValues.clienteTelefono)}" inputmode="tel" placeholder="Ej. 7721234567" class="form-input form-input-mono" />
            </div>
          </div>
        </div>
      </div>

      <div class="card cot-section-box is-collapsed" data-cot-section="equipo">
        <button type="button" class="cot-section-toggle" data-toggle-cot-section="equipo" aria-expanded="false">
          <span class="card-title" style="margin:0;">
            <i class="fa-solid fa-mobile-screen-button theme-text" aria-hidden="true"></i>
            <span>3. Datos del Equipo</span>
          </span>
          <span class="flex items-center gap-2">
            <span id="cot-sum-equipo" class="cot-section-summary">Equipo por confirmar</span>
            <i class="fa-solid fa-chevron-down cot-section-chevron" aria-hidden="true"></i>
          </span>
        </button>

        <div class="cot-section-body">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="form-group">
              <label for="cot-brand" class="form-label"><span>Marca</span></label>
              <input type="text" id="cot-brand" value="${escaparHtml(quoteValues.marca)}" placeholder="Ej. Samsung, Motorola, Apple" class="form-input" />
            </div>

            <div class="form-group">
              <label for="cot-model" class="form-label"><span>Modelo</span></label>
              <input type="text" id="cot-model" value="${escaparHtml(quoteValues.modelo)}" placeholder="Ej. Galaxy A54 / iPhone 14 Pro" class="form-input" />
            </div>

            <div class="form-group sm:col-span-2">
              <label for="cot-delivery-time" class="form-label"><span>Tiempo Estimado de Entrega</span></label>
              <select id="cot-delivery-time" class="form-select">
                ${deliveryTimes
                  .map(
                    (dt) =>
                      `<option value="${escaparHtml(dt)}" ${dt === quoteValues.tiempoEntrega ? 'selected' : ''}>${escaparHtml(dt)}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div id="cot-mobile-platform-section" class="card card-accent cot-section-box" data-cot-section="plataforma">
        <button type="button" class="cot-section-toggle" data-toggle-cot-section="plataforma" aria-expanded="true">
          <span class="card-title" style="margin:0;">
            <i class="fa-solid fa-microchip theme-text" aria-hidden="true"></i>
            <span>Plataforma y Gama (Mano de Obra)</span>
          </span>
          <span class="flex items-center gap-2">
            <span id="cot-sum-plataforma" class="cot-section-summary">Android · $350.00 MXN</span>
            <i class="fa-solid fa-chevron-down cot-section-chevron" aria-hidden="true"></i>
          </span>
        </button>

        <div class="cot-section-body space-y-4">
          <div class="space-y-2">
            <span class="text-xs font-extrabold block" style="color:var(--text-secondary);">
              Selecciona la Plataforma del Equipo:
            </span>
            <div id="cot-platform-cards" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
          </div>

          <div class="space-y-2">
            <span class="text-xs font-extrabold block" style="color:var(--text-secondary);">
              Selecciona la Gama para fijar Mano de Obra:
            </span>
            <div id="cot-tier-cards" class="grid grid-cols-1 md:grid-cols-3 gap-2.5"></div>
          </div>

          <div class="form-group">
            <label for="cot-labor" class="form-label"><span>Mano de Obra Celular (MXN Editable)</span></label>
            <input
              type="number"
              id="cot-labor"
              min="0"
              step="1"
              value="${quoteValues.manoObraCelular}"
              class="form-input form-input-mono font-bold"
            />
          </div>
        </div>
      </div>

      <div class="card cot-section-box is-collapsed" data-cot-section="opciones">
        <button type="button" class="cot-section-toggle" data-toggle-cot-section="opciones" aria-expanded="false">
          <span class="card-title" style="margin:0;">
            <i class="fa-solid fa-display theme-text" aria-hidden="true"></i>
            <span>Opciones de Cotización / Servicio</span>
          </span>
          <span class="flex items-center gap-2">
            <span id="cot-sum-opciones" class="cot-section-summary">INCELL / OLED</span>
            <i class="fa-solid fa-chevron-down cot-section-chevron" aria-hidden="true"></i>
          </span>
        </button>

        <div class="cot-section-body space-y-4">
          <div id="cot-mobile-screens-section" class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="rounded-2xl border p-3.5 space-y-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <h4 class="text-sm font-black flex items-center gap-2" style="margin:0;color:var(--text-primary);">
                <i class="fa-solid fa-display text-sky-400" aria-hidden="true"></i>
                <span>Opción 1: Pantalla INCELL</span>
              </h4>

              ${
                showInternalCosts
                  ? `
                  <div class="form-group">
                    <label for="cot-cost-incell" class="form-label"><span>Costo Refacción INCELL (MXN)</span></label>
                    <input
                      type="number"
                      id="cot-cost-incell"
                      min="0"
                      step="1"
                      value="${quoteValues.costoIncell > 0 ? quoteValues.costoIncell : ''}"
                      placeholder="0.00"
                      class="form-input form-input-mono"
                    />
                  </div>
                `
                  : `<input type="hidden" id="cot-cost-incell" value="${quoteValues.costoIncell}" />`
              }

              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-bold" style="color:var(--text-muted);">Fondo de Garantía:</span>
                  <span id="cot-incell-fund-label" class="font-mono font-bold text-sky-400">+${fundPctIncell}%</span>
                </div>
                <div class="chip-group">
                  ${PORCENTAJES_FONDO_GARANTIA.map(
                    (pct) => `
                    <button
                      type="button"
                      data-fund-incell="${pct}"
                      class="chip-btn chip-btn-sm ${pct === fundPctIncell ? 'is-selected' : ''}"
                    >+${pct}%</button>
                  `
                  ).join('')}
                </div>
              </div>

              <div class="rounded-xl border p-3 space-y-1" style="background:var(--bg-card);border-color:var(--border-subtle);">
                <span class="text-[11px] block" style="color:var(--text-muted);">Precio Final al Cliente (MXN):</span>
                <div id="cot-incell-total-display" class="text-xl font-black font-mono" style="color:var(--text-primary);">$0.00 MXN</div>
                <div id="cot-incell-meta-display" class="text-[11px]" style="color:var(--text-muted);">Ingresa el costo de refacción para calcular</div>
              </div>
            </div>

            <div class="rounded-2xl border p-3.5 space-y-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <h4 class="text-sm font-black flex items-center gap-2" style="margin:0;color:var(--text-primary);">
                <i class="fa-solid fa-gem text-emerald-400" aria-hidden="true"></i>
                <span>Opción 2: Pantalla OLED / Original</span>
              </h4>

              ${
                showInternalCosts
                  ? `
                  <div class="form-group">
                    <label for="cot-cost-oled" class="form-label"><span>Costo Refacción OLED (MXN)</span></label>
                    <input
                      type="number"
                      id="cot-cost-oled"
                      min="0"
                      step="1"
                      value="${quoteValues.costoOled > 0 ? quoteValues.costoOled : ''}"
                      placeholder="0.00"
                      class="form-input form-input-mono"
                    />
                  </div>
                `
                  : `<input type="hidden" id="cot-cost-oled" value="${quoteValues.costoOled}" />`
              }

              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-bold" style="color:var(--text-muted);">Fondo de Garantía:</span>
                  <span id="cot-oled-fund-label" class="font-mono font-bold text-emerald-400">+${fundPctOled}%</span>
                </div>
                <div class="chip-group">
                  ${PORCENTAJES_FONDO_GARANTIA.map(
                    (pct) => `
                    <button
                      type="button"
                      data-fund-oled="${pct}"
                      class="chip-btn chip-btn-sm ${pct === fundPctOled ? 'is-selected' : ''}"
                    >+${pct}%</button>
                  `
                  ).join('')}
                </div>
              </div>

              <div class="rounded-xl border p-3 space-y-1" style="background:var(--bg-card);border-color:var(--border-subtle);">
                <span class="text-[11px] text-emerald-400 block">Precio Final al Cliente (MXN):</span>
                <div id="cot-oled-total-display" class="text-xl font-black font-mono text-emerald-400">$0.00 MXN</div>
                <div id="cot-oled-meta-display" class="text-[11px]" style="color:var(--text-muted);">Ingresa el costo de refacción para calcular</div>
              </div>
            </div>
          </div>

          <div id="cot-general-service-section" class="hidden space-y-4">
            <h4 class="text-sm font-black" style="margin:0;color:var(--text-primary);">
              <span id="cot-gen-section-title">Servicio Principal y Refacciones / Insumos</span>
            </h4>

            <div class="space-y-1.5">
              <span class="text-xs font-bold block" style="color:var(--text-muted);">Servicios frecuentes (toca para rellenar):</span>
              <div id="cot-gen-quick-chips" class="chip-group"></div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div class="${showInternalCosts ? 'sm:col-span-6' : 'sm:col-span-8'} form-group">
                <label for="cot-gen-service" class="form-label"><span>Concepto / Servicio Principal *</span></label>
                <input
                  type="text"
                  id="cot-gen-service"
                  value="${escaparHtml(quoteValues.servicioPrincipal)}"
                  placeholder="Ej. Mantenimiento preventivo, Reset almohadillas, Cambio joystick..."
                  class="form-input"
                />
              </div>

              ${
                showInternalCosts
                  ? `
                  <div class="sm:col-span-3 form-group">
                    <label for="cot-gen-cost" class="form-label"><span>Costo Pieza / Insumo (MXN)</span></label>
                    <input
                      type="number"
                      id="cot-gen-cost"
                      min="0"
                      step="1"
                      value="${quoteValues.costoServicioPrincipal}"
                      placeholder="0.00"
                      class="form-input form-input-mono"
                    />
                  </div>
                `
                  : `<input type="hidden" id="cot-gen-cost" value="${quoteValues.costoServicioPrincipal}" />`
              }

              <div class="${showInternalCosts ? 'sm:col-span-3' : 'sm:col-span-4'} form-group">
                <label for="cot-gen-labor" class="form-label"><span>Mano de Obra (MXN)</span></label>
                <input
                  type="number"
                  id="cot-gen-labor"
                  min="0"
                  step="1"
                  value="${quoteValues.manoObraPrincipal}"
                  placeholder="0.00"
                  class="form-input form-input-mono font-bold"
                />
              </div>
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs">
                <span class="font-bold" style="color:var(--text-muted);">Fondo de Garantía sobre Pieza / Insumo:</span>
                <span id="cot-gen-fund-label" class="font-mono font-bold text-amber-400">+${fundPctGeneral}%</span>
              </div>
              <div class="chip-group">
                ${PORCENTAJES_FONDO_GARANTIA.map(
                  (pct) => `
                  <button
                    type="button"
                    data-fund-general="${pct}"
                    class="chip-btn chip-btn-sm ${pct === fundPctGeneral ? 'is-selected' : ''}"
                  >+${pct}%</button>
                `
                ).join('')}
              </div>
            </div>

            <div class="rounded-xl border p-3 space-y-1" style="background:var(--bg-input);border-color:var(--border-subtle);">
              <span class="text-[11px] block" style="color:var(--text-muted);">Subtotal Servicio Principal (MXN):</span>
              <div id="cot-gen-total-display" class="text-xl font-black font-mono text-emerald-400">$0.00 MXN</div>
              <div id="cot-gen-meta-display" class="text-[11px]" style="color:var(--text-muted);">Selecciona un servicio rápido o ingresa mano de obra / insumo</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card cot-section-box is-collapsed" data-cot-section="extras">
        <button type="button" class="cot-section-toggle" data-toggle-cot-section="extras" aria-expanded="false">
          <span class="card-title" style="margin:0;">
            <i class="fa-solid fa-puzzle-piece theme-text" aria-hidden="true"></i>
            <span>Extras de Reparación / Servicios Adicionales</span>
          </span>
          <span class="flex items-center gap-2">
            <span id="cot-sum-extras" class="cot-section-summary">0 extras</span>
            <i class="fa-solid fa-chevron-down cot-section-chevron" aria-hidden="true"></i>
          </span>
        </button>

        <div class="cot-section-body space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs" style="color:var(--text-muted);">
              Total Extras: <strong id="cot-extras-subtotal" class="text-sm font-black font-mono text-sky-400">$0.00 MXN</strong>
            </span>
            <button type="button" id="btn-add-unlimited-extra" class="btn btn-primary btn-sm">
              <i class="fa-solid fa-plus" aria-hidden="true"></i>
              <span>Agregar Otro Extra <span id="cot-add-extra-count">(0)</span></span>
            </button>
          </div>

          <div id="cot-unlimited-extras-list" class="space-y-3"></div>
        </div>
      </div>

      <div class="card cot-section-box is-collapsed" data-cot-section="descuento">
        <button type="button" class="cot-section-toggle" data-toggle-cot-section="descuento" aria-expanded="false">
          <span class="card-title" style="margin:0;">
            <i class="fa-solid fa-percent theme-text" aria-hidden="true"></i>
            <span>Descuento General y Garantía Automática</span>
          </span>
          <span class="flex items-center gap-2">
            <span id="cot-sum-descuento" class="cot-section-summary">Sin desc. · Garantía 100%</span>
            <i class="fa-solid fa-chevron-down cot-section-chevron" aria-hidden="true"></i>
          </span>
        </button>

        <div class="cot-section-body space-y-3">
          <div class="text-[11px]" style="color:var(--text-muted);">Uso interno (no se muestra % al cliente)</div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="chip-group flex-1">
              ${PORCENTAJES_DESCUENTO.map(
                (pct) => `
                <button
                  type="button"
                  data-discount-pct="${pct}"
                  class="chip-btn chip-btn-sm ${pct === discountPct ? 'is-selected' : ''}"
                >${pct}%</button>
              `
              ).join('')}
            </div>

            <div style="width:6.5rem;">
              <input
                type="number"
                id="cot-discount-custom"
                min="0"
                max="100"
                step="1"
                value="${discountPct}"
                aria-label="Porcentaje de descuento libre"
                class="form-input form-input-mono text-xs text-center font-bold"
              />
            </div>
          </div>

          <div id="cot-warranty-banner" class="rounded-xl border p-3"></div>
        </div>
      </div>

      <div class="card card-accent cot-section-box" data-cot-section="resumen">
        <button type="button" class="cot-section-toggle" data-toggle-cot-section="resumen" aria-expanded="true">
          <span class="card-title" style="margin:0;">
            <i class="fa-solid fa-file-invoice-dollar theme-text" aria-hidden="true"></i>
            <span>Resumen Final y Pasar a Recepción</span>
          </span>
          <span class="flex items-center gap-2">
            <span id="cot-sum-resumen" class="cot-section-summary">$0.00 MXN</span>
            <i class="fa-solid fa-chevron-down cot-section-chevron" aria-hidden="true"></i>
          </span>
        </button>

        <div class="cot-section-body space-y-4">
          <div id="cot-consolidated-summary"></div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button type="button" id="btn-cot-save" class="btn btn-primary">
              <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
              <span>Guardar Presupuesto</span>
            </button>
            <button type="button" id="btn-cot-print" class="btn btn-secondary">
              <i class="fa-solid fa-print" aria-hidden="true"></i>
              <span>Ticket Térmico</span>
            </button>
            <a id="btn-cot-whatsapp" href="https://wa.me/" target="_blank" rel="noopener noreferrer" class="btn btn-success">
              <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
              <span>Enviar Cotización WA</span>
            </a>
          </div>

          <div id="cot-convert-mobile-buttons" class="pt-3 border-t space-y-2" style="border-color:var(--border-subtle);">
            <span class="text-xs font-bold block" style="color:var(--text-muted);">Pasar Opción Aceptada a Recepción de Equipos:</span>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button type="button" id="btn-convert-incell" class="btn btn-secondary btn-sm" disabled>
                Recepción INCELL
              </button>
              <button type="button" id="btn-convert-oled" class="btn btn-primary btn-sm" disabled>
                Recepción OLED
              </button>
              <button type="button" id="btn-convert-extras" class="btn btn-secondary btn-sm" disabled>
                Recepción Pieza
              </button>
              <button type="button" id="btn-convert-combo-incell" class="btn btn-secondary btn-sm" disabled>
                INCELL + Extras
              </button>
              <button type="button" id="btn-convert-combo-oled" class="btn btn-success btn-sm" disabled>
                OLED + Extras
              </button>
            </div>
          </div>

          <div id="cot-convert-general-buttons" class="hidden pt-3 border-t space-y-2" style="border-color:var(--border-subtle);">
            <span class="text-xs font-bold block" style="color:var(--text-muted);">Pasar Opción Aceptada a Recepción de Equipos:</span>
            <button type="button" id="btn-convert-general-total" class="btn btn-success w-full" disabled>
              <i class="fa-solid fa-clipboard-check" aria-hidden="true"></i>
              <span>Pasar a Recepción de Equipos</span>
            </button>
          </div>
        </div>
      </div>

      <div class="card cot-section-box is-collapsed" data-cot-section="historial">
        <button type="button" class="cot-section-toggle" data-toggle-cot-section="historial" aria-expanded="false">
          <span class="card-title" style="margin:0;">
            <i class="fa-solid fa-clock-rotate-left theme-text" aria-hidden="true"></i>
            <span>Presupuestos Guardados</span>
          </span>
          <span class="flex items-center gap-2">
            <span id="cot-sum-historial" class="cot-section-summary">0 guardado(s)</span>
            <i class="fa-solid fa-chevron-down cot-section-chevron" aria-hidden="true"></i>
          </span>
        </button>

        <div class="cot-section-body">
          <div id="cot-history-list" class="space-y-2.5"></div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-toggle-cot-section]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const secKey = btn.getAttribute('data-toggle-cot-section');
      if (!secKey) return;
      setSectionCollapsed(secKey, !collapsedSections.has(secKey));
    });
  });

  container.querySelector('#cot-btn-expand-all')?.addEventListener('click', () => {
    collapsedSections.clear();
    syncSectionCollapseState();
  });

  container.querySelector('#cot-btn-collapse-all')?.addEventListener('click', () => {
    allCotSectionKeys.forEach((k) => collapsedSections.add(k));
    syncSectionCollapseState();
  });

  const brandInput = container.querySelector('#cot-brand');
  const modelInput = container.querySelector('#cot-model');
  const laborInput = container.querySelector('#cot-labor');

  const checkAutoApplePlatform = () => {
    quoteValues.marca = String(brandInput?.value || '').trim();
    quoteValues.modelo = String(modelInput?.value || '').trim();

    if (activeCategory === 'CELULARES') {
      const fullText = `${quoteValues.marca} ${quoteValues.modelo}`.toLowerCase();
      if (
        (fullText.includes('iphone') ||
          fullText.includes('apple') ||
          fullText.includes('ipad')) &&
        selectedPlatform !== 'APPLE'
      ) {
        selectedPlatform = 'APPLE';
        const defaultIosTier = platformCatalog.APPLE.tiers[0];
        selectedTierId = defaultIosTier.id;
        quoteValues.manoObraCelular = redondearMXN(defaultIosTier.labor);
        if (laborInput) laborInput.value = quoteValues.manoObraCelular;
        refreshPlatformAndTierCards();
      }
    }
    recalculateUI();
  };

  brandInput?.addEventListener('input', checkAutoApplePlatform);
  modelInput?.addEventListener('input', checkAutoApplePlatform);

  container.querySelector('#cot-client-name')?.addEventListener('input', (e) => {
    quoteValues.clienteNombre = e.target.value;
    recalculateUI();
  });

  container.querySelector('#cot-client-phone')?.addEventListener('input', (e) => {
    quoteValues.clienteTelefono = e.target.value;
    recalculateUI();
  });

  container.querySelector('#cot-delivery-time')?.addEventListener('change', (e) => {
    quoteValues.tiempoEntrega = e.target.value;
    recalculateUI();
  });

  laborInput?.addEventListener('input', (e) => {
    quoteValues.manoObraCelular = redondearMXN(e.target.value);
    recalculateUI();
  });

  container.querySelector('#cot-cost-incell')?.addEventListener('input', (e) => {
    quoteValues.costoIncell = redondearMXN(e.target.value);
    recalculateUI();
  });

  container.querySelector('#cot-cost-oled')?.addEventListener('input', (e) => {
    quoteValues.costoOled = redondearMXN(e.target.value);
    recalculateUI();
  });

  container.querySelector('#cot-gen-service')?.addEventListener('input', (e) => {
    quoteValues.servicioPrincipal = e.target.value;
    recalculateUI();
  });

  container.querySelector('#cot-gen-cost')?.addEventListener('input', (e) => {
    quoteValues.costoServicioPrincipal = redondearMXN(e.target.value);
    recalculateUI();
  });

  container.querySelector('#cot-gen-labor')?.addEventListener('input', (e) => {
    quoteValues.manoObraPrincipal = redondearMXN(e.target.value);
    recalculateUI();
  });

  container.querySelectorAll('[data-fund-incell]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fundPctIncell = Number(btn.getAttribute('data-fund-incell')) || 0;
      const lbl = container.querySelector('#cot-incell-fund-label');
      if (lbl) lbl.textContent = `+${fundPctIncell}%`;
      container.querySelectorAll('[data-fund-incell]').forEach((b) => {
        b.classList.toggle('is-selected', b === btn);
      });
      recalculateUI();
    });
  });

  container.querySelectorAll('[data-fund-oled]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fundPctOled = Number(btn.getAttribute('data-fund-oled')) || 0;
      const lbl = container.querySelector('#cot-oled-fund-label');
      if (lbl) lbl.textContent = `+${fundPctOled}%`;
      container.querySelectorAll('[data-fund-oled]').forEach((b) => {
        b.classList.toggle('is-selected', b === btn);
      });
      recalculateUI();
    });
  });

  container.querySelectorAll('[data-fund-general]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fundPctGeneral = Number(btn.getAttribute('data-fund-general')) || 0;
      const lbl = container.querySelector('#cot-gen-fund-label');
      if (lbl) lbl.textContent = `+${fundPctGeneral}%`;
      container.querySelectorAll('[data-fund-general]').forEach((b) => {
        b.classList.toggle('is-selected', b === btn);
      });
      if (activeCategory !== 'CELULARES') {
        renderizarChipsServicioGeneral({
          container,
          activeCategory,
          fundPctGeneral,
          onAfterApplyPreset: ({ label, costo, manoObra }) => {
            if (label !== undefined) quoteValues.servicioPrincipal = label;
            if (costo !== undefined) quoteValues.costoServicioPrincipal = redondearMXN(costo);
            if (manoObra !== undefined) quoteValues.manoObraPrincipal = redondearMXN(manoObra);
            recalculateUI();
          }
        });
      }
      recalculateUI();
    });
  });

  container.querySelector('#btn-add-unlimited-extra')?.addEventListener('click', () => {
    extrasList.push({
      concepto: '',
      costoRefaccion: 0,
      manoObra: 0,
      inventoryId: ''
    });
    refreshUnlimitedExtrasCards();
    recalculateUI();
  });

  const discountCustomInput = container.querySelector('#cot-discount-custom');

  const applyDiscountPercentage = (newPct) => {
    discountPct = Math.max(0, Math.min(100, Number(newPct) || 0));
    if (discountCustomInput && Number(discountCustomInput.value) !== discountPct) {
      discountCustomInput.value = discountPct;
    }
    container.querySelectorAll('[data-discount-pct]').forEach((b) => {
      const chipVal = Number(b.getAttribute('data-discount-pct'));
      b.classList.toggle('is-selected', chipVal === discountPct);
    });
    recalculateUI();
  };

  container.querySelectorAll('[data-discount-pct]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyDiscountPercentage(Number(btn.getAttribute('data-discount-pct')) || 0);
    });
  });

  discountCustomInput?.addEventListener('input', (e) => {
    applyDiscountPercentage(e.target.value);
  });

  container.querySelector('#btn-cot-save')?.addEventListener('click', async () => {
    const state = computeQuoteState();
    try {
      const saved = await guardarPresupuestoEnHistorial(state, session);
      savedQuotes.unshift(saved);
      refreshSavedQuotesList();
      recalculateUI();
      window.RedOne?.toast?.(`Presupuesto ${saved.folio} guardado correctamente`, 'success');
    } catch (err) {
      window.RedOne?.toast?.(`Error al guardar presupuesto: ${err.message}`, 'error');
    }
  });

  container.querySelector('#btn-cot-print')?.addEventListener('click', async () => {
    const state = computeQuoteState();
    const folio = await generateNextFolio(STORES.QUOTES, 'COT');
    imprimirTicketCotizacion(state, folio);
  });

  container.querySelector('#btn-convert-incell')?.addEventListener('click', () => {
    enviarCotizacionARecepcion(computeQuoteState(), 'INCELL');
  });
  container.querySelector('#btn-convert-oled')?.addEventListener('click', () => {
    enviarCotizacionARecepcion(computeQuoteState(), 'OLED');
  });
  container.querySelector('#btn-convert-extras')?.addEventListener('click', () => {
    enviarCotizacionARecepcion(computeQuoteState(), 'EXTRAS');
  });
  container.querySelector('#btn-convert-combo-incell')?.addEventListener('click', () => {
    enviarCotizacionARecepcion(computeQuoteState(), 'COMBO_INCELL');
  });
  container.querySelector('#btn-convert-combo-oled')?.addEventListener('click', () => {
    enviarCotizacionARecepcion(computeQuoteState(), 'COMBO_OLED');
  });
  container.querySelector('#btn-convert-general-total')?.addEventListener('click', () => {
    enviarCotizacionARecepcion(computeQuoteState(), 'GENERAL');
  });

  mountInventoryQuickPicker({
    fabTitle: 'Consultar / Agregar pieza del inventario a cotización',
    subtitle: 'Cotizar pieza con Precio Público (descuenta al guardar orden)',
    actionLabel: '+ Cotizar',
    requireStock: false,
    onSelect: (part) => {
      const publicPrice = redondearMXN(part.precioPublico ?? part.costoCompra ?? 0);
      const refCost = redondearMXN(part.costoCompra ?? publicPrice);

      if (activeCategory === 'CELULARES' && (part.kind === 'OLED' || part.kind === 'INCELL')) {
        setSectionCollapsed('opciones', false);
        if (part.kind === 'OLED') {
          quoteValues.costoOled = publicPrice;
          const oledInp = container.querySelector('#cot-cost-oled');
          if (oledInp) oledInp.value = publicPrice;
        } else {
          quoteValues.costoIncell = publicPrice;
          const incellInp = container.querySelector('#cot-cost-incell');
          if (incellInp) incellInp.value = publicPrice;
        }
        addQuoteInventoryId(part.id);
        recalculateUI();
        window.RedOne?.toast?.(
          `Aplicado a ${part.kindLabel} (${formatMXN(publicPrice)}): ${part.nombre}`,
          'success'
        );
        return;
      }

      if (activeCategory !== 'CELULARES') {
        setSectionCollapsed('opciones', false);
        const srvInp = container.querySelector('#cot-gen-service');
        const costInp = container.querySelector('#cot-gen-cost');
        if (!quoteValues.servicioPrincipal.trim()) {
          quoteValues.servicioPrincipal = part.nombre;
          if (srvInp) srvInp.value = part.nombre;
        }
        quoteValues.costoServicioPrincipal = publicPrice;
        if (costInp) costInp.value = publicPrice;
        addQuoteInventoryId(part.id);
        recalculateUI();
        window.RedOne?.toast?.(
          `Agregado al servicio (${formatMXN(publicPrice)}): ${part.nombre}`,
          'success'
        );
        return;
      }

      setSectionCollapsed('extras', false);
      extrasList.push({
        concepto: part.nombre,
        costoRefaccion: refCost,
        manoObra: publicPrice,
        inventoryId: part.id ? String(part.id).trim() : ''
      });
      refreshUnlimitedExtrasCards();
      recalculateUI();
      window.RedOne?.toast?.(
        `Agregado a Extras (${formatMXN(publicPrice)}): ${part.nombre}`,
        'success'
      );
    }
  });

  if (typeof window !== 'undefined') {
    const onRouteExit = () => {
      const currentHash = String(window.location.hash || '');
      if (!currentHash.startsWith('#cotizador')) {
        unmountInventoryQuickPicker();
        window.removeEventListener('hashchange', onRouteExit);
      }
    };
    window.addEventListener('hashchange', onRouteExit);
  }

  refreshCategoryCards();
  applyCategoryWorkspaceVisibility();
  refreshPlatformAndTierCards();
  refreshUnlimitedExtrasCards();
  recalculateUI();
  refreshSavedQuotesList();
  syncSectionCollapseState();
}

registerRoute('cotizador', renderCotizadorView);

export default {
  renderCotizadorView
};
