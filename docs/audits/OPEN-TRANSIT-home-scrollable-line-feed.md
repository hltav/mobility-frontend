# Open Transit — feed de linhas da Home

## Implementação

O feed usa os cards horizontais existentes, sem truncar a coleção a três ou cinco registros. max-height de 344 px corresponde aproximadamente a cinco cards de 64 px com quatro gaps de 6 px; a altura permanece natural para listas menores. overflow-y:auto habilita a rolagem quando necessária. scrollbar-width:none, -ms-overflow-style:none e ::-webkit-scrollbar com display:none mantêm a barra invisível em mobile e desktop, inclusive durante o gesto. Não foi adicionado indicador de hover. overflow-x:hidden limita somente o transbordamento horizontal do painel, sem impedir a rolagem vertical. A Home conserva seu scroll principal.

O contêiner tem tabindex=0, role=region, nome associado ao cabeçalho existente e foco visível. Não há listeners que interceptem teclado, toque ou roda do mouse. Cabeçalho e contador ficam fora da área rolável; o contador acompanha a coleção filtrada e deduplicada.

Para alimentar o feed com registros reais, a consulta única já existente de catálogo solicita per_page=30 em vez de 3; não houve mudança de endpoint, serviço HTTP ou consulta por marcador. O resultado de proximidade também deixa de ser truncado na apresentação. Não há paginação automática ou requisições no evento de scroll. A coleção renderiza integralmente os registros recebidos; o lote inicial de 30 não equivale a descobrir todo o banco.

Uma coleção derivada mapLines mantém o recorte anterior de três linhas para o seletor, contexto e fontes do mapa. Os serviços de GTFS, veículos e polling não foram alterados. Expandir o feed não aumenta o conjunto consultado por linha. O filtro local pode alterar esse conjunto de três, como já ocorria antes; rolar o painel não o altera.

Identidade estável usa database_id, sptrans_id ou id de apresentação em namespaces distintos. Registros operacionais duplicados são unificados; sentidos com IDs internos diferentes continuam separados, mesmo com o mesmo código comercial. @for rastreia essa identidade. Atualizações de posições ou dos objetos da coleção não recriam o painel nem atribuem scrollTop; a ancoragem natural do navegador permanece ativa.

## Mensagens abaixo do mapa

Removido do template o bloco home-line-map-status, incluindo diagnóstico de publicação/matching, cadência de atualização, explicações técnicas e seu botão de retry. Os estados e mensagens continuam em HomeLineMap/HomeAvailableVehicles para manutenção; não foram modificados. O seletor passa a usar o rótulo Percurso.

O contador real de ônibus permanece compacto na legenda do mapa quando as posições terminaram de carregar sem erros. Não há bloco vazio no lugar do status removido. Controles funcionais de raio/GPS e precisão autorizada permanecem. O mapa, shapes, paradas, marcadores, popups e polling foram preservados.

## Testes preparados e limites

- Três, vinte e trinta registros: coleção completa, contador, região acessível e limite separado de três fontes de veículos.
- Scroll não dispara consultas adicionais.
- Instância do painel, identidade dos cards e scrollTop preservados com atualizações de veículos e coleção.
- Deduplicação operacional e sentidos distintos com mesmo código.
- Ausência das mensagens técnicas no DOM, conservação do diagnóstico interno e do mapa.
- Testes existentes de filtros, favoritos, busca e navegação preservados; fixtures antigas receberam IDs operacionais distintos quando representam linhas distintas.

Testes não foram executados. Os testes de DOM não medem scrollHeight/clientHeight reais: validar manualmente em 320/360/390 px, zoom de texto, três itens sem scroll desnecessário e vinte/trinta itens com toque, roda, touchpad, setas e Page Down, sempre sem scrollbar visível. Nenhum teste, lint, build, benchmark, HTTP ou serviço foi executado. Não foram feitos commit, push ou PR. Budgets, cores globais, backend e outras páginas permanecem intactos.
