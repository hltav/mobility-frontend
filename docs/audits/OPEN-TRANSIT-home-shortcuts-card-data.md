# Open Transit — Home, atalhos, dados dos cards e tema compacto

## Alterações da fase

Referências home01.png e home02.png da Área de trabalho abertas visualmente. Espaço entre cabeçalho e busca passa de 4 para 10 px pelo padding superior da área de conteúdo, sem aumentar a altura do cabeçalho. Chips passam de 28 para 26 px, raio de 20 para 10 px e padding vertical de 3 para 2 px, mantendo bordas/tokens e espaçamento horizontal de 6 px. Isso compensa parte dos 6 px acrescentados no topo. Atalhos reais de paradas, proximidade e favoritos permanecem funcionais e roláveis horizontalmente. Nenhum local salvo foi inventado.

Cards mantêm a variante iconLeading exclusiva da Home: ícone quadrado, código/nome, percurso secundário, dados opcionais à direita, favorito e seta. LineCardPresentation é modelo de apresentação separado do BusLine/DTO, com campos opcionais. O mapa linePresentations da Home usa somente IDs internos de linha e inicia vazio; nenhum valor de exemplo é injetado em runtime.

| Campo de apresentação | Significado e exigência                                                                       | Fonte atual na Home                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| nextArrival           | Minutos de previsão, identificados como Prev., com fonte não vazia                            | Não disponível; integração futura depende de previsão confiável e associação à parada/linha                         |
| distance              | Metros, sujeito vehicle/stop e referência geográfica explícita, além da fonte                 | Não preenchido. distance_km de linha próxima não é distância de um ônibus/parada e não foi reaproveitado como tal   |
| time                  | ISO com timezone e tipo observado ou previsto; valores recebem Obs./Prev. e datetime original | Não preenchido por linha; observed_at existe em veículos, mas requer associação confiável antes de alimentar o card |
| frequency             | Intervalo positivo informado por fonte identificada                                           | Não disponível; não se deduz frequência das posições GPS ou da quantidade de veículos                               |

Sem dados, campos são omitidos: não há coleção de — min/— m, zeros ou horário atual. Valores não finitos, referências/fonte vazias e horários inválidos são omitidos. São modelos internos tipados, não esquemas HTTP inventados. O adaptador de dados futuro deverá validar o contrato real com Zod antes de preenchê-los. A área reserva espaço discreto e flexibiliza texto; em 320 px a reserva vazia é removida para priorizar nome e código. Não há chamadas por linha, marcador ou atualização artificial de previsão.

## Tema e notificações

Somente a Home substitui a apresentação do ThemeSwitcher por um botão circular de 28 px com área de acionamento estendida. O ícone mostra claro, escuro ou sistema. Clique alterna claro/escuro a partir do tema efetivo; ThemeService continua responsável por persistência, listener do sistema e aplicação dos tokens. A descrição acessível aponta para Preferência de tema no rodapé, onde Usar tema do sistema continua selecionável por checkbox nativo, sem criar um segundo botão circular no cabeçalho. Notificações mantêm o sino no mesmo estilo/dimensões, como indicação não interativa explicitamente indisponível. Nenhum contador foi inventado.

ThemeService e ThemeSwitcher compartilhados não foram alterados. Os demais consumidores continuam com suas três opções de tema existentes. Paleta/tokens, BottomNav flutuante, MapComponent, GPS, busca, /map e /lines/:id preservados.

## Contrato futuro de locais salvos

Favoritos atuais são linhas, não endereços Casa/Trabalho. Antes de exibir locais como salvos, definir armazenamento real e uma entidade de apresentação com identidade estável, rótulo, categoria (casa/trabalho/recente/outro) e endereço ou coordenadas validadas. A seleção deverá preencher origem/destino ou iniciar busca por ação explícita. Recentes exigem origem real e política de ordenação/remoção; configuração precisa de formulário funcional. Isso é requisito futuro, não contrato de servidor publicado, endpoint criado ou dado persistido nesta fase.

## Testes preparados e validação pendente

Testes de Home foram ajustados para o botão único, alternância claro/escuro, persistência no serviço existente e seleção acessível de sistema, preservando expectativas anteriores de mapa e ausência de consultas extras. Testes do LineCard verificam dados opcionais fornecidos por fixtures explícitas, origem geográfica, observado versus previsto, limpeza dos dados e ausência de placeholders inventados. Testes anteriores de favoritos e navegação permanecem.

Não foram executados testes, lint, build, benchmarks, HTTP ou serviços. Sem commit, push, PR ou troca de branch. Validar manualmente em 320/360/390 px, temas, teclado/foco, opção sistema, header compacto, rolagem dos chips e métricas longas. Dados opcionais de teste não comprovam integração real ou fonte de previsão disponível.
