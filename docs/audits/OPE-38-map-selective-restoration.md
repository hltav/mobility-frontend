# Open Transit — restauração seletiva de /map

## Escopo desta unidade

Solicitação do mantenedor: remover o redesign rejeitado de /map e preservar ônibus, ícones, popups, seleção e polling. Referência local: commit f07214e, anterior ao Bottom Sheet. O diff inicial dos quatro arquivos map-page.component._ continha o redesign recente; os três map-bottom-sheet.component._ eram não rastreados e pertenciam integralmente à mesma alteração.

Antes de remover, foi guardada uma cópia dos sete arquivos em `/tmp/open-transit-map-ux-rejected-l3cuc015`. Não se usou reset, restore, checkout, clean ou stash. Arquivos pessoais, docs/previews e alterações GTFS/detalhes anteriores foram preservados. O relatório OPE-38-map-ux-phase-1.md permanece como histórico da implementação posteriormente rejeitada, não como aprovação do layout.

## Alterações

- map-page.component.html e .css recuperam a composição anterior: cabeçalho, Leaflet, zoom, mensagens sobre o mapa e faixa de linhas abaixo dele. A diferença visual restante do CSS contra f07214e é a compatibilidade de ocultação das barras dos chips/filtros.
- map-page.component.ts deixa de importar/usar Bottom Sheet e remove estado/métodos exclusivos do painel. Mantém seleção por prefixo, limites válidos das coordenadas, descarte de seleção removida e polling de dez segundos.
- map-page.component.spec.ts remove somente testes do redesign rejeitado e prepara verificações do layout sem painel, seleção/desseleção, permanência do mapa, zoom, troca de linha, atualização do mesmo veículo e remoção. Testes operacionais anteriores permanecem.
- Os três map-bottom-sheet.component.\* foram removidos após inspeção e cópia recuperável, pois não são reutilizados por outra funcionalidade.
- styles.css oculta barras em html/body, que já tinham essa política, e no contêiner real .app-content, incluindo a especificidade da moldura desktop. Não altera overflow, altura, foco, tokens ou layout do shell. Rolagem horizontal dos chips e vertical dos filtros permanece habilitada, com scrollbar-width, -ms-overflow-style e pseudo-elemento WebKit.

MapComponent compartilhado, BottomNav e componentes de /lines/:id não foram editados nesta unidade. O teste de shell adicionado anteriormente continua conferindo os cinco destinos de navegação.

## Home — auditoria, sem início do redesign

Conforme a prioridade expressa no adendo e o limite da fase, a entrega termina na restauração segura. Nenhum arquivo HomeComponent foi modificado. Home já tem card de origem/destino, busca que navega para /search, ações de paradas, favoritos, getAll, findNearby e reverseGeocode em BusLinesService, geolocalização com permissão/erros e lista de até três linhas. Não há um serviço separado geocoding.service.ts. Proximidade não comprova atendimento ao destino.

O roteamento observado monta HomeComponent em /home; / é landing com guestGuard e redireciona usuários autenticados para /home. O roteamento e a OPE-37 foram preservados. A referência específica HOME COMPACTA — Primeiro contato não estava anexada nesta etapa; não se tratou docs/previews ou mocks antigos como substitutos autorizados. O mapa contextual, atalhos Casa/Trabalho/recentes com persistência real e a composição nova ficam para a fase seguinte, junto da confirmação da referência e do destino de rota.

## Validação preparada, não executada

Nenhum teste, lint, build, benchmark, HTTP ou serviço executado. Sem commit, push ou PR. Testes de página usam mapa substituído e dados de teste; não comprovam Leaflet real nem integração HTTP. A suíte Leaflet existente continua preparada para marcadores, popups, tamanhos e seleção.

Roteiro manual: /map em 320/360/390 px e na moldura desktop, claro/escuro, abertura de filtros, rolagem horizontal de linhas por toque/trackpad/teclado, zoom, popup, seleção, atualização aos dez segundos, API indisponível e retorno da rede. Em /home e /lines/:id, verificar que a estrutura anterior permanece e que a rolagem vertical por roda/toque/PageDown e foco via skip link continuam acessíveis, sem barras visíveis. Conferir ausência de overflow horizontal no documento e navegação inferior sem sobreposição. A ocultação CSS não substitui essa validação real.
