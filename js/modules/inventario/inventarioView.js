/**
 * ============================================================================
 * REDONE V5.0 — INVENTARIO CON FORMULARIO DINÁMICO Y EXPORTACIÓN CSV/EXCEL
 * Archivo: js/modules/inventario/inventarioView.js
 * ============================================================================
 * - 10 Familias desplegables con contador real (sin scroll infinito):
 *     1. Pantallas / Displays
 *     2. Micas / Hidrogel
 *     3. Cargadores (Teléfono, Laptop, Auto · Watts 15W-120W · Completo / Solo Cubo)
 *     4. Cables
 *     5. Audífonos
 *     6. Fundas / Protectores
 *     7. Centros de Carga
 *     8. Baterías
 *     9. Accesorios / Gadgets (Tarjetitas: Soportes Auto, Power Banks, MicroSD,
 *        USB, Adaptadores OTG, Bocinas Portátiles, Trípodes, Smartwatch, Manual)
 *    10. Otros (Tarjetitas: Refacciones Varias, Flexores, Cámaras, Tapas Traseras,
 *        Adhesivos, Herramientas, Insumos, Manual)
 * - Formulario inteligente retráctil que muestra ÚNICAMENTE los campos
 *   relevantes según la familia seleccionada y autogenera el nombre limpio.
 * - Exportación independiente exclusiva de Administrador en Vista Completa:
 *     1. Exportar Todo el Inventario a CSV / Excel (UTF-8 BOM, MXN).
 *     2. Exportar Lista de Faltantes / Surtido (Stock Bajo + Agotados).
 * - Sincroniza con la nube (cloudSyncService) las altas, ediciones, ajustes +/-
 *   y eliminaciones puntuales de artículos, manteniendo las cargas masivas y el
 *   inventario completo únicamente manuales desde Configuración.
 * - Compatible con todas las Bases Visuales (Blanco Puro, Negro Carbono,
 *   Gris Pizarra y Crema) y con cualquier Color de Tema (--theme-accent).
 * - Respeta Modo Mostrador ocultando costos internos, exportación y edición.
 * - Moneda estricta: Pesos Mexicanos ($0.00 MXN). Marca limpia: RedOne.
 */

import { registerRoute } from '../../core/router.js';
import { canViewInternalCosts, isAdmin } from '../../core/permissions.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import { formatMXN } from '../../services/orderService.js';
import { cloudSyncService } from '../../services/cloudSyncService.js';

const CATEGORY_CARDS_META = [
  { id: 'Pantallas / Displays', label: 'Pantallas / Displays', shortLabel: 'Pantalla / Display', icon: 'fa-mobile-screen-button', accent: '#38BDF8' },
  { id: 'Micas / Hidrogel', label: 'Micas / Hidrogel', shortLabel: 'Mica / Hidrogel', icon: 'fa-shield-halved', accent: '#10B981' },
  { id: 'Cargadores', label: 'Cargadores', shortLabel: 'Cargador', icon: 'fa-plug', accent: '#F59E0B' },
  { id: 'Cables', label: 'Cables', shortLabel: 'Cable', icon: 'fa-bolt', accent: '#EC4899' },
  { id: 'Audífonos', label: 'Audífonos', shortLabel: 'Audífonos', icon: 'fa-headphones', accent: '#F43F5E' },
  { id: 'Fundas / Protectores', label: 'Fundas / Protectores', shortLabel: 'Funda / Protector', icon: 'fa-mobile', accent: '#A855F7' },
  { id: 'Centros de Carga', label: 'Centros de Carga', shortLabel: 'Centro de Carga', icon: 'fa-plug-circle-bolt', accent: '#FB923C' },
  { id: 'Baterías', label: 'Baterías', shortLabel: 'Batería', icon: 'fa-battery-three-quarters', accent: '#22C55E' },
  { id: 'Accesorios / Gadgets', label: 'Accesorios / Gadgets', shortLabel: 'Accesorio / Gadget', icon: 'fa-sd-card', accent: '#60A5FA' },
  { id: 'Otros', label: 'Otros', shortLabel: 'Otros', icon: 'fa-box-open', accent: '#94A3B8' }
];

const QUICK_PHONE_BRANDS = [
  'Samsung',
  'Motorola',
  'Xiaomi / Redmi',
  'Apple / iPhone',
  'Oppo',
  'Huawei / Honor',
  'ZTE / Otros'
];

const MICA_MATERIALS = [
  { id: 'Hidrogel UV (Ultravioleta)', desc: 'Curado UV · Alta resistencia' },
  { id: 'Hidrogel Normal', desc: 'Flexible · Económica' },
  { id: 'Cristal Templado', desc: 'Vidrio templado 9H' }
];

const MICA_FINISHES = [
  { id: 'HD / Transparente', desc: 'Claridad total' },
  { id: 'Mate', desc: 'Antirreflejo / Gamer' },
  { id: 'Privacidad HD', desc: 'Anti-espía brillante' },
  { id: 'Privacidad Mate', desc: 'Anti-espía + antirreflejo' }
];

const CHARGER_DEVICES = [
  { id: 'Teléfono', icon: 'fa-mobile-screen', desc: 'Celular / Tablet' },
  { id: 'Laptop', icon: 'fa-laptop', desc: 'Notebook / Ultrabook' },
  { id: 'Auto / Carro', icon: 'fa-car', desc: 'Encendedor 12V/24V' }
];

const CHARGER_WATTAGES = [
  '15W',
  '20W',
  '25W',
  '30W',
  '33W',
  '45W',
  '65W',
  '90W',
  '100W',
  '120W'
];

const CHARGER_FORMATS = [
  { id: 'Completo (Cubo + Cable)', icon: 'fa-box', desc: 'Incluye cable en caja' },
  { id: 'Solo Cubo', icon: 'fa-cube', desc: 'Únicamente cabezal / eliminador' }
];

const CHARGER_CONNECTORS = [
  'Tipo C a Tipo C',
  'USB-A a Tipo C',
  'Tipo C a Lightning',
  'USB-A a Lightning',
  'Micro USB (V8)',
  'Punta Laptop'
];

const HEADPHONE_TYPES = [
  { id: 'Cableados', icon: 'fa-plug', desc: '3.5mm / Tipo C / Lightning' },
  { id: 'Inalámbricos', icon: 'fa-bluetooth-b', desc: 'Bluetooth / TWS / Diadema' }
];

const ACCESSORY_TYPES = [
  { id: 'Soporte para Auto', icon: 'fa-car-side', desc: 'Magnético / Rejilla / Tablero' },
  { id: 'Power Bank', icon: 'fa-battery-full', desc: 'Batería portátil externa' },
  { id: 'Memoria MicroSD', icon: 'fa-sd-card', desc: '32GB / 64GB / 128GB+' },
  { id: 'Memoria USB', icon: 'fa-hard-drive', desc: 'Pendrive / Flash Drive' },
  { id: 'Adaptador OTG', icon: 'fa-shuffle', desc: 'Tipo C / Micro / Lightning' },
  { id: 'Bocina Portátil', icon: 'fa-volume-high', desc: 'Bluetooth / Mini bocina' },
  { id: 'Aro de Luz / Trípode', icon: 'fa-camera-retro', desc: 'Selfie stick / Soporte mesa' },
  { id: 'Smartwatch / Banda', icon: 'fa-clock', desc: 'Reloj / Extensible' },
  { id: 'Otro (Manual)', icon: 'fa-pen', desc: 'Escribir nombre directo' }
];

const OTHER_SUBTYPES = [
  { id: 'Refacciones Varias', icon: 'fa-microchip', desc: 'Altavoz, auricular, vibrador' },
  { id: 'Flexores', icon: 'fa-ribbon', desc: 'Flex carga, encendido, huella' },
  { id: 'Cámaras', icon: 'fa-camera', desc: 'Cámara trasera / frontal / cristal' },
  { id: 'Tapas Traseras', icon: 'fa-mobile-retro', desc: 'Carcasa / cristal trasero' },
  { id: 'Adhesivos', icon: 'fa-fill-drip', desc: 'B7000, T7000, cinta doble cara' },
  { id: 'Herramientas', icon: 'fa-screwdriver-wrench', desc: 'Desarmadores, pinzas, espátulas' },
  { id: 'Insumos / Limpieza', icon: 'fa-spray-can-sparkles', desc: 'Alcohol isopropílico, paños' },
  { id: 'Otro (Manual)', icon: 'fa-pen', desc: 'Escribir nombre directo' }
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeCsvCell(val) {
  const str = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  if (/[",;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function roundMXN(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100) / 100;
}

function getNextNumericCode(items) {
  let maxCode = 100;
  (items || []).forEach((it) => {
    const raw = String(it.codigoNumerico || it.codigo || '').replace(/\D/g, '');
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > maxCode) {
        maxCode = parsed;
      }
    }
  });
  return String(maxCode + 1);
}

/**
 * Normaliza categorías heredadas (ej. "Refacciones Varias" -> "Otros")
 */
function normalizeCategoryName(rawCat) {
  const c = String(rawCat || '').trim();
  if (!c || c === 'Refacciones Varias') return 'Otros';
  if (c === 'Accesorios / Cables') return 'Accesorios / Gadgets';
  return c;
}

/**
 * Detecta la marca del dispositivo a partir de marca explícita, compatibilidad o nombre
 */
function detectItemBrand(item) {
  const explicitBrand = String(item.marca || '').trim();
  if (explicitBrand) return explicitBrand;

  const text = `${item.nombre || ''} ${item.compatibilidad || ''}`.toLowerCase();

  if (/\b(iphone|ipad|apple|ios|11 pro|12 pro|13 pro|14 pro|15 pro|16 pro)\b/.test(text)) {
    return 'Apple / iPhone';
  }
  if (/\b(samsung|galaxy|a0\d|a1\d|a2\d|a3\d|a5\d|a7\d|s2\d|note 10|note 20|j\d)\b/.test(text)) {
    return 'Samsung';
  }
  if (/\b(moto|motorola|edge|g\d{2}|e\d{2}|one fusion)\b/.test(text)) {
    return 'Motorola';
  }
  if (/\b(xiaomi|redmi|poco|mi \d|note \d{1,2})\b/.test(text)) {
    return 'Xiaomi / Redmi';
  }
  if (/\b(oppo|reno|realme)\b/.test(text)) {
    return 'Oppo';
  }
  if (/\b(huawei|honor|nova|y\d|p\d{2})\b/.test(text)) {
    return 'Huawei / Honor';
  }
  if (/\b(zte|blade|alcatel|tcl|hisense|infinix|tecno)\b/.test(text)) {
    return 'ZTE / Otros';
  }
  return 'General / Universal';
}

/**
 * Descarga un archivo CSV con BOM UTF-8 compatible con Excel y Google Sheets
 */
function triggerCsvDownload(filename, headers, rows) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(','))
  ];
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function renderInventarioView(container, session) {
  const showInternalCosts = canViewInternalCosts(session?.role);
  const userIsAdmin = isAdmin(session?.role);
  const canEditInventory = userIsAdmin && showInternalCosts;

  let items = await storageAdapter.getAll(STORES.INVENTORY);
  items = items.map((it) => ({
    ...it,
    categoria: normalizeCategoryName(it.categoria)
  }));
  items.sort((a, b) => {
    const ca = Number(String(a.codigoNumerico || a.codigo || '').replace(/\D/g, '') || 999999);
    const cb = Number(String(b.codigoNumerico || b.codigo || '').replace(/\D/g, '') || 999999);
    return ca - cb;
  });

  // Estado de vista de listado (contraído por defecto)
  let searchQuery = '';
  let activeCategory = 'NINGUNA';
  let activeBrand = 'TODAS';
  let stockStatusFilter = 'TODOS';

  // Estado del Asistente Inteligente de Alta / Edición
  let editingItemId = null;
  let isFormExpanded = false;
  let formState = {
    codigoNumerico: '',
    categoria: 'Pantallas / Displays',
    marca: '',
    modelo: '',
    compatibilidad: '',
    micaMaterial: 'Hidrogel UV (Ultravioleta)',
    micaFinish: 'HD / Transparente',
    chargerDevice: 'Teléfono',
    chargerWattage: '20W',
    chargerFormat: 'Completo (Cubo + Cable)',
    chargerConnector: 'Tipo C a Tipo C',
    headphoneType: 'Inalámbricos',
    accessoryType: 'Soporte para Auto',
    otherSubtype: 'Refacciones Varias',
    nombreManual: '',
    nameEditedManually: false,
    costoCompra: '',
    precioPublico: '',
    stock: '1',
    stockMinimo: '2'
  };

  const exportFullInventoryCsv = () => {
    if (!canEditInventory) return;
    if (items.length === 0) {
      window.RedOne?.toast?.('No hay artículos en inventario para exportar.', 'warning');
      return;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const headers = [
      'Codigo Numerico',
      'Categoria',
      'Marca',
      'Modelo',
      'Nombre Articulo',
      'Compatibilidad',
      'Existencia Actual',
      'Stock Minimo',
      'Estado Stock',
      'Costo Compra (MXN)',
      'Precio Publico (MXN)',
      'Utilidad Unitaria (MXN)',
      'Inversion Total Costo (MXN)',
      'Valor Venta Total (MXN)'
    ];

    const rows = items.map((it) => {
      const code = String(it.codigoNumerico || it.codigo || '');
      const stock = Math.max(0, Number(it.stock ?? 0));
      const minStock = Math.max(0, Number(it.stockMinimo ?? 2));
      const status = stock <= 0 ? 'AGOTADO' : stock <= minStock ? 'STOCK BAJO' : 'DISPONIBLE';
      const cost = roundMXN(it.costoCompra || it.costo || 0);
      const price = roundMXN(it.precioPublico || it.precio || 0);
      const unitMargin = Math.round((price - cost) * 100) / 100;
      const totalCost = roundMXN(cost * stock);
      const totalRetail = roundMXN(price * stock);

      return [
        code,
        normalizeCategoryName(it.categoria),
        detectItemBrand(it),
        it.modelo || '',
        it.nombre || '',
        it.compatibilidad || '',
        stock,
        minStock,
        status,
        cost.toFixed(2),
        price.toFixed(2),
        unitMargin.toFixed(2),
        totalCost.toFixed(2),
        totalRetail.toFixed(2)
      ];
    });

    triggerCsvDownload(`RedOne-Inventario-Completo-${todayStr}.csv`, headers, rows);
    window.RedOne?.toast?.(`Inventario exportado (${items.length} códigos en CSV/Excel).`, 'success');
  };

  const exportLowStockRestockCsv = () => {
    if (!canEditInventory) return;
    const shortageItems = items.filter((it) => {
      const stock = Math.max(0, Number(it.stock ?? 0));
      const minStock = Math.max(0, Number(it.stockMinimo ?? 2));
      return stock <= minStock;
    });

    if (shortageItems.length === 0) {
      window.RedOne?.toast?.('No tienes artículos agotados ni con stock bajo por surtir.', 'info');
      return;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const headers = [
      'Codigo Numerico',
      'Categoria',
      'Marca',
      'Nombre Articulo',
      'Compatibilidad',
      'Existencia Actual',
      'Stock Minimo',
      'Piezas Sugeridas a Pedir',
      'Estado',
      'Ultimo Costo Compra (MXN)',
      'Inversion Estimada Pedido (MXN)'
    ];

    const rows = shortageItems.map((it) => {
      const code = String(it.codigoNumerico || it.codigo || '');
      const stock = Math.max(0, Number(it.stock ?? 0));
      const minStock = Math.max(1, Number(it.stockMinimo ?? 2));
      const suggestedQty = Math.max(1, minStock * 2 - stock);
      const status = stock <= 0 ? 'AGOTADO' : 'STOCK BAJO';
      const cost = roundMXN(it.costoCompra || it.costo || 0);
      const estOrderCost = roundMXN(cost * suggestedQty);

      return [
        code,
        normalizeCategoryName(it.categoria),
        detectItemBrand(it),
        it.nombre || '',
        it.compatibilidad || '',
        stock,
        minStock,
        suggestedQty,
        status,
        cost.toFixed(2),
        estOrderCost.toFixed(2)
      ];
    });

    triggerCsvDownload(`RedOne-Lista-Surtido-Faltantes-${todayStr}.csv`, headers, rows);
    window.RedOne?.toast?.(
      `Lista de surtido exportada (${shortageItems.length} artículos por pedir).`,
      'success'
    );
  };

  /**
   * Construye el nombre limpio y estandarizado según la categoría y respuestas del formulario
   */
  const computeGeneratedName = () => {
    const cat = formState.categoria;
    const brand = String(formState.marca || '').trim();
    const model = String(formState.modelo || '').trim();

    if (cat === 'Pantallas / Displays') {
      const parts = ['Display', brand, model].filter(Boolean);
      return parts.length > 1 ? parts.join(' ') : '';
    }

    if (cat === 'Centros de Carga') {
      const parts = ['Centro de Carga', brand, model].filter(Boolean);
      return parts.length > 1 ? parts.join(' ') : '';
    }

    if (cat === 'Baterías') {
      const parts = ['Batería', brand, model].filter(Boolean);
      return parts.length > 1 ? parts.join(' ') : '';
    }

    if (cat === 'Micas / Hidrogel') {
      const mat = String(formState.micaMaterial || '').trim();
      const fin = String(formState.micaFinish || '').trim();
      if (!mat && !fin) return 'Mica Protectora';
      return `Mica ${mat}${fin ? ` · ${fin}` : ''}`;
    }

    if (cat === 'Cargadores') {
      const dev = String(formState.chargerDevice || '').trim();
      const watts = String(formState.chargerWattage || '').trim();
      const fmt = String(formState.chargerFormat || '').trim();
      const conn = String(formState.chargerConnector || '').trim();
      const head = ['Cargador', dev, watts, brand].filter(Boolean).join(' ');
      const tail = [fmt, conn].filter(Boolean).join(' · ');
      return tail ? `${head} (${tail})` : head;
    }

    if (cat === 'Audífonos') {
      const type = String(formState.headphoneType || '').trim();
      const parts = ['Audífonos', type, brand, model].filter(Boolean);
      return parts.join(' ');
    }

    if (cat === 'Fundas / Protectores') {
      const parts = ['Funda', brand, model].filter(Boolean);
      return parts.length > 1 ? parts.join(' ') : '';
    }

    if (cat === 'Accesorios / Gadgets') {
      const accType = String(formState.accessoryType || '').trim();
      if (accType === 'Otro (Manual)') {
        return String(formState.nombreManual || '').trim();
      }
      const parts = [accType, brand, model].filter(Boolean);
      return parts.join(' ');
    }

    if (cat === 'Otros') {
      const sub = String(formState.otherSubtype || '').trim();
      if (sub === 'Otro (Manual)') {
        return String(formState.nombreManual || '').trim();
      }
      const singularPrefix =
        sub === 'Flexores'
          ? 'Flexor'
          : sub === 'Cámaras'
            ? 'Cámara'
            : sub === 'Tapas Traseras'
              ? 'Tapa Trasera'
              : sub === 'Refacciones Varias'
                ? 'Refacción'
                : sub;
      const parts = [singularPrefix, brand, model].filter(Boolean);
      return parts.join(' ');
    }

    return String(formState.nombreManual || '').trim();
  };

  const getEffectiveItemName = () => {
    if (formState.nameEditedManually && String(formState.nombreManual || '').trim()) {
      return String(formState.nombreManual).trim();
    }
    const autoName = computeGeneratedName();
    return autoName || String(formState.nombreManual || '').trim();
  };

  const isListVisible = () => {
    return (
      searchQuery.trim().length > 0 ||
      activeCategory !== 'NINGUNA' ||
      stockStatusFilter !== 'TODOS'
    );
  };

  const getFilteredItems = () => {
    if (!isListVisible()) return [];

    const q = searchQuery.trim().toLowerCase();
    const isNumericSearch = /^\d+$/.test(q);

    const filtered = items.filter((item) => {
      const stock = Number(item.stock ?? 0);
      const minStock = Number(item.stockMinimo ?? 2);

      if (
        activeCategory !== 'NINGUNA' &&
        activeCategory !== 'TODOS' &&
        normalizeCategoryName(item.categoria) !== activeCategory
      ) {
        return false;
      }

      if (activeBrand !== 'TODAS' && detectItemBrand(item) !== activeBrand) {
        return false;
      }

      if (stockStatusFilter === 'AGOTADO' && stock > 0) return false;
      if (stockStatusFilter === 'BAJO' && (stock <= 0 || stock > minStock)) return false;

      if (!q) return true;

      const codeStr = String(item.codigoNumerico || item.codigo || '').toLowerCase();
      const nameStr = String(item.nombre || '').toLowerCase();
      const compStr = String(item.compatibilidad || '').toLowerCase();
      const catStr = normalizeCategoryName(item.categoria).toLowerCase();
      const brandStr = detectItemBrand(item).toLowerCase();

      if (isNumericSearch) {
        return codeStr.startsWith(q) || codeStr.includes(q);
      }

      return (
        codeStr.includes(q) ||
        nameStr.includes(q) ||
        compStr.includes(q) ||
        catStr.includes(q) ||
        brandStr.includes(q)
      );
    });

    if (isNumericSearch) {
      filtered.sort((a, b) => {
        const ca = String(a.codigoNumerico || a.codigo || '');
        const cb = String(b.codigoNumerico || b.codigo || '');
        if (ca === q && cb !== q) return -1;
        if (cb === q && ca !== q) return 1;
        const aStarts = ca.startsWith(q) ? 0 : 1;
        const bStarts = cb.startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return Number(ca || 999999) - Number(cb || 999999);
      });
    }

    return filtered;
  };

  /**
   * Renderiza el contenido dinámico del formulario inteligente según la familia elegida
   */
  const renderSmartFormBody = () => {
    const cardEl = container.querySelector('#inv-form-card');
    if (!cardEl) return;

    cardEl.classList.toggle('hidden', !isFormExpanded);
    if (!isFormExpanded) return;

    const cat = formState.categoria;
    const isDevicePart =
      cat === 'Pantallas / Displays' ||
      cat === 'Centros de Carga' ||
      cat === 'Baterías' ||
      cat === 'Fundas / Protectores';
    const isMica = cat === 'Micas / Hidrogel';
    const isCharger = cat === 'Cargadores';
    const isHeadphones = cat === 'Audífonos';
    const isAccessory = cat === 'Accesorios / Gadgets';
    const isOther = cat === 'Otros';
    const isCables = cat === 'Cables';

    const isManualAccessory = isAccessory && formState.accessoryType === 'Otro (Manual)';
    const isManualOther = isOther && formState.otherSubtype === 'Otro (Manual)';
    const hideAutoPreview = isCables || isManualAccessory || isManualOther;

    const previewName = getEffectiveItemName();

    cardEl.innerHTML = `
      <div class="card-header">
        <h3 class="card-title">
          <i class="fa-solid fa-wand-magic-sparkles theme-text" aria-hidden="true"></i>
          <span>${editingItemId ? `Editando Código #${escapeHtml(formState.codigoNumerico)}` : 'Alta Rápida en Inventario (MXN)'}</span>
        </h3>
        <button type="button" id="btn-inv-close-form" class="btn btn-secondary btn-sm">
          Cerrar
        </button>
      </div>

      <!-- PASO 1: ELEGIR TIPO DE ARTÍCULO EN TARJETITAS -->
      <div class="space-y-2">
        <span class="text-xs font-extrabold uppercase tracking-wide block" style="color:var(--text-primary);">
          1. ¿Qué tipo de artículo vas a agregar?
        </span>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
          ${CATEGORY_CARDS_META.map((meta) => {
            const selected = formState.categoria === meta.id;
            return `
              <button
                type="button"
                data-form-cat="${escapeHtml(meta.id)}"
                class="text-left rounded-xl border p-2.5 transition-all flex items-center gap-2 cursor-pointer"
                style="
                  background:${selected ? 'var(--theme-accent-soft)' : 'var(--bg-input)'};
                  border-color:${selected ? 'var(--theme-accent)' : 'var(--border-subtle)'};
                "
              >
                <i class="fa-solid ${escapeHtml(meta.icon)} text-xs shrink-0" style="color:${selected ? 'var(--theme-accent)' : escapeHtml(meta.accent)};" aria-hidden="true"></i>
                <span class="text-xs font-extrabold leading-tight" style="color:var(--text-primary);">${escapeHtml(meta.shortLabel)}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <!-- PASO 2: CAMPOS ESPECÍFICOS SEGÚN LO QUE ELEGISTE -->
      <div class="rounded-2xl border p-3.5 space-y-3" style="background:var(--bg-input);border-color:var(--border-subtle);">
        <span class="text-xs font-extrabold text-sky-400 uppercase tracking-wide block">
          2. Datos específicos de ${escapeHtml(cat)}
        </span>

        ${
          isDevicePart
            ? `
            <div class="space-y-3">
              <div class="space-y-1.5">
                <label for="f-brand" class="form-label"><span>¿Para qué marca? *</span></label>
                <div class="chip-group mb-1.5">
                  ${QUICK_PHONE_BRANDS.map(
                    (b) => `
                    <button
                      type="button"
                      data-quick-brand="${escapeHtml(b)}"
                      class="chip-btn chip-btn-sm ${formState.marca === b ? 'is-selected' : ''}"
                    >
                      ${escapeHtml(b)}
                    </button>
                  `
                  ).join('')}
                </div>
                <input
                  type="text"
                  id="f-brand"
                  value="${escapeHtml(formState.marca)}"
                  placeholder="O escribe otra marca (ej. Infinix, Tecno, LG)..."
                  class="form-input text-xs"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="form-group">
                  <label for="f-model" class="form-label"><span>¿Para qué modelo? *</span></label>
                  <input
                    type="text"
                    id="f-model"
                    value="${escapeHtml(formState.modelo)}"
                    placeholder="${cat === 'Fundas / Protectores' ? 'Ej. A54 / iPhone 13 (Uso rudo / Silicón)' : 'Ej. A54, Moto G54, Redmi Note 13...'}"
                    class="form-input font-bold"
                  />
                </div>

                <div class="form-group">
                  <label for="f-compat" class="form-label"><span>¿Para qué modelos es compatible? (Opcional)</span></label>
                  <input
                    type="text"
                    id="f-compat"
                    value="${escapeHtml(formState.compatibilidad)}"
                    placeholder="Ej. Compatible con A54 5G / A34..."
                    class="form-input"
                  />
                </div>
              </div>
            </div>
          `
            : ''
        }

        ${
          isMica
            ? `
            <div class="space-y-3">
              <div class="space-y-1.5">
                <span class="form-label"><span>Tipo de Mica (Material) *</span></span>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  ${MICA_MATERIALS.map((mat) => {
                    const active = formState.micaMaterial === mat.id;
                    return `
                      <button
                        type="button"
                        data-mica-mat="${escapeHtml(mat.id)}"
                        class="text-left rounded-xl border p-2.5 transition-all cursor-pointer"
                        style="
                          background:${active ? 'rgba(16,185,129,0.14)' : 'var(--bg-card)'};
                          border-color:${active ? '#10B981' : 'var(--border-subtle)'};
                        "
                      >
                        <strong class="text-xs font-black block" style="color:var(--text-primary);">${escapeHtml(mat.id)}</strong>
                        <span class="text-[10px] block mt-0.5" style="color:var(--text-muted);">${escapeHtml(mat.desc)}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>

              <div class="space-y-1.5">
                <span class="form-label"><span>Acabado / Variante *</span></span>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  ${MICA_FINISHES.map((fin) => {
                    const active = formState.micaFinish === fin.id;
                    return `
                      <button
                        type="button"
                        data-mica-fin="${escapeHtml(fin.id)}"
                        class="text-left rounded-xl border p-2.5 transition-all cursor-pointer"
                        style="
                          background:${active ? 'rgba(56,189,248,0.14)' : 'var(--bg-card)'};
                          border-color:${active ? '#38BDF8' : 'var(--border-subtle)'};
                        "
                      >
                        <strong class="text-xs font-black block" style="color:var(--text-primary);">${escapeHtml(fin.id)}</strong>
                        <span class="text-[10px] block mt-0.5" style="color:var(--text-muted);">${escapeHtml(fin.desc)}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>

              <div class="form-group">
                <label for="f-compat" class="form-label"><span>Nota o Compatibilidad (Opcional)</span></label>
                <input
                  type="text"
                  id="f-compat"
                  value="${escapeHtml(formState.compatibilidad)}"
                  placeholder="Universal para plotter Ytool (o especifica modelo si es cristal fijo)"
                  class="form-input text-xs"
                />
              </div>
            </div>
          `
            : ''
        }

        ${
          isCharger
            ? `
            <div class="space-y-3">
              <div class="space-y-1.5">
                <span class="form-label"><span>¿Para qué equipo es el cargador? *</span></span>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  ${CHARGER_DEVICES.map((dev) => {
                    const active = formState.chargerDevice === dev.id;
                    return `
                      <button
                        type="button"
                        data-chg-dev="${escapeHtml(dev.id)}"
                        class="text-left rounded-xl border p-2.5 transition-all flex items-center gap-2.5 cursor-pointer"
                        style="
                          background:${active ? 'rgba(245,158,11,0.14)' : 'var(--bg-card)'};
                          border-color:${active ? '#F59E0B' : 'var(--border-subtle)'};
                        "
                      >
                        <i class="fa-solid ${escapeHtml(dev.icon)} text-sm ${active ? 'text-amber-400' : ''}" style="${active ? '' : 'color:var(--text-muted);'}" aria-hidden="true"></i>
                        <div>
                          <strong class="text-xs font-black block" style="color:var(--text-primary);">${escapeHtml(dev.id)}</strong>
                          <span class="text-[10px] block" style="color:var(--text-muted);">${escapeHtml(dev.desc)}</span>
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>

              <div class="space-y-1.5">
                <span class="form-label"><span>Potencia de Carga (Watts) *</span></span>
                <div class="chip-group">
                  ${CHARGER_WATTAGES.map(
                    (w) => `
                    <button
                      type="button"
                      data-chg-watts="${escapeHtml(w)}"
                      class="chip-btn chip-btn-sm font-mono font-black ${formState.chargerWattage === w ? 'is-selected' : ''}"
                    >
                      ${escapeHtml(w)}
                    </button>
                  `
                  ).join('')}
                </div>
              </div>

              <div class="space-y-1.5">
                <span class="form-label"><span>Presentación (¿Incluye cable o puro cubo?) *</span></span>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  ${CHARGER_FORMATS.map((fmt) => {
                    const active = formState.chargerFormat === fmt.id;
                    return `
                      <button
                        type="button"
                        data-chg-fmt="${escapeHtml(fmt.id)}"
                        class="text-left rounded-xl border p-2.5 transition-all flex items-center gap-3 cursor-pointer"
                        style="
                          background:${active ? 'rgba(16,185,129,0.14)' : 'var(--bg-card)'};
                          border-color:${active ? '#10B981' : 'var(--border-subtle)'};
                        "
                      >
                        <i class="fa-solid ${escapeHtml(fmt.icon)} text-sm ${active ? 'text-emerald-400' : ''}" style="${active ? '' : 'color:var(--text-muted);'}" aria-hidden="true"></i>
                        <div>
                          <strong class="text-xs font-black block" style="color:var(--text-primary);">${escapeHtml(fmt.id)}</strong>
                          <span class="text-[10px] block" style="color:var(--text-muted);">${escapeHtml(fmt.desc)}</span>
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>

              <div class="space-y-1.5">
                <span class="form-label"><span>Tipo de Entrada / Cable</span></span>
                <div class="chip-group">
                  ${CHARGER_CONNECTORS.map(
                    (conn) => `
                    <button
                      type="button"
                      data-chg-conn="${escapeHtml(conn)}"
                      class="chip-btn chip-btn-sm ${formState.chargerConnector === conn ? 'is-selected' : ''}"
                    >
                      ${escapeHtml(conn)}
                    </button>
                  `
                  ).join('')}
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="form-group">
                  <label for="f-brand" class="form-label"><span>Marca (Opcional)</span></label>
                  <input
                    type="text"
                    id="f-brand"
                    value="${escapeHtml(formState.marca)}"
                    placeholder="Ej. Samsung, Xiaomi, Apple, Ugreen, 1Hora..."
                    class="form-input"
                  />
                </div>

                <div class="form-group">
                  <label for="f-compat" class="form-label"><span>Compatibilidad / Nota (Opcional)</span></label>
                  <input
                    type="text"
                    id="f-compat"
                    value="${escapeHtml(formState.compatibilidad)}"
                    placeholder="Ej. Carga Turbo Xiaomi / Super Fast Charging / HP 19.5V..."
                    class="form-input"
                  />
                </div>
              </div>
            </div>
          `
            : ''
        }

        ${
          isHeadphones
            ? `
            <div class="space-y-3">
              <div class="space-y-1.5">
                <span class="form-label"><span>Tipo de Audífonos *</span></span>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  ${HEADPHONE_TYPES.map((ht) => {
                    const active = formState.headphoneType === ht.id;
                    return `
                      <button
                        type="button"
                        data-hp-type="${escapeHtml(ht.id)}"
                        class="text-left rounded-xl border p-3 transition-all flex items-center gap-3 cursor-pointer"
                        style="
                          background:${active ? 'rgba(244,63,94,0.14)' : 'var(--bg-card)'};
                          border-color:${active ? '#F43F5E' : 'var(--border-subtle)'};
                        "
                      >
                        <i class="fa-solid ${escapeHtml(ht.icon)} text-base ${active ? 'text-rose-400' : ''}" style="${active ? '' : 'color:var(--text-muted);'}" aria-hidden="true"></i>
                        <div>
                          <strong class="text-xs font-black block" style="color:var(--text-primary);">${escapeHtml(ht.id)}</strong>
                          <span class="text-[10px] block" style="color:var(--text-muted);">${escapeHtml(ht.desc)}</span>
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="form-group">
                  <label for="f-brand" class="form-label"><span>Marca de Audífonos *</span></label>
                  <input
                    type="text"
                    id="f-brand"
                    value="${escapeHtml(formState.marca)}"
                    placeholder="Ej. JBL, Xiaomi, Sony, KZ, Genérico..."
                    class="form-input font-bold"
                  />
                </div>

                <div class="form-group">
                  <label for="f-model" class="form-label"><span>Modelo / Detalle (Opcional)</span></label>
                  <input
                    type="text"
                    id="f-model"
                    value="${escapeHtml(formState.modelo)}"
                    placeholder="Ej. Tune 510BT, Redmi Buds, Tipo C..."
                    class="form-input"
                  />
                </div>
              </div>
            </div>
          `
            : ''
        }

        ${
          isAccessory
            ? `
            <!-- ACCESORIOS / GADGETS CON TARJETITAS Y OPCIÓN MANUAL -->
            <div class="space-y-3">
              <div class="space-y-1.5">
                <span class="form-label"><span>Selecciona el Accesorio o Gadget *</span></span>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  ${ACCESSORY_TYPES.map((acc) => {
                    const active = formState.accessoryType === acc.id;
                    return `
                      <button
                        type="button"
                        data-acc-type="${escapeHtml(acc.id)}"
                        class="text-left rounded-xl border p-2.5 transition-all flex items-center gap-2.5 cursor-pointer"
                        style="
                          background:${active ? 'rgba(96,165,250,0.14)' : 'var(--bg-card)'};
                          border-color:${active ? '#60A5FA' : 'var(--border-subtle)'};
                        "
                      >
                        <i class="fa-solid ${escapeHtml(acc.icon)} text-xs shrink-0 ${active ? 'text-sky-400' : ''}" style="${active ? '' : 'color:var(--text-muted);'}" aria-hidden="true"></i>
                        <div class="min-w-0">
                          <strong class="text-xs font-black block truncate" style="color:var(--text-primary);">${escapeHtml(acc.id)}</strong>
                          <span class="text-[10px] block truncate" style="color:var(--text-muted);">${escapeHtml(acc.desc)}</span>
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>

              ${
                isManualAccessory
                  ? `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="form-group">
                      <label for="f-manual-name" class="form-label"><span>Nombre del Accesorio / Gadget *</span></label>
                      <input
                        type="text"
                        id="f-manual-name"
                        value="${escapeHtml(formState.nombreManual)}"
                        placeholder="Escribe el nombre completo del accesorio..."
                        class="form-input font-bold"
                      />
                    </div>
                    <div class="form-group">
                      <label for="f-compat" class="form-label"><span>Compatibilidad / Nota (Opcional)</span></label>
                      <input
                        type="text"
                        id="f-compat"
                        value="${escapeHtml(formState.compatibilidad)}"
                        placeholder="Ej. Universal / iPhone / Tipo C..."
                        class="form-input"
                      />
                    </div>
                  </div>
                `
                  : `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="form-group">
                      <label for="f-brand" class="form-label"><span>Marca (Opcional)</span></label>
                      <input
                        type="text"
                        id="f-brand"
                        value="${escapeHtml(formState.marca)}"
                        placeholder="Ej. Kingston, Adata, SanDisk, JBL, Genérico..."
                        class="form-input"
                      />
                    </div>

                    <div class="form-group">
                      <label for="f-model" class="form-label"><span>Capacidad / Modelo / Detalle (Opcional)</span></label>
                      <input
                        type="text"
                        id="f-model"
                        value="${escapeHtml(formState.modelo)}"
                        placeholder="Ej. 64GB, 128GB, 10,000 mAh, Magnético..."
                        class="form-input font-bold"
                      />
                    </div>
                  </div>
                `
              }
            </div>
          `
            : ''
        }

        ${
          isOther
            ? `
            <!-- OTROS / REFACCIONES INTERNAS CON TARJETITAS Y OPCIÓN MANUAL -->
            <div class="space-y-3">
              <div class="space-y-1.5">
                <span class="form-label"><span>Selecciona el tipo de artículo en Otros *</span></span>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  ${OTHER_SUBTYPES.map((sub) => {
                    const active = formState.otherSubtype === sub.id;
                    return `
                      <button
                        type="button"
                        data-other-sub="${escapeHtml(sub.id)}"
                        class="text-left rounded-xl border p-2.5 transition-all flex items-center gap-2 cursor-pointer"
                        style="
                          background:${active ? 'var(--theme-accent-soft)' : 'var(--bg-card)'};
                          border-color:${active ? 'var(--theme-accent)' : 'var(--border-subtle)'};
                        "
                      >
                        <i class="fa-solid ${escapeHtml(sub.icon)} text-xs shrink-0" style="color:${active ? 'var(--theme-accent)' : 'var(--text-muted)'};" aria-hidden="true"></i>
                        <div class="min-w-0">
                          <strong class="text-xs font-black block truncate" style="color:var(--text-primary);">${escapeHtml(sub.id)}</strong>
                          <span class="text-[10px] block truncate" style="color:var(--text-muted);">${escapeHtml(sub.desc)}</span>
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>

              ${
                isManualOther
                  ? `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="form-group">
                      <label for="f-manual-name" class="form-label"><span>Nombre del Artículo *</span></label>
                      <input
                        type="text"
                        id="f-manual-name"
                        value="${escapeHtml(formState.nombreManual)}"
                        placeholder="Escribe el nombre del artículo..."
                        class="form-input font-bold"
                      />
                    </div>
                    <div class="form-group">
                      <label for="f-compat" class="form-label"><span>Compatibilidad / Nota (Opcional)</span></label>
                      <input
                        type="text"
                        id="f-compat"
                        value="${escapeHtml(formState.compatibilidad)}"
                        placeholder="Ej. Universal / Modelo específico..."
                        class="form-input"
                      />
                    </div>
                  </div>
                `
                  : `
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div class="form-group">
                      <label for="f-brand" class="form-label"><span>Marca (Opcional)</span></label>
                      <input
                        type="text"
                        id="f-brand"
                        value="${escapeHtml(formState.marca)}"
                        placeholder="Ej. Samsung, iPhone, Relife..."
                        class="form-input"
                      />
                    </div>

                    <div class="form-group">
                      <label for="f-model" class="form-label"><span>Modelo / Especificación *</span></label>
                      <input
                        type="text"
                        id="f-model"
                        value="${escapeHtml(formState.modelo)}"
                        placeholder="Ej. A54, B7000 110ml, Kit 24 en 1..."
                        class="form-input font-bold"
                      />
                    </div>

                    <div class="form-group">
                      <label for="f-compat" class="form-label"><span>Compatibilidad / Nota (Opcional)</span></label>
                      <input
                        type="text"
                        id="f-compat"
                        value="${escapeHtml(formState.compatibilidad)}"
                        placeholder="Ej. Color negro / Incluye adhesivo..."
                        class="form-input"
                      />
                    </div>
                  </div>
                `
              }
            </div>
          `
            : ''
        }

        ${
          isCables
            ? `
            <!-- CABLES -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="form-group">
                <label for="f-manual-name" class="form-label"><span>Nombre / Tipo de Cable *</span></label>
                <input
                  type="text"
                  id="f-manual-name"
                  value="${escapeHtml(formState.nombreManual)}"
                  placeholder="Ej. Cable Tipo C a Tipo C 60W 1m Trenzado / Lightning..."
                  class="form-input font-bold"
                />
              </div>

              <div class="form-group">
                <label for="f-compat" class="form-label"><span>Marca / Compatibilidad (Opcional)</span></label>
                <input
                  type="text"
                  id="f-compat"
                  value="${escapeHtml(formState.compatibilidad)}"
                  placeholder="Ej. Ugreen / 1Hora / Carga Rápida..."
                  class="form-input"
                />
              </div>
            </div>
          `
            : ''
        }

        ${
          !hideAutoPreview
            ? `
            <div class="pt-2 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2" style="border-color:var(--border-subtle);">
              <div class="flex-1">
                <label for="f-generated-name" class="text-[10px] font-bold uppercase block mb-1" style="color:var(--text-muted);">
                  Nombre generado automáticamente (puedes ajustarlo si quieres):
                </label>
                <input
                  type="text"
                  id="f-generated-name"
                  value="${escapeHtml(previewName)}"
                  placeholder="Se completará al elegir opciones arriba..."
                  class="form-input text-xs font-black text-emerald-400"
                />
              </div>
            </div>
          `
            : ''
        }
      </div>

      <!-- PASO 3: CÓDIGO NUMÉRICO, STOCK Y PRECIOS (MXN) -->
      <div class="space-y-2">
        <span class="text-xs font-extrabold uppercase tracking-wide block" style="color:var(--text-primary);">
          3. Código Numérico, Existencias y Precios (MXN)
        </span>

        <div class="grid grid-cols-2 sm:grid-cols-12 gap-3">
          <div class="col-span-2 sm:col-span-3 form-group">
            <label for="inv-code" class="form-label"><span>Código Numérico *</span></label>
            <div class="flex gap-1.5">
              <input
                type="text"
                inputmode="numeric"
                id="inv-code"
                value="${escapeHtml(formState.codigoNumerico)}"
                placeholder="Ej. 101"
                class="form-input form-input-mono font-black"
              />
              <button type="button" id="btn-inv-gen-code" class="btn btn-secondary btn-sm shrink-0" title="Autogenerar siguiente número">
                Auto
              </button>
            </div>
          </div>

          <div class="col-span-1 sm:col-span-2 form-group">
            <label for="inv-stock" class="form-label"><span>En Stock *</span></label>
            <input
              type="number"
              id="inv-stock"
              min="0"
              step="1"
              value="${escapeHtml(formState.stock)}"
              class="form-input form-input-mono font-bold text-center"
            />
          </div>

          <div class="col-span-1 sm:col-span-2 form-group">
            <label for="inv-min-stock" class="form-label"><span>Stock Mínimo</span></label>
            <input
              type="number"
              id="inv-min-stock"
              min="0"
              step="1"
              value="${escapeHtml(formState.stockMinimo)}"
              class="form-input form-input-mono text-center"
            />
          </div>

          <div class="col-span-1 sm:col-span-2 form-group">
            <label for="inv-cost" class="form-label"><span>Costo Compra</span></label>
            <input
              type="number"
              id="inv-cost"
              min="0"
              step="1"
              value="${escapeHtml(formState.costoCompra)}"
              placeholder="0.00"
              class="form-input form-input-mono"
            />
          </div>

          <div class="col-span-1 sm:col-span-3 form-group">
            <label for="inv-price" class="form-label"><span>Precio Venta (MXN) *</span></label>
            <input
              type="number"
              id="inv-price"
              min="0"
              step="1"
              value="${escapeHtml(formState.precioPublico)}"
              placeholder="0.00"
              class="form-input form-input-mono font-bold"
            />
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-2 pt-1">
        <button type="button" id="btn-inv-save" class="btn btn-success">
          <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
          <span>${editingItemId ? 'Actualizar Artículo' : 'Guardar en Inventario'}</span>
        </button>
      </div>
    `;

    cardEl.querySelector('#btn-inv-close-form')?.addEventListener('click', () => {
      isFormExpanded = false;
      editingItemId = null;
      renderSmartFormBody();
    });

    cardEl.querySelectorAll('[data-form-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextCat = btn.getAttribute('data-form-cat') || 'Pantallas / Displays';
        formState.categoria = nextCat;
        formState.nameEditedManually = false;
        renderSmartFormBody();
      });
    });

    cardEl.querySelectorAll('[data-quick-brand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.marca = btn.getAttribute('data-quick-brand') || '';
        formState.nameEditedManually = false;
        renderSmartFormBody();
        cardEl.querySelector('#f-model')?.focus();
      });
    });

    cardEl.querySelectorAll('[data-mica-mat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.micaMaterial = btn.getAttribute('data-mica-mat') || '';
        formState.nameEditedManually = false;
        renderSmartFormBody();
      });
    });

    cardEl.querySelectorAll('[data-mica-fin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.micaFinish = btn.getAttribute('data-mica-fin') || '';
        formState.nameEditedManually = false;
        renderSmartFormBody();
      });
    });

    cardEl.querySelectorAll('[data-chg-dev]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.chargerDevice = btn.getAttribute('data-chg-dev') || 'Teléfono';
        if (formState.chargerDevice === 'Laptop' && Number(formState.chargerWattage.replace(/\D/g, '')) < 45) {
          formState.chargerWattage = '65W';
          formState.chargerConnector = 'Punta Laptop';
        }
        formState.nameEditedManually = false;
        renderSmartFormBody();
      });
    });

    cardEl.querySelectorAll('[data-chg-watts]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.chargerWattage = btn.getAttribute('data-chg-watts') || '20W';
        formState.nameEditedManually = false;
        renderSmartFormBody();
      });
    });

    cardEl.querySelectorAll('[data-chg-fmt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.chargerFormat = btn.getAttribute('data-chg-fmt') || 'Completo (Cubo + Cable)';
        formState.nameEditedManually = false;
        renderSmartFormBody();
      });
    });

    cardEl.querySelectorAll('[data-chg-conn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const clicked = btn.getAttribute('data-chg-conn') || '';
        formState.chargerConnector = formState.chargerConnector === clicked ? '' : clicked;
        formState.nameEditedManually = false;
        renderSmartFormBody();
      });
    });

    cardEl.querySelectorAll('[data-hp-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.headphoneType = btn.getAttribute('data-hp-type') || '';
        formState.nameEditedManually = false;
        renderSmartFormBody();
        cardEl.querySelector('#f-brand')?.focus();
      });
    });

    cardEl.querySelectorAll('[data-acc-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.accessoryType = btn.getAttribute('data-acc-type') || 'Soporte para Auto';
        formState.nameEditedManually = false;
        renderSmartFormBody();
      });
    });

    cardEl.querySelectorAll('[data-other-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.otherSubtype = btn.getAttribute('data-other-sub') || 'Refacciones Varias';
        formState.nameEditedManually = false;
        renderSmartFormBody();
      });
    });

    const syncGeneratedNameInput = () => {
      const genInp = cardEl.querySelector('#f-generated-name');
      if (genInp && !formState.nameEditedManually) {
        genInp.value = computeGeneratedName();
      }
    };

    cardEl.querySelector('#f-brand')?.addEventListener('input', (e) => {
      formState.marca = e.target.value || '';
      syncGeneratedNameInput();
    });

    cardEl.querySelector('#f-model')?.addEventListener('input', (e) => {
      formState.modelo = e.target.value || '';
      syncGeneratedNameInput();
    });

    cardEl.querySelector('#f-compat')?.addEventListener('input', (e) => {
      formState.compatibilidad = e.target.value || '';
    });

    cardEl.querySelector('#f-manual-name')?.addEventListener('input', (e) => {
      formState.nombreManual = e.target.value || '';
    });

    cardEl.querySelector('#f-generated-name')?.addEventListener('input', (e) => {
      formState.nombreManual = e.target.value || '';
      formState.nameEditedManually = true;
    });

    cardEl.querySelector('#inv-code')?.addEventListener('input', (e) => {
      formState.codigoNumerico = e.target.value || '';
    });

    cardEl.querySelector('#btn-inv-gen-code')?.addEventListener('click', () => {
      formState.codigoNumerico = getNextNumericCode(items);
      const codeInp = cardEl.querySelector('#inv-code');
      if (codeInp) codeInp.value = formState.codigoNumerico;
    });

    cardEl.querySelector('#inv-stock')?.addEventListener('input', (e) => {
      formState.stock = e.target.value;
    });

    cardEl.querySelector('#inv-min-stock')?.addEventListener('input', (e) => {
      formState.stockMinimo = e.target.value;
    });

    cardEl.querySelector('#inv-cost')?.addEventListener('input', (e) => {
      formState.costoCompra = e.target.value;
    });

    cardEl.querySelector('#inv-price')?.addEventListener('input', (e) => {
      formState.precioPublico = e.target.value;
    });

    cardEl.querySelector('#btn-inv-save')?.addEventListener('click', handleSaveInventoryItem);
  };

  const openFormForNew = () => {
    if (!canEditInventory) return;
    editingItemId = null;
    const defaultCat =
      activeCategory !== 'NINGUNA' && activeCategory !== 'TODOS'
        ? activeCategory
        : 'Pantallas / Displays';

    formState = {
      codigoNumerico: getNextNumericCode(items),
      categoria: defaultCat,
      marca: '',
      modelo: '',
      compatibilidad: '',
      micaMaterial: 'Hidrogel UV (Ultravioleta)',
      micaFinish: 'HD / Transparente',
      chargerDevice: 'Teléfono',
      chargerWattage: '20W',
      chargerFormat: 'Completo (Cubo + Cable)',
      chargerConnector: 'Tipo C a Tipo C',
      headphoneType: 'Inalámbricos',
      accessoryType: 'Soporte para Auto',
      otherSubtype: 'Refacciones Varias',
      nombreManual: '',
      nameEditedManually: false,
      costoCompra: '',
      precioPublico: '',
      stock: '1',
      stockMinimo: '2'
    };

    isFormExpanded = true;
    renderSmartFormBody();
    container.querySelector('#inv-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const openFormForEdit = (item) => {
    if (!canEditInventory) return;
    editingItemId = item.id;

    formState = {
      codigoNumerico: String(item.codigoNumerico || item.codigo || ''),
      categoria: normalizeCategoryName(item.categoria),
      marca: item.marca || '',
      modelo: item.modelo || '',
      compatibilidad: item.compatibilidad || '',
      micaMaterial: item.micaMaterial || 'Hidrogel UV (Ultravioleta)',
      micaFinish: item.micaFinish || 'HD / Transparente',
      chargerDevice: item.chargerDevice || 'Teléfono',
      chargerWattage: item.chargerWattage || '20W',
      chargerFormat: item.chargerFormat || 'Completo (Cubo + Cable)',
      chargerConnector: item.chargerConnector || 'Tipo C a Tipo C',
      headphoneType: item.headphoneType || 'Inalámbricos',
      accessoryType: item.accessoryType || 'Soporte para Auto',
      otherSubtype: item.otherSubtype || 'Refacciones Varias',
      nombreManual: item.nombre || '',
      nameEditedManually: true,
      costoCompra: String(roundMXN(item.costoCompra || item.costo || 0) || ''),
      precioPublico: String(roundMXN(item.precioPublico || item.precio || 0) || ''),
      stock: String(Number(item.stock ?? 0)),
      stockMinimo: String(Number(item.stockMinimo ?? 2))
    };

    isFormExpanded = true;
    renderSmartFormBody();
    container.querySelector('#inv-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleSaveInventoryItem = async () => {
    if (!canEditInventory) return;

    const numericCode = String(formState.codigoNumerico || '').replace(/\D/g, '');
    const categoria = normalizeCategoryName(formState.categoria);
    const nombre = getEffectiveItemName();
    const marca = String(formState.marca || '').trim();
    const modelo = String(formState.modelo || '').trim();
    const compatibilidad = String(formState.compatibilidad || '').trim();
    const costoCompra = roundMXN(formState.costoCompra || 0);
    const precioPublico = roundMXN(formState.precioPublico || 0);
    const stock = Math.max(0, Math.floor(Number(formState.stock || 0)));
    const stockMinimo = Math.max(0, Math.floor(Number(formState.stockMinimo ?? 2)));

    if (!numericCode) {
      window.RedOne?.toast?.('Ingresa un Código Numérico válido (solo números, ej. 101).', 'warning');
      return;
    }

    const duplicate = items.find(
      (it) =>
        String(it.codigoNumerico || it.codigo || '').trim() === numericCode &&
        String(it.id) !== String(editingItemId || '')
    );
    if (duplicate) {
      window.RedOne?.toast?.(
        `El código numérico #${numericCode} ya está asignado a "${duplicate.nombre}".`,
        'warning'
      );
      return;
    }

    if (!nombre) {
      window.RedOne?.toast?.('Completa los datos requeridos del artículo (marca/modelo o nombre).', 'warning');
      return;
    }

    if (precioPublico <= 0) {
      window.RedOne?.toast?.('El precio de venta debe ser mayor a $0.00 MXN.', 'warning');
      return;
    }

    const nowIso = new Date().toISOString();

    const extraMetadata = {
      marca,
      modelo,
      compatibilidad,
      micaMaterial: categoria === 'Micas / Hidrogel' ? formState.micaMaterial : '',
      micaFinish: categoria === 'Micas / Hidrogel' ? formState.micaFinish : '',
      chargerDevice: categoria === 'Cargadores' ? formState.chargerDevice : '',
      chargerWattage: categoria === 'Cargadores' ? formState.chargerWattage : '',
      chargerFormat: categoria === 'Cargadores' ? formState.chargerFormat : '',
      chargerConnector: categoria === 'Cargadores' ? formState.chargerConnector : '',
      headphoneType: categoria === 'Audífonos' ? formState.headphoneType : '',
      accessoryType: categoria === 'Accesorios / Gadgets' ? formState.accessoryType : '',
      otherSubtype: categoria === 'Otros' ? formState.otherSubtype : ''
    };

    try {
      if (editingItemId) {
        const existing = items.find((it) => String(it.id) === String(editingItemId));
        const updatedPayload = {
          ...existing,
          ...extraMetadata,
          codigoNumerico: numericCode,
          codigo: numericCode,
          nombre,
          categoria,
          costoCompra,
          precioPublico,
          stock,
          stockMinimo,
          updatedAt: nowIso
        };
        const savedRes = await cloudSyncService.saveAndSyncItem(
          STORES.INVENTORY,
          updatedPayload,
          { forceSync: true }
        );
        const saved = savedRes.record || updatedPayload;
        items = items.map((it) => (String(it.id) === String(editingItemId) ? saved : it));
        window.RedOne?.toast?.(
          `Artículo #${numericCode} (${nombre}) actualizado${savedRes.synced ? ' y sincronizado' : ''}.`,
          'success'
        );
      } else {
        const newPayload = {
          id: `INV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...extraMetadata,
          codigoNumerico: numericCode,
          codigo: numericCode,
          nombre,
          categoria,
          costoCompra,
          precioPublico,
          stock,
          stockMinimo,
          createdAt: nowIso,
          updatedAt: nowIso
        };
        const createdRes = await cloudSyncService.saveAndSyncItem(
          STORES.INVENTORY,
          newPayload,
          { forceSync: true }
        );
        const created = createdRes.record || newPayload;
        items.push(created);
        window.RedOne?.toast?.(
          `#${numericCode} ${nombre} guardado en inventario${createdRes.synced ? ' y sincronizado' : ''}.`,
          'success'
        );
      }

      items.sort((a, b) => {
        const ca = Number(String(a.codigoNumerico || a.codigo || '').replace(/\D/g, '') || 999999);
        const cb = Number(String(b.codigoNumerico || b.codigo || '').replace(/\D/g, '') || 999999);
        return ca - cb;
      });

      isFormExpanded = false;
      editingItemId = null;
      renderSmartFormBody();
      renderKpis();
      renderCategoryFolders();
      renderItemsList();
    } catch (err) {
      window.RedOne?.toast?.(`Error al guardar en inventario: ${err.message}`, 'error');
    }
  };

  const renderKpis = () => {
    const kpiWrap = container.querySelector('#inv-kpi-grid');
    if (!kpiWrap) return;

    const totalSkus = items.length;
    const totalUnits = items.reduce((acc, it) => acc + Math.max(0, Number(it.stock ?? 0)), 0);
    const lowStockCount = items.filter((it) => {
      const s = Number(it.stock ?? 0);
      const m = Number(it.stockMinimo ?? 2);
      return s > 0 && s <= m;
    }).length;
    const outOfStockCount = items.filter((it) => Number(it.stock ?? 0) <= 0).length;

    const totalCostValue = roundMXN(
      items.reduce(
        (acc, it) =>
          acc + roundMXN(it.costoCompra || it.costo || 0) * Math.max(0, Number(it.stock ?? 0)),
        0
      )
    );
    const totalRetailValue = roundMXN(
      items.reduce(
        (acc, it) =>
          acc + roundMXN(it.precioPublico || it.precio || 0) * Math.max(0, Number(it.stock ?? 0)),
        0
      )
    );

    kpiWrap.innerHTML = `
      <div class="rounded-2xl border p-3.5" style="background:var(--bg-card);border-color:var(--border-subtle);box-shadow:var(--shadow-card);">
        <span class="text-xs block" style="color:var(--text-muted);">Códigos / Piezas Totales</span>
        <strong class="text-lg font-black font-mono mt-0.5 block" style="color:var(--text-primary);">${totalSkus} códigos</strong>
        <span class="text-[11px]" style="color:var(--text-muted);">${totalUnits} unidades físicas en stock</span>
      </div>

      <div class="rounded-2xl border p-3.5" style="background:var(--bg-card);border-color:var(--border-subtle);box-shadow:var(--shadow-card);">
        <span class="text-xs block" style="color:var(--text-muted);">Alertas de Reabasto</span>
        <strong class="text-lg font-black font-mono text-amber-400 mt-0.5 block">${lowStockCount} stock bajo</strong>
        <span class="text-[11px] text-rose-400">${outOfStockCount} agotados</span>
      </div>

      ${
        showInternalCosts
          ? `
          <div class="rounded-2xl border p-3.5" style="background:var(--bg-card);border-color:var(--border-subtle);box-shadow:var(--shadow-card);">
            <span class="text-xs block" style="color:var(--text-muted);">Inversión en Almacén (Costo)</span>
            <strong class="text-lg font-black font-mono text-sky-400 mt-0.5 block">${escapeHtml(formatMXN(totalCostValue))}</strong>
            <span class="text-[11px]" style="color:var(--text-muted);">Costo interno de existencias</span>
          </div>

          <div class="rounded-2xl border p-3.5" style="background:var(--bg-card);border-color:var(--theme-accent);box-shadow:var(--shadow-card);">
            <span class="text-xs block" style="color:var(--text-secondary);">Valor Venta Público Estimado</span>
            <strong class="text-lg font-black font-mono text-emerald-400 mt-0.5 block">${escapeHtml(formatMXN(totalRetailValue))}</strong>
            <span class="text-[11px]" style="color:var(--text-muted);">Potencial bruto en MXN</span>
          </div>
        `
          : `
          <div class="sm:col-span-2 rounded-2xl border p-3.5" style="background:var(--bg-card);border-color:var(--border-subtle);box-shadow:var(--shadow-card);">
            <span class="text-xs block" style="color:var(--text-muted);">Privacidad de Mostrador Activa</span>
            <strong class="text-sm font-black text-amber-400 mt-1 block">Costos de Compra e Inversión Ocultos</strong>
            <span class="text-[11px]" style="color:var(--text-muted);">Mostrando únicamente códigos numéricos, existencias y precios al público.</span>
          </div>
        `
      }
    `;
  };

  /**
   * Renderiza las tarjetas desplegables de Nivel 1 (Categorías / Familias)
   */
  const renderCategoryFolders = () => {
    const foldersWrap = container.querySelector('#inv-category-folders');
    if (!foldersWrap) return;

    const lowCount = items.filter((it) => {
      const s = Number(it.stock ?? 0);
      const m = Number(it.stockMinimo ?? 2);
      return s > 0 && s <= m;
    }).length;
    const outCount = items.filter((it) => Number(it.stock ?? 0) <= 0).length;

    const knownIds = new Set(CATEGORY_CARDS_META.map((c) => c.id));
    const extraCategories = [];
    items.forEach((it) => {
      const c = normalizeCategoryName(it.categoria);
      if (c && !knownIds.has(c)) {
        knownIds.add(c);
        extraCategories.push({ id: c, label: c, icon: 'fa-tag', accent: '#38BDF8' });
      }
    });
    const allFolders = [...CATEGORY_CARDS_META, ...extraCategories];

    foldersWrap.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style="border-color:var(--border-subtle);">
        <div class="chip-group">
          <button
            type="button"
            id="btn-inv-toggle-all"
            class="chip-btn chip-btn-sm font-bold ${activeCategory === 'TODOS' ? 'is-selected' : ''}"
          >
            <i class="fa-solid ${activeCategory === 'TODOS' ? 'fa-eye-slash' : 'fa-layer-group'}" aria-hidden="true"></i>
            <span>${activeCategory === 'TODOS' ? 'Contraer Todo' : `Desplegar Todo (${items.length})`}</span>
          </button>

          <button
            type="button"
            data-inv-status="BAJO"
            class="chip-btn chip-btn-sm ${stockStatusFilter === 'BAJO' ? 'is-selected' : ''}"
          >
            <i class="fa-solid fa-triangle-exclamation text-amber-400" aria-hidden="true"></i>
            <span>Stock Bajo (${lowCount})</span>
          </button>

          <button
            type="button"
            data-inv-status="AGOTADO"
            class="chip-btn chip-btn-sm ${stockStatusFilter === 'AGOTADO' ? 'is-selected' : ''}"
          >
            <i class="fa-solid fa-circle-xmark text-rose-400" aria-hidden="true"></i>
            <span>Agotados (${outCount})</span>
          </button>
        </div>

        ${
          isListVisible()
            ? `
            <button type="button" id="btn-inv-collapse-all" class="btn btn-secondary btn-sm">
              <i class="fa-solid fa-compress" aria-hidden="true"></i>
              <span>Ocultar Lista</span>
            </button>
          `
            : ''
        }
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
        ${allFolders
          .map((cat) => {
            const catItems = items.filter((it) => normalizeCategoryName(it.categoria) === cat.id);
            const skuCount = catItems.length;
            const unitSum = catItems.reduce((s, it) => s + Math.max(0, Number(it.stock ?? 0)), 0);
            const isOpen = activeCategory === cat.id;

            return `
              <button
                type="button"
                data-inv-folder="${escapeHtml(cat.id)}"
                aria-expanded="${isOpen ? 'true' : 'false'}"
                class="text-left rounded-2xl border p-3 transition-all flex items-center justify-between gap-2 cursor-pointer"
                style="
                  background:${isOpen ? 'var(--theme-accent-soft)' : 'var(--bg-input)'};
                  border-color:${isOpen ? 'var(--theme-accent)' : 'var(--border-subtle)'};
                "
              >
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <i class="fa-solid ${escapeHtml(cat.icon)} text-xs" style="color:${escapeHtml(cat.accent)};" aria-hidden="true"></i>
                    <strong class="text-xs font-black truncate" style="color:var(--text-primary);">${escapeHtml(cat.label)}</strong>
                  </div>
                  <span class="text-[11px] font-mono block mt-0.5" style="color:var(--text-muted);">
                    ${skuCount} ${skuCount === 1 ? 'código' : 'códigos'} · ${unitSum} pzas
                  </span>
                </div>

                <i
                  class="fa-solid ${isOpen ? 'fa-chevron-up theme-text' : 'fa-chevron-down'} text-xs shrink-0"
                  style="${isOpen ? '' : 'color:var(--text-muted);'}"
                  aria-hidden="true"
                ></i>
              </button>
            `;
          })
          .join('')}
      </div>
    `;

    foldersWrap.querySelector('#btn-inv-toggle-all')?.addEventListener('click', () => {
      if (activeCategory === 'TODOS') {
        activeCategory = 'NINGUNA';
        activeBrand = 'TODAS';
        stockStatusFilter = 'TODOS';
      } else {
        activeCategory = 'TODOS';
        activeBrand = 'TODAS';
        stockStatusFilter = 'TODOS';
      }
      renderCategoryFolders();
      renderItemsList();
    });

    foldersWrap.querySelector('#btn-inv-collapse-all')?.addEventListener('click', () => {
      activeCategory = 'NINGUNA';
      activeBrand = 'TODAS';
      stockStatusFilter = 'TODOS';
      searchQuery = '';
      const searchInp = container.querySelector('#inv-search-input');
      if (searchInp) searchInp.value = '';
      renderCategoryFolders();
      renderItemsList();
    });

    foldersWrap.querySelectorAll('[data-inv-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const clicked = btn.getAttribute('data-inv-status') || 'TODOS';
        if (stockStatusFilter === clicked) {
          stockStatusFilter = 'TODOS';
        } else {
          stockStatusFilter = clicked;
          if (activeCategory === 'NINGUNA') {
            activeCategory = 'TODOS';
          }
        }
        renderCategoryFolders();
        renderItemsList();
      });
    });

    foldersWrap.querySelectorAll('[data-inv-folder]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const folderId = btn.getAttribute('data-inv-folder') || 'NINGUNA';
        if (activeCategory === folderId) {
          activeCategory = 'NINGUNA';
          activeBrand = 'TODAS';
        } else {
          activeCategory = folderId;
          activeBrand = 'TODAS';
          stockStatusFilter = 'TODOS';
        }
        renderCategoryFolders();
        renderItemsList();
      });
    });
  };

  /**
   * Renderiza sub-filtros de Nivel 2 por Marca cuando hay una familia o lista abierta
   */
  const renderBrandSubfilters = () => {
    const subWrap = container.querySelector('#inv-brand-subfilters');
    if (!subWrap) return;

    if (!isListVisible()) {
      subWrap.classList.add('hidden');
      subWrap.innerHTML = '';
      return;
    }

    const scopeItems =
      activeCategory !== 'NINGUNA' && activeCategory !== 'TODOS'
        ? items.filter((it) => normalizeCategoryName(it.categoria) === activeCategory)
        : items;

    const brandCounts = new Map();
    scopeItems.forEach((it) => {
      const b = detectItemBrand(it);
      brandCounts.set(b, (brandCounts.get(b) || 0) + 1);
    });

    if (brandCounts.size <= 1) {
      subWrap.classList.add('hidden');
      subWrap.innerHTML = '';
      return;
    }

    subWrap.classList.remove('hidden');
    const sortedBrands = Array.from(brandCounts.entries()).sort((a, b) => b[1] - a[1]);

    subWrap.innerHTML = `
      <div class="pt-2 border-t space-y-1.5" style="border-color:var(--border-subtle);">
        <span class="text-[11px] font-bold block" style="color:var(--text-muted);">
          <i class="fa-solid fa-filter theme-text" aria-hidden="true"></i>
          Filtrar por Marca dentro de esta sección:
        </span>
        <div class="chip-group">
          <button
            type="button"
            data-inv-brand="TODAS"
            class="chip-btn chip-btn-sm ${activeBrand === 'TODAS' ? 'is-selected' : ''}"
          >
            Todas (${scopeItems.length})
          </button>
          ${sortedBrands
            .map(
              ([brandName, count]) => `
              <button
                type="button"
                data-inv-brand="${escapeHtml(brandName)}"
                class="chip-btn chip-btn-sm ${activeBrand === brandName ? 'is-selected' : ''}"
              >
                ${escapeHtml(brandName)} (${count})
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;

    subWrap.querySelectorAll('[data-inv-brand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeBrand = btn.getAttribute('data-inv-brand') || 'TODAS';
        renderBrandSubfilters();
        renderItemsList();
      });
    });
  };

  const renderItemsList = () => {
    const resultsSection = container.querySelector('#inv-results-section');
    const listWrap = container.querySelector('#inv-items-list');
    const countBadge = container.querySelector('#inv-filtered-count');
    const sectionTitle = container.querySelector('#inv-results-title');

    renderBrandSubfilters();

    if (!resultsSection || !listWrap) return;

    if (!isListVisible()) {
      resultsSection.classList.add('hidden');
      listWrap.innerHTML = '';
      return;
    }

    resultsSection.classList.remove('hidden');
    const filtered = getFilteredItems();

    if (sectionTitle) {
      if (searchQuery.trim()) {
        sectionTitle.textContent = `Resultados para "${searchQuery.trim()}"`;
      } else if (stockStatusFilter === 'BAJO') {
        sectionTitle.textContent = 'Artículos con Stock Bajo';
      } else if (stockStatusFilter === 'AGOTADO') {
        sectionTitle.textContent = 'Artículos Agotados';
      } else if (activeCategory === 'TODOS') {
        sectionTitle.textContent = 'Todo el Inventario';
      } else {
        sectionTitle.textContent = `${activeCategory}${activeBrand !== 'TODAS' ? ` · ${activeBrand}` : ''}`;
      }
    }

    if (countBadge) {
      countBadge.textContent = `${filtered.length} ${filtered.length === 1 ? 'artículo' : 'artículos'}`;
    }

    if (filtered.length === 0) {
      listWrap.innerHTML = `
        <div class="rounded-2xl border p-5 text-center space-y-1.5" style="background:var(--bg-input);border-color:var(--border-subtle);">
          <p class="text-sm font-bold" style="margin:0;color:var(--text-primary);">Sin artículos en esta selección</p>
          <p class="text-xs" style="margin:0;color:var(--text-muted);">
            ${
              canEditInventory
                ? 'Pulsa "+ Nuevo Artículo / Refacción" para registrar piezas en esta categoría.'
                : 'Selecciona otra categoría o limpia el buscador.'
            }
          </p>
        </div>
      `;
      return;
    }

    listWrap.innerHTML = filtered
      .map((item) => {
        const code = String(item.codigoNumerico || item.codigo || '---');
        const stock = Number(item.stock ?? 0);
        const minStock = Number(item.stockMinimo ?? 2);
        const outOfStock = stock <= 0;
        const lowStock = !outOfStock && stock <= minStock;
        const cost = roundMXN(item.costoCompra || item.costo || 0);
        const price = roundMXN(item.precioPublico || item.precio || 0);
        const unitMargin = Math.round((price - cost) * 100) / 100;
        const brandLabel = detectItemBrand(item);
        const displayCategory = normalizeCategoryName(item.categoria);

        return `
          <div
            class="rounded-2xl border p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
            style="
              background:var(--bg-input);
              border-color:${outOfStock ? 'rgba(239,68,68,0.45)' : lowStock ? 'rgba(245,158,11,0.45)' : 'var(--border-subtle)'};
            "
          >
            <div class="space-y-1 min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="badge badge-folio font-mono text-xs font-black">#${escapeHtml(code)}</span>
                <span class="badge text-[10px]" style="background:var(--bg-card);color:var(--text-secondary);border:1px solid var(--border-subtle);">
                  ${escapeHtml(displayCategory)}
                </span>
                ${
                  brandLabel !== 'General / Universal'
                    ? `<span class="badge text-[10px]" style="background:rgba(56,189,248,0.14);color:#0284C7;border:1px solid rgba(56,189,248,0.3);">${escapeHtml(brandLabel)}</span>`
                    : ''
                }
                <span
                  class="badge text-[10px] font-mono font-bold"
                  style="
                    background:${outOfStock ? 'rgba(239,68,68,0.16)' : lowStock ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)'};
                    color:${outOfStock ? '#DC2626' : lowStock ? '#D97706' : '#059669'};
                    border:1px solid ${outOfStock ? 'rgba(239,68,68,0.4)' : lowStock ? 'rgba(245,158,11,0.4)' : 'rgba(16,185,129,0.4)'};
                  "
                >
                  ${outOfStock ? 'AGOTADO (0)' : lowStock ? `STOCK BAJO (${stock})` : `EXISTENCIA: ${stock}`}
                </span>
              </div>

              <strong class="text-sm font-black block" style="color:var(--text-primary);">${escapeHtml(item.nombre || 'Artículo')}</strong>

              ${
                item.compatibilidad
                  ? `<p class="text-xs" style="margin:0;color:var(--text-muted);"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> ${escapeHtml(item.compatibilidad)}</p>`
                  : ''
              }
            </div>

            <div class="flex flex-wrap items-center justify-between md:justify-end gap-3 pt-2 md:pt-0 border-t md:border-t-0 shrink-0" style="border-color:var(--border-subtle);">
              <div class="text-left md:text-right">
                <span class="text-[10px] block" style="color:var(--text-muted);">Precio Público</span>
                <strong class="text-base font-black font-mono text-emerald-400">${escapeHtml(formatMXN(price))}</strong>
                ${
                  showInternalCosts
                    ? `<span class="text-[10px] font-mono block" style="color:var(--text-muted);">Costo: ${escapeHtml(formatMXN(cost))} · Util: ${escapeHtml(formatMXN(unitMargin))}</span>`
                    : ''
                }
              </div>

              ${
                canEditInventory
                  ? `
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-inv-dec="${escapeHtml(item.id)}"
                      class="btn btn-secondary btn-sm btn-icon-only"
                      title="Restar 1 unidad"
                      aria-label="Restar 1 unidad"
                    >
                      <i class="fa-solid fa-minus" aria-hidden="true"></i>
                    </button>
                    <button
                      type="button"
                      data-inv-inc="${escapeHtml(item.id)}"
                      class="btn btn-secondary btn-sm btn-icon-only"
                      title="Sumar 1 unidad"
                      aria-label="Sumar 1 unidad"
                    >
                      <i class="fa-solid fa-plus" aria-hidden="true"></i>
                    </button>
                    <button
                      type="button"
                      data-inv-edit="${escapeHtml(item.id)}"
                      class="btn btn-secondary btn-sm btn-icon-only"
                      title="Editar artículo"
                      aria-label="Editar artículo"
                    >
                      <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
                    </button>
                    <button
                      type="button"
                      data-inv-del="${escapeHtml(item.id)}"
                      class="btn btn-danger btn-sm btn-icon-only"
                      title="Eliminar artículo"
                      aria-label="Eliminar artículo"
                    >
                      <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                    </button>
                  </div>
                `
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    if (canEditInventory) {
      listWrap.querySelectorAll('[data-inv-dec]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-inv-dec');
          const found = items.find((it) => String(it.id) === String(id));
          if (!found) return;
          const nextStock = Math.max(0, Number(found.stock ?? 0) - 1);
          const updatedPayload = {
            ...found,
            stock: nextStock,
            updatedAt: new Date().toISOString()
          };
          const savedRes = await cloudSyncService.saveAndSyncItem(
            STORES.INVENTORY,
            updatedPayload,
            { forceSync: true }
          );
          const saved = savedRes.record || updatedPayload;
          items = items.map((it) =>
            String(it.id) === String(id) ? { ...saved, categoria: normalizeCategoryName(saved.categoria) } : it
          );
          renderKpis();
          renderCategoryFolders();
          renderItemsList();
        });
      });

      listWrap.querySelectorAll('[data-inv-inc]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-inv-inc');
          const found = items.find((it) => String(it.id) === String(id));
          if (!found) return;
          const nextStock = Math.max(0, Number(found.stock ?? 0) + 1);
          const updatedPayload = {
            ...found,
            stock: nextStock,
            updatedAt: new Date().toISOString()
          };
          const savedRes = await cloudSyncService.saveAndSyncItem(
            STORES.INVENTORY,
            updatedPayload,
            { forceSync: true }
          );
          const saved = savedRes.record || updatedPayload;
          items = items.map((it) =>
            String(it.id) === String(id) ? { ...saved, categoria: normalizeCategoryName(saved.categoria) } : it
          );
          renderKpis();
          renderCategoryFolders();
          renderItemsList();
        });
      });

      listWrap.querySelectorAll('[data-inv-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-inv-edit');
          const found = items.find((it) => String(it.id) === String(id));
          if (found) openFormForEdit(found);
        });
      });

      listWrap.querySelectorAll('[data-inv-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-inv-del');
          const found = items.find((it) => String(it.id) === String(id));
          if (!found) return;

          const ok = window.confirm(
            `¿Eliminar del inventario el código #${found.codigoNumerico || found.codigo} (${found.nombre})?`
          );
          if (!ok) return;

          await cloudSyncService.deleteAndSyncItem(STORES.INVENTORY, found.id);
          items = items.filter((it) => String(it.id) !== String(found.id));
          if (editingItemId === found.id) {
            isFormExpanded = false;
            renderSmartFormBody();
          }
          renderKpis();
          renderCategoryFolders();
          renderItemsList();
          window.RedOne?.toast?.('Artículo eliminado del inventario y sincronizado.', 'info');
        });
      });
    }
  };

  container.innerHTML = `
    <div class="space-y-5">
      <!-- ENCABEZADO -->
      <div class="view-header">
        <div>
          <h2 class="view-title">
            <i class="fa-solid fa-boxes-stacked theme-text" aria-hidden="true"></i>
            <span>Inventario por Código Numérico · RedOne</span>
          </h2>
          <p class="view-subtitle">
            Clasificado por familias desplegables y alta rápida por tipo de artículo · Pesos Mexicanos (MXN)
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <a href="#pos" class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-cart-shopping" aria-hidden="true"></i>
            <span>Punto de Venta</span>
          </a>

          ${
            canEditInventory
              ? `
              <button type="button" id="btn-inv-export-csv" class="btn btn-secondary btn-sm" title="Descargar inventario completo en Excel / CSV">
                <i class="fa-solid fa-file-excel text-emerald-400" aria-hidden="true"></i>
                <span>Exportar Todo</span>
              </button>

              <button type="button" id="btn-inv-export-shortage" class="btn btn-secondary btn-sm" title="Descargar lista de artículos agotados o con stock bajo">
                <i class="fa-solid fa-truck-ramp-box text-amber-400" aria-hidden="true"></i>
                <span>Lista Faltantes</span>
              </button>

              <button type="button" id="btn-inv-new" class="btn btn-primary btn-sm">
                <i class="fa-solid fa-plus" aria-hidden="true"></i>
                <span>Nuevo Artículo / Refacción</span>
              </button>
            `
              : ''
          }
        </div>
      </div>

      <!-- INDICADORES KPI -->
      <div id="inv-kpi-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"></div>

      <!-- ASISTENTE INTELIGENTE DE ALTA / EDICIÓN (CONTRAÍDO POR DEFECTO, SOLO ADMIN) -->
      ${canEditInventory ? `<div id="inv-form-card" class="hidden card card-accent space-y-4"></div>` : ''}

      <!-- BUSCADOR RÁPIDO Y TARJETAS DESPLEGABLES POR CATEGORÍA -->
      <div class="card space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label for="inv-search-input" class="text-xs font-extrabold uppercase tracking-wide" style="color:var(--text-primary);">
            <i class="fa-solid fa-magnifying-glass theme-text" aria-hidden="true"></i>
            Buscar por Código Numérico o Desplegar Familia
          </label>
          <span class="text-[11px]" style="color:var(--text-muted);">Toca una categoría para desplegar o contraer</span>
        </div>

        <div class="flex gap-2">
          <input
            type="search"
            id="inv-search-input"
            placeholder="Escribe código numérico (ej. 101, 105), modelo o marca..."
            class="form-input form-input-mono text-sm font-bold flex-1"
            autocomplete="off"
          />
          <button type="button" id="btn-inv-clear-search" class="btn btn-secondary btn-sm shrink-0">
            Limpiar
          </button>
        </div>

        <!-- Carpetas / Botones Desplegables por Categoría -->
        <div id="inv-category-folders" class="space-y-2"></div>

        <!-- Sub-filtros por Marca (Nivel 2) -->
        <div id="inv-brand-subfilters" class="hidden"></div>
      </div>

      <!-- LISTADO DESPLEGADO (OCULTO POR DEFECTO HASTA BUSCAR O ABRIR FAMILIA) -->
      <div id="inv-results-section" class="hidden card space-y-3">
        <div class="card-header">
          <h3 class="card-title">
            <i class="fa-solid fa-folder-open theme-text" aria-hidden="true"></i>
            <span id="inv-results-title">Artículos</span>
          </h3>
          <span id="inv-filtered-count" class="badge badge-folio font-mono">0 artículos</span>
        </div>

        <div id="inv-items-list" class="space-y-2.5"></div>
      </div>
    </div>
  `;

  // --- Eventos de Encabezado Admin ---
  container.querySelector('#btn-inv-new')?.addEventListener('click', openFormForNew);
  container.querySelector('#btn-inv-export-csv')?.addEventListener('click', exportFullInventoryCsv);
  container.querySelector('#btn-inv-export-shortage')?.addEventListener('click', exportLowStockRestockCsv);

  // --- Eventos de Búsqueda ---
  const searchInp = container.querySelector('#inv-search-input');
  searchInp?.addEventListener('input', (e) => {
    searchQuery = e.target.value || '';
    renderItemsList();
  });

  container.querySelector('#btn-inv-clear-search')?.addEventListener('click', () => {
    searchQuery = '';
    activeCategory = 'NINGUNA';
    activeBrand = 'TODAS';
    stockStatusFilter = 'TODOS';
    if (searchInp) searchInp.value = '';
    renderCategoryFolders();
    renderItemsList();
  });

  renderKpis();
  renderCategoryFolders();
  renderItemsList();
}

registerRoute('inventario', renderInventarioView);

export default {
  renderInventarioView
};
