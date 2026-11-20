# Open Transit — OPE-38 P2A — Stop Progress

## Contrato observado em leitura

Inspeção de `../mobility_project/mobility_backend/app/Http/Controllers/VehicleProgressController.php`, `app/Services/VehicleProgressService.php`, `app/Repositories/VehicleProgressRepository.php` e `tests/Feature/VehicleProgressServiceTest.php`. O documento OPE-38-BACKEND-CONTRACTS.md existente ainda descreve Journey Patterns, sem Stop Progress. Nenhum HTTP, serviço, teste, lint ou build foi executado nesta fase; integração real não validada.

Envelope Laravel: `data: {contract_version: 1, mode: operational|preview, source: processor_snapshot, status: available|unavailable, reason: string|null, vehicles: [...]}`. A identidade da linha está em cada veículo (`operational_line_id`), não em um objeto line no envelope. Veículos incluem prefixo, identidades SPTrans/feed/pattern, observação, projeção, fração, distância lateral, paradas anterior/próxima e distância até a próxima candidata ao longo do shape.

`match_status` observado: matched, provisional, ambiguous, unavailable, stale. O backend emite `passage_status=not_observed` e `stop_status=candidate_only`, inclusive quando matched. Logo, matched confirma associação ao percurso operacional; não confirma passagem nem a parada seguinte temporalmente. Paradas possuem id, gtfs_stop_id, name, pattern_sequence, along_m, lateral_distance_m e ambiguous. Campos opcionais/nulos não recebem defaults de confirmação. Status desconhecidos invalidam o contrato.

## Consumo e isolamento

HttpClient e interceptor de autenticação existentes, sem tokens manuais. Operacional: `/api/v1/lines/{id}/vehicles/stop-progress`. Prévia: `/api/v1/gtfs/preview/feeds/{feed}/patterns/{pattern}/lines/{id}/vehicles/stop-progress`. Erros HTTP preservados; nenhum fallback.

Consulta em lote da linha somente com veículo selecionado, linha interna validada e pattern selecionado. Reutiliza a atualização de posições existente, sem novo interval ou requisição por marcador. Trocar de veículo dentro do mesmo contexto reutiliza o lote. Trocar linha/pattern cancela a solicitação anterior e limpa os resultados. Observações mais antigas não substituem observações mais recentes da mesma identidade. Falha do progresso não altera os ônibus GPS ou o mapa.

Apresentação exige linha + prefixo + feed + pattern, ocorrência da parada (id + pattern_sequence), observação válida e estado elegível. Duplicatas não são escolhidas arbitrariamente. Observações com mais de 120 s (limite conservador, igual ao default backend inspecionado) ou futuras além de 30 s não fornecem candidata atual. Estados ambíguo/desatualizado aparecem explicitamente. Nenhuma chegada, passagem ou ETA é estimada.

## Prévia local

`gtfsPreviewEnabled` e ambiente não produtivo continuam obrigatórios. `localStopProgressPreviewPairs` no arquivo local já substituído pelo Angular em produção contém os experimentos explícitos feed 1/pattern 1655/linha 1 e feed 1/pattern 1656/linha 2. A variante prod exporta lista vazia, e o serviço também bloqueia prévia em produção. Esses pares não confirmam correspondência dos sentidos operacionais.

Na linha 1, selecionar o pattern 1655; na linha 2, selecionar o pattern 1656; então selecionar um veículo real. Pares não configurados não consultam outra linha nem usam fallback operacional. A disponibilidade ainda depende dos dados reais e da configuração/autorização do backend.

## Testes preparados e pendências

Schemas: envelopes operacional/prévia, nulos, campos opcionais, status desconhecidos e números inválidos. Serviço: Bearer, IDs, 401/403, bloqueio em produção e identidade incorreta. Estado/apresentação: isolamento por linha/pattern, prefixos duplicados, candidata versus associação confirmada, provisional/ambiguous/unavailable/stale, ausência de parada, cancelamento e observações antigas. Página: seleção por lista/mapa, reutilização do lote, preservação de GPS e timeline.

Pendente: validação manual da resposta real e suíte Angular completa; inspeção mobile/temas. O destaque da próxima candidata na timeline fica para outra fase. A timeline e o recorte pelo GPS do passageiro permanecem separados e intactos. Não foram alterados Leaflet, geometria, ETA ou modo viagem. Nenhum commit/publicação.
