// backend/src/services/analyticsService.js
const departmentRepository = require('../repositories/departmentRepository');
const metricsRepository = require('../repositories/metricsRepository');
const alertRepository = require('../repositories/alertRepository');
const { assertScope } = require('./scopeService');

/**
 * Retorna lista de departamentos ativos no escopo
 * @param {Object} scope
 */
async function getDepartments(scope) {
  assertScope(scope);
  return await departmentRepository.listActive(scope);
}

/**
 * Calcula datas do período anterior equivalente para cálculo de variações (deltas)
 */
function getPreviousPeriodDates(fromStr, toStr) {
  if (!fromStr || !toStr) return null;
  const from = new Date(fromStr + 'T00:00:00Z');
  const to = new Date(toStr + 'T00:00:00Z');
  const diffTime = Math.abs(to - from);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  const prevTo = new Date(from);
  prevTo.setUTCDate(prevTo.getUTCDate() - 1);

  const prevFrom = new Date(prevTo);
  prevFrom.setUTCDate(prevFrom.getUTCDate() - diffDays);

  return {
    fromPrev: prevFrom.toISOString().split('T')[0],
    toPrev: prevTo.toISOString().split('T')[0]
  };
}

/**
 * Retorna os cards de resumo para o dashboard com variação vs. período anterior
 * @param {Object} params { from, to, departmentId, scope }
 */
async function getSummary({ from, to, departmentId, scope }) {
  assertScope(scope);

  if (scope.isEmpty) {
    return {
      period: { from: null, to: null, monthsCount: 0 },
      departmentId: null,
      cards: {
        absenceRate: { value: 0, unit: '%', delta: null },
        overtimePerEmployee: { value: 0, unit: 'h/colaborador', delta: null },
        turnoverRate: { value: 0, unit: '%', delta: null },
        activeAlerts: { value: 0, unit: 'alertas' }
      },
      totals: {
        avgHeadcount: 0,
        totalAbsenceDays: 0,
        totalOvertimeHours: 0,
        totalHires: 0,
        totalTerminations: 0
      }
    };
  }

  const latestMonth = await metricsRepository.getLatestMonth(scope);

  // Período padrão: últimos 12 meses até o último mês fechado
  let fromDate = from;
  let toDate = to || latestMonth;

  if (!fromDate && toDate) {
    const d = new Date(toDate + 'T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() - 11);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    fromDate = `${y}-${m}-01`;
  }

  // 1. Agregados do período atual restritos ao escopo
  const currentAgg = await metricsRepository.getPeriodAggregates({
    from: fromDate,
    to: toDate,
    departmentId,
    scope
  });

  // 2. Alertas ativos no departamento ou escopo
  const activeAlerts = await alertRepository.countActive({ departmentId, scope });

  // 3. Período anterior para cálculo de variação
  let deltas = {
    absenceRateDelta: null,
    overtimeDelta: null,
    turnoverDelta: null
  };

  const prevPeriod = getPreviousPeriodDates(fromDate, toDate);
  if (prevPeriod) {
    const prevAgg = await metricsRepository.getPeriodAggregates({
      from: prevPeriod.fromPrev,
      to: prevPeriod.toPrev,
      departmentId,
      scope
    });

    if (prevAgg.monthsCount > 0) {
      deltas = {
        absenceRateDelta: Number((currentAgg.absenceRate - prevAgg.absenceRate).toFixed(2)),
        overtimeDelta: Number((currentAgg.overtimePerEmployee - prevAgg.overtimePerEmployee).toFixed(2)),
        turnoverDelta: Number((currentAgg.turnoverRate - prevAgg.turnoverRate).toFixed(2))
      };
    }
  }

  return {
    period: {
      from: fromDate,
      to: toDate,
      monthsCount: currentAgg.monthsCount
    },
    departmentId: departmentId ? Number(departmentId) : null,
    cards: {
      absenceRate: {
        value: currentAgg.absenceRate,
        unit: '%',
        delta: deltas.absenceRateDelta
      },
      overtimePerEmployee: {
        value: currentAgg.overtimePerEmployee,
        unit: 'h/colaborador',
        delta: deltas.overtimeDelta
      },
      turnoverRate: {
        value: currentAgg.turnoverRate,
        unit: '%',
        delta: deltas.turnoverDelta
      },
      activeAlerts: {
        value: activeAlerts,
        unit: 'alertas'
      }
    },
    totals: {
      avgHeadcount: currentAgg.avgHeadcount,
      totalAbsenceDays: currentAgg.totalAbsenceDays,
      totalOvertimeHours: currentAgg.totalOvertimeHours,
      totalHires: currentAgg.totalHires,
      totalTerminations: currentAgg.totalTerminations
    }
  };
}

/**
 * Retorna a série temporal dos 3 indicadores para o gráfico de evolução
 * @param {Object} params { from, to, departmentId, scope }
 */
async function getTimeseries({ from, to, departmentId, scope }) {
  assertScope(scope);
  if (scope.isEmpty) return [];

  const latestMonth = await metricsRepository.getLatestMonth(scope);

  // Padrão: 12 meses até o último mês
  let fromDate = from;
  let toDate = to || latestMonth;

  if (!fromDate && toDate) {
    const d = new Date(toDate + 'T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() - 11);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    fromDate = `${y}-${m}-01`;
  }

  return await metricsRepository.getTimeseries({
    from: fromDate,
    to: toDate,
    departmentId,
    scope
  });
}

/**
 * Retorna o comparativo entre departamentos no escopo em um mês específico
 * @param {string} [month] - 'YYYY-MM-01'
 * @param {Object} scope
 */
async function getByDepartment(month = null, scope) {
  assertScope(scope);
  if (scope.isEmpty) return [];

  const targetMonth = month || await metricsRepository.getLatestMonth(scope);
  if (!targetMonth) return [];
  return await metricsRepository.getByDepartmentForMonth(targetMonth, scope);
}

/**
 * Retorna o ranking de concentração de risco (Hotspots) para o escopo
 * @param {Object} scope
 */
async function getHotspots(scope) {
  assertScope(scope);
  if (scope.isEmpty) return [];
  return await alertRepository.getHotspots(scope);
}

module.exports = {
  getDepartments,
  getSummary,
  getTimeseries,
  getByDepartment,
  getHotspots
};
