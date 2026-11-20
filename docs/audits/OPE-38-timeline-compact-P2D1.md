# Open Transit — OPE-38 — Timeline compacta e marcador integrado

Escopo: apresentação Angular de /lines/:id. O estado selecionado, StopProgressService, schema com frações opcionais das paradas, cálculo do segmento e polling já estavam conectados. A ausência anterior de progress_fraction nas paradas foi corrigida no backend em fase separada, validada pelo mantenedor. Nenhuma chamada HTTP ou validação de integração foi executada nesta fase.

O marcador deixa de ser um item separado da lista: fica no trilho do próprio item da parada anterior, entre os centros dos marcadores anterior/próximo. Topo do ícone e preenchimento usam a fração normalizada existente em porcentagem. A projeção provisória mantém descrição estimada; não afirma passagem, sentido confirmado ou ETA. Transição curta somente quando há nova posição, respeitando redução de movimento. Frações inválidas continuam ocultando o ícone. Não há slider.

Nomes são formatados apenas na apresentação, retirando exclusivamente o sufixo final B/C ou C/B separado por espaço. IDs, sequência e nome original ficam intactos; o nome completo permanece no atributo title e o nome visível completo no DOM, com truncamento visual. Nenhuma identidade usa o nome formatado.

Distâncias continuam vindas de upcoming_stops/contrato existente, vinculadas por GTFS e sequência. A apresentação arredonda metros, usa Intl.NumberFormat pt-BR e omite valores ausentes ou inválidos. A distância ocupa a mesma linha do nome, imediatamente antes do chevron, sem “pelo percurso”.

O resumo/popup de detalhes usa “Próxima parada: Nome” também para identificação provisória utilizável, por decisão explícita do mantenedor. confirmed continua falso nesses casos e a lista completa continua disponível. Estados ambiguous/unavailable/stale continuam sem próxima parada atual identificada. A timeline destaca o nome sem repetir o rótulo abaixo dele.

Testes preparados: sufixos finais versus siglas no meio, nomes/IDs originais preservados, metros pt-BR/ausência, ordem DOM distância-chevron, matching provisório sem promoção, exemplo de aproximadamente 81,7% em teste isolado e denominador negativo, além dos testes existentes de atualização, estados inválidos, transição e accordions. Dados do exemplo não entraram no runtime.

Sem testes, lint, build, benchmarks, HTTP, serviços ou commit/push/PR. Não foram alterados Leaflet, backend, cálculos geográficos, tokens ou budgets. Pendente validação manual visual em 320/360/390 px, temas, zoom de texto, teclado, seleção e polling com o novo payload real.
