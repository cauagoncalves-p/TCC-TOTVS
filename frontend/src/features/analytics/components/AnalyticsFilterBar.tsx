import React from 'react';
import { Department } from '../../../types/api';
import { AnalyticsFilters } from '../hooks';

interface AnalyticsFilterBarProps {
  departments: Department[];
  filters: AnalyticsFilters;
  onChange: (filters: AnalyticsFilters) => void;
  isGestor?: boolean;
}

export const AnalyticsFilterBar: React.FC<AnalyticsFilterBarProps> = ({
  departments,
  filters,
  onChange,
  isGestor = false
}) => {
  // Gestor com 1 departamento: exibe nome fixo, sem seletor
  const gestorSingleDept = isGestor && departments.length === 1;
  // Gestor com 2+ departamentos: seletor sem "Todos os departamentos"
  const gestorMultiDept = isGestor && departments.length > 1;

  return (
    <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:items-end bg-white border border-slate-200 rounded-xl p-3 sm:px-4 sm:py-3 shadow-xs">
      {/* Período De */}
      <div className="flex flex-col gap-1 w-full sm:w-auto">
        <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">De</label>
        <input
          type="date"
          value={filters.from}
          max={filters.to}
          onChange={(e) => onChange({ ...filters, from: e.target.value })}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 w-full"
        />
      </div>

      {/* Período Até */}
      <div className="flex flex-col gap-1 w-full sm:w-auto">
        <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Até</label>
        <input
          type="date"
          value={filters.to}
          min={filters.from}
          onChange={(e) => onChange({ ...filters, to: e.target.value })}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 w-full"
        />
      </div>

      {/* Departamento */}
      <div className="flex flex-col gap-1 w-full sm:w-auto flex-1">
        <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">
          Departamento
        </label>

        {gestorSingleDept ? (
          // Gestor com 1 departamento: exibe nome fixo
          <div className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-slate-700 bg-slate-50 font-semibold min-w-0 sm:min-w-[180px]">
            {departments[0].Name}
          </div>
        ) : (
          <select
            value={filters.departmentId ?? ''}
            onChange={(e) =>
              onChange({ ...filters, departmentId: e.target.value ? Number(e.target.value) : null })
            }
            className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 w-full min-w-0 sm:min-w-[180px]"
          >
            {/* RH vê "Todos os departamentos"; gestor com 2+ não vê essa opção */}
            {!gestorMultiDept && <option value="">Todos os departamentos</option>}
            {departments.map((d) => (
              <option key={d.Id} value={d.Id}>
                {d.Name}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
};
