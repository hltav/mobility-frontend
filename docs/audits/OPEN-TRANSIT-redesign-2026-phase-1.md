# Open Transit — Redesign 2026 — Fase 1/7

Referências lidas em `/home/hudson-tavares/Área de trabalho/open_transit_referencia_visual_2026/`: README.txt, trecho line-details do prototipo-angular.txt e capturas 07-163329.png/08-163336.png (Detalhes), além de 02 e 05 para contexto. A pasta permaneceu somente leitura. Não foi executado/importado o componente monolítico, mocks, relógio/moldura, mapa SVG, ETA, tarifa ou frequência demonstrativos.

## Mudança efetiva

Somente cabeçalho e seletor de `/lines/:id`. Reutilizados LineDetailsComponent, IconComponent, ThemeService e o estado LineJourneyPatterns existente. Toolbar compacta com voltar, indicador de última consulta, favorito e informações. Badge menor com código real, título em uma linha com reticências visuais e nome completo no DOM/title. Contador usa veículos com coordenadas válidas. Intervalo não existe no contrato atual: mostra “Intervalo —”, identificado como não informado. Extremos comerciais da linha permanecem acessíveis na informação existente, sem tratá-los como sentido do ônibus.

Indicador não afirma Ao vivo: exibe hora da consulta de posições, carregamento ou indisponibilidade. Não converte hora da consulta em observação GPS. Nenhum timer, refresh extra ou serviço alterado.

Dropdown substituído por botões nativos em grupo horizontal com aria-pressed, foco visível e rolagem sem scrollbar. Zero patterns omite o controle, um mostra a única opção e múltiplos são todos renderizados. Valores continuam feed:pattern através de journeys.key(); clique chama journeys.select(). Rótulo usa headsign real quando disponível ou label existente com os extremos do próprio pattern. Não há conversão SPTrans ↔ GTFS, sentido fabricado ou limite de dois patterns. Os bindings de mapa/paradas não foram alterados.

Cores exclusivamente dos tokens atuais, incluindo as superfícies translúcidas via color-mix. Mantidos controles de toque de 44 px, seletor de tema ausente e comportamento da BottomNav. Removidas regras obsoletas do antigo dropdown; budgets não foram aumentados. Mapas, telemetria, veículos, timeline, Stop Progress, favoritos e autenticação preservados.

## Testes preparados, não executados

Cabeçalho com dados reais da fixture; título longo; intervalo ausente e ausência de tarifa/Ao vivo; carregar/falhar/recuperar posições; voltar/informações/favoritar; claro/escuro/sistema; zero/um/dois/cinco patterns; seleção por clique no controle real e atualização de shape/paradas (19/17 e 170/197 nas fixtures existentes), sem OSRM ou sentidos inventados. Testes usam serviços simulados, não comprovam integração real.

Validação manual pendente: 320/360/390 px, contraste dos temas, comparação com captura 07, nomes longos, toque/Tab/Enter/Espaço, rolagem horizontal com muitos percursos e atualização mantendo seleção. Sem testes, lint, build, benchmarks, HTTP ou serviços executados. Nenhum commit, push ou PR. Fase 2 não iniciada.
