// backend/scripts/testRetentionScope.js
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), override: true });
const http = require('http');
const { poolPromise } = require('../src/config/db');
const scopeService = require('../src/services/scopeService');
const authService = require('../src/services/authService');
const retentionService = require('../src/services/retentionService');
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
  console.log('========================================================================');
  console.log(' TESTES AUTOMATIZADOS DE ISOLAMENTO DE ESCOPO - FASE D (ACOMPANHAMENTO) ');
  console.log('========================================================================\n');

  // Invalida cache de escopo para garantir estado limpo
  scopeService.invalidate();

  // Inicia servidor em porta efêmera (0)
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    // 0. Asserção obrigatória de escopo nos métodos de retentionService
    console.log('[GRUPO 0] Asserção obrigatória de escopo nos repositories/services...');
    try {
      await retentionService.getEmployeesList({}, undefined);
      fail('getEmployeesList sem escopo deveria lançar erro');
    } catch (err) {
      if (err.message.includes('Scope parameter is required')) {
        pass('(0.1) retentionService.getEmployeesList(undefined) falha com assertScope');
      } else {
        fail('(0.1) retentionService.getEmployeesList(undefined) erro inesperado', err);
      }
    }

    try {
      await retentionService.getSummary({}, undefined);
      fail('getSummary sem escopo deveria lançar erro');
    } catch (err) {
      if (err.message.includes('Scope parameter is required')) {
        pass('(0.2) retentionService.getSummary(undefined) falha com assertScope');
      } else {
        fail('(0.2) retentionService.getSummary(undefined) erro inesperado', err);
      }
    }

    try {
      await retentionService.getEmployeeDetail(1261, undefined);
      fail('getEmployeeDetail sem escopo deveria lançar erro');
    } catch (err) {
      if (err.message.includes('Scope parameter is required')) {
        pass('(0.3) retentionService.getEmployeeDetail(undefined) falha com assertScope');
      } else {
        fail('(0.3) retentionService.getEmployeeDetail(undefined) erro inesperado', err);
      }
    }

    // Login dos usuários de teste do seed
    console.log('\n[AUTENTICAÇÃO] Obtendo tokens de sessão do seed...');
    const { token: tokenGestorTec } = await authService.login('gestor.seed@seed.exemplo.com', '123456');
    const { token: tokenGestorAten } = await authService.login('gestor2.seed@seed.exemplo.com', '123456');
    const { token: tokenGestorComLog } = await authService.login('gestor3.seed@seed.exemplo.com', '123456');
    const { token: tokenGestorSemDepto } = await authService.login('gestor.semdepto@seed.exemplo.com', '123456');
    const { token: tokenRh } = await authService.login('rh.seed@seed.exemplo.com', '123456');
    const { token: tokenColab } = await authService.login('ana.souza@exemplo.com', '123456');

    // (a) gestor de Tecnologia lista só Tecnologia
    console.log('\n[TESTE A] gestor de Tecnologia lista só Tecnologia...');
    const resA = await request(server, {
      method: 'GET',
      path: '/api/retention/employees',
      headers: { Authorization: `Bearer ${tokenGestorTec}` }
    });
    if (resA.status === 200 && Array.isArray(resA.body.employees)) {
      const nonTec = resA.body.employees.filter(e => e.department !== 'Tecnologia');
      if (nonTec.length === 0 && resA.body.employees.length > 0) {
        pass(`(a) gestor de Tecnologia lista apenas colaboradores de Tecnologia (${resA.body.employees.length} colaboradores)`);
      } else {
        fail('(a) Vazamento detectado: gestor de Tecnologia recebeu colaboradores de outro depto', { message: JSON.stringify(nonTec) });
      }
    } else {
      fail('(a) Requisição falhou', { status: resA.status, body: resA.body });
    }

    // (b) detalhe de colaborador de Atendimento: 404 para gestor de Tecnologia
    console.log('\n[TESTE B] detalhe de colaborador de Atendimento: 404...');
    // ID 1222 é Rafael Santana Santos (Atendimento)
    const resB = await request(server, {
      method: 'GET',
      path: '/api/retention/employees/1222',
      headers: { Authorization: `Bearer ${tokenGestorTec}` }
    });
    if (resB.status === 404) {
      pass('(b) Consulta de colaborador fora do escopo (Atendimento) retorna 404');
    } else {
      fail(`(b) Consulta fora do escopo deveria retornar 404, recebeu ${resB.status}`);
    }

    // Confere se colaborador do próprio escopo (Tecnologia, ID 1261 Elisa) abre 200 sem followUps do RH
    const resB2 = await request(server, {
      method: 'GET',
      path: '/api/retention/employees/1261',
      headers: { Authorization: `Bearer ${tokenGestorTec}` }
    });
    if (resB2.status === 200 && resB2.body.department === 'Tecnologia' && Array.isArray(resB2.body.followUps) && resB2.body.followUps.length === 0) {
      pass('(b.2) Colaborador no escopo (Tecnologia) retorna 200 e notas de acompanhamento do RH são ocultadas (followUps=[])');
    } else {
      fail('(b.2) Detalhe do colaborador no escopo falhou ou vazou followUps do RH', { status: resB2.status, body: resB2.body });
    }

    // (c) scope=company e departmentId de outro setor: ignorados ou 404
    console.log('\n[TESTE C] scope=company e departmentId de outro setor...');
    const resC1 = await request(server, {
      method: 'GET',
      path: '/api/retention/employees?scope=company',
      headers: { Authorization: `Bearer ${tokenGestorTec}` }
    });
    if (resC1.status === 200) {
      const nonTec = resC1.body.employees.filter(e => e.department !== 'Tecnologia');
      if (nonTec.length === 0) {
        pass('(c.1) Parâmetro scope=company é estritamente ignorado para gestor (retornou apenas Tecnologia)');
      } else {
        fail('(c.1) scope=company vazou colaboradores de outros departamentos', nonTec);
      }
    } else {
      fail('(c.1) Requisição com scope=company falhou', resC1.status);
    }

    // departmentId=1 (Atendimento) para gestor de Tecnologia deve retornar 404
    const resC2 = await request(server, {
      method: 'GET',
      path: '/api/retention/employees?departmentId=1',
      headers: { Authorization: `Bearer ${tokenGestorTec}` }
    });
    if (resC2.status === 404) {
      pass('(c.2) Parâmetro departmentId de outro setor (Atendimento) retorna 404');
    } else {
      fail(`(c.2) Esperado 404 para departmentId fora do escopo, recebeu ${resC2.status}`);
    }

    // Busca textual 'Rafael' (colaborador de Atendimento) para gestor de Tecnologia deve retornar lista vazia
    const resC3 = await request(server, {
      method: 'GET',
      path: '/api/retention/employees?q=Rafael',
      headers: { Authorization: `Bearer ${tokenGestorTec}` }
    });
    if (resC3.status === 200 && resC3.body.employees.length === 0) {
      pass('(c.3) Busca textual só procura dentro do escopo (busca por Rafael de Atendimento retornou 0 resultados)');
    } else {
      fail('(c.3) Busca textual vazou colaborador fora do escopo', resC3.body);
    }

    // (d) summary e totais só do escopo
    console.log('\n[TESTE D] summary e totais só do escopo...');
    const resD = await request(server, {
      method: 'GET',
      path: '/api/retention/summary',
      headers: { Authorization: `Bearer ${tokenGestorTec}` }
    });
    if (resD.status === 200) {
      // Total no summary deve bater com o total de Tecnologia
      if (resD.body.total === resA.body.total) {
        pass(`(d) Summary e totais calculados exclusivamente sobre o escopo (Total Tecnologia: ${resD.body.total})`);
      } else {
        fail(`(d) Total do summary (${resD.body.total}) diverge do total da lista (${resA.body.total})`);
      }
    } else {
      fail('(d) Consulta de summary falhou', resD.status);
    }

    // (e) gestor de dois departamentos vê a união e nada além
    console.log('\n[TESTE E] gestor de dois departamentos vê a união e nada além...');
    const resE = await request(server, {
      method: 'GET',
      path: '/api/retention/employees',
      headers: { Authorization: `Bearer ${tokenGestorComLog}` }
    });
    if (resE.status === 200 && Array.isArray(resE.body.employees)) {
      const allowedDepts = new Set(['Comercial', 'Logística']);
      const unauthorized = resE.body.employees.filter(e => !allowedDepts.has(e.department));
      const deptsPresent = new Set(resE.body.employees.map(e => e.department));
      if (unauthorized.length === 0 && deptsPresent.has('Comercial') && deptsPresent.has('Logística')) {
        pass(`(e) Gestor3 vê união exata de Comercial e Logística (${resE.body.employees.length} pessoas) sem vazar outros setores`);
      } else {
        fail('(e) Gestor de dois departamentos recebeu dados fora do escopo ou incompleto', { unauthorized, deptsPresent: [...deptsPresent] });
      }
    } else {
      fail('(e) Consulta de gestor com dois departamentos falhou', resE.status);
    }

    // (f) gestor sem departamento: vazio com scopeEmpty
    console.log('\n[TESTE F] gestor sem departamento: vazio com scopeEmpty...');
    const resF1 = await request(server, {
      method: 'GET',
      path: '/api/retention/employees',
      headers: { Authorization: `Bearer ${tokenGestorSemDepto}` }
    });
    const resF2 = await request(server, {
      method: 'GET',
      path: '/api/retention/summary',
      headers: { Authorization: `Bearer ${tokenGestorSemDepto}` }
    });
    if (resF1.status === 200 && resF1.body.scopeEmpty === true && resF1.body.employees.length === 0 &&
        resF2.status === 200 && resF2.body.scopeEmpty === true && resF2.body.total === 0) {
      pass('(f) Gestor sem departamento recebe lista vazia e summary zerado com scopeEmpty: true');
    } else {
      fail('(f) Gestor sem departamento falhou', { employees: resF1.body, summary: resF2.body });
    }

    // (g) recalcular e registrar acompanhamento: 403 para gestor
    console.log('\n[TESTE G] recalcular e registrar acompanhamento: 403...');
    const resG1 = await request(server, {
      method: 'POST',
      path: '/api/retention/recalculate',
      headers: { Authorization: `Bearer ${tokenGestorTec}` }
    });
    const resG2 = await request(server, {
      method: 'POST',
      path: '/api/retention/employees/1261/follow-ups',
      headers: { Authorization: `Bearer ${tokenGestorTec}` },
      body: { actionType: 'conversa_1_1', note: 'Tentativa indevida de registro pelo gestor' }
    });
    if (resG1.status === 403 && resG2.status === 403) {
      pass('(g) POST /recalculate (403) e POST /follow-ups (403) bloqueados com Forbidden para gestor');
    } else {
      fail(`(g) Falha no bloqueio: recalculate=${resG1.status}, followUps=${resG2.status}`);
    }

    // (h) chave desligada: 403
    console.log('\n[TESTE H] chave RETENTION_GESTOR_ENABLED desligada: 403...');
    process.env.RETENTION_GESTOR_ENABLED = 'false';
    const resH = await request(server, {
      method: 'GET',
      path: '/api/retention/employees',
      headers: { Authorization: `Bearer ${tokenGestorTec}` }
    });
    // Restaura chave
    process.env.RETENTION_GESTOR_ENABLED = 'true';
    if (resH.status === 403) {
      pass('(h) Chave RETENTION_GESTOR_ENABLED desligada retorna 403 Forbidden para gestor');
    } else {
      fail(`(h) Esperado 403 com chave desligada, recebeu ${resH.status}`);
    }

    // (i) o RH continua vendo tudo
    console.log('\n[TESTE I] o RH continua vendo tudo...');
    const resI = await request(server, {
      method: 'GET',
      path: '/api/retention/employees',
      headers: { Authorization: `Bearer ${tokenRh}` }
    });
    const resIDetail = await request(server, {
      method: 'GET',
      path: '/api/retention/employees/1222',
      headers: { Authorization: `Bearer ${tokenRh}` }
    });
    const rhDepts = new Set(resI.body.employees?.map(e => e.department) || []);
    if (resI.status === 200 && rhDepts.size >= 5 && resIDetail.status === 200 && Array.isArray(resIDetail.body.followUps)) {
      pass(`(i) RH continua acessando a empresa inteira (${resI.body.employees.length} pessoas em ${rhDepts.size} departamentos) e vê followUps`);
    } else {
      fail('(i) RH teve restrição indevida', { status: resI.status, total: resI.body.employees?.length, depts: [...rhDepts] });
    }

    // (j) colaborador: 403
    console.log('\n[TESTE J] colaborador: 403...');
    const resJ = await request(server, {
      method: 'GET',
      path: '/api/retention/employees',
      headers: { Authorization: `Bearer ${tokenColab}` }
    });
    if (resJ.status === 403) {
      pass('(j) Perfil colaborador recebe 403 Forbidden automaticamente');
    } else {
      fail(`(j) Esperado 403 para colaborador, recebeu ${resJ.status}`);
    }

    // (k) Auditoria em ComplianceAuditLog
    console.log('\n[TESTE K] Auditoria de acesso individual em ComplianceAuditLog...');
    const pool = await poolPromise;
    const auditRes = await pool.request().query(`
      SELECT TOP 1 *
      FROM dbo.ComplianceAuditLog
      WHERE Action = N'CONSULTA_DETALHE_COLABORADOR'
      ORDER BY Id DESC
    `);
    const logEntry = auditRes.recordset[0];
    if (logEntry && logEntry.DetailsJson) {
      const details = JSON.parse(logEntry.DetailsJson);
      if (details.userRole && details.employeeId && logEntry.CreatedAt) {
        pass(`(k) Auditoria gravada no ComplianceAuditLog: UserId=${logEntry.UserId}, Perfil=${details.userRole}, Colaborador=${details.employeeId}`);
      } else {
        fail('(k) Detalhes da auditoria incompletos', details);
      }
    } else {
      fail('(k) Nenhum registro de auditoria encontrado');
    }

    // (l) Comparação exata: gestor.seed vs RH com filtro Tecnologia
    console.log('\n[TESTE L] Comparação: gestor.seed vs RH filtrando Tecnologia...');
    const resRhTec = await request(server, {
      method: 'GET',
      path: '/api/retention/employees?scope=department&departmentId=2',
      headers: { Authorization: `Bearer ${tokenRh}` }
    });

    const gestorList = resA.body.employees;
    const rhTecList = resRhTec.body.employees;

    const gestorIds = gestorList.map(e => e.id).join(',');
    const rhTecIds = rhTecList.map(e => e.id).join(',');

    if (resA.status === 200 && resRhTec.status === 200 && gestorIds === rhTecIds && gestorList.length > 0) {
      pass(`(l) Identidade exata confirmada: gestor.seed e RH (Tecnologia) retornam exatamente os mesmos ${gestorList.length} colaboradores na mesma ordem`);
    } else {
      fail('(l) Listas de colaboradores diferem entre gestor.seed e RH Tecnologia', { gestorCount: gestorList.length, rhTecCount: rhTecList.length });
    }

  } finally {
    server.close();
  }

  console.log('\n================================================================');
  console.log(` RESULTADO FINAL: ${testResults.passed} APROVADOS | ${testResults.failed} FALHAS`);
  console.log('================================================================');

  if (testResults.failed > 0) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Erro fatal nos testes:', err);
  process.exit(1);
});
