# Open Transit — Home: veículos das linhas disponíveis

## Unidade entregue nesta fase

A Home agrega automaticamente as posições das três linhas exibidas, sem seleção individual. O seletor oferece Todas as linhas disponíveis; selecionar uma linha filtra posições já carregadas. Não houve redesign. GPS, raios de 500/1000 m, favoritos, busca e navegação foram preservados.

`HomeAvailableVehicles` usa somente `database_id` inteiro positivo, deduplica IDs e limita o conjunto a três. Código comercial, sentido SPTrans e IDs de GTFS não substituem essa identidade. Dois registros com o mesmo código comercial e IDs internos diferentes continuam distintos.

Há um único relógio de 10 segundos, leitura imediata e no máximo duas consultas simultâneas a `/api/lines/{id}/buses`. Um ciclo lento não se sobrepõe ao seguinte. Alterar as linhas elegíveis cancela o ciclo pendente; esvaziar a coleção ou destruir a Home cancela consultas e polling. Reordenar os mesmos IDs não reinicia o ciclo. Cada mudança efetiva do conjunto faz uma leitura inicial do novo conjunto limitado.

O polling antigo de HomeLineMap é desativado somente no consumidor Home; seu modo anterior continua disponível e retry respeita essa escolha. Os demais consumidores de RealtimeService não foram alterados nesta fase.

Posições são agregadas por prefixo estável, preferindo a observação mais recente quando informada. MapComponent continua atualizando marcadores existentes com setLatLng. Um input opcional fornece a linha de cada popup pela associação da resposta consultada; prefixos presentes em linhas distintas omitem essa associação enquanto ambígua. Não se associa veículo a sentido GTFS. O padrão do input é nulo e os consumidores de `/map` e `/lines/:id` não foram editados.

Falhas ficam discriminadas por ID interno e HTTP/contrato no estado de diagnóstico, sem logs de localização. Uma falha não impede as linhas bem-sucedidas e é tentada novamente no próximo ciclo. Não há consultas por marcador.

## Catálogo e identidades confirmadas

O limite visual vem de `getAll({per_page: 3})`, `visibleLines.slice(0, 3)` e do limite aplicado ao resultado de proximidade. No Laravel, LineController passa filtros validados a LineService, que aceita per_page (padrão 15). Isso não comprova que existam somente três registros no banco.

O contrato backend em `../mobility_project/docs/OPE-38-BACKEND-CONTRACTS.md`, lido sem HTTP, documenta a referência 8000-1: ID operacional 1 / CL 2506 / sentido 1 e ID operacional 2 / CL 35274 / sentido 2. Não identifica o terceiro registro atual do catálogo. Não houve consulta ao banco nem à API; portanto não se afirma quais três registros o servidor entrega hoje. O código usa os registros reais recebidos, sem fixar esses IDs.

## GTFS preservado e próxima fase

O percurso operacional de referência já existente continua sendo consultado e identificado com o código da linha. Sua geometria LineString e suas paradas permanecem intactas. Esta fase **não implementa múltiplas camadas GTFS simultâneas**: isso permanece para a próxima fase, com consultas limitadas, deduplicação por feed/shape/pattern, destaque conjunto e enquadramento geográfico limitado para linhas distantes.

Sem pattern, o mapa pode enquadrar inicialmente os veículos pelo comportamento existente; atualizações GPS não mudam fitKey nem recriam o mapa. Com pattern, permanece o enquadramento existente do percurso. O limite adicional para grupos geograficamente distantes ainda está pendente.

`unavailable/no_active_confirmed_pattern` depende de publicação ativa e mapping confirmado no backend. O documento registra esse estado histórico para a referência 8000-1, sem comprovar a situação atual do servidor. Nenhuma prévia, OSRM ou reta é usada como fallback. A Home não passou a consultar preview nem ganhou regra especial para a 8000-1.

Um endpoint agregado/regional será necessário para ampliar a cobertura além deste pequeno conjunto sem multiplicar requisições; não foi inventado um contrato ou endpoint. Também continuam pendentes matching por veículo/pattern e previsões confiáveis.

## Testes preparados, sem execução

- IDs internos distintos, sentidos com mesmo código comercial, deduplicação e teto de três.
- Agregação automática, filtro sem consulta adicional, contexto individual dos popups, favoritos e navegação.
- Relógio único de 10 s, concorrência máxima de duas, ciclo lento sem sobreposição.
- Cancelamento, descarte de respostas antigas, lista vazia e destruição.
- Falha parcial, recuperação no próximo ciclo e deduplicação de prefixos.
- Delegação do polling de HomeLineMap, inclusive em retry, sem segundo relógio.
- Renderização de veículos mesmo sem GTFS publicado e preservação da instância do mapa.

Testes, lint, build, benchmarks, HTTP e serviços não foram executados. Fixtures são exclusivas dos testes; preparação não comprova integração real. Sem commit, push, PR ou troca de branch. Alterações locais e arquivos pessoais anteriores foram preservados. Validação manual pelo mantenedor permanece pendente.
