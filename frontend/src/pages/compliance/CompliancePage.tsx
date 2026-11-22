import React, { useState } from 'react';
import {
  LayoutDashboard,
  AlertTriangle,
  Send,
  Calendar,
  History
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { ScopeChip } from '../../components/ui/ScopeChip';
import { authService } from '../../services/authService';
import { useDepartments } from '../../features/analytics/hooks';
import {
  useComplianceIssues,
  useComplianceRuns,
  useEsocialEvents,
  useAuditLog,
  useExecuteComplianceRun,
  useUpdateIssueStatus,
  useConfirmEsocialEvent
} from '../../features/compliance/hooks';
import { ComplianceDashboardTab } from '../../features/compliance/components/ComplianceDashboardTab';
import { ComplianceIssuesTab } from '../../features/compliance/components/ComplianceIssuesTab';
import { EsocialAuditTab } from '../../features/compliance/components/EsocialAuditTab';
import { ObligationsCalendarTab } from '../../features/compliance/components/ObligationsCalendarTab';
import { AuditLogTab } from '../../features/compliance/components/AuditLogTab';

type TabKey = 'dashboard' | 'issues' | 'esocial' | 'obligations' | 'audit';

export const CompliancePage: React.FC = () => {
  const user = authService.getUser();
  const isRh = user?.role === 'rh';
  const isGestor = !isRh;

  // Gestor só pode ver dashboard, issues e esocial; redirecionar se tab inválida
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');

  const [auditOffset, setAuditOffset] = useState<number>(0);

  // Consultas principais
  const { data: issuesData, isLoading: loadingIssues } = useComplianceIssues();
  const issues = issuesData?.issues || [];
  const { data: deptData } = useDepartments();
  const scopeEmpty = (issuesData as any)?.scopeEmpty === true || (isGestor && deptData !== undefined && deptData.departments?.length === 0);

  // useComplianceRuns e useAuditLog retornam 403 para gestor — tratados gracefully
  const { data: runsData, isLoading: loadingRuns } = useComplianceRuns();
  const runs = runsData?.runs || [];
  const latestRun = runs.length > 0 ? runs[0] : null;

  const { data: eventsData, isLoading: loadingEvents } = useEsocialEvents();
  const events = eventsData?.events || [];

  const { data: auditData, isLoading: loadingAudit } = useAuditLog({
    limit: 15,
    offset: auditOffset
  });

  // Mutações
  const executeRunMutation = useExecuteComplianceRun();
  const updateIssueMutation = useUpdateIssueStatus();
  const confirmEventMutation = useConfirmEsocialEvent();

  const handleExecuteCadastros = () => {
    executeRunMutation.mutate({ scope: 'cadastros' });
  };

  const handleExecuteEsocial = () => {
    executeRunMutation.mutate({ scope: 'esocial' });
  };

  const handleUpdateIssue = (
    id: number,
    status: 'corrigida' | 'ignorada',
    resolutionNote?: string
  ) => {
    updateIssueMutation.mutate({ id, status, resolutionNote });
  };

  const handleConfirmEvent = (id: number) => {
    confirmEventMutation.mutate(id);
  };

  const openIssuesCount = issues.filter((i) => i.Status === 'aberta').length;

  // Tabs visíveis para gestor: apenas dashboard, issues, esocial
  const gestor_allowed_tabs: TabKey[] = ['dashboard', 'issues', 'esocial'];
  const effectiveTab: TabKey =
    isGestor && !gestor_allowed_tabs.includes(activeTab) ? 'dashboard' : activeTab;

  const pageTitle = isRh ? 'TOTVS Compliance Inteligente' : 'Compliance do seu time';
  const pageSubtitle = isRh
    ? 'Dashboard de conformidade, auditoria preventiva, obrigações trabalhistas e validação prévia do eSocial (Fases F4a e F4b).'
    : 'Dashboard de conformidade do seu time — somente leitura.';

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title={pageTitle} subtitle={pageSubtitle} />

      {/* Chip de escopo — visível apenas para gestor */}
      <ScopeChip />

      {/* Navegação por Abas — gestor não vê Calendário de Obrigações nem Histórico e Auditoria */}
      {!scopeEmpty && (
        <div className="border-b border-slate-200 overflow-x-auto scrollbar-none">
          <nav className="flex space-x-4 sm:space-x-6 min-w-max pb-px">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`flex items-center gap-2 py-3 px-1 border-b-2 font-medium text-xs transition-colors ${
                effectiveTab === 'dashboard'
                  ? 'border-blue-600 text-blue-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </button>

            <button
              onClick={() => setActiveTab('issues')}
              className={`flex items-center gap-2 py-3 px-1 border-b-2 font-medium text-xs transition-colors relative ${
                effectiveTab === 'issues'
                  ? 'border-blue-600 text-blue-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              Central de Inconsistências
              {openIssuesCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-100 text-rose-700">
                  {openIssuesCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('esocial')}
              className={`flex items-center gap-2 py-3 px-1 border-b-2 font-medium text-xs transition-colors ${
                effectiveTab === 'esocial'
                  ? 'border-blue-600 text-blue-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <Send className="w-4 h-4" />
              Auditoria eSocial
            </button>

            {/* Apenas para RH */}
            {isRh && (
              <>
                <button
                  onClick={() => setActiveTab('obligations')}
                  className={`flex items-center gap-2 py-3 px-1 border-b-2 font-medium text-xs transition-colors ${
                    effectiveTab === 'obligations'
                      ? 'border-blue-600 text-blue-600 font-semibold'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <Calendar className="w-4 h-4" />
                  Calendário de Obrigações
                </button>

                <button
                  onClick={() => setActiveTab('audit')}
                  className={`flex items-center gap-2 py-3 px-1 border-b-2 font-medium text-xs transition-colors ${
                    effectiveTab === 'audit'
                      ? 'border-blue-600 text-blue-600 font-semibold'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <History className="w-4 h-4" />
                  Histórico e Auditoria
                </button>
              </>
            )}
          </nav>
        </div>
      )}

      {/* Conteúdo das Abas */}
      {!scopeEmpty && effectiveTab === 'dashboard' && (
        <ComplianceDashboardTab
          issues={issues}
          runs={runs}
          upcomingObligationsCount={2}
          isLoading={loadingIssues || loadingRuns}
          isRh={isRh}
          isGestor={isGestor}
          onExecuteRun={handleExecuteCadastros}
          isExecutingRun={executeRunMutation.isPending}
        />
      )}

      {!scopeEmpty && effectiveTab === 'issues' && (
        <ComplianceIssuesTab
          issues={issues}
          latestRun={latestRun}
          isLoading={loadingIssues || loadingRuns}
          isRh={isRh}
          isGestor={isGestor}
          onExecuteRun={handleExecuteCadastros}
          isExecutingRun={executeRunMutation.isPending}
          onUpdateStatus={handleUpdateIssue}
          isUpdating={updateIssueMutation.isPending}
        />
      )}

      {!scopeEmpty && effectiveTab === 'esocial' && (
        <EsocialAuditTab
          events={events}
          issues={issues}
          isLoading={loadingEvents || loadingIssues}
          isRh={isRh}
          onAuditEvents={handleExecuteEsocial}
          isAuditing={executeRunMutation.isPending}
          onConfirmEvent={handleConfirmEvent}
          isConfirming={confirmEventMutation.isPending}
        />
      )}

      {isRh && effectiveTab === 'obligations' && <ObligationsCalendarTab isRh={isRh} />}

      {isRh && effectiveTab === 'audit' && (
        <AuditLogTab
          runs={runs}
          logs={auditData?.logs || []}
          total={auditData?.total || 0}
          limit={auditData?.limit || 15}
          offset={auditOffset}
          isLoading={loadingAudit}
          onPageChange={setAuditOffset}
        />
      )}
    </div>
  );
};
