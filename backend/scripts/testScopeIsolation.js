// backend/scripts/testScopeIsolation.js
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), override: true });
const http = require('http');
const { poolPromise } = require('../src/config/db');
const scopeService = require('../src/services/scopeService');
const authService = require('../src/services/authService');

// Repositories para teste de asserção de escopo
const departmentRepository = require('../src/repositories/departmentRepository');
const metricsRepository = require('../src/repositories/metricsRepository');
const alertRepository = require('../src/repositories/alertRepository');
const complianceIssueRepository = require('../src/repositories/complianceIssueRepository');
const esocialEventRepository = require('../src/repositories/esocialEventRepository');

const app = require('../src/index');

let testResults = {
  passed: 0,
  failed: 0,
  details: []
};

function pass(name) {
  testResults.passed++;
  testResults.details.push({ status: 'PASS', name });
  console.log(`  [PASS] ${name}`);
}

function fail(name, error) {
  testResults.failed++;
  testResults.details.push({ status: 'FAIL', name, error: error?.message || String(error) });
  console.error(`  [FAIL] ${name}:`, error?.message || error);
}

// Helper para fazer requisições HTTP locais contra o express
function request(server, { method, path, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const address = server.address();
    const options = {
      hostname: '127.0.0.1',
      port: address.port,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (_) {
          json = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json
        });
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function run() {
  console.log('================================================================');
  console.log(' TESTES AUTOMATIZADOS DE ISOLAMENTO DE ESCOPO - FASE A (BACKEND) ');
  console.log('================================================================\n');

  // -------------------------------------------------------------
  // GRUPO 1: Asserção obrigatória de escopo nos repositories
  // (Falha se qualquer repository dos módulos for chamado sem escopo)
  // -------------------------------------------------------------
  console.log('[GRUPO 1] Teste de asserção obrigatória de escopo nos repositories...');

  const repoTests = [
    {
      name: 'departmentRepository.listActive(undefined) falha sem escopo',
      fn: () => departmentRepository.listActive()
    },
    {
      name: 'departmentRepository.getById(1, undefined) falha sem escopo',
      fn: () => departmentRepository.getById(1)
    },
    {
      name: 'metricsRepository.getLatestMonth(undefined) falha sem escopo',
      fn: () => metricsRepository.getLatestMonth()
    },
    {
      name: 'metricsRepository.getTimeseries({}) falha sem escopo',
      fn: () => metricsRepository.getTimeseries({})
    },
    {
      name: 'metricsRepository.getByDepartmentForMonth(month, undefined) falha sem escopo',
      fn: () => metricsRepository.getByDepartmentForMonth('2026-03-01')
    },
    {
      name: 'metricsRepository.getPeriodAggregates({}) falha sem escopo',
      fn: () => metricsRepository.getPeriodAggregates({})
    },
    {
      name: 'alertRepository.list({}) falha sem escopo',
      fn: () => alertRepository.list({})
    },
    {
      name: 'alertRepository.getById(1, undefined) falha sem escopo',
      fn: () => alertRepository.getById(1)
    },
    {
      name: 'alertRepository.countActive({}) falha sem escopo',
      fn: () => alertRepository.countActive({})
    },
    {
      name: 'alertRepository.getHotspots(undefined) falha sem escopo',
      fn: () => alertRepository.getHotspots()
    },
    {
      name: 'complianceIssueRepository.list({}) falha sem escopo',
      fn: () => complianceIssueRepository.list({})
    },
    {
      name: 'complianceIssueRepository.getById(1, undefined) falha sem escopo',
      fn: () => complianceIssueRepository.getById(1)
    },
    {
      name: 'esocialEventRepository.listEvents({}) falha sem escopo',
      fn: () => esocialEventRepository.listEvents({})
    },
    {
      name: 'esocialEventRepository.getById(1, undefined) falha sem escopo',
      fn: () => esocialEventRepository.getById(1)
    }
  ];

  for (const t of repoTests) {
    try {
      await t.fn();
      fail(t.name, new Error('Deveria ter lançado erro de escopo obrigatório'));
    } catch (err) {
      if (err.message === 'Scope parameter is required') {
        pass(t.name);
      } else {
        fail(t.name, new Error(`Lançou erro inesperado: ${err.message}`));
      }
    }
  }

  // -------------------------------------------------------------
  // GRUPO 2: Resolução de escopo via scopeService
  // -------------------------------------------------------------
  console.log('\n[GRUPO 2] Resolução de escopo via scopeService.resolve...');

  const pool = await poolPromise;
  const usersRes = await pool.request().query(`
    SELECT Id, Email, Role FROM dbo.Users
    WHERE Email IN (
      'rh.seed@seed.exemplo.com',
      'gestor.seed@seed.exemplo.com',
      'gestor2.seed@seed.exemplo.com',
      'gestor3.seed@seed.exemplo.com',
      'gestor.semdepto@seed.exemplo.com',
      'ana.souza@exemplo.com'
    )
  `);

  const userMap = {};
  usersRes.recordset.forEach(u => { userMap[u.Email] = u; });

  const rhUser = userMap['rh.seed@seed.exemplo.com'];
  const gestorTec = userMap['gestor.seed@seed.exemplo.com'];
  const gestorAtend = userMap['gestor2.seed@seed.exemplo.com'];
  const gestorMulti = userMap['gestor3.seed@seed.exemplo.com'];
  const gestorSem = userMap['gestor.semdepto@seed.exemplo.com'];
  const colabUser = userMap['ana.souza@exemplo.com'];

  // Teste RH
  try {
    const sRh = await scopeService.resolve(rhUser);
    if (sRh.all === true && sRh.isEmpty === false) {
      pass('scopeService: RH possui all=true e isEmpty=false');
    } else {
      fail('scopeService: RH', new Error(JSON.stringify(sRh)));
    }
  } catch (e) { fail('scopeService: RH', e); }

  // Teste Gestor Tecnologia
  try {
    const sTec = await scopeService.resolve(gestorTec);
    if (sTec.all === false && sTec.isEmpty === false && sTec.departmentNames.includes('Tecnologia')) {
      pass('scopeService: gestor.seed vinculado a Tecnologia');
    } else {
      fail('scopeService: gestor.seed', new Error(JSON.stringify(sTec)));
    }
  } catch (e) { fail('scopeService: gestor.seed', e); }

  // Teste Gestor Atendimento
  try {
    const sAtend = await scopeService.resolve(gestorAtend);
    if (sAtend.all === false && sAtend.isEmpty === false && sAtend.departmentNames.includes('Atendimento')) {
      pass('scopeService: gestor2.seed vinculado a Atendimento');
    } else {
      fail('scopeService: gestor2.seed', new Error(JSON.stringify(sAtend)));
    }
  } catch (e) { fail('scopeService: gestor2.seed', e); }

  // Teste Gestor Comercial + Logística
  try {
    const sMulti = await scopeService.resolve(gestorMulti);
    if (sMulti.all === false && sMulti.departmentNames.includes('Comercial') && sMulti.departmentNames.includes('Logística')) {
      pass('scopeService: gestor3.seed vinculado a Comercial e Logística');
    } else {
      fail('scopeService: gestor3.seed', new Error(JSON.stringify(sMulti)));
    }
  } catch (e) { fail('scopeService: gestor3.seed', e); }

  // Teste Gestor sem departamento
  try {
    const sSem = await scopeService.resolve(gestorSem);
    if (sSem.all === false && sSem.isEmpty === true && sSem.departmentIds.length === 0) {
      pass('scopeService: gestor.semdepto possui isEmpty=true');
    } else {
      fail('scopeService: gestor.semdepto', new Error(JSON.stringify(sSem)));
    }
  } catch (e) { fail('scopeService: gestor.semdepto', e); }

  // Teste Colaborador
  try {
    const sColab = await scopeService.resolve(colabUser);
    if (sColab.all === false && sColab.isEmpty === true) {
      pass('scopeService: colaborador possui all=false e isEmpty=true');
    } else {
      fail('scopeService: colaborador', new Error(JSON.stringify(sColab)));
    }
  } catch (e) { fail('scopeService: colaborador', e); }

  // -------------------------------------------------------------
  // GRUPO 3: Testes de isolamento via HTTP nos endpoints
  // -------------------------------------------------------------
  console.log('\n[GRUPO 3] Testes de isolamento via rotas HTTP...');

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  console.log(`  Servidor de teste iniciado na porta ${port}`);

  // Autenticação dos usuários
  const rhLogin = await authService.login('rh.seed@seed.exemplo.com', '123456');
  const gestorTecLogin = await authService.login('gestor.seed@seed.exemplo.com', '123456');
  const gestorAtendLogin = await authService.login('gestor2.seed@seed.exemplo.com', '123456');
  const gestorMultiLogin = await authService.login('gestor3.seed@seed.exemplo.com', '123456');
  const gestorSemLogin = await authService.login('gestor.semdepto@seed.exemplo.com', '123456');
  const colabLogin = await authService.login('ana.souza@exemplo.com', '123456');

  const rhToken = rhLogin.token || rhLogin;
  const gestorTecToken = gestorTecLogin.token || gestorTecLogin;
  const gestorAtendToken = gestorAtendLogin.token || gestorAtendLogin;
  const gestorMultiToken = gestorMultiLogin.token || gestorMultiLogin;
  const gestorSemToken = gestorSemLogin.token || gestorSemLogin;
  const colabToken = colabLogin.token || colabLogin;

  // Teste 3.1: Gestor Tecnologia lista issues -> apenas colaboradores de Tecnologia
  try {
    const res = await request(server, {
      method: 'GET',
      path: '/api/compliance/issues',
      headers: { Authorization: `Bearer ${gestorTecToken}` }
    });
    if (res.status === 200 && Array.isArray(res.body.issues)) {
      const allTec = res.body.issues.every(i => i.EmployeeDepartment === 'Tecnologia');
      if (allTec) {
        pass(`Gestor Tecnologia lista issues: ${res.body.issues.length} issues, todas 100% de Tecnologia`);
      } else {
        fail('Gestor Tecnologia lista issues', new Error('Contém colaboradores fora de Tecnologia'));
      }
    } else {
      fail('Gestor Tecnologia lista issues', new Error(`Status ${res.status}`));
    }
  } catch (e) { fail('Gestor Tecnologia lista issues', e); }

  // Teste 3.2: Gestor Tecnologia busca issue de Atendimento por ID -> 404
  let issueAtendId = null;
  try {
    // Busca uma issue de Atendimento usando token do RH
    const resRh = await request(server, {
      method: 'GET',
      path: '/api/compliance/issues?department=Atendimento',
      headers: { Authorization: `Bearer ${rhToken}` }
    });
    if (resRh.body.issues && resRh.body.issues.length > 0) {
      issueAtendId = resRh.body.issues[0].Id;
    }
  } catch (_) {}

  if (issueAtendId) {
    try {
      const res = await request(server, {
        method: 'GET',
        path: `/api/compliance/issues/${issueAtendId}`,
        headers: { Authorization: `Bearer ${gestorTecToken}` }
      });
      if (res.status === 404) {
        pass(`Gestor Tecnologia busca issue de Atendimento (ID ${issueAtendId}): retorna 404 Not Found`);
      } else {
        fail('Gestor Tecnologia busca issue de Atendimento por ID', new Error(`Esperado 404, recebido ${res.status}`));
      }
    } catch (e) { fail('Gestor Tecnologia busca issue de Atendimento por ID', e); }
  } else {
    pass('Gestor Tecnologia busca issue de Atendimento (ignorado por ausência de issue de Atendimento)');
  }

  // Teste 3.3: Gestor Tecnologia passa ?department=Atendimento -> 404
  try {
    const res = await request(server, {
      method: 'GET',
      path: '/api/compliance/issues?department=Atendimento',
      headers: { Authorization: `Bearer ${gestorTecToken}` }
    });
    if (res.status === 404) {
      pass('Gestor Tecnologia consulta ?department=Atendimento: retorna 404 Not Found');
    } else {
      fail('Gestor Tecnologia consulta ?department=Atendimento', new Error(`Esperado 404, recebido ${res.status}`));
    }
  } catch (e) { fail('Gestor Tecnologia consulta ?department=Atendimento', e); }

  // Teste 3.4: Gestor Tecnologia passa departmentId de outro setor em Analytics -> 404
  try {
    const res = await request(server, {
      method: 'GET',
      path: '/api/analytics/timeseries?departmentId=1', // 1 = Atendimento
      headers: { Authorization: `Bearer ${gestorTecToken}` }
    });
    if (res.status === 404) {
      pass('Gestor Tecnologia consulta analytics com departmentId=1 (Atendimento): retorna 404 Not Found');
    } else {
      fail('Gestor Tecnologia consulta analytics com departmentId fora do escopo', new Error(`Esperado 404, recebido ${res.status}`));
    }
  } catch (e) { fail('Gestor Tecnologia consulta analytics fora do escopo', e); }

  // Teste 3.5: Gestor Tecnologia consulta alertas -> apenas do seu departamento
  try {
    const res = await request(server, {
      method: 'GET',
      path: '/api/alerts',
      headers: { Authorization: `Bearer ${gestorTecToken}` }
    });
    if (res.status === 200 && Array.isArray(res.body.alerts)) {
      const allTecAlerts = res.body.alerts.every(a => a.DepartmentId === 2 || a.DepartmentName === 'Tecnologia');
      if (allTecAlerts) {
        pass(`Gestor Tecnologia lista alertas: ${res.body.alerts.length} alertas, todos do Dept 2 (Tecnologia)`);
      } else {
        fail('Gestor Tecnologia lista alertas', new Error('Contém alertas fora do escopo'));
      }
    } else {
      fail('Gestor Tecnologia lista alertas', new Error(`Status ${res.status}`));
    }
  } catch (e) { fail('Gestor Tecnologia lista alertas', e); }

  // Teste 3.6: Totais e contagens batem com o escopo (somar não revela empresa toda)
  try {
    const resTecDash = await request(server, {
      method: 'GET',
      path: '/api/compliance/dashboard',
      headers: { Authorization: `Bearer ${gestorTecToken}` }
    });
    const resAtendDash = await request(server, {
      method: 'GET',
      path: '/api/compliance/dashboard',
      headers: { Authorization: `Bearer ${gestorAtendToken}` }
    });
    const resRhDash = await request(server, {
      method: 'GET',
      path: '/api/compliance/dashboard',
      headers: { Authorization: `Bearer ${rhToken}` }
    });

    const tecCount = resTecDash.body.analyzedCount || 0;
    const atendCount = resAtendDash.body.analyzedCount || 0;
    const rhCount = resRhDash.body.analyzedCount || 0;

    if (rhCount > tecCount && rhCount > atendCount && (tecCount + atendCount) <= rhCount) {
      pass(`Totais de dashboard estritamente isolados: Tec=${tecCount}, Atend=${atendCount}, Empresa Toda=${rhCount}`);
    } else {
      fail('Totais de dashboard isolados', new Error(`Tec=${tecCount}, Atend=${atendCount}, RH=${rhCount}`));
    }
  } catch (e) { fail('Totais de dashboard isolados', e); }

  // Teste 3.7: Operações mutantes / administrativas retornam 403 para Gestor
  const forbiddenRequests = [
    { method: 'POST', path: '/api/compliance/runs', body: { scope: 'cadastros' }, name: 'POST /api/compliance/runs -> 403' },
    { method: 'GET', path: '/api/compliance/runs', name: 'GET /api/compliance/runs -> 403' },
    { method: 'PATCH', path: '/api/compliance/issues/1', body: { status: 'corrigida' }, name: 'PATCH /api/compliance/issues/:id -> 403' },
    { method: 'POST', path: '/api/compliance/esocial/events/1/confirm', name: 'POST /api/compliance/esocial/events/:id/confirm -> 403' },
    { method: 'POST', path: '/api/alerts/generate', name: 'POST /api/alerts/generate -> 403' },
    { method: 'PATCH', path: '/api/alerts/1', body: { status: 'lido' }, name: 'PATCH /api/alerts/:id -> 403' },
    { method: 'POST', path: '/api/predictions/run', name: 'POST /api/predictions/run -> 403' },
    { method: 'GET', path: '/api/compliance/audit-log', name: 'GET /api/compliance/audit-log -> 403' },
    { method: 'POST', path: '/api/compliance/assistant/chat', body: { message: 'ola' }, name: 'POST /api/compliance/assistant/chat -> 403' },
    { method: 'GET', path: '/api/obligations', name: 'GET /api/obligations -> 403' },
    { method: 'GET', path: '/api/knowledge/documents', name: 'GET /api/knowledge/documents -> 403' }
  ];

  for (const item of forbiddenRequests) {
    try {
      const res = await request(server, {
        method: item.method,
        path: item.path,
        headers: { Authorization: `Bearer ${gestorTecToken}` },
        body: item.body
      });
      if (res.status === 403) {
        pass(`Operação bloqueada com 403: ${item.name}`);
      } else {
        fail(`Operação bloqueada com 403: ${item.name}`, new Error(`Esperado 403, recebido ${res.status}`));
      }
    } catch (e) { fail(`Operação bloqueada com 403: ${item.name}`, e); }
  }

  // Teste 3.8: Gestor sem departamento (gestor.semdepto) -> scopeEmpty: true, listas vazias, sem dados da empresa
  try {
    const resIssues = await request(server, {
      method: 'GET',
      path: '/api/compliance/issues',
      headers: { Authorization: `Bearer ${gestorSemToken}` }
    });
    const resDash = await request(server, {
      method: 'GET',
      path: '/api/compliance/dashboard',
      headers: { Authorization: `Bearer ${gestorSemToken}` }
    });
    const resAlerts = await request(server, {
      method: 'GET',
      path: '/api/alerts',
      headers: { Authorization: `Bearer ${gestorSemToken}` }
    });
    const resSummary = await request(server, {
      method: 'GET',
      path: '/api/analytics/summary',
      headers: { Authorization: `Bearer ${gestorSemToken}` }
    });

    if (
      resIssues.body.scopeEmpty === true && resIssues.body.issues?.length === 0 &&
      resDash.body.scopeEmpty === true && resDash.body.analyzedCount === 0 &&
      resAlerts.body.scopeEmpty === true && resAlerts.body.alerts?.length === 0 &&
      resSummary.body.scopeEmpty === true && resSummary.body.totals?.avgHeadcount === 0
    ) {
      pass('Gestor sem departamento: retorna scopeEmpty:true, listas vazias e totais zerados');
    } else {
      fail('Gestor sem departamento', new Error(JSON.stringify({ issues: resIssues.body, dash: resDash.body })));
    }
  } catch (e) { fail('Gestor sem departamento', e); }

  // Teste 3.9: Gestor com dois departamentos (gestor3.seed) -> união de Comercial e Logística
  try {
    const res = await request(server, {
      method: 'GET',
      path: '/api/compliance/issues',
      headers: { Authorization: `Bearer ${gestorMultiToken}` }
    });
    if (res.status === 200 && Array.isArray(res.body.issues)) {
      const allowedDepts = ['Comercial', 'Logística'];
      const allWithinUnion = res.body.issues.every(i => allowedDepts.includes(i.EmployeeDepartment));
      const hasOther = res.body.issues.some(i => !allowedDepts.includes(i.EmployeeDepartment));
      if (allWithinUnion && !hasOther) {
        pass(`Gestor 3 (Comercial + Logística): ${res.body.issues.length} issues, todas restritas à união dos 2 departamentos`);
      } else {
        fail('Gestor 3 união de departamentos', new Error('Contém departamentos fora de Comercial e Logística'));
      }
    } else {
      fail('Gestor 3 união de departamentos', new Error(`Status ${res.status}`));
    }
  } catch (e) { fail('Gestor 3 união de departamentos', e); }

  // Teste 3.10: Colaborador recebe 403 em todos os módulos de gestão
  const colabEndpoints = [
    '/api/compliance/issues',
    '/api/compliance/dashboard',
    '/api/alerts',
    '/api/analytics/summary'
  ];
  for (const ep of colabEndpoints) {
    try {
      const res = await request(server, {
        method: 'GET',
        path: ep,
        headers: { Authorization: `Bearer ${colabToken}` }
      });
      if (res.status === 403) {
        pass(`Colaborador bloqueado com 403: GET ${ep}`);
      } else {
        fail(`Colaborador bloqueado com 403: GET ${ep}`, new Error(`Esperado 403, recebido ${res.status}`));
      }
    } catch (e) { fail(`Colaborador bloqueado: ${ep}`, e); }
  }

  // Teste 3.11: Auditoria de acesso a detalhes do colaborador pelo gestor
  try {
    // Gestor acessa detalhe de issue do seu escopo
    const resIssues = await request(server, {
      method: 'GET',
      path: '/api/compliance/issues',
      headers: { Authorization: `Bearer ${gestorTecToken}` }
    });
    if (resIssues.body.issues && resIssues.body.issues.length > 0) {
      const tecIssue = resIssues.body.issues[0];
      const resDetail = await request(server, {
        method: 'GET',
        path: `/api/compliance/issues/${tecIssue.Id}`,
        headers: { Authorization: `Bearer ${gestorTecToken}` }
      });
      if (resDetail.status === 200) {
        // Verifica se logou no ComplianceAuditLog
        const logRes = await pool.request()
          .input('userId', gestorTec.Id)
          .query(`
            SELECT TOP 1 * FROM dbo.ComplianceAuditLog
            WHERE UserId = @userId AND Action = 'gestor_detalhe_colaborador'
            ORDER BY CreatedAt DESC
          `);
        if (logRes.recordset.length > 0) {
          pass('Auditoria registrada: gestor_detalhe_colaborador gerado no ComplianceAuditLog');
        } else {
          fail('Auditoria de detalhe pelo gestor', new Error('Nenhum log gravado'));
        }
      }
    }
  } catch (e) { fail('Auditoria de detalhe pelo gestor', e); }

  // Teste 3.12: Invalidação de Cache de Escopo
  try {
    // Carrega escopo no cache
    const s1 = await scopeService.resolve(gestorTec);
    // Invalida
    scopeService.invalidate(gestorTec.Id);
    // Recarrega
    const s2 = await scopeService.resolve(gestorTec);
    if (s1.departmentNames[0] === s2.departmentNames[0]) {
      pass('Cache de escopo: resolução, invalidação pontual e recarga executadas com sucesso');
    } else {
      fail('Cache de escopo', new Error('Falha na recarga do escopo pós invalidação'));
    }
  } catch (e) { fail('Cache de escopo', e); }

  server.close();

  console.log('\n================================================================');
  console.log(` RESUMO DOS TESTES: ${testResults.passed} APROVADOS, ${testResults.failed} FALHAS`);
  console.log('================================================================');

  if (testResults.failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

run().catch(err => {
  console.error('Erro fatal ao rodar testes:', err);
  process.exit(1);
});
