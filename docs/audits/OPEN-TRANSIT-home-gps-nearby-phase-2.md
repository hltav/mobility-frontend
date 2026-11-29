# Open Transit — Home GPS e veículos próximos — Fase 2

## Diagnóstico observado em código

Home fornecia somente centro de mapa, sem `[buses]`, e não consumia RealtimeService. BusLinesService.getAll normaliza linhas de cadastro: normalizeBusLine não transporta posições para buses. findNearby consulta linhas próximas de um endereço, não veículos próximos do passageiro. Não se pode derivar presença de ônibus pela distância de uma linha/terminal.

Inspeção somente em leitura de mobility_project/mobility_backend/routes/api.php, LineController, BusController, LineService e mobility_processor/internal/api/handler.go:

- Laravel possui GET /api/lines/{lineId}/buses, autenticado, com posições apenas da linha interna indicada. LineService resolve seu sptrans_id antes de consultar o processor.
- GET /api/lines/{id} também pode trazer ônibus dessa única linha. Não fornece frota regional.
- GET /api/lines/nearby usa address/radius_km e retorna origem geocodificada e linhas, não uma coleção regional de posições de veículos.
- O processor expõe GET /buses/{sptrans_id}; suas rotas nearby são proximidade de linhas/paradas, não um contrato de veículos da região para o frontend. Não há chamada direta ao processor nesta entrega.
- /map e /lines/:id consultam posições por linha e atualizam a cada dez segundos. Nenhuma dessas páginas, seu polling ou MapComponent foram editados.

Não foi identificado endpoint regional adequado no contrato frontend ou nas rotas locais auditadas. Isso é evidência estática, não uma consulta ao servidor. Não se consultaram todas as linhas nem se usaram buses fictícios em runtime.

## Implementação

Geolocalização somente por ação do usuário, via getCurrentPosition existente. browserLocationFix verifica latitude/longitude finitas dentro dos limites e accuracy finita não negativa. Coordenadas e precisão não são registradas nem persistidas. Permissão negada e indisponibilidade continuam oferecendo endereço manual; fix inválido encerra loading e não dispara geocodificação.

O ponto GPS é entregue a userPoint no MapComponent existente. A região GPS conserva a instância local do mapa quando chegam linhas, snapshots ou mudança de raio. Nenhum watchPosition, envio por movimento, novo polling ou intervalo foi adicionado. O resultado de geocodificação não substitui o fix GPS. Atualizar posições não recria o ponto do passageiro nem força centralização; Recentralizar usa uma nova referência da última posição aceita, sem HTTP. O botão GPS permite obter uma posição nova explicitamente. A precisão é exibida em metros e há indicação de imprecisão quando supera o raio escolhido.

Estado interno RegionalVehicleSnapshot distingue unavailable de available com coleção RealTimeBus já validada. Não é DTO HTTP nem contrato publicado. O estado inicial de produção é unavailable; nenhum adaptador fictício o converte em sucesso. O binding `[buses]` usa somente o resultado filtrado. A alimentação desse estado é uma preparação para integrar um futuro contrato real, não uma fonte implementada de posições regionais.

Raio inicial de 1000 m, opção 500 m. Distância por Haversine com raio terrestre médio 6371008,8 m, calculada em relação ao fix GPS, não à origem geocodificada da lista de linhas. Limite inclusivo com tolerância numérica de um micrômetro; não promete precisão maior que o GPS. Coordenadas inválidas são excluídas. Prefixo mantém identidade, com deduplicação pela observação mais recente quando informada. A sequência não é reordenada e os objetos originais seguem para o Leaflet. Não se inferem velocidade, sentido, parada atual ou associação com GTFS.

## Dependência do backend — ainda não implementada

É necessário acordar uma fonte regional única no Laravel (endpoint novo ou extensão explícita de contrato existente), antes de criar URL ou schema HTTP no Angular. Requisitos para a negociação:

- Seleção por coordenadas e raio validado de 500/1000 m, sem fan-out de uma consulta por linha no navegador.
- Coleção de posições com identidade estável, coordenadas reais e horário de observação quando conhecido; envelope, vazio, erro, indisponibilidade e cobertura claramente definidos.
- Associação confiável por veículo ao ID interno/código da linha para agrupamento; RealTimeBus atual não contém essa associação. Preservar distinção entre ID operacional e SPTrans.
- Origem, atualidade/cache, limites/paginação e política de autorização definidos, permitindo uma cadência única coerente com os dez segundos atuais e cancelamento de respostas obsoletas.

Não se prescrevem endpoint, campos JSON ou permissões que ainda não existem. O adaptador futuro deverá usar HttpClient/autenticação existentes e validar o contrato real com Zod antes de produzir RegionalVehicleSnapshot. Agrupamento por linha, polling regional e comprovação dos marcadores reais permanecem pendentes.

## Diretriz visual incremental

Referências: home01.png e home02.png da Área de trabalho do mantenedor, já inspecionadas na Fase 1. Paleta existente obrigatória: não alterar tokens CSS, fundo, texto, destaque, seleção, ThemeService, ThemeSwitcher ou preferências claro/escuro/sistema. Esta entrega acrescenta controles compactos de raio e precisão com bordas/tamanhos, sem modificar cores existentes.

Para fases futuras: extrair padrões de cabeçalho compacto com saudação/ações, controles de tema, notificações explicitamente indisponíveis quando não implementadas, busca única, cards densos e scroll acessível sem barras. Aplicar por página, com validação e autorização de escopo; não realizar redesign global nem copiar identidade externa. Nenhuma mudança em /map, /lines/:id, shell ou estilos globais nesta fase.

## Testes preparados e limites

- GPS autorizado/negado, coordenadas/precisão inválidas, origem manual preservada e ausência de solicitação automática ao abrir Home.
- Haversine, simetria, linha de data, distâncias conhecidas, limites inclusivos de 500/1000 m, dentro/fora do raio, deduplicação e ausência de mutação.
- Fonte indisponível distinta de vazio real, troca de raio sem HTTP, atualização de snapshots preservando instância do mapa e userPoint, recentralização explícita sem HTTP.
- Testes Leaflet existentes continuam cobrindo atualização de marcadores por prefixo, seleção e popups. Não foram removidos nem executados. Home usa mapa substituído nos testes unitários; isso não comprova Leaflet real ou integração regional.

Não foram executados testes, lint, build, benchmarks, HTTP, serviços ou containers. Sem commit, push, PR ou mudança de branch. Validação manual de GPS, precisão, arraste seguido de atualização, recentralização, mobile, temas e ausência de regressões continua pendente. Veículos regionais reais ainda dependem do backend.
