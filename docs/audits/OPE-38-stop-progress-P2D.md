# Open Transit — OPE-38 P2D — Timeline por projeção

## Contrato e limite observado

Leitura do VehicleProgressService e VehicleProgressRepository Laravel, sem HTTP ou execução do backend. O envelope permanece data/contract_version/mode/source/status/reason/vehicles. upcoming_stops usa stop_id textual GTFS (não a PK numérica id de previous_stop/next_stop), stop_sequence, stop_name, distance_remaining_m e progress_fraction. Strings com zeros iniciais são preservadas. null, ausência e [] continuam distintos, sem defaults zero. Sequências fora de ordem e distâncias/frações inválidas são rejeitadas.

**Lacuna no código acessível:** upcoming_stops possui progress_fraction, mas previous_stop e next_stop são copiados dos objetos de projeção do repositório, que ainda não incluem essa propriedade. O schema aceita a propriedade opcional quando for enviada; não a fabrica nem deriva distância/geometria para suprir sua ausência. Assim, a posição proporcional do ícone depende de o payload efetivo fornecer as frações de ambas as paradas. A resposta real não foi consultada nesta fase.

## Apresentação

A seleção de veículo, fonte, linha, feed e pattern continua validada pelo estado existente. O segmento exige previous_stop e next_stop correspondentes a ocorrências adjacentes do pattern oficial (id, gtfs_stop_id e pattern_sequence). Quando as três frações estão disponíveis, a posição é clamp((vehicle - previous)/(next - previous), 0, 1), somente se o denominador for positivo. Ausência, valores inválidos ou denominador zero ocultam o ícone. Nenhuma distância geográfica é recalculada.

Parada anterior é rotulada como anterior na projeção; não como atendida. O ícone reutiliza IconComponent, sobre o trilho, sem prefixo. O trecho projetado é preenchido com token atual e o restante mantém trilho neutro. Não há animação contínua. Com provisional, posição é explicitamente estimada e a lista completa permanece acessível. Com associação operacional confirmada, a janela inclui também a parada anterior; o contador de restantes começa na próxima. O array oficial permanece intacto.

Distâncias usam exclusivamente distance_remaining_m dos itens vinculados por GTFS stop_id + stop_sequence. A primeira ocorrência deve coincidir com a próxima parada e as seguintes seguem o pattern, sem matching por nome. Ausência de upcoming_stops preserva somente a distância real da próxima parada já disponível no contrato anterior. Lista vazia não gera distâncias. GPS do passageiro permanece separado.

Resultados com timestamp igual ou anterior mantêm o último resultado da mesma identidade. Trocar segmento em observação nova reposiciona o ícone e as distâncias pelas novas ocorrências. Estados ambiguous/unavailable/stale ocultam a projeção. Polling, HTTP, autenticação, Leaflet, geometrias e seleção não foram modificados.

## Testes e validação

Preparados testes de nulos/vazios/IDs textuais/ordem e valores inválidos; normalização início/meio/fim e denominador zero; identidades incompatíveis; transição de segmento; provisório e indisponibilidade; observações antigas e duplicadas; DOM anterior/ônibus/próxima, distâncias e accordions independentes preservados.

Nenhum teste, lint, build, benchmark, HTTP ou serviço foi executado. Pendentes suíte e inspeção manual mobile/temas, além da confirmação do payload real com progress_fraction em previous_stop e next_stop. Não houve alteração de budgets, commit, push ou PR.
