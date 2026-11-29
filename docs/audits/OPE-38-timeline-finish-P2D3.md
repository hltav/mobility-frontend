# Open Transit — OPE-38 P2D.3 — Acabamento da timeline

Alteração exclusivamente visual de /lines/:id. Espaço adicional do segmento reduzido de 64 para 28 px, preservando resumos com área mínima de 44 px. Removido o texto visível da posição projetada e seu CSS; role=img e aria-label estimado continuam no segmento. Ícone de 16 px, contêiner de 22 px, preenchimento primary e trilho border preservados. Topo e preenchimento continuam usando a mesma fração percentual. Transições de 180 ms e exceção prefers-reduced-motion mantidas. O resumo usa “Distância estimada”, sem alterar o valor fornecido pelo backend.

Testes DOM preparados: mesmo segmento anterior/próximo; posições de 30% e 80% no ícone e no preenchimento; atualização com observação nova; ausência de texto visível; descrição acessível preservada; accordions abertos e distâncias laterais mantidos. Teste de apresentação verifica “Distância estimada: 350 m” sem promoção da confiança provisória.

Regressão manual preparada, não executada:

1. Em /lines/:id, temas claro/escuro e larguras 320/360/390 px, selecionar veículo com projeção utilizável. Verificar ícone sobre o trilho, parcela azul e restante neutro, nomes e distâncias legíveis, accordion/dropdowns e rolagem funcional sem barra.
2. Com prefers-reduced-motion: reduce ativado, conferir transition: none no ícone e preenchimento. Com preferência normal, conferir a transição curta somente entre observações, sem movimento artificial contínuo.
3. Conferir a descrição estimada com leitor de tela, sem legenda visível ocupando espaço, e a manutenção da seleção durante polling.

Não foram executados testes, lint, build, benchmarks, HTTP ou serviços. Frações, schema, endpoints, polling, Leaflet, identidade, GTFS, cores globais e budgets não foram alterados. Alterações locais preservadas; sem commit, push ou PR.
