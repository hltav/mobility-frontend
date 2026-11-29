# OPE-38 — P3.2: visualização local GTFS

Base observada: `f07214e`, branch `feature/OPE-38-mapa-ao-vivo-interativo`.
Contrato consultado somente em leitura: `../mobility_project/docs/OPE-38-BACKEND-CONTRACTS.md`.
Nenhum teste, lint, build, benchmark, servidor ou HTTP foi executado pelo agente.

## Habilitação e uso manual

Na cópia local de desenvolvimento, habilitar `gtfsPreviewEnabled: true` em
`src/environments/environment.ts`. Produção continua com a flag false e o serviço,
a página e o controle bloqueiam produção mesmo com configuração injetada permissiva.
O controle não aparece com a flag desabilitada e não carrega automaticamente.

Abrir `/lines/:id` de uma linha operacional real. No controle de prévia local,
informar feed interno **1** e rota GTFS interna **971**, conforme validação informada
pelo mantenedor, e clicar em **Carregar prévia**. Esses IDs não são defaults do código.
Escolher um pattern da lista retornada: não há IDs de patterns fixados no componente,
seleção automática, inferência por destino ou conversão SPTrans 1/2 → GTFS 0/1.

A prévia segue `official=false`, sem matching confirmado com a linha ou com os
veículos exibidos. As origens/destinos do seletor são os do pattern GTFS, identificados
como tal, e não são atribuídos aos ônibus. O endpoint operacional não dispara prévia
como fallback; a integração operacional de publicação/matching permanece futura.

## Renderização

`MapComponent` recebe `journeyMode` e um único objeto `journeyPattern`, compartilhado
entre os mapas compacto e expandido. Os popups e seleções de veículos permanecem
independentes por instância; o pattern é a escolha explícita comum aos dois mapas.

Na prévia ativa, o mapa ignora `routePoints` legados. Renderiza exclusivamente a
LineString válida pelo conversor de renderização da P3.1, preservando todos os vértices
e sua ordem. Um novo pattern remove a shape anterior e todos os seus marcadores de
paradas antes de criar as novas camadas. Cada ocorrência de parada recebe seu próprio
marcador e tooltip DOM com sequência/nome; IDs repetidos não são deduplicados.
O controle também lista as ocorrências por `pattern_sequence`.

Shape indisponível mantém as paradas, mostra mensagem explícita e não cria segmentos
entre elas nem consulta OSRM para substituir a geometria. O enquadramento usa a shape
na seleção/troca, aguardando dimensões visíveis quando necessário. Movimentos manuais
cancelam o enquadramento pendente; atualizações de ônibus não enquadram o mapa.

Ativar a prévia cancela a consulta de percurso legado em andamento. Respostas antigas
da prévia são canceladas por unsubscribe e protegidas por revisão. Nova consulta limpa
a seleção anterior; a escolha só é possível dentre patterns efetivamente recebidos.
Ao sair, a página retorna ao comportamento legado já existente, sem classificá-lo
como GTFS oficial. O polling GPS continua a cada 10 segundos e as coordenadas dos
veículos não são ajustadas à shape.

## Testes preparados e limites

Há cenários preparados para seleção de dois patterns, 19/17 paradas e 170/197 vértices,
troca sem misturar camadas, preservação de ônibus/seleção, geometria ausente sem fallback,
cancelamento de resposta obsoleta, unavailable, HTTP 401/403/404/500, erro de contrato e
prévia desabilitada/produção. As contagens usam fixtures sintéticas exclusivas de testes,
não cópias dos dados reais e não constituem prova de integração.

Pendente ao mantenedor: suíte Angular, lint/build, API autenticada local, visualização
real dos dois patterns e inspeção mobile/temas/teclado. Não houve alteração de backend,
grants ou publicação GTFS. Não houve commit, staging, push ou PR nesta fase.
