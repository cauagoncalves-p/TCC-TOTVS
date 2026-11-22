import React from 'react';
import { Building2, AlertCircle } from 'lucide-react';
import { authService } from '../../services/authService';
import { useDepartments } from '../../features/analytics/hooks';

export const ScopeChip: React.FC = () => {
  const user = authService.getUser();
  if (user?.role !== 'gestor') return null;

  const { data } = useDepartments();
  const departments = data?.departments || [];
  const isEmpty = data !== undefined && departments.length === 0;

  if (isEmpty) {
    return (
      <div
        role="alert"
        className="flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          color: 'var(--text-secondary)'
        }}
      >
        <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" aria-hidden="true" />
        <span>Nenhum departamento vinculado ao seu acesso. Fale com o RH.</span>
      </div>
    );
  }

  if (departments.length === 0) return null;

  const label = departments.length === 1 ? 'Seu departamento' : 'Seus departamentos';
  const names = departments.map((d) => d.Name).join(', ');

  return (
    <div
      className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold"
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        color: 'var(--text-primary)'
      }}
    >
      <Building2
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: 'var(--accent-secondary)' }}
        aria-hidden="true"
      />
      <span>
        {label}:{' '}
        <strong style={{ color: 'var(--accent-secondary)' }}>{names}</strong>
      </span>
    </div>
  );
};
