# Open Transit — refinamento visual do Mapa ao vivo, fase 1

Somente /map foi modificado. home01.png e home02.png foram abertas visualmente; composição e tokens da Home atual foram consultados. AGENTS.md, arquitetura, engenharia, contratos e histórico da restauração seletiva do mapa foram lidos. Branch conferida e alterações locais preservadas.

## Alterações concretas

- PageHeader existente substitui o cabeçalho específico de mínimo 80 px e título 17 px: superfície inset com raio 18 px, título 14 px, subtítulo real com contagem e ações projetadas. O cabeçalho compartilhado tem mínimo 56 px; com margem superior 8 px/safe area e afastamento inferior 6 px, a composição nominal passa a aproximadamente 70 px. Não há toggle de tema ou notificações artificiais.
- GPS, filtro e zoom conservam os handlers existentes. Controles passam a alvos circulares de 44 px e ícones de 14 px, com foco visível; removida a redução anterior para 30 px em telas estreitas.
- Filtros continuam como painel sobreposto, sem remontar o mapa. Padding/gap mais compactos; campos, opções, checkboxes e concluir têm alvo mínimo 44 px. Scroll existente e scrollbar invisível preservados.
- Faixa de linhas fica mais baixa (mínimo 56 px, padding vertical 6 px). Chips têm raio 12 px, código em negrito, separador e nome compacto. O círculo grande que continha o código e a alternância de cor por índice foram substituídos por ponto discreto: neutro nas demais linhas e primary na selecionada, indicando seleção, não estado operacional. Não se acrescentou ETA/status fictício.
- Origem/destino reais no tooltip complementam nome/código. Seleção, aria-pressed e disabled continuam vinculados aos mesmos campos. A faixa pode receber foco e conserva overflow horizontal com scrollbar oculta.
- Badge e zoom aproximam-se do topo do mapa (10 px), mantendo espaço entre si. Leaflet continua como área flexível principal; estados vazios, erros e tentativas existentes permanecem.

Não foi usado LineCard na faixa: seus botões de favoritos/detalhes não correspondem à função de selecionar uma linha no mapa. O padrão de densidade foi aplicado aos chips existentes, sem criar outro componente. O reuso principal é PageHeader e IconComponent.

## Preservação

MapComponent compartilhado, GPS, coordenadas, marcadores, popups, seleção por prefixo, atualização de 10 segundos, métodos de filtros, rotas e navegação não foram alterados. O TS da página mudou apenas import/metadata para PageHeader. Os bindings do mapa permanecem nos mesmos locais e com as mesmas fontes. Não se introduziu uma integração GTFS nova nem se alterou o cálculo de trajetos nesta fase visual. O mapa expandido de Detalhes não foi modificado.

Home, Buscar, Favoritos, Detalhes, Perfil, BottomNav, ThemeService, tokens, estilos globais e OPE-37 permaneceram intactos. Nenhum diagnóstico técnico GTFS foi introduzido na interface. O CSS da página passou de 6.043 para 5.414 bytes de fonte formatado; budgets não foram modificados. Tamanho emitido e fidelidade renderizada dependem da validação manual.

## Testes preparados e pendências

Novas regressões: PageHeader/título/contagem, GPS por ação, abertura/conclusão dos filtros, ausência de tema/diagnósticos, preservação da instância do mapa e número de consultas, chips e seleção, informação real no tooltip, preferência global claro/escuro/sistema sem novas consultas. Testes anteriores de zoom, polling, cancelamento, filtros, coordenadas, seleção, erros e recuperação foram mantidos.

Nenhum teste, lint, build, benchmark, HTTP ou serviço foi executado. git diff --check conferido. Testes de página usam mapa substituído e fixtures explícitas; não comprovam Leaflet real. Validar /map em 320/360/390 px, temas, moldura OPE-37, teclado/foco, filtros abertos, rolagem dos chips, GPS, zoom, popups e atualização sem perda do controle manual do mapa.

Arquivos: map-page.component.ts, map-page.component.html, map-page.component.css, map-page.component.spec.ts e este registro. Sem commit, push, PR ou troca de branch. Fases de Detalhes e Perfil não foram iniciadas e aguardam autorização do mantenedor.
