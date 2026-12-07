/**
 * ============================================================================
 * REDONE V5.0 — SERVICIO DE SINCRONIZACIÓN CLOUD (GOOGLE SHEETS + DRIVE)
 * Archivo: js/services/cloudSyncService.js
 * ============================================================================
 * - Conecta RedOne (offline-first en IndexedDB / localStorage) con la Web App
 *   de Google Apps Script para persistir datos en Google Sheets y archivos
 *   (fotos de equipos, inventario, QR y tickets) en Google Drive.
 * - Auto-sincroniza al instante en eventos clave (órdenes y ventas) y deja el
 *   inventario en modo manual desde Configuración.
 * - Marca limpia: RedOne · Moneda: Pesos Mexicanos ($0.00 MXN).
 */

import { storageAdapter, STORES } from './storageAdapter.js';

export const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxrpPMSiGCpMe_RLijs3qfP_pQCX1Kjg1rw5hlgSXlfVsYR6Yxlw2TACrcOp5W97yBFqw/exec';

const SYNC_STORES = [
  STORES.ORDERS,
  STORES.QUOTES,
  STORES.INVENTORY,
  STORES.SALES,
  STORES.CASH_MOVEMENTS,
  STORES.EMPLOYEES
];

const AUTO_SYNC_STORES = new Set([
  STORES.ORDERS,
  STORES.SALES
]);

function getCloudSettings() {
  const cfg = storageAdapter.getConfig() || {};
  const cloud = cfg.cloudSync || {};
  const appsScriptUrl = String(cloud.appsScriptUrl || DEFAULT_APPS_SCRIPT_URL).trim();
  const googleDriveFolderId = String(cloud.googleDriveFolderId || '').trim();
  const enabled = cloud.enabled !== undefined ? Boolean(cloud.enabled) : Boolean(appsScriptUrl);

  return {
    enabled,
    appsScriptUrl,
    googleDriveFolderId,
    lastSyncAt: cloud.lastSyncAt || null
  };
}

function parseTimestamp(isoStr) {
  const ts = Date.parse(isoStr || '');
  return Number.isFinite(ts) ? ts : 0;
}

class CloudSyncService {
  constructor() {
    this.isSyncing = false;
  }

  getStatus() {
    const settings = getCloudSettings();
    return {
      ...settings,
      isSyncing: this.isSyncing,
      online: typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : true
    };
  }

  shouldAutoSync(storeName, forceSync = false) {
    if (forceSync) return true;
    return AUTO_SYNC_STORES.has(storeName);
  }

  configure(partialCloudSync = {}) {
    const current = getCloudSettings();
    const nextCloud = {
      ...current,
      ...partialCloudSync,
      appsScriptUrl:
        partialCloudSync.appsScriptUrl !== undefined
          ? String(partialCloudSync.appsScriptUrl || '').trim()
          : current.appsScriptUrl,
      googleDriveFolderId:
        partialCloudSync.googleDriveFolderId !== undefined
          ? String(partialCloudSync.googleDriveFolderId || '').trim()
          : current.googleDriveFolderId
    };
    storageAdapter.saveConfig({ cloudSync: nextCloud });
    return this.getStatus();
  }

  async ping() {
    const { appsScriptUrl } = getCloudSettings();
    if (!appsScriptUrl) {
      throw new Error('No se ha configurado la URL del Web App de Google Apps Script.');
    }

    const sep = appsScriptUrl.includes('?') ? '&' : '?';
    const url = `${appsScriptUrl}${sep}action=ping&_t=${Date.now()}`;
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Error HTTP ${res.status} al contactar Google Apps Script.`);
    }
    const data = await res.json();
    if (!data || data.ok !== true) {
      throw new Error(data?.error || 'Respuesta inválida de Google Apps Script.');
    }
    return data;
  }

  /**
   * Sube una imagen, ticket o QR en Base64 / DataURL a Google Drive
   * vía Apps Script y devuelve los enlaces del archivo creado.
   */
  async uploadFile({
    category = 'general',
    fileName = '',
    mimeType = 'image/png',
    base64Data = '',
    folio = ''
  }) {
    const { appsScriptUrl, googleDriveFolderId } = getCloudSettings();
    if (!appsScriptUrl) {
      throw new Error('Falta la URL de Google Apps Script para subir archivos a Drive.');
    }
    if (!base64Data) {
      throw new Error('No hay datos de archivo para subir a Google Drive.');
    }

    const payload = {
      action: 'uploadFile',
      folderId: googleDriveFolderId || undefined,
      category,
      fileName,
      mimeType,
      base64Data,
      folio
    };

    const res = await fetch(appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error(`Error HTTP ${res.status} al subir archivo a Google Drive.`);
    }

    const data = await res.json();
    if (!data || data.ok !== true || !data.file) {
      throw new Error(data?.error || 'No se pudo completar la subida a Google Drive.');
    }

    return data.file;
  }

  /**
   * Guarda un registro localmente y, si aplica auto-sincronización para el
   * almacén (p. ej. órdenes o ventas) y hay conexión, lo envía de inmediato.
   * El inventario permanece local hasta sincronizar manualmente desde Configuración.
   */
  async saveAndSyncItem(storeName, item, { forceSync = false } = {}) {
    const savedLocal = await storageAdapter.saveItem(storeName, item);
    const status = this.getStatus();

    if (!this.shouldAutoSync(storeName, forceSync)) {
      return { record: savedLocal, synced: false, queued: true, manualOnly: true };
    }

    if (!status.enabled || !status.appsScriptUrl || !status.online) {
      return { record: savedLocal, synced: false, queued: true };
    }

    try {
      const res = await fetch(status.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'upsertItem',
          store: storeName,
          item: savedLocal
        })
      });

      if (!res.ok) {
        return { record: savedLocal, synced: false, queued: true };
      }

      const data = await res.json();
      if (data && data.ok === true) {
        const syncedRecord = { ...savedLocal, syncStatus: 'synced' };
        await storageAdapter.saveItem(storeName, syncedRecord);
        return { record: syncedRecord, synced: true, queued: false };
      }
    } catch (_err) {
      // Se mantiene como pending para sincronización posterior en lote
    }

    return { record: savedLocal, synced: false, queued: true };
  }

  /**
   * Elimina un registro localmente y, si aplica auto-sincronización (p. ej.
   * eliminar una orden o venta), envía la eliminación a Google Sheets.
   */
  async deleteAndSyncItem(storeName, id, { forceSync = false } = {}) {
    const deletedLocal = await storageAdapter.deleteItem(storeName, id);
    const status = this.getStatus();

    if (!deletedLocal) {
      return { deleted: false, synced: false };
    }

    if (!this.shouldAutoSync(storeName, forceSync)) {
      return { deleted: true, synced: false, manualOnly: true };
    }

    if (!status.enabled || !status.appsScriptUrl || !status.online) {
      return { deleted: true, synced: false, queued: true };
    }

    try {
      const res = await fetch(status.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'deleteItem',
          store: storeName,
          id
        })
      });

      if (!res.ok) {
        return { deleted: true, synced: false, queued: true };
      }

      const data = await res.json();
      if (data && data.ok === true) {
        return { deleted: true, synced: true, queued: false };
      }
    } catch (_err) {
      // Si falla la red, ya quedó eliminado localmente
    }

    return { deleted: true, synced: false, queued: true };
  }

  /**
   * Descarga datos remotos desde Google Sheets para fusionarlos con la base local
   * sin pisar cambios locales pendientes ni registros más recientes.
   */
  async pullRemoteChanges() {
    const { appsScriptUrl } = getCloudSettings();
    if (!appsScriptUrl) {
      throw new Error('No se ha configurado la URL de Google Apps Script.');
    }

    const sep = appsScriptUrl.includes('?') ? '&' : '?';
    const url = `${appsScriptUrl}${sep}action=pullAll&_t=${Date.now()}`;
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });

    if (!res.ok) {
      throw new Error(`Error HTTP ${res.status} al leer datos desde Google Sheets.`);
    }

    const data = await res.json();
    if (!data || data.ok !== true) {
      throw new Error(data?.error || 'No se pudieron leer las hojas de Google Sheets.');
    }

    const remoteCollections = data.collections || {};
    let importedCount = 0;

    for (const storeName of SYNC_STORES) {
      const remoteItems = Array.isArray(remoteCollections[storeName])
        ? remoteCollections[storeName]
        : [];
      if (remoteItems.length === 0) continue;

      const localItems = await storageAdapter.getAll(storeName);
      const localById = new Map(localItems.map((i) => [String(i.id), i]));

      for (const rem of remoteItems) {
        if (!rem || !rem.id) continue;
        const local = localById.get(String(rem.id));

        if (!local) {
          await storageAdapter.saveItem(storeName, {
            ...rem,
            syncStatus: 'synced'
          });
          importedCount++;
          continue;
        }

        const localPending = local.syncStatus === 'pending';
        const remTs = parseTimestamp(rem.updatedAt || rem.createdAt);
        const locTs = parseTimestamp(local.updatedAt || local.createdAt);

        if (!localPending && remTs > locTs) {
          await storageAdapter.saveItem(storeName, {
            ...rem,
            syncStatus: 'synced'
          });
          importedCount++;
        }
      }
    }

    if (Array.isArray(data.branches) && data.branches.length > 0) {
      const currentCfg = storageAdapter.getConfig() || {};
      const localBranches = Array.isArray(currentCfg.branches) ? currentCfg.branches : [];
      if (localBranches.length === 0) {
        storageAdapter.saveConfig({ branches: data.branches });
      }
    }

    return { importedCount, pulledAt: data.pulledAt || new Date().toISOString() };
  }

  /**
   * Sincronización completa bidireccional:
   * 1. Sube registros locales pendientes (o todo el catálogo si forceFull = true) a Google Sheets.
   * 2. Descarga y fusiona cambios remotos.
   * 3. Actualiza lastSyncAt en la configuración.
   */
  async syncAll({ forceFull = false } = {}) {
    if (this.isSyncing) {
      return { ok: false, message: 'Ya hay una sincronización en curso.' };
    }

    const settings = getCloudSettings();
    if (!settings.appsScriptUrl) {
      throw new Error('Configura primero la URL del Web App de Google Apps Script.');
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, offline: true, message: 'Sin conexión a internet. Guardado local activo.' };
    }

    this.isSyncing = true;
    try {
      const collectionsToPush = {};
      let pushedItems = 0;

      for (const storeName of SYNC_STORES) {
        const allItems = await storageAdapter.getAll(storeName);
        const targetItems = forceFull
          ? allItems
          : allItems.filter((item) => item && item.syncStatus !== 'synced');

        if (targetItems.length > 0) {
          collectionsToPush[storeName] = targetItems;
          pushedItems += targetItems.length;
        }
      }

      const cfg = storageAdapter.getConfig() || {};
      const branches = Array.isArray(cfg.branches) ? cfg.branches : [];

      const res = await fetch(settings.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'syncBatch',
          collections: collectionsToPush,
          branches
        })
      });

      if (!res.ok) {
        throw new Error(`Error HTTP ${res.status} al sincronizar con Google Sheets.`);
      }

      const pushResult = await res.json();
      if (!pushResult || pushResult.ok !== true) {
        throw new Error(pushResult?.error || 'Error en la respuesta de sincronización.');
      }

      // Marcar registros enviados como sincronizados
      for (const storeName of Object.keys(collectionsToPush)) {
        for (const item of collectionsToPush[storeName]) {
          await storageAdapter.saveItem(storeName, {
            ...item,
            syncStatus: 'synced'
          });
        }
      }

      const pullResult = await this.pullRemoteChanges();
      const nowIso = new Date().toISOString();
      this.configure({ lastSyncAt: nowIso });

      return {
        ok: true,
        pushedItems,
        importedCount: pullResult.importedCount,
        syncedAt: nowIso
      };
    } finally {
      this.isSyncing = false;
    }
  }
}

export const cloudSyncService = new CloudSyncService();

export default {
  DEFAULT_APPS_SCRIPT_URL,
  cloudSyncService
};
