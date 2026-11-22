// backend/src/services/scopeService.js
const { poolPromise } = require('../config/db');

// Cache em memória de escopos: userId -> { scope, expiresAt }
const scopeCache = new Map();
const SCOPE_CACHE_TTL_MS = 60 * 1000; // 60 segundos

/**
 * Valida a presença obrigatória do escopo
 * @param {Object} scope
 */
function assertScope(scope) {
  if (!scope || typeof scope.all !== 'boolean') {
    throw new Error('Scope parameter is required');
  }
}

/**
 * Invalida o cache de escopo de um usuário ou de todos
 * @param {number|string|null} [userId]
 */
function invalidate(userId) {
  if (userId !== undefined && userId !== null) {
    scopeCache.delete(Number(userId));
  } else {
    scopeCache.clear();
  }
}

/**
 * Resolve o escopo de departamento de um usuário
 * - rh → { all: true, departmentIds: [], departmentNames: [], isEmpty: false }
 * - gestor → { all: false, departmentIds: [...], departmentNames: [...], isEmpty: boolean }
 * - demais (colaborador) → { all: false, departmentIds: [], departmentNames: [], isEmpty: true }
 * @param {Object} user { id, role }
 * @returns {Promise<{all: boolean, departmentIds: number[], departmentNames: string[], isEmpty: boolean}>}
 */
async function resolve(user) {
  if (!user) {
    return { all: false, departmentIds: [], departmentNames: [], isEmpty: true };
  }

  const role = String(user.role || user.Role || '').toLowerCase();
  const userId = Number(user.id !== undefined ? user.id : user.Id);

  // 1. Perfil RH: acesso global irrestrito a todos os departamentos
  if (role === 'rh') {
    return { all: true, departmentIds: [], departmentNames: [], isEmpty: false };
  }

  // 2. Perfil Gestor: limitado exclusivamente aos departamentos cadastrados em UserDepartmentScopes
  if (role === 'gestor') {
    const numId = userId;
    const now = Date.now();
    const cached = scopeCache.get(numId);

    if (cached && cached.expiresAt > now) {
      return cached.scope;
    }

    const pool = await poolPromise;
    const result = await pool.request()
      .input('userId', numId)
      .query(`
        SELECT s.DepartmentId, d.Name AS DepartmentName
        FROM dbo.UserDepartmentScopes s
        JOIN dbo.Departments d ON d.Id = s.DepartmentId
        WHERE s.UserId = @userId AND d.IsActive = 1
        ORDER BY d.Name ASC
      `);

    const departmentIds = result.recordset.map(r => r.DepartmentId);
    const departmentNames = result.recordset.map(r => r.DepartmentName);
    const isEmpty = departmentIds.length === 0;

    const scope = {
      all: false,
      departmentIds,
      departmentNames,
      isEmpty
    };

    scopeCache.set(numId, {
      scope,
      expiresAt: now + SCOPE_CACHE_TTL_MS
    });

    return scope;
  }

  // 3. Demais perfis (colaborador, etc.): sem acesso aos módulos de gestão
  return { all: false, departmentIds: [], departmentNames: [], isEmpty: true };
}

module.exports = {
  assertScope,
  resolve,
  invalidate,
  invalidateUserScope: invalidate
};
