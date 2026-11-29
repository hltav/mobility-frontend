# Open Transit — OPE-38 — /map UX 1

> Registro histórico: este redesign foi rejeitado pelo mantenedor e removido seletivamente. Consulte [a restauração de /map](OPE-38-map-selective-restoration.md) para o estado posterior.

## Implementação

MapPageComponent mantém uma única instância do MapComponent/Leaflet. O cabeçalho foi compactado e o painel sobrepõe a parte inferior do mapa, dentro da área que o shell OPE-37 já reserva acima da navegação. BottomNav, shell de produção, estilos globais e integração GTFS não foram alterados.

MapBottomSheetComponent é um painel não modal com três estados: recolhido, intermediário e expandido. O estado inicial é intermediário. O indicador funciona como botão, alternando os estados. Setas para cima/baixo alteram um nível; Escape e fechar recolhem e devolvem foco ao indicador. Arraste vertical de pelo menos 30 px sobre o indicador altera um nível. A região de detalhes fica oculta no estado recolhido; a faixa de linhas permanece disponível. A atribuição OpenStreetMap também permanece visível acima do painel. A expansão mantém 116 px livres no topo da área do mapa para os controles de zoom. Em telas baixas há rolagem do painel. Alturas respeitam a área disponível do shell e safe areas, sem outra moldura desktop. Transições respeitam redução de movimento.

Os chips de veículos são horizontais e roláveis, com prefixo, velocidade somente quando recebida, estado stopped quando fornecido e Localizado para o default legado moving sem velocidade. Horário aparece somente com observed_at. Não há ETA, inferência de sentido, parada ou matching GPS–GTFS. Erros, filtros, seleção de linha, localização, atualização manual e polling de dez segundos são preservados. Não há endpoint ou requisição por veículo.

A API de seleção controlada já existente no MapComponent é reutilizada: prefixo selecionado fica no estado da página e conecta mapa e chips. Seleção pode ser encerrada clicando no chip selecionado ou fechando popup. Troca de linha ou desaparecimento do veículo limpa a seleção. Essa conexão não associa veículos a journey patterns. Matching, progresso e parada atual continuam dependendo do backend. Ajustes do enquadramento/popup à área obstruída pelo painel e eventual abertura automática do painel ao selecionar um marcador ficam para a próxima fase; a seleção básica por prefixo já está conectada.

## Evidências e limites

Testes preparados para três estados, fechamento, teclado e foco, faixa com dados reais simulados apenas nas fixtures de testes, vazio, seleção, permanência da mesma instância de mapa e ausência de novas consultas ao alternar painel. Teste de shell preserva navegação com cinco destinos em /map. Testes Leaflet existentes continuam cobrindo preservação de marcadores e popups.

Nenhum teste, lint, build, benchmark, HTTP ou serviço executado. Sem commit, push ou PR. A referência visual do segundo protótipo não estava anexada nesta etapa; o layout segue as diretrizes escritas, sem afirmar equivalência visual ao protótipo.

Validação manual pendente: /map em 320/360/390 px e orientação horizontal, temas claro/escuro/sistema, teclado virtual com filtros, zoom de texto, safe areas, gestos, recarga/offline e retorno da rede. Verificar zoom, atribuição do mapa, popup, navegação inferior e rolagem nos três estados. Não há evidência visual ou aprovação funcional nova.
