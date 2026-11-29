# Open Transit — Redesign 2026 — Fase 2/7

Referência estética: prototipo-angular.txt, seções Carrossel Horizontal de Veículos/Card Único de Telemetria, e capturas 07/08, lidas na pasta de referência da Área de Trabalho. Nenhum mock, ETA, mapa SVG, coordenada ou dado do protótipo foi importado.

## Entrega

A lista real validBuses usa o mesmo track por prefixo e os mesmos toggleBus/selectedBusPrefix. Agora é um carrossel com cartões de 112 px, área de seleção clara, overflow-x auto, scrollbar oculta e rolagem nativa por toque/touchpad/Shift+roda. O grupo e os botões recebem foco por teclado; Tab mantém o cartão focado visível. Atualizações preservam o contêiner e os nós por identidade, sem seleção arbitrária ou requisições por cartão. Estado vazio, carregamento e erro mantidos.

VehicleTelemetryComponent foi extraído da apresentação inline para isolar o card, sem serviços/assinaturas/estado operacional próprios. Recebe o ônibus selecionado, estado conservador de movimento, apresentação existente do Stop Progress, distância validada e horário real da observação. Emite somente o encerramento da seleção para selectBus(null). Todo o estado continua em LineDetailsComponent/LineStopProgress. O CSS próprio pertence a essa responsabilidade visual; não é um conjunto de estilos globais.

Distância aparece apenas quando a apresentação validada permite, formatada pelo displayStopDistance existente em pt-BR. Observação usa observed_at do GPS existente. GPS sem velocidade/estado explícito de parada continua Localizado; provisional não vira confirmação operacional. Loading, erro de autorização/contrato e observação desatualizada permanecem visíveis. Sem seleção, não há telemetria.

ETA não existe no contrato atual: cartões e telemetria reservam espaço com “— min”, identificado por aria-label/title como previsão indisponível. Nenhuma previsão é derivada de distância, GPS ou horário da consulta.

Temas/tokens globais, Fase 1, Leaflet, Journey Patterns, Stop Progress, cadência de polling e timeline não foram alterados. A folha principal da página ficou com 7.814 bytes de fonte (antes: 7.982); o card tem folha própria pequena. Budgets não foram alterados; build não foi executado.

## Testes preparados e pendências

Integração da página cobre múltiplos cartões, vazio, seleção mapa/carrossel, desmarcação, preservação de DOM/scroll em refresh GPS, chamadas limitadas, distância 1.147 m derivada do valor real da fixture, observação, ETA indisponível, GPS sem movimento inferido e loading/erro de autorização. Mantidos testes de desaparecimento/troca, polling, seleção e timeline. Fixtures somente em testes.

Não foram executados testes, lint, build, benchmarks, HTTP ou serviços. Pendente suíte completa e inspeção em 320/360/390 px nos temas, nomes/prefixos longos, rolagem com mouse/teclado/toque e observações stale/ambiguous/unavailable com API real. Sem commit, push ou PR. Fase 3 não iniciada.
