# ICSV Gestão

Sistema web para a Igreja de Cristo no Brasil, Campo San Vale. Preserve as regras confirmadas no roadmap e registre as decisões institucionais em aberto em PENDENCIAS_NEGOCIO.md.

- Trabalhe com autonomia dentro da tarefa. Consulte o usuário quando uma decisão institucional ou permissão impedir o trabalho e avance nas frentes independentes.
- Use os agentes especializados em `.codex/agents/` para tarefas independentes. Atribua áreas de edição distintas e integre as entregas antes de concluir.
- Preserve as chaves e relações dos cadastros centrais. Verifique escopo por congregação, autorização de escrita e origem dos IDs de relacionamento.
- Use somente dados fictícios em desenvolvimento e testes. Proteja credenciais e preserve dados existentes. Produção, dados reais e operações destrutivas exigem autorização explícita.
- Para concluir um módulo, exercite as operações e a persistência. Corrija falhas, reexecute as verificações e registre os resultados.
- Consulte o README para execução e a skill local `validar-modulo` para validação.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Ciclos de evolução

Consulte [o roteiro de UX e validação](docs/CICLO_UX.md) para distribuir as personas e executar o ciclo. O coordenador integra as frentes. Os agentes de domínio reproduzem os fluxos e verificam as mudanças com QA. Use estados persistidos, interfaces reais e dados fictícios como evidência.
