// backend/src/repositories/departmentRepository.js
const { poolPromise } = require('../config/db');
const { assertScope } = require('../services/scopeService');

/**
 * Lista departamentos ativos dentro do escopo do usuário
 * @param {Object} scope { all: boolean, departmentIds: number[], departmentNames: string[], isEmpty: boolean }
 * @returns {Promise<Array<{Id: number, Name: string, IsActive: boolean}>>}
 */
async function listActive(scope) {
  assertScope(scope);
  if (scope.isEmpty) return [];

  const pool = await poolPromise;
  const request = pool.request();
  let where = 'WHERE IsActive = 1';

  if (!scope.all) {
    if (scope.departmentIds.length === 0) return [];
    const idList = scope.departmentIds.map(id => parseInt(id, 10)).join(',');
    where += ` AND Id IN (${idList})`;
  }

  const result = await request.query(`
    SELECT Id, Name, IsActive
    FROM dbo.Departments
    ${where}
    ORDER BY Name ASC
  `);
  return result.recordset;
}

/**
 * Busca departamento por ID (respeitando escopo se informado)
 * @param {number} id
 * @param {Object} [scope]
 * @returns {Promise<Object|undefined>}
 */
async function getById(id, scope) {
  assertScope(scope);
  if (scope.isEmpty) return undefined;
  if (!scope.all && !scope.departmentIds.includes(Number(id))) return undefined;

  const pool = await poolPromise;
  const result = await pool.request()
    .input('id', id)
    .query(`
      SELECT Id, Name, IsActive
      FROM dbo.Departments
      WHERE Id = @id
    `);
  return result.recordset[0];
}

module.exports = {
  assertScope,
  listActive,
  getById
};
