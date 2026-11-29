# Open Transit — Redesign 2026 — Fase 5

## Referências e escopo

Inspecionados README, seção TELA 1: INÍCIO (HOME) de `prototipo-angular.txt` e capturas `01-163241.png` e `02-163248.png` do diretório local de referências 2026. Código monolítico, dados demonstrativos e mapa ilustrado não foram importados. A fase altera somente a apresentação da Home e adiciona uma opção visual no LineCard existente, desabilitada por padrão nos outros consumidores.

## Composição implementada

- Cabeçalho sem superfície externa adicional, avatar circular com iniciais reais, saudação mais legível e controles circulares. Tema, persistência, opção sistema e notificações indisponíveis mantidos.
- Planejador único com duas linhas, labels acessíveis e ações reais de GPS e busca à direita. O GPS foi movido do mapa, sem duplicação. Não foi criado controle de inversão sem implementação existente.
- Acesso direto ao Mapa ao vivo, paradas próximas e favoritos reais, conservando também a ação anterior de buscar linhas próximas. Pílulas com rolagem horizontal sem scrollbar e altura mínima de 44 px.
- Título visível Radar de ônibus e link Expandir mapa fora do canvas. Filtros e percurso ficam em um details nativo recolhível. O Leaflet continua montado com os mesmos bindings; sua altura numérica passa de 280 para 220 px, com contêiner de 222 px incluindo bordas. Não há alegação de conexão ao vivo. O contador continua usando somente a quantidade real de posições recebidas.
- A Home ativa `showFeedDestination` no LineCard: badge com código, destino real com truncamento, métricas fornecidas ou Sem previsão, favoritos e navegação. A opção permanece false nos demais consumidores. Nome completo continua acessível na descrição e tooltip; identidade operacional é preservada. Feed continua com máximo de 344 px, scrollbar oculta e todas as linhas recebidas.

## Preservação e dados indisponíveis

Serviços, contratos, cadência de atualização, limite de três fontes do mapa, GPS, proximidade, geometria GTFS, seleção, autenticação e favoritos não foram alterados. MapComponent compartilhado, `/map`, `/lines/:id`, BottomNav, tokens e ThemeService permaneceram sem alterações nesta fase. Nenhum novo endpoint, timer ou consulta foi adicionado.

Sem fonte de previsão, o card conserva Sem previsão. Não há área nova que exija placeholder de ETA, nem intervalos, lotação, distâncias ou veículos demonstrativos. Estados de localização, carregamento, erro, vazio e disponibilidade dos favoritos foram preservados.

## CSS e revisão

Removidas regras antigas da Home para compact-code/compact-name, que não são renderizadas pelo homeFeed, além de overrides já oferecidos pelo LineCard e estilos da antiga barra sobre o mapa. Consolidados tamanhos dos controles, ícones, pseudo-elementos e regras de viewport estreita. Sem estilos globais novos ou alteração de angular.json/budgets. Contagem de bytes do fonte não equivale ao orçamento de CSS processado: o build manual ainda precisa confirmar o resultado.

## Testes preparados e validação pendente

Adicionadas regressões da composição real da Home: GPS único no planejador, labels de origem/destino, links de mapa/favoritos, contagem real, radar, abertura dos filtros sem remontar o mapa ou consultar novamente e ausência de valores demonstrativos. LineCard ganhou cobertura da opção de destino, default anterior e isolamento dos cliques de favorito/navegação. Mantidos testes existentes de busca, GPS, filtros, temas, GTFS, polling e estabilidade do feed/scroll.

Não foram executados testes, lint, build, benchmarks, HTTP ou serviços. Os testes da Home substituem o mapa: não comprovam o Leaflet real nem dimensões/overflow renderizados. Pendem comparação visual em 320/360/390 px nos três temas, teclado virtual, zoom de texto, toque/teclado nas pílulas e filtros, favoritos e atualização das posições sem perda de seleção ou rolagem. Fase 6 não iniciada.
