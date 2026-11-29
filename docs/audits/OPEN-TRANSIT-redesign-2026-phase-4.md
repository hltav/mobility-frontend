# Open Transit — Redesign 2026 — Fase 4

## Implementação observada

Somente a página `/map` foi adaptada. Referência estética: seção MAPA AO VIVO FULLSCREEN de `prototipo-angular.txt` e captura `04-163304.png` da pasta local de referências 2026. Nenhum dado ou mapa ilustrativo do protótipo foi importado.

O PageHeader existente agora flutua sobre o Leaflet; GPS e filtros ficam em botões circulares separados, com área de toque de 44 px. Zoom e indicador operacional ficam abaixo do cabeçalho. As áreas livres entre os controles permitem interação com o mapa. O filtro mantém seus campos, botões e rolagem, com scrollbar oculta. A faixa de linhas continua fora da área do Leaflet, com borda, arredondamento e rolagem horizontal acessível sem scrollbar visível.

As superfícies usam exclusivamente tokens existentes e transparência derivada de `--bg-card`. Não foram modificados temas, componentes compartilhados, serviços ou budgets.

## Dados e comportamento preservados

A mesma instância de MapComponent conserva todos os bindings de veículos, seleção, linha do popup, rota e localização. Zoom e GPS continuam acionando os controles reais. O polling permanece em 10 segundos. Detalhes do ônibus e navegação para a linha permanecem no popup existente; não foi criado sheet nem resumo adicional. Não se adicionaram chamadas de Stop Progress ou dados de próxima parada, distância e ETA nesta página.

O indicador deixou de afirmar “Ao vivo”. Mostra carregamento, indisponibilidade, ausência de posições, horário desconhecido ou quantidade real localizada. Observações com mais de 120 segundos, ou mais de 30 segundos no futuro, recebem indicação de desatualização. Essa regra é apenas de apresentação e não altera posições, polling, seleção ou contratos, nem comprova conectividade. É recalculada com as atualizações do estado existente, sem novo timer.

## Testes preparados e limites

Ajustada a asserção do cabeçalho para os botões flutuantes. Mantidas as verificações que proíbem sheet panels, troca indevida da instância do mapa e consultas adicionais por interação. Acrescentada regressão para observação recente, antiga, ausente, carregamento e erro, conservando posições e contexto do popup.

Testes, lint, build, HTTP e serviços não foram executados. Pendem validação visual em 320/360/390 px, temas claro/escuro/sistema, safe areas, teclado virtual, GPS permitido/negado, abertura de filtros, zoom/pan, seleção/desmarcação, fechamento e navegação do popup e convivência com a BottomNav. O comportamento real do Leaflet não é comprovado pelos testes da página com mapa substituído. Fase 5 não iniciada.
