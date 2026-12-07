# Rádio Web ICSV

O módulo oferece um player para membros autorizados da ICSV San Vale. O navegador recebe o áudio de uma emissora configurada pela igreja. A primeira instalação vem com a rádio desativada e sem endereço de transmissão.

## Para quem ouve

1. Entre e abra **Rádio Web** pela Central de módulos, Área do Membro ou menu lateral.
2. Se a rádio estiver habilitada, selecione **Ouvir agora**. A conexão com o provedor começa nessa ação.
3. Use **Pausar** para parar a escuta. Ao retomar, o player abre a transmissão atual. Se o áudio falhar, a tela oferece uma nova tentativa. O player funciona dentro da página da rádio e confere a disponibilidade ao voltar para a aba.

## Para quem configura

1. Aplique `npm run db:migrate` na base autorizada. O administrador geral do campo recebe os direitos do módulo. Em **Perfis de acesso**, conceda **Configurar a Rádio Web** a operadores autorizados da sede. **Ouvir a Rádio Web** dá acesso de consulta. Os perfis padrão de Usuário comum e Voluntário recebem esse acesso.
2. Abra **Configuração da rádio**. Informe o nome e, se desejar, uma descrição. Cole o endereço HTTPS direto entregue pelo serviço de transmissão, em um formato de áudio que o navegador execute, como MP3 ou AAC. Use um endereço permanente, sem usuário, senha ou tokens de acesso. Uma página da emissora, painel do provedor ou link genérico de rede social não serve como endereço direto do áudio.
3. Salve com a opção de disponibilidade desmarcada para conferir a fonte na seção **Teste da transmissão**. Depois, marque **Disponibilizar a rádio para os membros** e salve novamente. Confira a escuta no celular com uma conta de membro.
4. Desmarcar a opção retira a estação da consulta no ICSV. A aba de escuta atualiza a disponibilidade ao voltar para ela ou ao recarregar. O controle da emissão e a interrupção imediata de conexões pertencem ao provedor.

A aplicação persiste a configuração e a revisão no PostgreSQL. Se dois operadores editarem a mesma revisão, a segunda gravação é recusada até atualizar a configuração. O endereço da estação ativa é entregue ao navegador de membros autorizados. Se o áudio também precisar de acesso restrito fora do aplicativo, o provedor deve aplicar a restrição na origem.

## Preparar a primeira transmissão

- Definir o serviço de transmissão e a pessoa responsável por operá-lo. O provedor responde pela fonte de áudio, estabilidade, capacidade de ouvintes e estado real da emissão.
- Definir a programação, responsáveis pelo conteúdo e autorizações para divulgar músicas, gravações e vozes. Se houver dúvida sobre licenciamento, validar antes de transmitir.
- Ensaiar com conteúdo autorizado e conferir o acesso com membros reais no ambiente de homologação. Configurar o domínio e o ambiente conforme o [guia de publicação](PUBLICACAO.md).

Sugestões para evolução incluem grade semanal, lembretes com adesão e acervo de cultos, devocionais ou entrevistas. Escolher os primeiros formatos e a frequência com os responsáveis pela programação. [Prioridades dos membros](PRIORIDADES_MEMBROS.md)
