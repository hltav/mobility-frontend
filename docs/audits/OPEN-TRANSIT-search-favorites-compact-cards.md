# Open Transit — cards compactos de Buscar e Favoritos

Referência percurso_linha.png da Área de trabalho aberta visualmente antes das alterações. Buscar e Favoritos agora usam o mesmo ramo homeFeed do LineCardComponent já aprovado na Home: ponto neutro, código destacado, resumo em uma linha, coração e seta; altura mínima e alvos de toque de 44 px. Não há ícone quadrado, linhas repetidas de indisponibilidade ou dados fictícios.

Os inputs adicionais translucent e removableFavorite são opt-in e têm default false. A Home e seus bindings não foram alterados. Apenas Buscar e Favoritos recebem superfície color-mix com 92% do token bg-card e 8% transparente; texto, controles e bordas não recebem opacity. Navegadores sem suporte mantêm a superfície opaca existente. Nenhum token/paleta global ou budget foi alterado.

Nome, origem e destino reais ficam no title da área principal nessas duas páginas, além do nome na descrição acessível e dos detalhes completos por clique/toque. Hover é complementar. Foco visível e botões nativos preservam navegação por teclado; nenhum evento de teclado/toque foi interceptado. Coração e navegação são botões separados, sem handler de clique no article.

Favoritos substituiu sua lista própria por LineCard, mantendo a função removeFavorite existente e seu favorite_id, pending, confirmação HTTP, erros, estado vazio e link Adicionar mais para a busca. CSS morto das rows antigas foi removido. Não foi criada outra lógica de remoção no componente visual.

Em Buscar, o coração ativo anteriormente navegava a /favorites. Agora remove pelo favorite_id recebido de FavoritesService, sem navegar nem usar o ID da linha como ID de favorito. A consulta inicial conserva esses IDs; após adicionar, a coleção é relida pelo serviço existente para sincronizar o ID criado. Falha de remoção preserva a seleção; falta de ID informa recuperação em vez de fabricar um identificador. Busca/filtros por código, nome, origem e destino não foram modificados.

As métricas opcionais continuam usando LineCardPresentation e sua validação de fonte. Sem dados há somente Sem previsão. Observação de GPS não vira ETA; ocupação não está disponível e não foi inventada. Nenhuma consulta de transporte, GTFS, Leaflet ou polling foi adicionada ou alterada.

Testes preparados: adesão das duas telas ao homeFeed, ausência dos placeholders antigos, código, detalhes, filtros dos quatro campos, adicionar/remover pelo ID real, coração sem navegação, pending/disabled, erro de remoção, vazio, dados opcionais e opt-in de transparência sem alterar o padrão da Home. Testes existentes das variantes anteriores e métricas foram preservados. Botões nativos e foco foram revisados estaticamente; validação real com mouse/teclado/toque em 320/360/390 px e temas fica para o mantenedor.

Arquivos: LineCardComponent (TS/CSS/spec); Buscar (TS/template/spec); Favoritos (TS/template/CSS/spec); este registro. Não foram executados testes, lint, build, benchmarks, HTTP ou serviços. git diff --check conferido. Sem commit, push ou PR; alterações locais preservadas. Esta revisão estática não comprova aprovação do layout renderizado nem do build.
