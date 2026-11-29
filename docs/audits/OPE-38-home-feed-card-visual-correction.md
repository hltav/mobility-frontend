# Open Transit — correção do card homeFeed

Referência obrigatória `~/Área de trabalho/percurso_linha.png` aberta visualmente antes da alteração. A imagem mostra faixas horizontais, ponto pequeno à esquerda, código destacado, resumo operacional na mesma linha e seta à direita. Seus valores e cores de status não foram tratados como dados reais.

## Causa e implementação efetiva

A Home passava compact=true e iconLeading=true ao LineCardComponent. O template inline em line-card.component.ts entrava em `@if (compact && iconLeading)`, que criava ícone quadrado, área central com três linhas e coluna de indicadores. Alterar somente o feed externo não modificava esse HTML.

Criada entrada opt-in homeFeed=false, com ramo HTML próprio anterior às variantes existentes. home.component.html agora passa explicitamente `[homeFeed]="true"`, mantendo compact e retirando iconLeading. Buscar e demais consumidores conservam seus inputs e seus ramos anteriores; o padrão homeFeed=false mantém seu comportamento.

Comparação estática com a referência: ponto neutro de 6 px; código em negrito; ponto separador e resumo sem quebra; favorito e seta na mesma faixa. Card e controles têm mínimo de 44 px. O ponto usa text-muted porque não existe status operacional confiável no modelo atual. Não há quadrado de ônibus, nome/destino em segunda linha, Horário indisponível ou Frequência não informada no novo ramo.

O resumo reaproveita LineCardPresentation e sua validação existente de fontes: previsão, distância com referência e horário estimado podem aparecer inline. Na ausência desses dados, somente Sem previsão. Observação de GPS não vira previsão. Ocupação não existe nesse contrato e foi omitida. Valores longos são truncados visualmente, mantendo a descrição acessível e o título completos. IDs, favorito, disabled/aria-pressed e emissão de eventos com a mesma linha permanecem.

## Preservação e testes

O CSS novo é limitado a home-feed e seus elementos. A altura máxima de 344 px, scrollbar invisível, identidade operacional e rolagem do feed permanecem no CSS da Home, não alterado nesta fase. Nenhuma modificação de mapa, GTFS, serviços, backend, rotas, cores globais, tokens ou budgets.

Testes preparados para adesão explícita da Home a homeFeed, ausência do ícone/linhas antigas, código e ações, estado neutro, métricas com fonte, observação sem previsão, favorito/disabled e navegação. Asserções da Home que consultavam a apresentação anterior foram adaptadas à nova responsabilidade visual, preservando verificações de dados e IDs. Testes das variantes anteriores do LineCard foram mantidos. A cobertura anterior do feed de 3/20/30 linhas e scrollTop permanece.

Não foram executados testes, lint, build, benchmarks, HTTP ou serviços. Não houve commit, push ou PR. A comparação é de referência com HTML/CSS: não comprova renderização em navegador. Validar manualmente /home em 320/360/390 px, temas, nomes/códigos longos, rolagem, favoritos e detalhes. Confirmar visualmente que a nova faixa substitui os cards anteriores, sem afetar Buscar ou outras páginas.
