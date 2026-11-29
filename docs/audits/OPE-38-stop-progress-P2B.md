# Open Transit — OPE-38 P2B — Popup e timeline

Implementação em `/lines/:id`, variante explícita `busPopupVariant="line-details"` nos mapas compacto e expandido. Home e Mapa geral continuam com a variante padrão, incluindo a apresentação anterior. Nenhum endpoint, geometria, seleção, polling ou configuração de prévia foi alterado. Mantidos tokens e budgets.

O popup mostra código comercial, nome real, movimento somente quando há velocidade ou estado explícito parado, próxima parada e distância pelo percurso. Prefixo continua na identidade interna; foi removido da apresentação deste popup, assim como o aviso de sentido desconhecido e o link redundante para a página já aberta. Dados externos entram em `textContent`. O popup preserva o fechar nativo e limites do Leaflet, padding compacto, overflow-y auto e scrollbar oculta somente na variante de detalhes. Atualizar o progresso não recria marcadores nem enquadra o mapa.

A apresentação é compartilhada entre resumo, popup e timeline. Resultado provisional ou pattern não operacional confirmado mostra “Próxima parada provável” e “Distância estimada pelo percurso”. Com matched e pattern oficial/confirmado, apresenta a próxima parada derivada da projeção e distância; isto não afirma passagem temporal, parada do ônibus ou ETA. Ausência, ambiguidade e observação vencida não produzem candidata atual.

O sentido só aparece com matched, feed/pattern coincidentes, pattern operacional oficial confirmado e campos de direção operacionais/GTFS disponíveis e consistentes com o próprio pattern. Usa os extremos reais do Journey Pattern. Não há conversão SL-1, reversão por terminal ou mudança automática de percurso. O contrato continua candidate_only/not_observed: nem matched prova passagem pela parada.

A timeline recorta apenas a visualização, inclusive desde a próxima ocorrência exata (id + pattern_sequence), quando a associação operacional está confirmada. Em provisional, destaca a provável próxima parada e mantém a lista completa. Dados insuficientes também mantêm o percurso inteiro. O array oficial é preservado. No contexto de acompanhamento do veículo, o GPS do passageiro não determina o início desta lista; o mapa e a lógica própria de localização permanecem separados. Trocar pattern elimina o destaque incompatível.

Testes preparados: popup exclusivo de detalhes, ausência de prefixo/diagnóstico, preservação da variante padrão, distância, rolagem acessível, associação por veículo, direção confirmada ou ausente, provisional sem recorte, recorte por ocorrência repetida, pattern incompatível e stale. Ajustadas as expectativas de apresentação e contagem da página.

Não foram executados testes, lint, build, benchmarks, HTTP ou serviços. Pendente validação manual em 320/360/390 px, temas, seleção/popup aberto durante refresh e suíte completa. Nenhum commit, push ou PR.
