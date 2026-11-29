# Open Transit — mapa operacional da Home

## Contratos inspecionados

OPE-38 consultada no Linear Open Transit. Inspeção estática de `mobility_project/docs/OPE-38-BACKEND-CONTRACTS.md`, rotas Laravel, BusController e LineService; backend somente em leitura. Não foram consultadas APIs.

- `GET /api/lines`: cadastro de linhas; não é uma frota regional.
- `GET /api/v1/lines/{id}/journey-patterns`: patterns operacionais com publicação ativa e matching confirmado. Geometria e paradas vêm do GTFS. Não contém previsão de chegada, frequência nem posição dos veículos.
- `GET /api/lines/{id}/buses`: posições da linha pelo ID interno, que o Laravel resolve para SPTrans. Não associa cada ônibus a um pattern/variante.
- `GET /api/lines/nearby`: linhas próximas de um endereço; GPS usa o fluxo existente de geocodificação reversa. Não é uma busca de veículos regionais.

O documento backend registra ausência de publicação/matching na referência 8000-1. Isso é histórico, não comprova o estado atual do servidor. A prévia local não autoriza inferir a associação operacional.

## Código preparado

A Home seleciona uma das linhas visíveis com ID interno válido. Favoritos reais têm prioridade entre candidatos; a ação Favoritas no mapa troca a lista pelas linhas recebidas de FavoritesService. O link de gestão de favoritos e a navegação de detalhes permanecem.

HomeLineMap consulta apenas Journey Patterns operacional, uma vez por seleção, e posições da mesma linha imediatamente e a cada dez segundos. Requisições lentas não se sobrepõem; trocar linha, limpar seleção ou destruir a Home cancela solicitações e polling. Falhas das posições limpam marcadores e são apresentadas, com recuperação no próximo ciclo. Falha GTFS não impede posições; indisponibilidade operacional não aciona preview, OSRM ou retas.

MapComponent existente recebe journeyMode, pattern, linha do popup e posições. Nenhum código Leaflet, /map ou /lines/:id foi editado. Somente um pattern aparece; múltiplas variantes podem ser escolhidas explicitamente. A interface informa que o pattern mostrado não identifica a variante de cada veículo. Destino/origem do card selecionado são enriquecidos somente pelo pattern confirmado. ETA, frequência e horário de chegada permanecem indisponíveis sem fonte apropriada.

Com GPS, posições da linha selecionada são filtradas pelo fix real em 500/1000 m. Sem GPS, aparecem as posições dessa linha sem alegação de proximidade. Não se reivindica cobertura regional, descoberta de todas as linhas da região ou priorização por frequência de uso. Falta contrato para essas funcionalidades e não foi criado histórico de localização/uso.

RealtimeService ganhou validação estrita opt-in para a Home: envelope data array, DTOs de posições e coordenadas válidas. Resposta inválida vira erro; coleção vazia explícita permanece válida. Chamadores existentes conservam seu comportamento.

## Evidências e pendências

Testes preparados para polling de dez segundos, ausência de sobreposição, cancelamento, destruição, GTFS indisponível, recuperação HTTP, troca de variantes, bindings da Home, favoritos, filtro GPS e rejeição de payload inválido. Fixtures explícitas em testes; mapa substituído nos testes Home não comprova Leaflet real. Teste de isolamento de sessão atualizado para as novas leituras autenticadas.

Sem execução de testes, lint, build, servidores, benchmarks ou HTTP de medição. Validar manualmente com API autorizada: linha com matching/publicação ativos; shape e paradas; posições e seus timestamps; troca de linha/variante; falhas e recuperação; GPS autorizado/negado; 320/360/390 px e temas. Não foram feitos commit, push, PR, publicação GTFS, sincronização ou alteração de backend.
