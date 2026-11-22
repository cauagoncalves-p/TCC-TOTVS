// backend/src/repositories/alertRepository.js
const { poolPromise } = require('../config/db');
const { assertScope } = require('../services/scopeService');
const thresholds = require('../config/thresholds');

/**
 * Lista alertas com filtros opcionais respeitando o escopo do usuário
 * @param {Object} filters { status, risk, departmentId, scope }
 */
async function list({ status, risk, departmentId, scope }) {
  assertScope(scope);
  if (scope.isEmpty) return [];

  const pool = await poolPromise;
  const request = pool.request();
  const whereClauses = [];

  if (!scope.all) {
    if (scope.departmentIds.length === 0) return [];
    if (departmentId) {
      if (!scope.departmentIds.includes(Number(departmentId))) return [];
      request.input('deptId', departmentId);
      whereClauses.push('a.DepartmentId = @deptId');
    } else {
      const idList = scope.departmentIds.map(id => parseInt(id, 10)).join(',');
      whereClauses.push(`a.DepartmentId IN (${idList})`);
    }
  } else if (departmentId) {
    request.input('deptId', departmentId);
    whereClauses.push('a.DepartmentId = @deptId');
  }

  if (status) {
    request.input('status', status);
    whereClauses.push('a.Status = @status');
  }

  if (risk) {
    request.input('risk', risk);
    whereClauses.push('a.RiskLevel = @risk');
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const query = `
    SELECT
      a.Id,
      a.DepartmentId,
      d.Name AS DepartmentName,
      a.RuleCode,
      a.RiskLevel,
      a.Source,
      CONVERT(VARCHAR(10), a.ReferenceMonth, 120) AS ReferenceMonth,
      a.IndicatorsJson,
      a.Justification,
      a.Recommendation,
      a.Status,
      a.CreatedAt,
      a.UpdatedBy,
      a.UpdatedAt
    FROM dbo.Alerts a
    JOIN dbo.Departments d ON d.Id = a.DepartmentId
    ${whereSql}
    ORDER BY
      CASE a.RiskLevel WHEN 'alto' THEN 1 WHEN 'moderado' THEN 2 ELSE 3 END ASC,
      a.CreatedAt DESC
  `;

  const result = await request.query(query);
  return result.recordset.map(row => ({
    ...row,
    indicators: JSON.parse(row.IndicatorsJson || '{}')
  }));
}

/**
 * Busca alerta por ID respeitando o escopo do usuário (retorna undefined se fora do escopo)
 * @param {number} id
 * @param {Object} scope
 */
async function getById(id, scope) {
  assertScope(scope);
  if (scope.isEmpty) return undefined;

  const pool = await poolPromise;
  const result = await pool.request()
    .input('id', id)
    .query(`
      SELECT
        a.Id,
        a.DepartmentId,
        d.Name AS DepartmentName,
        a.RuleCode,
        a.RiskLevel,
        a.Source,
        CONVERT(VARCHAR(10), a.ReferenceMonth, 120) AS ReferenceMonth,
        a.IndicatorsJson,
        a.Justification,
        a.Recommendation,
        a.Status,
        a.CreatedAt,
        a.UpdatedBy,
        a.UpdatedAt
      FROM dbo.Alerts a
      JOIN dbo.Departments d ON d.Id = a.DepartmentId
      WHERE a.Id = @id
    `);

  const row = result.recordset[0];
  if (!row) return undefined;

  if (!scope.all && !scope.departmentIds.includes(Number(row.DepartmentId))) {
    return undefined; // Fora do escopo -> 404
  }

  return {
    ...row,
    indicators: JSON.parse(row.IndicatorsJson || '{}')
  };
}

/**
 * Cria um alerta garantindo deduplicação por (DepartmentId, RuleCode, ReferenceMonth)
 * @param {Object} alert
 * @returns {Promise<{created: boolean, id?: number}>}
 */
async function createOrIgnore(alert) {
  const pool = await poolPromise;
  const result = await pool.request()
    .input('deptId', alert.departmentId)
    .input('ruleCode', alert.ruleCode)
    .input('riskLevel', alert.riskLevel)
    .input('source', alert.source || 'regra')
    .input('refMonth', alert.referenceMonth)
    .input('indicators', typeof alert.indicatorsJson === 'string' ? alert.indicatorsJson : JSON.stringify(alert.indicatorsJson))
    .input('justification', alert.justification)
    .input('recommendation', alert.recommendation)
    .query(`
      IF NOT EXISTS (
        SELECT 1 FROM dbo.Alerts
        WHERE DepartmentId = @deptId AND RuleCode = @ruleCode AND ReferenceMonth = @refMonth
      )
      BEGIN
        INSERT INTO dbo.Alerts (
          DepartmentId, RuleCode, RiskLevel, Source, ReferenceMonth,
          IndicatorsJson, Justification, Recommendation, Status, CreatedAt
        )
        OUTPUT INSERTED.Id
        VALUES (
          @deptId, @ruleCode, @riskLevel, @source, @refMonth,
          @indicators, @justification, @recommendation, 'novo', SYSUTCDATETIME()
        )
      END
    `);

  if (result.recordset && result.recordset.length > 0) {
    return { created: true, id: result.recordset[0].Id };
  }
  return { created: false };
}

/**
 * Atualiza o status de um alerta ('lido' ou 'resolvido')
 * @param {number} id
 * @param {Object} params { status, updatedBy }
 */
async function updateStatus(id, { status, updatedBy }) {
  const pool = await poolPromise;
  const result = await pool.request()
    .input('id', id)
    .input('status', status)
    .input('updatedBy', updatedBy || null)
    .query(`
      UPDATE dbo.Alerts
      SET Status = @status,
          UpdatedBy = @updatedBy,
          UpdatedAt = SYSUTCDATETIME()
      WHERE Id = @id;

      SELECT
        a.Id,
        a.DepartmentId,
        d.Name AS DepartmentName,
        a.RuleCode,
        a.RiskLevel,
        a.Source,
        CONVERT(VARCHAR(10), a.ReferenceMonth, 120) AS ReferenceMonth,
        a.IndicatorsJson,
        a.Justification,
        a.Recommendation,
        a.Status,
        a.CreatedAt,
        a.UpdatedBy,
        a.UpdatedAt
      FROM dbo.Alerts a
      JOIN dbo.Departments d ON d.Id = a.DepartmentId
      WHERE a.Id = @id;
    `);

  const row = result.recordset[0];
  if (!row) return undefined;
  return {
    ...row,
    indicators: JSON.parse(row.IndicatorsJson || '{}')
  };
}

/**
 * Conta alertas ativos ('novo' ou 'lido') respeitando o escopo do usuário
 * @param {Object} filters { departmentId, scope }
 */
async function countActive({ departmentId, scope } = {}) {
  assertScope(scope);
  if (scope.isEmpty) return 0;

  const pool = await poolPromise;
  const request = pool.request();
  let where = "WHERE Status IN ('novo', 'lido')";

  if (!scope.all) {
    if (scope.departmentIds.length === 0) return 0;
    if (departmentId) {
      if (!scope.departmentIds.includes(Number(departmentId))) return 0;
      request.input('deptId', departmentId);
      where += " AND DepartmentId = @deptId";
    } else {
      const idList = scope.departmentIds.map(id => parseInt(id, 10)).join(',');
      where += ` AND DepartmentId IN (${idList})`;
    }
  } else if (departmentId) {
    request.input('deptId', departmentId);
    where += " AND DepartmentId = @deptId";
  }

  const result = await request.query(`
    SELECT COUNT(*) AS ActiveAlerts
    FROM dbo.Alerts
    ${where}
  `);
  return result.recordset[0]?.ActiveAlerts || 0;
}

/**
 * Retorna os departamentos ordenados por concentração de risco (Hotspots) para o escopo
 * @param {Object} scope
 */
async function getHotspots(scope) {
  assertScope(scope);
  if (scope.isEmpty) return [];

  const pool = await poolPromise;
  let scopeFilter = '';

  if (!scope.all) {
    if (scope.departmentIds.length === 0) return [];
    const idList = scope.departmentIds.map(id => parseInt(id, 10)).join(',');
    scopeFilter = `AND d.Id IN (${idList})`;
  }

  const result = await pool.request().query(`
    SELECT
      d.Id AS DepartmentId,
      d.Name AS DepartmentName,
      COUNT(CASE WHEN a.Status IN ('novo', 'lido') THEN 1 END) AS ActiveAlertsCount,
      COUNT(CASE WHEN a.Status IN ('novo', 'lido') AND a.RiskLevel = 'alto' THEN 1 END) AS HighRiskCount,
      COUNT(CASE WHEN a.Status IN ('novo', 'lido') AND a.RiskLevel = 'moderado' THEN 1 END) AS ModerateRiskCount,
      COUNT(CASE WHEN a.Status IN ('novo', 'lido') AND a.RiskLevel = 'baixo' THEN 1 END) AS LowRiskCount,
      /* Score ponderado: alto*3 + moderado*2 + baixo*1 */
      COALESCE(SUM(
        CASE
          WHEN a.Status IN ('novo', 'lido') AND a.RiskLevel = 'alto' THEN 3
          WHEN a.Status IN ('novo', 'lido') AND a.RiskLevel = 'moderado' THEN 2
          WHEN a.Status IN ('novo', 'lido') AND a.RiskLevel = 'baixo' THEN 1
          ELSE 0
        END
      ), 0) AS RiskScore
    FROM dbo.Departments d
    LEFT JOIN dbo.Alerts a ON a.DepartmentId = d.Id
    WHERE d.IsActive = 1
    ${scopeFilter}
    GROUP BY d.Id, d.Name
    ORDER BY RiskScore DESC, HighRiskCount DESC, d.Name ASC
  `);

  return result.recordset;
}

module.exports = {
  assertScope,
  list,
  getById,
  createOrIgnore,
  updateStatus,
  countActive,
  getHotspots
};
