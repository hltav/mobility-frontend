# Open Transit — OPE-38 — Refinamento de detalhes da linha

## Escopo e estado observado

Refino de `/lines/:id`, sobre alterações locais P3.2/P3.3 ainda não commitadas. Branch `feature/OPE-38-mapa-ao-vivo-interativo`. Backend, contratos, configuração de prévia e polling de 10 segundos preservados. Não foram executados testes, lint, build, benchmarks, serviços ou HTTP. Não houve commit ou publicação.

O card técnico da fonte foi removido dos templates compacto e expandido. A integração continua com sua restrição de ambiente existente. O seletor de percurso permanece identificado por origem/destino ou headsign recebidos, sem IDs técnicos visíveis.

O cabeçalho preserva código, nome e extremos declarados da linha, contador de veículos e horário da última consulta. Foram removidos os blocos Origem SPTrans e Ida/Volta. O horário da consulta não é tratado como horário de observação de um veículo.

## Seleção e apresentação

Cada veículo usa um botão com altura mínima de 48 px, prefixo, estado resumido e idade da observação, quando disponível. A seleção usa prefixo, atributo aria-pressed, contraste e indicação visual. O movimento é inferido somente de velocidade presente; sem velocidade, status stopped é respeitado e o default legado moving é exibido como Localizado. Não se inventa movimento a partir do default do schema.

MapComponent oferece entrada opcional selectedBusPrefix e saída selectedBusChange. Sem essa entrada, sua seleção permanece local, preservando outros consumidores. A página compartilha o prefixo entre mapa compacto, expandido, lista e contexto do percurso. A seleção programática não ecoa eventos; destruir o mapa expandido não encerra a seleção da página. Uma seleção nova revela o marcador, abre o popup e preserva a âncora, área de toque e ícone existentes. Atualizações GPS mantêm os marcadores e não recentralizam o mapa. A remoção do veículo, troca de linha ou ação de encerrar limpa a seleção.

As paradas formam uma timeline neutra com trilho, pontos, início/fim e posição ordinal na lista. A ordem oficial e ocorrências repetidas permanecem intactas. O ônibus selecionado aparece no contexto da timeline, sem atribuição artificial a uma parada.

## Limites de confiança

Os schemas disponíveis não contêm vínculo veículo–journey pattern, sequência de parada atual/próxima ou progresso confirmado. Por isso não se exibem checks de paradas percorridas, trecho atual ou próxima parada, nem matching por proximidade. Esses estados dependem de confirmação e contrato do backend. A seleção do percurso não confirma sentido individual do veículo. Publicação/matching operacional continuam pendentes conforme o contrato existente.

## Testes preparados e validação pendente

Testes de página cobrem ausência de termos técnicos, sincronização entre lista e ambos os mapas, limpeza, preservação da seleção em atualizações e troca de percurso, ordem das paradas e ausência de progresso fictício. Testes Leaflet cobrem seleção controlada em ambos os tamanhos, popup, destaque, ausência de eco, ausência de movimentos em polling, isolamento de instâncias e destruição.

Validação manual pendente: suíte Angular, lint/build quando autorizados pelo mantenedor e inspeção visual em 320/360/390 px, temas claro/escuro, teclado, zoom de texto e diálogo expandido. Nenhuma captura ou aprovação visual nova é afirmada. A imagem de referência mencionada não estava anexada nesta etapa.
