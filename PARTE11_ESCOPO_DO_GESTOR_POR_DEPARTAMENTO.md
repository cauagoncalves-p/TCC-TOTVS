## PARTE 11: Acesso do gestor limitado ao departamento dele

> Seguir as "Regras para o agente" do topo do ARCHITECTURE.md. Implementar **uma fase por vez** (A, B, C, D).
> Banco: `database/013_manager_scope.sql` e, para teste, `database/seed/S09_gestores_escopo.sql`.
> Reaproveitar: `authMiddleware` (com a verificação de usuário ativo da F11), repositories em camadas, `ComplianceAuditLog`, Usuários e Acessos (F11), telas de Inteligência (Parte 3), Compliance (Parte 4) e Acompanhamento (PARTE10/5G), tokens de cor, responsividade (5F) e acessibilidade (Parte 6).

### Objetivo
O perfil **gestor** passa a enxergar **somente o departamento dele**. Um gestor de T.I (departamento **Tecnologia** no sistema) vê **só os colaboradores, indicadores e inconsistências de Tecnologia**, e nada dos outros setores. O perfil **rh** continua vendo a empresa toda.

### Princípios (segurança)

1. **O escopo é decidido no backend**, a partir do banco (`UserDepartmentScopes`). O frontend só reflete. **Nunca** confiar em departamento, id ou filtro enviado pelo cliente.
2. **Falha fechada:** gestor **sem nenhum departamento** vinculado não vê nada e recebe a mensagem "Nenhum departamento vinculado ao seu acesso. Fale com o RH."
3. **Fora do escopo = 404**, não 403: o gestor não deve nem descobrir que o registro existe.
4. **Valores agregados também respeitam o escopo.** Totais, contagens, médias, rankings e gráficos são calculados **só sobre o escopo**; nada da empresa inteira pode vazar por soma, total de paginação ou comparação.
5. **Gestor é somente leitura:** não executa auditorias, não resolve inconsistências, não confirma envio eSocial, não recalcula índices nem gera alertas.
6. **Efeito rápido:** mudar o escopo de um gestor vale em até 60 segundos (cache curto, o mesmo do "usuário ativo").
7. Toda concessão ou remoção de escopo é **auditada**.

### Regra de vínculo
O escopo liga `Users` a `Departments` (vários departamentos por gestor são permitidos). Como `Employees.Department` guarda o **nome** do departamento, o filtro usa o **nome** do departamento vinculado (comparação exata, sem diferenciar maiúsculas e acentos conforme a collation do banco). Recomendação futura: trocar o texto por chave estrangeira (`DepartmentId`) em `Employees`.

### Serviço central de escopo

Criar `scopeService.resolve(user)` (usado por **todas** as rotas que expõem dados de pessoas ou de departamentos):
- `rh` → `{ all: true }`;
- `gestor` → `{ departmentIds: [...], departmentNames: [...] }` lidos de `UserDepartmentScopes` (cache de até 60 s por usuário, invalidado quando o RH altera o escopo);
- `colaborador` → sem acesso a estes módulos (403).

Regras de uso:
- Repositories **recebem o escopo** e o aplicam em **toda** consulta (listas, detalhes, contagens, agregações, junções). Se o parâmetro `departmentId`, `department` ou semelhante vier do cliente, ele só **restringe ainda mais** dentro do escopo; fora do escopo retorna **404 ou lista vazia**.
- Recursos por id (inconsistência, evento eSocial, colaborador, alerta) são carregados **junto com o departamento** e comparados ao escopo **antes** de responder.
- Criar teste automatizado que **falha se um repository dos módulos abaixo for chamado sem escopo**.

---

## Matriz de acesso do gestor

| Módulo | Rota (exemplos) | Perfil gestor |
|---|---|---|
| **Inteligência: indicadores** | `/api/analytics/*` | Só os departamentos do escopo; sem `departmentId`, agrega **somente o escopo**; departamento fora do escopo: 404; o ranking de risco mostra só o escopo |
| **Inteligência: alertas e previsões** | `GET /api/alerts`, `GET /api/predictions` | Só do escopo. `POST /api/alerts/generate` e `POST /api/predictions/run`: **403** |
| **Compliance: central de inconsistências** | `GET /api/compliance/issues`, `/issues/:id` | Só colaboradores do escopo (id fora: 404). `PATCH` (corrigir ou ignorar): **403** |
| **Compliance: eventos eSocial** | `GET /api/compliance/esocial/events` | Só colaboradores do escopo. Confirmar envio simulado: **403** |
| **Compliance: dashboard** | `GET /api/compliance/dashboard` | Calculado **somente sobre o escopo** (conformidade, contagens, histórico) |
| **Compliance: execuções, histórico, auditoria** | `POST /api/compliance/runs`, `GET /runs`, `/audit-log` | **403** (são da empresa toda) |
| **Compliance: catálogo de regras** | `GET /api/compliance/rules` | Leitura permitida (não contém dados de pessoas) |
| **Calendário de obrigações** | `/api/obligations` | **403** (obrigações são da empresa, não de um time) |
| **Acompanhamento individual (PARTE10)** | `/api/retention/*` | Fase D: leitura do escopo, com limites extras (ver abaixo); `recalculate` e acompanhamentos do RH: **403** |
| **Base de conhecimento e assistente trabalhista** | `/api/knowledge/*`, assistente | **403** |
| **Usuários e acessos, onboarding, chamados (fila do RH)** | | **403** |
| **Notificações** | `/api/notifications` | Só as do próprio usuário (como hoje) |

Colaborador: **403** em todos os módulos desta tabela.

---

## Fase A: Backend (escopo e aplicação nas rotas)

1. Aplicar `013_manager_scope.sql` (e `S09` para teste).
2. `scopeService` e carga do escopo no `authMiddleware` (cache de 60 s, junto à verificação de usuário ativo), expondo `req.user.scope`.
3. Aplicar o escopo em **todos** os repositories e services da matriz, na ordem: Inteligência (Parte 3), depois Compliance (Parte 4).
4. Respostas de gestor **sem escopo**: listas vazias com um campo `scopeEmpty: true` (para a tela mostrar a mensagem) e **sem totais da empresa**.
5. Auditoria: ações administrativas de escopo e **acessos de gestor a detalhes de pessoas** (quem e qual colaborador, sem copiar dados).
6. **Testes automatizados de isolamento** (obrigatórios), por módulo:
   - gestor de Tecnologia lista issues: **só** colaboradores de Tecnologia;
   - busca o id de uma issue de Atendimento: **404**;
   - passa `?department=Atendimento` (ou `departmentId` de outro setor): resultado **só do escopo** ou 404, nunca dados do outro setor;
   - totais e contagens batem com o escopo (somar os do gestor de Tecnologia e do de Atendimento **não** pode revelar o total da empresa em nenhuma resposta);
   - `POST` de auditoria, `PATCH` de issue, `POST` de alertas e confirmar eSocial: **403**;
   - gestor **sem departamento** (`gestor.semdepto`): listas vazias e `scopeEmpty`;
   - gestor com **dois departamentos** (`gestor3`): vê a união e nada além;
   - `rh` continua vendo tudo; `colaborador` recebe 403;
   - alterar o escopo e conferir o efeito em até 60 s.

### Critérios de aceite (Fase A)
- Com `gestor.seed` (Tecnologia), nenhuma resposta de nenhum endpoint da matriz contém nome, matrícula, departamento, valor agregado ou contagem de outro departamento.
- Id de recurso fora do escopo retorna 404; operações de escrita retornam 403.
- `gestor.semdepto` não vê nada; `gestor3` vê Comercial e Logística.
- Todos os testes de isolamento passam; um repository chamado sem escopo faz o teste falhar.

---

## Fase B: RH define o escopo (Usuários e Acessos)

- Em **Usuários**, ao criar ou editar um usuário com perfil **gestor**, o RH escolhe **um ou mais departamentos** (lista vinda de `Departments`). A lista de usuários mostra os departamentos do gestor.
- Gestor sem departamento aparece com o aviso **"Sem departamento: não verá nenhum dado"**.
- Endpoints (rh): `GET /api/admin/users/:id/scopes` e `PUT /api/admin/users/:id/scopes { departmentIds: [] }` (substitui a lista; valida que os departamentos existem e estão ativos). Mudar o perfil de gestor para outro remove os escopos.
- Aviso na tela: "A mudança vale em até 1 minuto." Tudo registrado na auditoria (quem concedeu, quando, para quem).
- Frontend: seleção múltipla acessível, confirmação ao salvar, mensagens de erro claras.

### Critérios de aceite (Fase B)
- O RH vincula `gestor.seed` a Tecnologia e, em até 1 minuto, ele passa a ver só Tecnologia; ao trocar para Atendimento, vê só Atendimento.
- Gestor sem departamento aparece sinalizado na lista; a alteração é auditada.

---

## Fase C: Frontend do gestor (Inteligência e Compliance do time)

- **Menu do gestor:** Inteligência e Compliance (Dashboard, Central de inconsistências, Eventos eSocial). Sem Onboarding, Base de conhecimento, Assistente trabalhista, Usuários, Chamados nem Calendário.
- **Identificação do escopo:** chip fixo no topo das telas: "Seu departamento: **Tecnologia**" (ou a lista, se forem vários).
- **Filtros:** o seletor de departamento mostra **só** os departamentos do gestor; se for **um** só, aparece fixo (sem seletor); **não existe** "Toda a empresa" para gestor.
- **Somente leitura:** não renderizar botões de executar auditoria, corrigir, ignorar, confirmar envio, gerar alertas, rodar previsões ou recalcular. As colunas e telas continuam as mesmas, com o título "Compliance do seu time".
- **Sem escopo:** mensagem "Nenhum departamento vinculado ao seu acesso. Fale com o RH." no lugar dos dados.
- **Gráficos e rankings:** só mostram o escopo (nada de comparação com outros setores; o ranking de risco lista só o escopo).
- **Erros:** 404 → "Não encontrado"; 403 → "Acesso não autorizado". Nenhuma mensagem pode citar nomes ou números de outros departamentos.
- Responsivo (5F), acessível (Parte 6), tokens de cor (5C).

### Critérios de aceite (Fase C)
- Em Tecnologia, `gestor.seed` vê **apenas** colaboradores e números de Tecnologia em Inteligência e Compliance.
- Nenhum botão de ação aparece para o gestor; digitar o endereço de uma tela do RH mostra "Acesso não autorizado".
- `gestor3` vê o seletor com Comercial e Logística (e nenhuma outra opção); `gestor.semdepto` vê a mensagem de sem escopo.

---

## Fase D (opcional): Acompanhamento individual para o gestor

Só implementar depois da PARTE10/5G e **com decisão consciente**: dar ao gestor uma visão individual de pessoas aumenta o risco de uso punitivo (relação de poder direta entre gestor e equipe). Se for adotada:
- escopo **somente do departamento** (mesmas regras da Fase A) e **leitura apenas**;
- o gestor **não vê** as **notas de acompanhamento do RH** nem registra acompanhamentos; não recalcula;
- **sem exportação**; avisos de uso restrito e de **acesso registrado** (inclusive o acesso do gestor ao detalhe de cada pessoa);
- recomendação: **chave de configuração** (`RETENTION_GESTOR_ENABLED`) que permite ao RH **desligar** essa visão sem alterar código, e RH sempre vê todos os acessos de gestores na auditoria;
- manter o conjunto de limites da PARTE10 (sem salário, sem motivo de ausência, sem saúde, sem "probabilidade de saída").

### Critérios de aceite (Fase D)
- `gestor.seed` vê no acompanhamento **só** as pessoas de Tecnologia, em leitura; id de outro setor: 404; sem botões de recalcular ou de registrar acompanhamento; notas do RH não aparecem.
- Desligar a chave remove a aba para gestores; os acessos ficam registrados.

---

## Dados de teste (`S09`)

| Usuário | Perfil | Escopo |
|---|---|---|
| `gestor.seed@seed.exemplo.com` | gestor | **Tecnologia** (o "T.I") |
| `gestor2.seed@seed.exemplo.com` | gestor | Atendimento |
| `gestor3.seed@seed.exemplo.com` | gestor | Comercial e Logística |
| `gestor.semdepto@seed.exemplo.com` | gestor | **Nenhum** (não deve ver nada) |
| `rh.seed@seed.exemplo.com` | rh | Empresa toda |

Todos usam a senha de desenvolvimento dos demais usuários do seed.

## Teste de vazamento (roteiro manual, por gestor)
1. Em **Compliance > Central de inconsistências**, conferir se **todos** os nomes pertencem ao departamento do gestor.
2. Somar as contagens do painel e comparar com o que o RH vê filtrando pelo mesmo departamento: devem ser **iguais**.
3. Copiar o endereço de uma tela e trocar o id por um de outro departamento: **"Não encontrado"**.
4. Em **Inteligência**, tentar escolher outro departamento (não deve existir a opção) e olhar os gráficos comparativos (só o escopo).
5. No Insomnia, com o token do gestor, chamar os endpoints da matriz com `?department=` de outro setor: nada de outro setor pode voltar.
6. Repetir com `gestor3` (união de dois departamentos) e com `gestor.semdepto` (vazio).

## Fora do escopo
Hierarquia gestor-subordinados (quem reporta a quem), escopo por equipe dentro do departamento, gestor com permissão de resolver inconsistências ou de executar auditorias, delegação temporária de escopo, escopo para o perfil colaborador.
