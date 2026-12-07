/**
 * ============================================================================
 * REDONE V5.0 — GESTIÓN DE PERSONAL, PATRONES 3x3 Y ROLES
 * Archivo: js/modules/empleados/empleadosView.js
 * ============================================================================
 * - Ruta SPA: #empleados (acceso exclusivo para ADMIN).
 * - Permite crear, editar, activar/desactivar y eliminar cuentas de personal
 *   con rol ADMIN, TECNICO o MOSTRADOR, PIN de respaldo y Patrón Táctil 3x3
 *   interactivo.
 * - Sincroniza con la nube (cloudSyncService) las altas, ediciones, cambios
 *   de estado y eliminaciones de personal, manteniendo las cargas masivas y el
 *   inventario completo únicamente manuales desde Configuración.
 * - Marca limpia: RedOne (sin R1) · Moneda: Pesos Mexicanos ($0.00 MXN).
 */

import { registerRoute } from '../../core/router.js';
import { storageAdapter, STORES } from '../../services/storageAdapter.js';
import { isAdmin, isCounterModeActive, ROLES } from '../../core/permissions.js';
import { cloudSyncService } from '../../services/cloudSyncService.js';

const EMPLEADOS_STYLE_ID = 'redone-empleados-styles';

const empleadosUiState = {
  editingId: '',
  nombre: '',
  username: '',
  role: ROLES.MOSTRADOR,
  pin: '',
  pattern: [],
  activo: true,
  notas: ''
};

const EMPLEADOS_CSS = `
.emp-wrap { display: flex; flex-direction: column; gap: 1.1rem; }
.emp-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
.emp-title { margin: 0; font-size: 1.2rem; font-weight: 900; color: #FFFFFF; }
.emp-sub { margin: 0.2rem 0 0 0; font-size: 0.78rem; color: var(--text-muted); }
.emp-grid { display: grid; grid-template-columns: 1fr; gap: 1rem; }
@media (min-width: 1024px) { .emp-grid { grid-template-columns: 1.05fr 1.25fr; } }
.emp-stack { display: flex; flex-direction: column; gap: 0.8rem; }
.emp-form-grid { display: grid; grid-template-columns: 1fr; gap: 0.7rem; }
@media (min-width: 640px) { .emp-form-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.emp-pattern-box { display: flex; flex-direction: column; align-items: center; gap: 0.55rem; padding: 0.85rem; border-radius: 0.9rem; background: var(--bg-input); border: 1px solid var(--border-subtle); }
.emp-pattern-board { position: relative; width: 13.5rem; height: 13.5rem; border-radius: 1rem; background: var(--bg-surface); border: 1px solid var(--border-subtle); padding: 1rem; user-select: none; touch-action: none; }
.emp-pattern-grid { position: relative; z-index: 10; display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, 1fr); width: 100%; height: 100%; place-items: center; }
.emp-node-btn { width: 2.5rem; height: 2.5rem; border-radius: 9999px; border: 2px solid #2B313E; background: #181C24; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: transform 0.14s ease, border-color 0.14s ease, background-color 0.14s ease; }
.emp-node-dot { width: 0.65rem; height: 0.65rem; border-radius: 9999px; background: #64748B; pointer-events: none; }
.emp-list { display: flex; flex-direction: column; gap: 0.6rem; margin-top: 0.65rem; }
.emp-card-item { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.8rem 0.9rem; border-radius: 0.85rem; background: var(--bg-input); border: 1px solid var(--border-subtle); }
.emp-item-main { min-width: 0; flex: 1; }
.emp-item-name { font-size: 0.88rem; font-weight: 800; color: #FFFFFF; display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem; }
.emp-item-meta { font-size: 0.74rem; color: var(--text-muted); margin-top: 0.2rem; overflow-wrap: anywhere; }
.emp-item-actions { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.emp-pill { display: inline-flex; align-items: center; gap: 0.25rem; padding: 0.2rem 0.55rem; border-radius: 9999px; font-size: 0.68rem; font-weight: 800; background: rgba(56, 189, 248, 0.14); color: #7DD3FC; border: 1px solid rgba(56, 189, 248, 0.3); }
.emp-pill.ok { background: rgba(16, 185, 129, 0.14); color: #6EE7B7; border-color: rgba(16, 185, 129, 0.32); }
.emp-pill.warn { background: rgba(245, 158, 11, 0.14); color: #FCD34D; border-color: rgba(245, 158, 11, 0.35); }
.emp-pill.off { background: rgba(148, 163, 184, 0.14); color: #CBD5E1; border-color: rgba(148, 163, 184, 0.28); }
.emp-empty { text-align: center; padding: 1.5rem 1rem; font-size: 0.8rem; color: var(--text-muted); border: 1px dashed var(--border-subtle); border-radius: 0.85rem; margin-top: 0.65rem; }
`;

function ensureEmpleadosStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(EMPLEADOS_STYLE_ID)) return;
  const styleEl = document.createElement('style');
  styleEl.id = EMPLEADOS_STYLE_ID;
  styleEl.textContent = EMPLEADOS_CSS;
  document.head.appendChild(styleEl);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizePattern(rawPattern) {
  if (Array.isArray(rawPattern)) {
    return rawPattern.map(Number).filter((n) => n >= 1 && n <= 9);
  }
  if (typeof rawPattern === 'string' && rawPattern.trim()) {
    return rawPattern
      .split(/[^0-9]+/)
      .filter(Boolean)
      .map(Number)
      .filter((n) => n >= 1 && n <= 9);
  }
  return [];
}

function resetEmpleadosForm() {
  empleadosUiState.editingId = '';
  empleadosUiState.nombre = '';
  empleadosUiState.username = '';
  empleadosUiState.role = ROLES.MOSTRADOR;
  empleadosUiState.pin = '';
  empleadosUiState.pattern = [];
  empleadosUiState.activo = true;
  empleadosUiState.notas = '';
}

function populateEmpleadosForm(emp) {
  empleadosUiState.editingId = emp?.id || '';
  empleadosUiState.nombre = emp?.nombre || emp?.name || '';
  empleadosUiState.username = emp?.username || '';
  empleadosUiState.role = String(emp?.role || ROLES.MOSTRADOR).toUpperCase();
  empleadosUiState.pin = String(emp?.pin || emp?.password || '');
  empleadosUiState.pattern = normalizePattern(emp?.pattern);
  empleadosUiState.activo = emp?.activo !== false;
  empleadosUiState.notas = emp?.notas || '';
}

function notifyRedOne(msg, type = 'info') {
  if (typeof window !== 'undefined' && window.RedOne && typeof window.RedOne.toast === 'function') {
    window.RedOne.toast(msg, type);
  }
}

/**
 * Renderiza la vista de Empleados, Roles y Patrones (#empleados)
 * @param {HTMLElement} container
 * @param {Object} session
 */
export async function renderEmpleadosView(container, session = {}) {
  if (!container) return;
  ensureEmpleadosStyles();

  if (!isAdmin(session?.role)) {
    container.innerHTML = `
      <div class="card card-accent text-center py-10 space-y-3">
        <i class="fa-solid fa-user-lock text-2xl text-amber-400" aria-hidden="true"></i>
        <h2 class="text-base font-extrabold text-white">Acceso Restringido a Administración</h2>
        <p class="text-xs text-slate-400 max-w-md mx-auto">
          Solo el perfil ADMIN puede administrar empleados, roles y patrones de acceso en RedOne.
        </p>
        <div>
          <a href="#dashboard" data-route="dashboard" class="btn btn-primary btn-sm">Volver al Panel</a>
        </div>
      </div>
    `;
    return;
  }

  const counterMode = isCounterModeActive();
  const employees = await storageAdapter.getAll(STORES.EMPLOYEES);
  const sortedEmployees = [...employees].sort((a, b) =>
    String(a?.nombre || a?.username || '').localeCompare(String(b?.nombre || b?.username || ''))
  );

  const isEditing = Boolean(empleadosUiState.editingId);
  let draftPattern = [...normalizePattern(empleadosUiState.pattern)];
  let isDrawingPattern = false;

  const nodeCenters = {
    1: { x: 48, y: 48 },
    2: { x: 120, y: 48 },
    3: { x: 192, y: 48 },
    4: { x: 48, y: 120 },
    5: { x: 120, y: 120 },
    6: { x: 192, y: 120 },
    7: { x: 48, y: 192 },
    8: { x: 120, y: 192 },
    9: { x: 192, y: 192 }
  };

  container.innerHTML = `
    <section class="emp-wrap" aria-label="Gestión de Empleados y Roles">
      <div class="emp-head">
        <div>
          <h2 class="emp-title">Empleados y Roles · RedOne</h2>
          <p class="emp-sub">Control de acceso por Patrón 3x3, PIN y roles (ADMIN, TECNICO, MOSTRADOR) · MXN</p>
        </div>
        <span class="emp-pill ${counterMode ? 'warn' : 'ok'}">
          <i class="fa-solid ${counterMode ? 'fa-eye-slash' : 'fa-users-gear'}" aria-hidden="true"></i>
          <span>${counterMode ? 'Modo Mostrador Activo' : `${sortedEmployees.length} cuentas`}</span>
        </span>
      </div>

      <div class="emp-grid">
        <!-- Formulario Alta / Edición -->
        <section class="card emp-stack" aria-labelledby="emp-form-heading">
          <div class="card-header">
            <h3 class="card-title" id="emp-form-heading">
              <i class="fa-solid ${isEditing ? 'fa-user-pen text-amber-400' : 'fa-user-plus text-emerald-400'}" aria-hidden="true"></i>
              <span>${isEditing ? 'Editar Empleado' : 'Nuevo Empleado'}</span>
            </h3>
            ${
              isEditing
                ? `<button type="button" id="emp-btn-cancel-edit" class="btn btn-secondary btn-sm">Cancelar</button>`
                : ''
            }
          </div>

          <form id="emp-form" class="emp-stack">
            <div class="emp-form-grid cols-2">
              <div class="form-group">
                <label for="emp-nombre" class="form-label"><span>Nombre completo</span></label>
                <input
                  type="text"
                  id="emp-nombre"
                  class="form-input"
                  maxlength="80"
                  placeholder="Ej. Daniela / Técnico"
                  value="${escapeHtml(empleadosUiState.nombre)}"
                  required
                />
              </div>

              <div class="form-group">
                <label for="emp-username" class="form-label"><span>Usuario de acceso</span></label>
                <input
                  type="text"
                  id="emp-username"
                  class="form-input form-input-mono"
                  maxlength="40"
                  placeholder="Ej. mostrador2"
                  value="${escapeHtml(empleadosUiState.username)}"
                  required
                />
              </div>
            </div>

            <div class="emp-form-grid cols-2">
              <div class="form-group">
                <label for="emp-role" class="form-label"><span>Rol del perfil</span></label>
                <select id="emp-role" class="form-select">
                  <option value="${ROLES.MOSTRADOR}" ${empleadosUiState.role === ROLES.MOSTRADOR ? 'selected' : ''}>MOSTRADOR (Mostrador / Caja)</option>
                  <option value="${ROLES.TECNICO}" ${empleadosUiState.role === ROLES.TECNICO ? 'selected' : ''}>TECNICO (Servicio Técnico)</option>
                  <option value="${ROLES.ADMIN}" ${empleadosUiState.role === ROLES.ADMIN ? 'selected' : ''}>ADMIN (Administrador)</option>
                </select>
              </div>

              <div class="form-group">
                <label for="emp-pin" class="form-label"><span>PIN / Clave (opcional si usa patrón)</span></label>
                <input
                  type="text"
                  id="emp-pin"
                  class="form-input form-input-mono"
                  maxlength="24"
                  placeholder="Ej. 1234"
                  value="${escapeHtml(empleadosUiState.pin)}"
                />
              </div>
            </div>

            <!-- Patrón Táctil 3x3 -->
            <div class="emp-pattern-box">
              <div class="form-label" style="width:100%;display:flex;align-items:center;justify-content:space-between;">
                <span>Patrón Táctil 3x3</span>
                <button type="button" id="emp-pattern-clear" class="btn btn-secondary btn-sm">Limpiar patrón</button>
              </div>

              <div
                id="emp-pattern-board"
                class="emp-pattern-board"
                role="group"
                aria-label="Tablero de patrón 3x3 del empleado"
              >
                <svg viewBox="0 0 240 240" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;">
                  <polyline
                    id="emp-pattern-line"
                    fill="none"
                    stroke="var(--theme-accent, #EF4444)"
                    stroke-width="5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    points=""
                  />
                </svg>
                <div class="emp-pattern-grid">
                  ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
                    .map(
                      (n) => `
                    <button
                      type="button"
                      data-emp-node="${n}"
                      aria-label="Punto ${n}"
                      class="emp-node-btn"
                    >
                      <span class="emp-node-dot"></span>
                    </button>
                  `
                    )
                    .join('')}
                </div>
              </div>

              <div id="emp-pattern-summary" class="emp-sub font-mono">
                ${draftPattern.length > 0 ? `Nodos: ${draftPattern.join(' - ')}` : 'Sin patrón dibujado (puedes dibujar uno o usar PIN)'}
              </div>
            </div>

            <div class="form-group">
              <label for="emp-notas" class="form-label"><span>Notas / Turno</span></label>
              <input
                type="text"
                id="emp-notas"
                class="form-input"
                maxlength="120"
                placeholder="Ej. Atención en mostrador y recepción"
                value="${escapeHtml(empleadosUiState.notas)}"
              />
            </div>

            <label style="display:flex;align-items:center;gap:0.5rem;font-size:0.8rem;font-weight:700;color:#FFFFFF;cursor:pointer;">
              <input
                type="checkbox"
                id="emp-activo"
                ${empleadosUiState.activo ? 'checked' : ''}
              />
              <span>Cuenta activa (puede iniciar sesión)</span>
            </label>

            <button type="submit" class="btn btn-primary btn-block">
              <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
              <span>${isEditing ? 'Guardar Cambios' : 'Registrar Empleado'}</span>
            </button>
          </form>
        </section>

        <!-- Listado de Personal -->
        <section class="card" aria-labelledby="emp-list-heading">
          <div class="card-header">
            <h3 class="card-title" id="emp-list-heading">
              <i class="fa-solid fa-id-badge text-sky-400" aria-hidden="true"></i>
              <span>Cuentas Registradas (${sortedEmployees.length})</span>
            </h3>
          </div>

          ${
            sortedEmployees.length === 0
              ? '<div class="emp-empty">No hay empleados registrados aún.</div>'
              : `<div class="emp-list">${sortedEmployees
                  .map((emp) => {
                    const active = emp?.activo !== false;
                    const roleLabel = String(emp?.role || 'MOSTRADOR').toUpperCase();
                    const pat = normalizePattern(emp?.pattern);
                    const isCurrentUser =
                      (emp?.id && session?.userId && emp.id === session.userId) ||
                      (emp?.username && session?.username && emp.username === session.username);
                    return `
                      <div class="emp-card-item">
                        <div class="emp-item-main">
                          <div class="emp-item-name">
                            <span>${escapeHtml(emp?.nombre || emp?.name || emp?.username || 'Usuario')}</span>
                            <span class="emp-pill">${escapeHtml(roleLabel)}</span>
                            <span class="emp-pill ${active ? 'ok' : 'off'}">${active ? 'Activo' : 'Inactivo'}</span>
                          </div>
                          <div class="emp-item-meta">
                            Usuario: <strong class="font-mono" style="color:#E2E8F0;">${escapeHtml(emp?.username || '—')}</strong>
                            · Patrón: <strong class="font-mono">${pat.length > 0 ? pat.join('-') : 'No'}</strong>
                            · PIN: <strong class="font-mono">${emp?.pin ? 'Configurado' : 'No'}</strong>
                          </div>
                          ${
                            emp?.notas
                              ? `<div class="emp-item-meta">${escapeHtml(emp.notas)}</div>`
                              : ''
                          }
                        </div>
                        <div class="emp-item-actions">
                          <button type="button" data-emp-edit="${escapeHtml(emp.id)}" class="btn btn-secondary btn-sm">
                            <i class="fa-solid fa-pen" aria-hidden="true"></i>
                            <span>Editar</span>
                          </button>
                          <button type="button" data-emp-toggle="${escapeHtml(emp.id)}" class="btn btn-secondary btn-sm">
                            <span>${active ? 'Desactivar' : 'Activar'}</span>
                          </button>
                          ${
                            !isCurrentUser && sortedEmployees.length > 1
                              ? `
                            <button type="button" data-emp-delete="${escapeHtml(emp.id)}" class="btn btn-danger btn-sm" aria-label="Eliminar empleado">
                              <i class="fa-solid fa-trash" aria-hidden="true"></i>
                            </button>
                          `
                              : ''
                          }
                        </div>
                      </div>
                    `;
                  })
                  .join('')}</div>`
          }
        </section>
      </div>
    </section>
  `;

  const patternBoard = container.querySelector('#emp-pattern-board');
  const patternLine = container.querySelector('#emp-pattern-line');
  const patternSummary = container.querySelector('#emp-pattern-summary');

  function paintDraftPattern() {
    if (patternLine) {
      const pts = draftPattern
        .map((n) => nodeCenters[n])
        .filter(Boolean)
        .map((c) => `${c.x},${c.y}`)
        .join(' ');
      patternLine.setAttribute('points', pts);
    }

    container.querySelectorAll('[data-emp-node]').forEach((btn) => {
      const n = Number(btn.getAttribute('data-emp-node'));
      const active = draftPattern.includes(n);
      const dot = btn.querySelector('.emp-node-dot');
      btn.style.borderColor = active ? 'var(--theme-accent)' : '#2B313E';
      btn.style.background = active ? 'var(--theme-accent-soft)' : '#181C24';
      btn.style.transform = active ? 'scale(1.12)' : 'scale(1)';
      if (dot) {
        dot.style.background = active ? 'var(--theme-accent)' : '#64748B';
      }
    });

    if (patternSummary) {
      patternSummary.textContent =
        draftPattern.length > 0
          ? `Nodos: ${draftPattern.join(' - ')}`
          : 'Sin patrón dibujado (puedes dibujar uno o usar PIN)';
    }
  }

  function addDraftNode(n) {
    if (!n || n < 1 || n > 9 || draftPattern.includes(n)) return;
    draftPattern.push(n);
    empleadosUiState.pattern = [...draftPattern];
    paintDraftPattern();
  }

  paintDraftPattern();

  const handlePointerUp = () => {
    isDrawingPattern = false;
  };

  patternBoard?.addEventListener('pointerdown', (e) => {
    const nodeBtn = e.target.closest('[data-emp-node]');
    if (!nodeBtn) return;
    draftPattern = [];
    isDrawingPattern = true;
    addDraftNode(Number(nodeBtn.getAttribute('data-emp-node')));
  });

  patternBoard?.addEventListener('pointermove', (e) => {
    if (!isDrawingPattern) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const nodeBtn = target?.closest?.('[data-emp-node]');
    if (nodeBtn) {
      addDraftNode(Number(nodeBtn.getAttribute('data-emp-node')));
    }
  });

  window.addEventListener('pointerup', handlePointerUp, { once: true });

  container.querySelector('#emp-pattern-clear')?.addEventListener('click', () => {
    draftPattern = [];
    empleadosUiState.pattern = [];
    paintDraftPattern();
  });

  container.querySelector('#emp-btn-cancel-edit')?.addEventListener('click', async () => {
    resetEmpleadosForm();
    await renderEmpleadosView(container, session);
  });

  container.querySelector('#emp-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const nombre = String(container.querySelector('#emp-nombre')?.value || '').trim();
    const username = String(container.querySelector('#emp-username')?.value || '')
      .trim()
      .toLowerCase();
    const role = String(container.querySelector('#emp-role')?.value || ROLES.MOSTRADOR).toUpperCase();
    const pin = String(container.querySelector('#emp-pin')?.value || '').trim();
    const notas = String(container.querySelector('#emp-notas')?.value || '').trim();
    const activo = Boolean(container.querySelector('#emp-activo')?.checked);

    if (!nombre || !username) {
      notifyRedOne('Completa el nombre y el usuario del empleado.', 'warning');
      return;
    }

    if (draftPattern.length === 0 && !pin) {
      notifyRedOne('Define al menos un Patrón 3x3 o un PIN de acceso.', 'warning');
      return;
    }

    const existingSameUser = sortedEmployees.find(
      (item) =>
        String(item?.username || '').trim().toLowerCase() === username &&
        item.id !== empleadosUiState.editingId
    );
    if (existingSameUser) {
      notifyRedOne('Ese nombre de usuario ya está en uso por otra cuenta.', 'warning');
      return;
    }

    const previousRecord = empleadosUiState.editingId
      ? sortedEmployees.find((item) => item.id === empleadosUiState.editingId) || {}
      : {};

    const wasEditing = Boolean(empleadosUiState.editingId);
    const payload = {
      ...previousRecord,
      id: empleadosUiState.editingId || undefined,
      nombre,
      name: nombre,
      username,
      role,
      pin,
      pattern: [...draftPattern],
      activo,
      notas,
      updatedAt: new Date().toISOString()
    };

    const savedRes = await cloudSyncService.saveAndSyncItem(
      STORES.EMPLOYEES,
      payload,
      { forceSync: true }
    );

    notifyRedOne(
      wasEditing
        ? `Empleado actualizado${savedRes.synced ? ' y sincronizado' : ''}.`
        : `Empleado registrado en RedOne${savedRes.synced ? ' y sincronizado' : ''}.`,
      'success'
    );
    resetEmpleadosForm();
    await renderEmpleadosView(container, session);
  });

  container.querySelectorAll('[data-emp-edit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-emp-edit');
      const target = sortedEmployees.find((item) => item.id === id);
      if (!target) return;
      populateEmpleadosForm(target);
      await renderEmpleadosView(container, session);
    });
  });

  container.querySelectorAll('[data-emp-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-emp-toggle');
      const target = sortedEmployees.find((item) => item.id === id);
      if (!target) return;

      const nextActive = target.activo === false;
      if (!nextActive && target.id === session?.userId) {
        notifyRedOne('No puedes desactivar tu propia sesión activa.', 'warning');
        return;
      }

      const savedRes = await cloudSyncService.saveAndSyncItem(
        STORES.EMPLOYEES,
        {
          ...target,
          activo: nextActive,
          updatedAt: new Date().toISOString()
        },
        { forceSync: true }
      );

      notifyRedOne(
        `Cuenta ${nextActive ? 'activada' : 'desactivada'}${savedRes.synced ? ' y sincronizada' : ''}.`,
        'info'
      );
      await renderEmpleadosView(container, session);
    });
  });

  container.querySelectorAll('[data-emp-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-emp-delete');
      if (!id || sortedEmployees.length <= 1) return;
      await cloudSyncService.deleteAndSyncItem(STORES.EMPLOYEES, id);
      if (empleadosUiState.editingId === id) {
        resetEmpleadosForm();
      }
      notifyRedOne('Empleado eliminado y sincronizado.', 'info');
      await renderEmpleadosView(container, session);
    });
  });
}

registerRoute('empleados', renderEmpleadosView);

export default {
  renderEmpleadosView
};
