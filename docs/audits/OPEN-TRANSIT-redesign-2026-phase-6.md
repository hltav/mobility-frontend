# Open Transit — Redesign 2026 — Fase 6

## Referências e escopo

Lidos README e seções TELA 2: BUSCAR LINHAS / TELA 4: FAVORITOS de `prototipo-angular.txt`, com inspeção visual de `03-163255.png` e `05-163311.png`. Nenhum dado, filtro estático, horário, operador ou favorito demonstrativo foi importado.

Busca e Favoritos reutilizam PageHeader e LineCard existentes. PageHeader ganhou opção `plain`, false por padrão: remove apenas sua superfície externa e adota título de 16 px quando explicitamente ativada. Os outros consumidores mantêm a apresentação anterior. Não houve alteração em Home, Mapa, Detalhes, Timeline ou LineCard nesta fase.

## Busca

Cabeçalho sem cartão externo, campo com superfície derivada do token existente, filtros horizontais roláveis sem scrollbar visível e contagem real dos resultados. O botão Limpar busca usa `onQueryChange` e o debounce/cancelamento já existentes; não adiciona uma nova consulta automática. Os resultados ativam `showFeedDestination`, já implementado no LineCard: código em badge, destino real e métricas disponíveis ou Sem previsão. Nome completo, origem e destino permanecem no tooltip e nos detalhes; descrição acessível, favoritos e navegação são preservados.

Somente os filtros reais Todas / Ida / Volta / Filtros foram mantidos. Não foram copiados Com ônibus ativos, terminais fixos, contadores de frota ou estados operacionais do protótipo. Contagem não aparece como zero enquanto o catálogo carrega ou falha. Mantidos skeletons acessíveis, erro com retry e estado vazio verdadeiro. Os parâmetros de origem/destino e a política de HTTP não foram alterados.

## Favoritos

Cabeçalho com ação real + Adicionar para `/search`, disponível também em carregamento, vazio e erro. Corpo alinhado às margens de Busca, cards com destino real, contador e coração ativo. Estado vazio recebeu superfície compacta, ícone menor e CTA funcional; mensagens não ficam mais centralizadas em uma grande área baseada na altura da viewport. O link duplicado Adicionar mais foi movido para o cabeçalho.

A remoção mantém `favorite_id`, confirmação da API, pending e recuperação de falhas. A inspeção encontrou navegação com `database_id ?? line.id`, que podia enviar um ID externo como interno. O guard agora exige `database_id`, como em Busca; na ausência, apresenta mensagem e preserva o favorito removível, sem fabricar um identificador. Serviços e contratos não foram alterados.

## CSS e preservação

Tokens, paletas, ThemeService, BottomNav, estilos globais e angular.json/budgets não foram modificados. Reutilizada a variante existente do LineCard, sem aumentar seus estilos. Removidas regras locais de preview sem elementos correspondentes nos templates atuais; consolidados seletores duplicados do estado vazio. Filtros e botões permanecem nativos, com área de toque de 44 px, foco visível e rolagem horizontal funcional. A rolagem principal continua pertencendo ao shell existente, sem novos contêineres verticais.

## Testes preparados

- Busca: contagem e destino reais, filtros de sentido sem dados inventados, limpeza pelo fluxo existente, restauração dos resultados e carregamento distinto de lista vazia. Mantidas regressões de código/nome/origem/destino, cancelamento, parâmetros, GPS, IDs e favoritos.
- Favoritos: ação do cabeçalho, opção do card, carregamento/vazio, remoção por favorite_id, bloqueio de navegação por ID externo e nova instância lendo uma fonte vazia sem reter a coleção anterior. Isso não equivale a testar troca de usuário autenticado em E2E.
- PageHeader: opção plain ativável/desativável, preservando o elemento, texto, ações vazias e default anterior. Testes existentes de favoritos continuam cobrindo claro/escuro/sistema, erros de leitura/remoção e confirmação de exclusão.

Não foram executados testes, lint, build, benchmarks, HTTP ou serviços. Revisão estática não comprova aprovação da aparência renderizada. Pendem comparação em 320/360/390 px, nomes longos, teclado virtual, foco/rolagem dos filtros, três temas e navegação/remoção com API autorizada. O tamanho processado dos estilos depende do build manual. Sem commit, push, PR ou início da Fase 7.
