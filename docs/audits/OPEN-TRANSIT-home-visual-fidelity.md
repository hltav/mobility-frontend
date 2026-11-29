# Open Transit — comparação visual da Home

## Registro anterior às alterações desta fase

Branch feature/OPE-38-mapa-ao-vivo-interativo. home01.png e home02.png foram abertas visualmente a partir da Área de trabalho do mantenedor. A captura atual citada no prompt não está anexada no contexto acessível; download.png foi inspecionado e é uma referência antiga de timeline de ônibus, não a Home. Não foi usado como referência para este redesign. Comparação da implementação atual baseada no template e CSS, sem navegador, HTTP ou execução. Medidas da referência são aproximadas pela composição apresentada; a imagem exportada está escalada.

| Elemento       | Referência observada                                             | Estado do código antes de editar                                             | Ajuste pretendido                                                                                                 |
| -------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Cabeçalho      | Saudação/localização em duas linhas, avatar e controles pequenos | Mínimo de 52 px, padding vertical 8 px, avatar 32 px                         | Mínimo 44 px, padding 5 px, avatar 28 px                                                                          |
| Busca          | Duas linhas compactas em card único, botão à direita             | Campos 40 px, botão 80 px, padding 6 px: cerca de 94 px com borda            | Campos 32 px, botão 64 px, padding 4 px: cerca de 74 px                                                           |
| Intervalos     | Seções próximas, mapa seguido imediatamente pela lista           | Gap de 10 px, padding superior 8 px e nota longa entre mapa/lista            | Gap de 6 px, padding superior 4 px e nota deslocada abaixo da lista, sem remover informação                       |
| Chips          | Baixos e discretos                                               | Mínimo de 36 px, padding 4 × 9 px                                            | Mínimo de 28 px, padding 3 × 8 px, mantendo todos os atalhos                                                      |
| Mapa           | Retângulo central dominante com controles discretos              | Leaflet explícito 252 px, contêiner 254 px                                   | Preservar dimensões, inputs, GPS e zoom; compactar apenas apresentação de ícones                                  |
| Linhas         | Linhas compactas e pouco texto secundário                        | LineCard compartilhado: mínimo 52 px, padding 7 × 10 px, código mínimo 36 px | Somente Home: mínimo 44 px, padding 4 × 8 px, código 30 px, tipografia 11/9 px                                    |
| Origem/destino | Informação resumida, sem duplicar percurso                       | Nome seguido sempre da origem/destino                                        | Omitir somente texto literalmente redundante quando o nome já contém ambos os extremos; dados e ações preservados |
| BottomNav      | Base da experiência mobile                                       | Componente e moldura OPE-37 existentes                                       | Nenhuma alteração; reduzir consumo vertical da Home antes da navegação                                            |

Nenhuma cor, token, ThemeService, ThemeSwitcher, MapComponent, /map ou /lines/:id será alterado. Cards compartilhados receberão ajustes de dimensão por seletor descendente estritamente limitado ao host da Home. Não há mudança global de LineCard.

### Proporção do mapa — decisão antes de alterar a altura

As duas referências apresentam variação de altura do mapa em relação à largura útil. A altura numérica será ajustada de 252 para 280 px (contêiner de 282 px com bordas) para aproximar o retângulo central na faixa 320–390 px, sem reintroduzir alturas percentuais nem alterar enquadramento/GPS. Os espaços economizados no cabeçalho, busca, chips e cards compensam esse aumento. A validação de proporção final depende de comparação renderizada pelo mantenedor.

## Resultado da unidade

Os ajustes de cabeçalho, busca, chips e lista foram aplicados apenas à Home. MapComponent permanece intacto, com input numérico de 280 px na Home; o contêiner permanece dimensionado com as bordas. GPS, raio, popups, zoom e dados existentes não foram removidos. A nota de contexto foi movida para após a lista, sem esconder informações. Atalhos, filtros, busca, favoritos e navegação permanecem disponíveis.

Os seletores de densidade do LineCard usam `:host ::ng-deep .home-line-list`, pois os nós internos pertencem ao componente compartilhado e não seriam atingidos por um seletor encapsulado comum. A presença obrigatória do host Home evita efeito em outros consumidores. Nenhuma regra global ou fonte do LineCard foi alterada. O texto secundário do percurso é omitido apenas quando o nome já contém os dois extremos completos, com comparação normalizada, limites de palavras e ocorrências sem sobreposição; destinos diferentes e linhas circulares não são ocultados por essa regra.

Testes preparados: dados e navegação dos cards compactos, favoritar e abrir favoritos pelo botão existente, duplicação conservadora do percurso, preservação da nota após a lista. Cobertura anterior de busca, GPS autorizado/negado, filtro, altura numérica do Leaflet, fonte indisponível e temas mantida. Nenhum teste foi executado.

## Validação pendente

Nenhum teste, lint, build, benchmark, HTTP ou serviço executado. Sem commit, push, PR ou troca de branch. A revisão de fonte não comprova composição renderizada. Validar /home em 320/360/390 px, moldura desktop OPE-37, claro/escuro/sistema, teclado virtual e zoom de texto, rolagem horizontal dos chips e vertical da página, foco, favoritos, navegação e mapa antes/depois do GPS. Confirmar comparação visual com a captura atual do mantenedor e ambas as referências, incluindo BottomNav visível e ausência de barras/overflow horizontal. Nenhum resultado de aprovação visual é afirmado nesta fase.

Revisão estática final: as declarações de cor de HomeComponent foram comparadas com a cópia anterior à fase e permaneceram idênticas. git diff --check não apontou problemas. Isso não é execução de testes nem aprovação visual.
