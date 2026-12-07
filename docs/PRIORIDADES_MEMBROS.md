# ICSV Gestão pela perspectiva de quem usa

## Avaliação da experiência

Se eu estivesse usando o ICSV Gestão como membro, já teria motivos para voltar. Consigo consultar o próximo culto e os avisos, rever uma mensagem, acompanhar um vínculo Kids e consultar a prestação de contas publicada. A Central de módulos ajuda quando também atuo como voluntário ou gestor. No celular, meu critério principal seria conseguir encontrar horário, local e alterações importantes rapidamente e saber a quem recorrer quando uma informação falta.

O primeiro ganho vem de organizar melhor o que já existe. Na Área do Membro, o próximo culto recebe destaque. A programação, os avisos, a Rádio Web, o contato e os vínculos Kids têm atalhos conforme os acessos do perfil. O cadastro editorial já existe. Seu valor para os membros depende de a igreja publicar e atualizar as informações com regularidade. [Fluxos atuais](../FLUXOS_ICSV.md) · [Resultados das validações](../RELATORIO_TESTES.md)

| Jornada | O que já está disponível | O que merece atenção |
| --- | --- | --- |
| Acesso e ajuda | Central por perfil, Tutorial, troca de senha e recuperação com código emitido pela administração. | Tornar as orientações de primeiro acesso, conta sem vínculo e recuperação mais fáceis de encontrar. |
| Cultos, agenda e avisos | Próximo culto, programação, histórico, links de gravações, mural e pedidos de oração com moderação. | Aproximar avisos e alterações da programação da entrada da Área do Membro e facilitar a consulta no celular. |
| Kids | Vínculo confirmado, aceite, programação e frequência vinculadas. A equipe acompanha somente as turmas autorizadas. | Mostrar a próxima ação do responsável em cada etapa. Uso com famílias reais depende do termo, da confirmação de responsabilidade e da política de retenção. |
| Conecta | Participação voluntária, visibilidade por campo, vagas, serviços, empresas e interesses revogáveis. | Ajudar o membro a conferir o que fica visível e preparar um fluxo para sinalizar publicações inadequadas. |
| Transparência | Consulta e exportação dos demonstrativos aprovados e publicados para a congregação. | Usar rótulos claros para o período, o estado e o significado dos totais. A igreja define responsáveis e periodicidade. |
| Rádio Web | Player para membros autorizados e configuração da emissora pelos operadores autorizados da sede. | A escuta institucional depende de uma fonte de áudio configurada. A programação, o operador e as autorizações de conteúdo são decisões da igreja. [Rádio Web](RADIO_WEB.md) |

## Melhorias que os agentes podem desenvolver

| Prioridade sugerida | Melhoria | Critério de aceite e frente responsável |
| --- | --- | --- |
| Alta | Avaliar a facilidade de encontrar cultos, avisos e serviços com os atalhos já implementados. | No celular e pelo teclado, membros de diferentes idades localizam o próximo culto e os avisos e identificam o caminho para os serviços permitidos. **Membro, UX e QA.** |
| Alta | Orientações de primeiro acesso e mensagens acionáveis nas etapas de conta e vínculo Kids. | Contas fictícias sem vínculo e solicitações pendentes mostram o próximo passo. O responsável consulta informações somente da criança vinculada. **Membro, Kids e QA.** |
| Alta | Revisar legibilidade, rótulos, foco e estados vazios e de falha nas jornadas de maior uso. | Conferir navegação pelo teclado, ampliação, leitor de tela e tamanhos de tela. O player começa sob ação do usuário e informa quando a reprodução falha. **UX e QA.** |
| Média | Adicionar a um calendário pessoal os eventos publicados, com horário e local. | O arquivo `.ics` é gerado da ocorrência autorizada, com data e fuso definidos. A opção desaparece para ocorrências retiradas ou canceladas. **Membro e desenvolvimento.** |
| Média | Prévia do perfil divulgado no Conecta. | Antes de salvar, a pessoa consegue comparar sua escolha de campos com o que outro membro verá. Nenhum campo privado aparece na prévia. **Conecta, segurança e QA.** |

## Decisões e recursos da igreja

| Quando | Decisão ou recurso | Evolução possível após alinhamento |
| --- | --- | --- |
| Antes do piloto institucional | Definir hospedagem, domínio HTTPS, operadores, procedimento de recuperação e rotina de backup com restauração. Aprovar a matriz de acesso e as regras de dados pessoais. | Homologar com contas autorizadas e convidar um grupo de membros de diferentes idades para testar as jornadas em seus próprios dispositivos. [Guia de publicação](PUBLICACAO.md) |
| Antes de abrir a Rádio Web aos membros | Escolher a fonte ou o provedor de áudio, informar a URL direta HTTPS compatível com o player e nomear quem pode operar e configurar a estação. Definir o conteúdo e conferir direitos e autorizações para transmissões e gravações. Caso o áudio precise ser exclusivo dos membros, definir também o controle de acesso na origem, pois quem recebe a URL direta pode compartilhá-la. | Avaliar uma grade semanal, avisos de programação e links para cultos gravados. Começar pelos formatos que a equipe consegue manter, como avisos da agenda, reprises autorizadas ou transmissões de cultos. |
| Antes de usar o Kids com dados reais | Aprovar texto do termo, verificação de responsabilidade, retenção e retirada de acessos. | Validar a jornada completa com a equipe e famílias autorizadas. |
| Antes de ampliar o Conecta | Definir quem trata denúncias, prazos de retenção e critérios para divulgação de indicadores em grupos pequenos. | Implementar sinalização das publicações e acompanhar as respostas da moderação. |
| Após validar a rotina de cultos e avisos | Escolher o canal de lembretes, opt-in e cancelamento da assinatura. Definir quais eventos aceitam inscrição direta e quais regras valem para capacidade e desistência. | Avaliar lembretes sob consentimento e inscrições pelo próprio membro. |
| Após alinhar lideranças de ministérios | Definir para quem e por ocorrência ou série o voluntário poderá ver, confirmar ou recusar sua escala. | Avaliar **Minhas escalas** com confirmação da própria disponibilidade. |

As propostas são prioridades sugeridas para os próximos ciclos. As regras em aberto seguem no [registro institucional](../PENDENCIAS_NEGOCIO.md) e a validação por persona segue no [ciclo dos agentes](CICLO_UX.md).
