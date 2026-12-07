# Ciclo de UX, segurança e validação

## Estrutura e atribuições

| Papel | Configuração | Responsabilidade |
| --- | --- | --- |
| Coordenação e Produto | `.codex/agents/coordenador.toml` | Prioridades, dependências, critérios de aceite e integração. |
| UX e design | `.codex/agents/frontend.toml` | Marca, acessibilidade, navegação, feedback e responsividade. |
| Experiência do membro | `.codex/agents/membro.toml` | Primeiro acesso, cultos, agenda, avisos, dados de contato e módulos. |
| Experiência financeira | `.codex/agents/financeiro.toml` | Lançamentos, extratos, revisão e publicação de demonstrativos. |
| Oportunidades profissionais | `.codex/agents/conecta.toml` | Participação voluntária, privacidade, empresas e oportunidades. |
| Espaço Kids | `.codex/agents/kids.toml` | Vínculo, aceite, programação, turma, presença e retorno ao perfil. |
| Rádio Web | `.codex/agents/radio.toml` | Reprodução, configuração da emissora, visibilidade e testes com áudio fictício. |
| Segurança e permissões | `.codex/agents/seguranca.toml` | Escopo, sessão, acesso direto e projeção mínima dos dados. |
| QA e automação | `.codex/agents/qa.toml` | Testes em banco fictício, regressão e evidências. |
| Desenvolvimento | `.codex/agents/backend.toml` | Correções e integração de interface, serviços, dados e testes. |

Análise de negócios, arquitetura e revisão técnica continuam disponíveis como frentes de apoio. Trabalhe em paralelo quando houver subagentes. Em execução sequencial, descreva a falha, implemente, valide e revise em etapas distintas.

## Personas e critérios

| Persona | Jornada e condição de aceite |
| --- | --- |
| Membro comum | Entra, vê somente os módulos autorizados, consulta culto, agenda e avisos. |
| Membro idoso | Localiza as ações principais com texto legível e navega por teclado ou ampliação sem perder controles. A simulação técnica complementa a avaliação com pessoas. |
| Novo membro | Escolhe o perfil no primeiro acesso, encontra o Tutorial e retorna à central. |
| Membro no celular | Completa as jornadas sem depender de hover nem rolagem horizontal da página. |
| Pessoa procurando trabalho | Registra qualificações voluntariamente, mantém a situação de emprego privada e manifesta interesse. |
| Responsável por empresa | Registra empresa ou empreendimento e publica vaga, estágio ou capacitação. |
| Autônomo | Divulga serviços que optou por compartilhar. |
| Responsável Kids | Vê somente o vínculo e a programação da sua criança, volta à área de origem e usa senha para sair do perfil infantil. |
| Professor Kids | Abre somente turmas atribuídas e registra presença restrita à turma. |
| Ouvinte da rádio | Acessa a rádio pela central ou pela Área do Membro e inicia, pausa ou tenta reconectar pelo celular. |
| Operador da rádio | Configura a estação da sede, verifica a gravação e controla sua disponibilidade para membros. |
| Financeiro | Alterna para o módulo financeiro e cria registros de receita e despesa. |
| Gestor financeiro | Revisa, aprova e publica agregados disponibilizados à congregação. |
| Liderança | Consulta somente os indicadores autorizados da sua congregação. |
| Administração | Gerencia usuários e acessos, publica conteúdos e acompanha dados da sede. |
| Pessoa sem autorização | Recebe bloqueio em URLs e APIs protegidas. A tela orienta como obter acesso quando falta atribuição. |

## Método e evidências

1. Inspecione o modelo de dados, permissões, endpoints e rotas do fluxo. Use um banco isolado e contas fictícias.
2. Reproduza a jornada no Chromium com o perfil correspondente. Priorize exposição de dados, perda de informação e caminhos bloqueados, seguidos por acessibilidade e conveniência.
3. Implemente uma alteração verificável e preserve as regras que dependem de decisão institucional.
4. Reexecute a operação, confira o dado após recarregar e tente o acesso com um perfil que deve receber bloqueio. Rode a regressão completa antes de publicar.
5. Registre o diagnóstico, arquivos, decisão, resultado, falhas remanescentes e evidências no relatório de testes. Capturas de tela devem conter somente dados fictícios.

Use `npm run typecheck`, `npm test`, `npm run build` e `npm run test:e2e`. O [README](../README.md) descreve a instância de teste e o [relatório](../RELATORIO_TESTES.md) registra execuções efetivas.

## Diagnóstico e correções do ciclo de 1 de dezembro de 2026

| Frente responsável | Situação identificada | Entrega e arquivos principais |
| --- | --- | --- |
| Coordenação e Produto | A seleção exibia perfis sem organizar seus módulos e os fluxos de membro e gestão compartilhavam a entrada. | Central com destinos autorizados e início por perfil. Catálogo em `src/lib/domain/access.ts`, seleção em `src/lib/server/auth.ts` e permissões iniciais em `db/migrations/011_module_access.sql`. A seleção explícita foi mantida para contas com um só perfil. |
| UX e design | O vínculo Kids podia levar a uma nova seleção. A entrada dos módulos precisava funcionar no celular e por teclado. | Ações de retorno no perfil atual, cabeçalhos e estados de carregamento. Uso da marca existente. Alterações em `src/components/central-modulos.css`, `src/components/escolher-perfil.tsx`, `src/components/gestao-shell.tsx` e `src/components/kids-guardian.tsx`. |
| Experiência do membro | A agenda de gestão não tinha edição e visibilidade próprias para o histórico destinado ao membro. | Área do Membro, rascunho e publicação de ocorrências, autorização da foto e atualização do contato vinculado. `src/lib/server/member.ts`, `src/components/membro*.tsx`, `src/app/api/membro/` e migrações `008_member*`. |
| Experiência financeira | A consulta do membro precisava de um recorte publicado com permissões independentes. | Fluxo com rascunho, revisão, devolução, aprovação, publicação e retirada. Consolidação do período e CSV para membros. `src/lib/server/finance.ts`, `src/components/financeiro.tsx`, `src/app/api/financeiro/publicacoes/` e `009_finance_publication.sql`. |
| Oportunidades profissionais | A igreja precisava de um canal voluntário para vagas e prestação de serviços. O primeiro teste encontrou valores de formulário incompatíveis com a validação e falha ao deixar currículo em branco. | Conecta com diretório opt-in por campo, empresas, oportunidades, interesses e indicadores. Validação dos valores estáveis e do link opcional. `src/lib/server/conecta.ts`, `src/components/conecta.tsx`, `src/app/api/conecta/` e `010_conecta.sql`. |
| Espaço Kids | O vínculo dava acesso à experiência infantil, mas faltavam programação da turma, frequência e consulta familiar. | Matricular, atribuir professor, programar e registrar frequência por turma. A consulta do responsável exige o aceite vigente. `src/lib/server/kids-turmas.ts`, `src/components/kids-turmas.tsx` e migrações `008_kids_staff.sql` e `012_kids_staff_audit.sql`. |
| Segurança e permissões | Mudanças de perfil secundário, escopo de mutações e saída do Kids exigiam verificações adicionais no servidor. | Revogação de sessões e de códigos de recuperação, senha para transição Kids → adulto, limitação de tentativas e preflight de produção. `src/lib/server/auth.ts`, `records.ts`, `rate-limit.ts`, `kids-access.ts` e `scripts/check-production.mjs`. |
| QA e automação | As jornadas precisavam ser exercitadas com a mesma base migrada e diferentes contas. | Suíte Chromium com jornadas de membros, finanças, Conecta, Kids e verificação de permissões. `tests/e2e/`, [relatório de testes](../RELATORIO_TESTES.md) e capturas reproduzíveis pelo parâmetro `ICSV_QA_EVIDENCE_DIR`. |
| Desenvolvimento | Uma edição parcial de treinamento podia substituir o estado já salvo. Leituras compostas precisavam dos mesmos dados durante uma operação. | Valores padrão restritos à criação de cursos, verificação de revisão ao enviar progresso e leituras transacionais nos módulos afetados. `src/lib/server/training.ts`, `src/lib/server/db.ts`, `src/lib/server/finance.ts` e `src/lib/server/communications.ts`. |

As configurações em `.codex/agents/` tornam os papéis reutilizáveis. A execução distribuiu frentes de implementação e revisão entre agentes. A coordenação concluiu a integração e os testes da versão conjunta.

## Pendências e backlog

| Prioridade | Pendência | Dependência ou critério |
| --- | --- | --- |
| Antes de produção | Definir destino institucional, domínio, TLS, gestor do ambiente, backup com restauração e monitoramento. | A organização precisa disponibilizar o ambiente. O [guia de publicação](PUBLICACAO.md) tem o procedimento e os testes do destino. |
| Antes de usar dados reais no Kids | Aprovar o termo oficial, a verificação de responsáveis e a retenção dos dados. | A liderança precisa aprovar o processo e designar operadores. O Kids de demonstração usa aceite fictício. |
| Antes de divulgar relatórios reais | Designar quem elabora, revisa e publica e definir a periodicidade e o conteúdo permitido. | A aplicação permite separar as permissões. A autorização institucional define se uma pessoa pode acumular etapas e se os totais por segmento são adequados para publicação. |
| Antes de convidar participantes ao Conecta | Validar retenção, retirada e governança de publicação. | Os indicadores incluem áreas e qualificações agregadas. Grupos pequenos exigem avaliação quanto à reidentificação. Contato individual de interesse só é entregue ao autor da oportunidade. |
| Próximo ciclo de UX | Conduzir validação com membros reais, idosos e pessoas que usam tecnologias assistivas. | O teste atual simula ampliação e teclado no Chromium. Receber feedback de leitura e conclusão das tarefas nos dispositivos usados pela igreja. |
| Evolução a avaliar | Cruzar requisitos de vagas e qualificações, apurar investimentos e projetos separadamente e medir volume em múltiplas congregações. | O Conecta tem busca e filtros. Os demonstrativos têm totais de período e segmentos. Uma ampliação exige critérios e exemplos aprovados pela igreja. |
