# Open Transit — Redesign 2026 — Fase 3/7

## Referências e escopo

Lidos README.txt e a seção Timeline de Paradas do prototipo-angular.txt; examinadas capturas 07/08 na pasta de referências da Área de Trabalho. Aplicada somente a estética ao JourneyStopsComponent existente. O array stopsTimeline, stopIndex, posições de tela, ETA e histórico simulados não foram importados.

## Apresentação implementada

Cabeçalho do accordion com contagem real em badge, linhas compactas com controles de pelo menos 44 px, trilho contínuo de 2 px e círculos de 8 px. Próxima parada usa superfície e borda discretas derivadas dos tokens atuais. Nome segue truncamento visual com nome completo no DOM/title, sufixos finais B/C/C/B apenas na apresentação e distâncias pt-BR antes do chevron. Nenhum ETA novo foi acrescentado. Lista vazia tem mensagem amigável.

Trilho, círculos, preenchimento e ônibus agora compartilham o eixo local de 12 px. O ônibus de 24 px fica dentro da faixa do trilho, sem o deslocamento negativo anterior; os 4 px de margem interna acomodam o halo sem gerar overflow. A geometria vertical permanece: centro das paradas em 22 px, segmento de top 22 px até bottom -22 px e ícone/preenchimento nas porcentagens já calculadas. Assim, o ônibus permanece entre ocorrências reais, inclusive ao expandir detalhes. Frações, validação GTFS, sequência e lógica de projeção não foram modificadas.

A projeção provisória continua estimada na acessibilidade; nenhum ponto recebe check, estado de parada atendida ou progresso confirmado indevidamente. Ausência de projeção válida mantém o marcador oculto. Transições discretas e prefers-reduced-motion preservados.

## Interações e isolamento

Mantidos details/summary nativos no accordion e em cada parada, foco visível, tabindex da lista, rolagem por teclado/toque e scrollbar oculta. Identidade por pattern_sequence e feed/pattern continua igual. Atualizar observação ou veículo não recria o accordion; mudar explicitamente o pattern limpa destaque incompatível pelo fluxo existente.

Fases 1 e 2, VehicleTelemetryComponent, Leaflet, serviços HTTP, polling, geometrias, helpers operacionais, tema e tokens globais não foram alterados. CSS reorganizado com geometria compartilhada e regras agrupadas, com 4.002 bytes de fonte. A configuração de budgets não foi alterada; a validação do CSS emitido pelo build permanece pendente.

## Testes preparados e pendências

Mantidos testes de percentuais 30%/80%, ausência/invalidade de projeção, estimativa provisória, nomes/sufixos e distâncias. Adicionados zero/uma/cinco ocorrências; badge e vazio; controles nativos; troca de veículo/segmento mantendo DOM e expansão; mudança de pattern removendo indicação antiga; ausência de estados artificiais de passagem atendida.

Nenhum teste, lint, build, benchmark, HTTP ou serviço foi executado. Validação manual pendente: 320/360/390 px, claro/escuro/sistema, comparação com captura 08, nomes longos, Tab/Enter/Espaço, expansão junto ao ônibus, atualização/observação expirada e redução de movimento. Nenhuma captura nova ou aprovação visual é afirmada. Sem commit, push ou PR. Fase 4 não iniciada.
