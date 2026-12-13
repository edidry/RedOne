/**
 * ============================================================================
 * REDONE V5.0 — CÁLCULOS, GARANTÍA Y MENSAJES DEL COTIZADOR (MXN)
 * Archivo: js/modules/cotizador/calculosCotizador.js
 * ============================================================================
 */

import { formatMXN, interpolateTemplate } from '../../services/orderService.js';

export function redondearMXN(valor) {
  const num = Number(valor);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100) / 100;
}

export function evaluarGarantiaConfidencial(descuentoPct) {
  const pct = Math.max(0, Number(descuentoPct) || 0);

  if (pct >= 20) {
    return {
      level: '50%',
      badgeColor: 'text-amber-400',
      borderColor: 'rgba(245,158,11,0.55)',
      bgColor: 'rgba(245,158,11,0.12)',
      clientText: 'A partir de este momento solo cuenta con el 50% de garantía'
    };
  }

  return {
    level: '100%',
    badgeColor: 'text-emerald-400',
    borderColor: 'rgba(16,185,129,0.45)',
    bgColor: 'rgba(16,185,129,0.1)',
    clientText: 'Garantía completa al 100% incluida'
  };
}

export function calcularEstadoCotizacion({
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
  quoteValues = {}
}) {
  const clienteNombre =
    String(
      quoteValues.clienteNombre ??
        container?.querySelector('#cot-client-name')?.value ??
        ''
    ).trim() || 'Cliente';
  const clienteTelefono = String(
    quoteValues.clienteTelefono ??
      container?.querySelector('#cot-client-phone')?.value ??
      ''
  ).trim();
  const marca = String(
    quoteValues.marca ?? container?.querySelector('#cot-brand')?.value ?? ''
  ).trim();
  const modelo = String(
    quoteValues.modelo ?? container?.querySelector('#cot-model')?.value ?? ''
  ).trim();
  const equipo = `${marca} ${modelo}`.trim() || 'Equipo por confirmar';
  const tiempoEntrega =
    quoteValues.tiempoEntrega ??
    container?.querySelector('#cot-delivery-time')?.value ??
    deliveryTimes[0];

  const clampedDiscount = Math.max(0, Math.min(100, Number(discountPct) || 0));
  const factorDescuento = clampedDiscount / 100;
  const warrantyInfo = evaluarGarantiaConfidencial(clampedDiscount);

  const validExtras = (extrasList || [])
    .filter((item) => String(item.concepto || '').trim() !== '')
    .map((item) => {
      const cRef = redondearMXN(item.costoRefaccion);
      const mObra = redondearMXN(item.manoObra);
      const brutoItem = redondearMXN(cRef + mObra);
      return {
        concepto: String(item.concepto).trim(),
        costoRefaccion: cRef,
        manoObra: mObra,
        brutoItem
      };
    });

  let extrasCostoTotal = 0;
  let extrasManoObraTotal = 0;
  let extrasPrecioBruto = 0;

  validExtras.forEach((ex) => {
    extrasCostoTotal = redondearMXN(extrasCostoTotal + ex.costoRefaccion);
    extrasManoObraTotal = redondearMXN(extrasManoObraTotal + ex.manoObra);
    extrasPrecioBruto = redondearMXN(extrasPrecioBruto + ex.brutoItem);
  });

  const totalExtras = redondearMXN(Math.max(0, extrasPrecioBruto * (1 - factorDescuento)));
  const utilidadExtras = redondearMXN(totalExtras - extrasCostoTotal);

  if (activeCategory === 'CELULARES') {
    const tierObj =
      typeof getSelectedTierObject === 'function'
        ? getSelectedTierObject()
        : (platformCatalog[selectedPlatform] || platformCatalog.ANDROID).tiers[0];

    const manoObra = redondearMXN(
      quoteValues.manoObraCelular ??
        container?.querySelector('#cot-labor')?.value ??
        tierObj?.labor ??
        0
    );

    const costoIncell = redondearMXN(
      quoteValues.costoIncell ?? container?.querySelector('#cot-cost-incell')?.value ?? 0
    );
    const fondoIncellMonto = redondearMXN(costoIncell * (fundPctIncell / 100));
    const brutoIncell = costoIncell > 0 ? redondearMXN(costoIncell + fondoIncellMonto + manoObra) : 0;

    const costoOled = redondearMXN(
      quoteValues.costoOled ?? container?.querySelector('#cot-cost-oled')?.value ?? 0
    );
    const fondoOledMonto = redondearMXN(costoOled * (fundPctOled / 100));
    const brutoOled = costoOled > 0 ? redondearMXN(costoOled + fondoOledMonto + manoObra) : 0;

    const totalIncell = redondearMXN(Math.max(0, brutoIncell * (1 - factorDescuento)));
    const utilidadIncell = redondearMXN(totalIncell - costoIncell);

    const totalOled = redondearMXN(Math.max(0, brutoOled * (1 - factorDescuento)));
    const utilidadOled = redondearMXN(totalOled - costoOled);

    const totalComboIncellExtras = redondearMXN(totalIncell + totalExtras);
    const costoComboIncellExtras = redondearMXN(costoIncell + extrasCostoTotal);

    const totalComboOledExtras = redondearMXN(totalOled + totalExtras);
    const costoComboOledExtras = redondearMXN(costoOled + extrasCostoTotal);

    return {
      categoria: 'CELULARES',
      clienteNombre,
      clienteTelefono,
      marca,
      modelo,
      equipo,
      tiempoEntrega,
      plataforma: selectedPlatform,
      gamaId: tierObj.id,
      gamaNombre: tierObj.name,
      manoObra,
      costoIncell,
      fundPctIncell,
      fondoIncellMonto,
      brutoIncell,
      totalIncell,
      utilidadIncell,
      costoOled,
      fundPctOled,
      fondoOledMonto,
      brutoOled,
      totalOled,
      utilidadOled,
      servicioPrincipal: '',
      costoServicioPrincipal: 0,
      fundPctGeneral: 0,
      fondoGeneralMonto: 0,
      manoObraPrincipal: 0,
      brutoPrincipal: 0,
      totalServicioPrincipal: 0,
      utilidadServicioPrincipal: 0,
      totalGeneralServicio: 0,
      costoGeneralServicio: 0,
      utilidadGeneralServicio: 0,
      extras: validExtras,
      extrasCostoTotal,
      extrasManoObraTotal,
      extrasPrecioBruto,
      totalExtras,
      utilidadExtras,
      totalComboIncellExtras,
      costoComboIncellExtras,
      totalComboOledExtras,
      costoComboOledExtras,
      discountPct: clampedDiscount,
      garantiaTexto: warrantyInfo.clientText,
      warrantyInfo
    };
  }

  const servicioPrincipal = String(
    quoteValues.servicioPrincipal ??
      container?.querySelector('#cot-gen-service')?.value ??
      ''
  ).trim();
  const costoServicioPrincipal = redondearMXN(
    quoteValues.costoServicioPrincipal ??
      container?.querySelector('#cot-gen-cost')?.value ??
      0
  );
  const fondoGeneralMonto = redondearMXN(costoServicioPrincipal * (fundPctGeneral / 100));
  const manoObraPrincipal = redondearMXN(
    quoteValues.manoObraPrincipal ??
      container?.querySelector('#cot-gen-labor')?.value ??
      0
  );
  const brutoPrincipal =
    servicioPrincipal !== '' || costoServicioPrincipal > 0 || manoObraPrincipal > 0
      ? redondearMXN(costoServicioPrincipal + fondoGeneralMonto + manoObraPrincipal)
      : 0;

  const totalServicioPrincipal = redondearMXN(Math.max(0, brutoPrincipal * (1 - factorDescuento)));
  const utilidadServicioPrincipal = redondearMXN(totalServicioPrincipal - costoServicioPrincipal);

  const totalGeneralServicio = redondearMXN(totalServicioPrincipal + totalExtras);
  const costoGeneralServicio = redondearMXN(costoServicioPrincipal + extrasCostoTotal);
  const utilidadGeneralServicio = redondearMXN(totalGeneralServicio - costoGeneralServicio);

  return {
    categoria: activeCategory,
    clienteNombre,
    clienteTelefono,
    marca,
    modelo,
    equipo,
    tiempoEntrega,
    plataforma: '',
    gamaId: '',
    gamaNombre: '',
    manoObra: manoObraPrincipal,
    costoIncell: 0,
    fundPctIncell: 0,
    fondoIncellMonto: 0,
    brutoIncell: 0,
    totalIncell: 0,
    utilidadIncell: 0,
    costoOled: 0,
    fundPctOled: 0,
    fondoOledMonto: 0,
    brutoOled: 0,
    totalOled: 0,
    utilidadOled: 0,
    servicioPrincipal: servicioPrincipal || 'Servicio Técnico Especializado',
    costoServicioPrincipal,
    fundPctGeneral,
    fondoGeneralMonto,
    manoObraPrincipal,
    brutoPrincipal,
    totalServicioPrincipal,
    utilidadServicioPrincipal,
    totalGeneralServicio,
    costoGeneralServicio,
    utilidadGeneralServicio,
    extras: validExtras,
    extrasCostoTotal,
    extrasManoObraTotal,
    extrasPrecioBruto,
    totalExtras,
    utilidadExtras,
    totalComboIncellExtras: 0,
    costoComboIncellExtras: 0,
    totalComboOledExtras: 0,
    costoComboOledExtras: 0,
    discountPct: clampedDiscount,
    garantiaTexto: warrantyInfo.clientText,
    warrantyInfo
  };
}

export function construirMensajeWhatsAppSeguro(state, cfg) {
  const lines = [
    `Hola *${state.clienteNombre}*, te compartimos tu cotización en *RedOne*:`,
    ``,
    `• Equipo: *${state.equipo}*`
  ];

  if (state.categoria === 'CELULARES') {
    if (state.totalIncell > 0) {
      lines.push(`• Pantalla Calidad *INCELL*: *${formatMXN(state.totalIncell)}*`);
    }
    if (state.totalOled > 0) {
      lines.push(`• Pantalla Calidad *OLED / Original*: *${formatMXN(state.totalOled)}*`);
    }

    if (state.extras.length > 0) {
      lines.push(`• Servicios / Extras adicionales:`);
      state.extras.forEach((ex) => {
        const finalEx = redondearMXN(ex.brutoItem * (1 - state.discountPct / 100));
        lines.push(`   - ${ex.concepto}: *${formatMXN(finalEx)}*`);
      });
    }

    if (state.totalIncell > 0 && state.totalExtras > 0) {
      lines.push(`• Total Combo (INCELL + Extras): *${formatMXN(state.totalComboIncellExtras)}*`);
    }
    if (state.totalOled > 0 && state.totalExtras > 0) {
      lines.push(`• Total Combo (OLED + Extras): *${formatMXN(state.totalComboOledExtras)}*`);
    }
  } else {
    if (state.totalServicioPrincipal > 0) {
      lines.push(
        `• Servicio Principal (${state.servicioPrincipal}): *${formatMXN(state.totalServicioPrincipal)}*`
      );
    }
    if (state.extras.length > 0) {
      lines.push(`• Partidas / Servicios adicionales:`);
      state.extras.forEach((ex) => {
        const finalEx = redondearMXN(ex.brutoItem * (1 - state.discountPct / 100));
        lines.push(`   - ${ex.concepto}: *${formatMXN(finalEx)}*`);
      });
    }
    if (state.totalGeneralServicio > 0) {
      lines.push(`• Total Presupuesto: *${formatMXN(state.totalGeneralServicio)}*`);
    }
  }

  lines.push(`• Tiempo estimado: *${state.tiempoEntrega}*`);
  lines.push(`• Garantía: *${state.garantiaTexto}*`);
  lines.push(``);
  lines.push(`Precios expresados en Pesos Mexicanos (MXN). Quedamos a tus órdenes.`);

  if (
    state.categoria === 'CELULARES' &&
    state.totalIncell > 0 &&
    state.totalOled > 0 &&
    state.extras.length === 0 &&
    cfg?.whatsappTemplates?.cotizacionPantalla
  ) {
    return interpolateTemplate(cfg.whatsappTemplates.cotizacionPantalla, {
      cliente: state.clienteNombre,
      equipo: state.equipo,
      totalIncell: formatMXN(state.totalIncell),
      totalOled: formatMXN(state.totalOled),
      tiempoEntrega: state.tiempoEntrega,
      garantiaTexto: state.garantiaTexto
    });
  }

  return lines.join('\n');
}
