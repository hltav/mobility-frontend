# OPE-38 — GTFS Angular, fase 1

Inspeção estática em 16/11/2026, na branch `feature/OPE-38-mapa-ao-vivo-interativo`.
Nenhum teste, build, lint, benchmark, servidor ou HTTP foi executado nesta fase.
Alterações locais P1/P2.1, arquivos pessoais e evidências históricas foram preservados.

## Contrato consultado

O caminho preferencial `../mobility_project_OPE-38/docs/OPE-38-BACKEND-CONTRACTS.md`
não existe. Foi lido `../mobility_project/docs/OPE-38-BACKEND-CONTRACTS.md`,
conferido com `JourneyPatternController.php`, `JourneyPatternRepository.php` e as rotas
do Laravel nesse mesmo backend, exclusivamente em leitura.

Ambos os endpoints exigem a autenticação existente e usam `{ data: ... }`,
`contract_version: 1`, `status`, `reason` e `patterns`.
O operacional recebe o ID interno de `public.lines` em `/api/v1/lines/{id}/journey-patterns`.
Seu contexto `line` contém `id`, `code`, `sptrans_line_id`, `sptrans_direction`.
Não aceita parâmetros de direction/feed nem resolve implicitamente outro sentido.

A prévia recebe PKs internas de feed e rota GTFS em
`/api/v1/gtfs/preview/feeds/{feedId}/routes/{routeId}/journey-patterns`.
Declara `mode: preview`, `operational_line_id: null`, `sptrans_direction: null`,
`feed_version_id` e `route_id`. Não prova associação à linha operacional.

Cada pattern preserva `route_id`, `gtfs_route_id`, `pattern_id`, `variant_id`,
`gtfs_direction_id`, `headsign`, `origin`, `destination`, `shape_id`, `gtfs_shape_id`,
`geometry_status`, `geometry`, `bbox`, `source`, `feed_source_id`, `feed_version_id`,
`publication_status`, `matching_status`, `official` e `stops`.
Paradas contêm `id`, `gtfs_stop_id`, `name`, `lat`, `lng`, `pattern_sequence`.
Ocorrências repetidas e lacunas de sequência são mantidas.

Patterns operacionais são `active/confirmed/official=true`; os da prévia são
`preview/unverified/official=false`. Geometria indisponível conserva as paradas,
com `geometry` e `bbox` nulos. `available` não garante shape utilizável em todo pattern.
Os schemas não inventam uma enumeração fechada para `geometry_status` além da
semântica de `valid` conferida no repository.

O HTTP 200 e as contagens 19/17 paradas e 170/197 coordenadas foram informados pelo
responsável, não reconsultados. Não existem IDs da linha 8000-1 fixados no runtime.

## Percurso aproximado observado

`BusLinesService.getRoutePath()` chama OSRM driving por blocos de dez pontos, com
sobreposição de um. Falhas ou respostas sem rota retornam os pontos das paradas.
`MapPageComponent.loadRoute()` usa esse serviço; `LineDetailsComponent.switchDirection()`
desenha primeiro os pontos das paradas e depois os substitui pela resposta do OSRM.
`MapComponent.updateRoute()` cria uma polyline a partir dessa lista; na ausência da
resposta OSRM, isso conecta paradas com segmentos retos. Nenhum desses caminhos foi
removido ou alterado nesta preparação.

## Serviço, autenticação e prévia local

`JourneyPatternsService` usa `HttpClient`, `environment.apiUrl + /v1` e o interceptor
existente. A base de desenvolvimento é `http://localhost:8000/api`; a de produção é
`/api`. Os novos caminhos ficam dentro do mesmo escopo de origem/caminho do Bearer.
O serviço não armazena nem registra tokens. Erros HTTP e parsing não viram lista vazia
nem consulta à prévia. `unavailable` conserva seu envelope e motivo.

Para habilitação **local pelo mantenedor**, alterar apenas
`gtfsPreviewEnabled` para `true` em `src/environments/environment.ts` na cópia de
desenvolvimento. Não publicar esse opt-in. O valor padrão é `false`; o environment de
produção mantém `production: true` e `gtfsPreviewEnabled: false`. O build já substitui
o arquivo de ambiente e o serviço bloqueia a prévia em produção mesmo com opt-in no
token de configuração. Nenhuma tela ou consulta automática foi habilitada nesta fase.

O chamador local deverá executar explicitamente `getPreview(feedVersionId,
gtfsRouteDatabaseId)`, fornecer a resposta validada a `GtfsPreviewSelection.setResponse()`
e oferecer os `patterns` recebidos como escolhas. `selectPattern(patternId)` aceita
somente um pattern da resposta atual; uma nova resposta limpa a seleção. Não há
conversão fixa SPTrans 1/2 para GTFS 0/1. A seleção não faz HTTP nem persiste dados.

O backend também precisa de `GTFS_PREVIEW_ENABLED=true`, ambiente local/testing e
permissões SELECT adequadas; 404/503 continuam erros visíveis. Não foram alterados
grants, configuração ou processos do backend.

## Preparação do desenho e próxima fase

`journeyLineStringToLeaflet()` está na camada compartilhada de renderização. Recebe
somente o `LineString` validado e devolve todos os vértices como `[latitude, longitude]`,
sem mutar a geometria original, inverter ordem, simplificar ou reconstruir por paradas.
O serviço e o estado de seleção conservam GeoJSON em `[longitude, latitude]`.

A próxima fase autorizada deverá ligar a escolha explícita de patterns a camadas
Leaflet separadas, permitindo inspecionar as duas geometrias. Deve distinguir prévia
de publicação operacional e preservar os veículos e polling de 10 s. Esta fase não
introduz novo input visual no mapa nem migra os consumidores atuais.

O operacional ainda depende de publicação ativa e matching confirmado. A associação
SPTrans–GTFS continua pendente; nenhum movimento de veículo é inferido de uma shape.

## Testes preparados, não executados

Fixtures sintéticas são exclusivas de testes e não validam o dataset real.
Foram preparados parsing dos dois envelopes, proveniência, `LineString` inválido,
geometria ausente com paradas preservadas, ordem/repetições, conversão de coordenadas,
seleção de patterns, IDs dos endpoints, Bearer pelo interceptor, falhas HTTP/schema,
ausência de fallback e bloqueio local/produção. A execução manual pelo builder Angular
e a inspeção visual pertencem às próximas validações do mantenedor.

Nenhum commit, staging, push, PR ou mudança de branch foi feito.
