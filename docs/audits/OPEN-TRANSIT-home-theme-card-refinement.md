# Open Transit — Home: ação de tema e hierarquia dos cards

Referências `home01.png` e `home02.png` da Área de trabalho examinadas visualmente. Esta fase altera somente a apresentação do tema na Home e a variante `iconLeading` do card, utilizada pela Home. Não houve execução da aplicação nem captura de validação visual.

## Tema

O clique já alternava corretamente a partir de `ThemeService.isDark()`, mas o template apresentava o tema atual (e um monitor no modo sistema). O ícone agora representa a ação anunciada: lua para ativar escuro, sol para ativar claro. O modo sistema também usa o tema efetivo; sua seleção continua disponível em Preferência de tema no rodapé. Serviço, persistência e seletor das outras páginas foram preservados.

Não foi encontrado token dourado apropriado nos estilos de tema. A cor `#eab308` foi aplicada exclusivamente ao ícone do sol por binding local. Lua, botão, tokens e paleta global permanecem com as cores existentes.

## Cards e dados

Mantido o modelo `LineCardPresentation`, separado do DTO HTTP. Ícone quadrado, código em destaque, nome com título completo, percurso secundário, favorito e seta continuam presentes. Previsão e distância ocupam a coluna direita; horário observado/previsto e frequência ficam abaixo do nome. A referência geográfica da distância permanece visível, além da descrição acessível e fonte no título. Sem métricas, a coluna não é criada.

Em telas abaixo de 360 px, cards com métricas permitem o nome em duas linhas; a coluna direita limita-se a 76 px (96 px nos demais tamanhos). Não foram mudados o Leaflet, a BottomNav ou os layouts de `/map` e `/lines/:id`.

| Campo                         | Fonte efetiva na Home                                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Código, nome, origem, destino | Linhas reais normalizadas por `BusLinesService`                                                                                                                    |
| Favoritos e navegação         | Serviços e ID interno existentes                                                                                                                                   |
| Próxima chegada estimada      | Preparada em `nextArrival`; sem fonte integrada nesta Home                                                                                                         |
| Horário observado ou previsto | Preparado em `time`, com discriminante e ISO com timezone; ainda sem associação por linha nesta Home                                                               |
| Distância                     | Preparada em `distance`, com sujeito ônibus/parada, referência e fonte obrigatórios; distância de linha próxima não é reutilizada como distância de veículo/parada |
| Frequência                    | Preparada em `frequency`; depende de fonte confiável                                                                                                               |

O mapa de apresentação inicia vazio. Não há horários atuais artificiais, zeros de substituição, novos endpoints ou consultas por linha/ônibus. Os dados opcionais dos testes são fixtures explícitas e não comprovam integração de previsão. A integração futura depende do contrato real e de associação confiável a linha/parada/veículo.

## Testes preparados e validação pendente

- Home: lua/sol nos temas explícitos e nos dois temas efetivos do sistema; cor local do sol; descrições acessíveis; alternância e persistência; opção sistema preservada.
- Home: apresentação opcional por ID interno, remoção dos valores, preservação da instância do mapa e ausência de novas consultas.
- Card: coluna primária e informação secundária separadas; referência da distância; observado versus previsto; ausência de coluna vazia e valores inventados; favorito, navegação e variante anterior preservados.
- Modelo: distância mantém sujeito, referência visível e fonte; valores inválidos continuam omitidos.

Testes, lint, build, benchmarks, HTTP e serviços não foram executados. Preparação não equivale a aprovação da suíte. Validar manualmente em 320, 360 e 390 px, claro/escuro/sistema, nomes longos, métricas presentes/ausentes, foco e navegação. Não houve commit, push, PR ou mudança de branch; alterações locais anteriores foram preservadas.
