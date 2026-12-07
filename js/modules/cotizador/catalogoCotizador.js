/**
 * ============================================================================
 * REDONE V5.0 — CATÁLOGOS Y TARIFAS DEL COTIZADOR (MXN)
 * Archivo: js/modules/cotizador/catalogoCotizador.js
 * ============================================================================
 * - Centraliza categorías de equipo, porcentajes de fondo de garantía,
 *   descuentos preestablecidos, accesos rápidos de extras y servicios rápidos
 *   para Laptops/PC, Impresoras y Otros equipos.
 * - Construye el catálogo de plataformas (Android / Apple) y gamas leyendo
 *   las tarifas configuradas en storageAdapter o los valores base de RedOne.
 */

export const CATEGORIAS_EQUIPO = [
  {
    id: 'CELULARES',
    title: 'Celulares',
    subtitle: 'Android / iPhone · INCELL vs OLED',
    icon: 'fa-solid fa-mobile-screen-button'
  },
  {
    id: 'LAPTOPS_PC',
    title: 'Laptops / PC',
    subtitle: 'Mantenimiento, piezas, SO y software',
    icon: 'fa-solid fa-laptop'
  },
  {
    id: 'IMPRESORAS',
    title: 'Impresoras',
    subtitle: 'Almohadillas, mangueras, cabezal y tinta',
    icon: 'fa-solid fa-print'
  },
  {
    id: 'OTROS',
    title: 'Otros',
    subtitle: 'Controles, cámaras, consolas y más',
    icon: 'fa-solid fa-gamepad'
  }
];

export const PORCENTAJES_FONDO_GARANTIA = [0, 15, 20, 25, 30, 40, 50];

export const PORCENTAJES_DESCUENTO = [0, 5, 10, 15, 20, 25, 30, 35, 40];

export const CHIPS_EXTRAS_RAPIDOS = [
  'Tapa trasera',
  'Centro carga',
  'Botón / Flex',
  'Batería',
  'Limpieza',
  'Bocina'
];

export const SERVICIOS_LAPTOP_PC = [
  { label: 'Mantenimiento preventivo + pasta térmica', costo: 60, manoObra: 350 },
  { label: 'Actualización de Sistema Operativo + drivers', costo: 0, manoObra: 350 },
  { label: 'Instalación Microsoft Office', costo: 0, manoObra: 200 },
  { label: 'Instalación AutoCAD', costo: 0, manoObra: 300 },
  { label: 'Instalación Adobe Photoshop', costo: 0, manoObra: 250 },
  { label: 'Paquete SO + Office + AutoCAD + Photoshop', costo: 0, manoObra: 650 },
  { label: 'Cambio de teclado / batería / SSD', costo: 450, manoObra: 300 },
  { label: 'Cambio de display / pantalla Laptop', costo: 1200, manoObra: 450 }
];

export const SERVICIOS_IMPRESORAS = [
  { label: 'Reset de almohadillas (Software)', costo: 0, manoObra: 250 },
  { label: 'Depurado / purgado de mangueras', costo: 40, manoObra: 280 },
  { label: 'Mantenimiento y limpieza de cabezal', costo: 50, manoObra: 320 },
  { label: 'Rellenado / carga completa de tinta', costo: 140, manoObra: 180 },
  { label: 'Servicio integral: cabezal + purgado + tintas', costo: 180, manoObra: 420 }
];

export const SERVICIOS_OTROS_EQUIPOS = [
  { label: 'Reparación de joystick / drift control consola', costo: 90, manoObra: 220 },
  { label: 'Mantenimiento y limpieza interna consola', costo: 50, manoObra: 350 },
  { label: 'Cambio de puerto HDMI / centro de carga', costo: 110, manoObra: 380 },
  { label: 'Mantenimiento / limpieza cámara fotográfica', costo: 40, manoObra: 350 },
  { label: 'Diagnóstico y reparación electrónica general', costo: 0, manoObra: 250 }
];

function redondearMXN(valor) {
  if (valor === null || valor === undefined || valor === '') return 0;
  const num = Number(valor);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100) / 100;
}

export function obtenerTarifasServicioPorCategoria(cfg) {
  const customRates = cfg?.catalogs?.categoryLaborRates || {};
  return {
    LAPTOPS_PC: redondearMXN(customRates.LAPTOPS_PC ?? 350),
    IMPRESORAS: redondearMXN(customRates.IMPRESORAS ?? 250),
    OTROS: redondearMXN(customRates.OTROS ?? 250)
  };
}

/**
 * Construye el catálogo de plataformas y gamas leyendo tarifas configuradas
 * en storageAdapter (si existen) o aplicando los valores base de RedOne.
 */
export function construirCatalogoPlataformasYGamas(cfg) {
  const rates = cfg?.catalogs?.laborRates || {};

  return {
    ANDROID: {
      id: 'ANDROID',
      title: 'Teléfono Android',
      subtitle: 'Tarifa según gama del equipo',
      icon: 'fa-brands fa-android',
      tiers: [
        {
          id: 'AND_ENTRADA',
          name: 'Gama de Entrada',
          examples: 'Ej. Moto E, Redmi A, A0x / A1x',
          labor: redondearMXN(rates.androidEntrada ?? 350)
        },
        {
          id: 'AND_MEDIA',
          name: 'Gama Media',
          examples: 'Ej. Redmi Note, A3x / A5x, Poco',
          labor: redondearMXN(rates.androidMedia ?? 500)
        },
        {
          id: 'AND_PREMIUM',
          name: 'Gama Premium',
          examples: 'Ej. Serie S, Edge, Plegables / Pantalla Curva',
          labor: redondearMXN(rates.androidPremium ?? 850)
        }
      ]
    },
    APPLE: {
      id: 'APPLE',
      title: 'Apple / iPhone',
      subtitle: 'Tarifa elevada (Face ID / True Tone)',
      icon: 'fa-brands fa-apple',
      tiers: [
        {
          id: 'IOS_ENTRADA',
          name: 'Gama de Entrada',
          examples: 'iPhone 7 al iPhone 12 normal (incluye X / XR / XS / 11)',
          labor: redondearMXN(rates.iphoneEntrada ?? 550)
        },
        {
          id: 'IOS_PRO',
          name: 'Gama Media (Serie Pro)',
          examples: 'iPhone 12 Pro hasta iPhone 18 Pro',
          labor: redondearMXN(rates.iphonePro ?? 800)
        },
        {
          id: 'IOS_PRO_MAX',
          name: 'Gama Pro Max',
          examples: 'iPhone 12 Pro Max hasta iPhone 18 Pro Max',
          labor: redondearMXN(rates.iphoneProMax ?? 1100)
        }
      ]
    }
  };
}
