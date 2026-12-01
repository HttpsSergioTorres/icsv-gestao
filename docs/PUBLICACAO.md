# Preparação para publicar o ICSV Gestão

A demonstração usa uma base fictícia. Para uma instalação institucional use Node.js 24, PostgreSQL privado, HTTPS e uma base separada.

## Preparar o servidor

1. No gerenciador de segredos do servidor, defina `DATABASE_URL` com credencial própria. Para PostgreSQL remoto, use `sslmode=verify-full` com a cadeia de confiança do provedor. Restrinja o acesso às tabelas e views do ICSV. Em serviços com API de dados, mantenha o esquema da aplicação fora dos esquemas expostos.
2. Defina `ICSV_APP_ORIGIN` com a URL HTTPS pública exata, sem caminho ou barra final. Use cookies seguros e mantenha `ICSV_KIDS_DEMO` desativado. Habilite `ICSV_TRUST_PROXY=true` somente quando a borda descartar `X-Real-IP` da requisição externa e inserir o valor do cliente. Em produção, consumidores autenticados da API precisam enviar a origem oficial nas mutações.
3. Preserve a base com um backup antes de aplicar as migrações. Em uma base institucional vazia, crie o primeiro administrador com `npm run db:criar-admin`. Use o procedimento de entrada da senha descrito no [README](../README.md).
4. Configure o proxy HTTPS para encaminhar à porta local do Next, manter o host oficial, aplicar HSTS e limitar requisições na borda. Permita o upload de comprovantes autorizado pelo aplicativo, com 5 MiB mais a sobrecarga do formulário. Restrinja acesso à porta interna.

```bash
npm ci
npm run db:migrate
npm run build
npm run start:production
```

`start:production` verifica a origem, cookies, migrações, configuração do PostgreSQL e presença de contas fictícias. Ele também verifica permissões dos papéis `anon` e `authenticated` nas tabelas e views do esquema atual. O servidor escuta em loopback para uso atrás do proxy. Use supervisão de processo no servidor.

## Habilitar o Kids institucional

Configure `ICSV_KIDS_TERMO_VERSAO` e `ICSV_KIDS_TERMO_TEXTO` com a versão e o texto aprovados pela ICSV. Um vínculo confirmado e um aceite correspondente ao texto vigente liberam o perfil. A troca para um novo texto exige novo aceite. A navegação em Kids, dentro da sessão atual, exige a senha da conta para abrir um perfil adulto. Sessões independentes continuam sob controle dos respectivos responsáveis.

A confirmação documental da responsabilidade é uma etapa institucional. O cadastro externo não verifica titularidade de e-mail. O convite serve para abrir a solicitação, e a administração confirma o vínculo. Defina o procedimento de verificação, retenção e retirada de acesso antes de usar dados reais.

## Validar no destino

- Faça login pelo endereço HTTPS e confirme que a central carrega dados do PostgreSQL, o cookie tem `Secure` e os perfis indevidos recebem bloqueio.
- Teste uma conta financeira, uma consulta de publicação e uma conta sem permissão de gerenciamento. Confira o limite de upload e o tratamento de erro pelo proxy.
- Teste a recuperação com uma segunda conta administrativa autorizada. Mantenha um responsável e um procedimento de contingência para acesso institucional.
- Guarde backups cifrados, incluindo anexos que ficam no PostgreSQL. Restaure em uma base de homologação separada e confira cadastros, vínculos, permissões, lançamentos e anexos. Use um serviço libpq, como `pg_dump --dbname=service=icsv-origem --format=custom --file=icsv.dump` e `pg_restore --dbname=service=icsv-homologacao --exit-on-error icsv.dump`, com um destino vazio e autorizado.
- Configure monitoramento de disponibilidade autenticada, erros e backups. O carregamento de `/login` comprova a disponibilidade da página. A verificação autenticada exercita também o banco.

A publicação depende de servidor, domínio e TLS configurados. A preparação local e a validação do destino têm evidências próprias.
