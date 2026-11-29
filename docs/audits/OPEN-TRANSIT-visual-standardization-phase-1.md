# Open Transit — padronização visual, fase 1

## Referências e limites

`~/Área de trabalho/home01.png` e `home02.png` foram abertas visualmente e são a referência exclusiva de composição: cabeçalho destacado com duas linhas compactas, controles discretos, cards densos, mapa central e navegação flutuante. Não se copia sua paleta. Também foram abertas sete capturas locais em `docs/previews`: home-mobile-dark, search-mobile-dark, map-mobile-dark, favorites-mobile-dark, profile-mobile-dark, details-mobile-dark e nearby-stops-mobile-dark. São capturas históricas com dados demonstrativos, não evidência do código atual ou de integração real. Nenhum arquivo dessas capturas foi alterado.

Auditoria por leitura de templates, estilos, imports e dependências. Branch confirmada: feature/OPE-38-mapa-ao-vivo-interativo, árvore com alterações locais anteriores preservadas. AGENTS.md, arquitetura, engenharia, contratos e auditoria dos componentes da Home consultados. A fase não executou aplicação, testes, lint, build, benchmarks, HTTP ou serviços; revisão estática não comprova fidelidade renderizada.

## Inventário real e dependências

| Página/componente          | Estado observado e harmonização necessária                                                                                                                                               | Dependências preservadas                                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| HomeComponent              | Referência aprovada. Cabeçalho próprio com avatar, título e localização; botão tema por ação, sino indisponível, chips e LineCard iconLeading. Não migrar para acomodar outras páginas.  | Auth, Theme, BusLines, Favorites, Toast, Router, GPS, HomeLineMap, HomeAvailableVehicles, MapComponent     |
| SearchComponent            | Cabeçalho sticky com título de 20 px e topo de 24 px; busca e filtros dentro dele. Separar composição do título das ações de busca, sem alterar debounce/filtros.                        | BusLines, Favorites, Toast, Router, ActivatedRoute, ChangeDetectorRef; LineCard e ThemeSwitcher            |
| MapPageComponent           | Cabeçalho mínimo de 80 px; título de 17 px; ações de 36 px; filtros e faixa de linhas próprios. Migração deve preservar área protagonista do Leaflet.                                    | ActivatedRoute, BusLines, Realtime, polling, seleção, GPS, filtros, MapComponent                           |
| FavoritesComponent         | Cabeçalho próprio com padding superior 24 px, título 18 px; empty state centralizado com ícone 80 px; rows de 66 px. **Somente o cabeçalho foi migrado nesta fase.**                     | Favorites, Toast, Router; IDs de favorito e linha permanecem distintos                                     |
| ProfileComponent           | Avatar 62×64 px, título 18 px, resumo de conta, ThemeSwitcher e seleção de tema duplicada na seção de preferências. Preservar o perfil e PWA; harmonizar por composição.                 | Auth, Favorites, Theme, PwaService; dialogs e logout                                                       |
| LineDetailsComponent       | Toolbar separada do resumo da linha; voltar por callback, tema, favorito e informações. Não comprimir nem substituir mapa, seletor, lista de veículos ou paradas.                        | Router/ActivatedRoute, BusLines, Realtime, Favorites, Toast, LineJourneyPatterns, Theme, DOM, MapComponent |
| NearbyStopsComponent       | Toolbar com link de voltar 36 px, título 17 px, localização e raio abaixo; lista e dialogs próprios. Migração deve manter GPS, origem e recuperação.                                     | ActivatedRoute, StopsService, RouterLink, GPS, MapComponent                                                |
| AppComponent / AppShell    | Shell implementado no próprio AppComponent; classes por rota controlam navbar, BottomNav e conteúdo. Testes em app-shell.spec.ts. Moldura OPE-37 em device-shell.css. **Sem alteração.** | Router, Auth, Theme, PwaStatus, Toast, Navbar, BottomNav                                                   |
| BottomNavComponent         | Já compartilhado, flutuante, cinco destinos reais, ícones 19 px e células mínimas de 48 px. Reutilizar, não recriar.                                                                     | RouterLink/RouterLinkActive, IconComponent; modo preview existente                                         |
| ThemeSwitcherComponent     | Padrão existente com três opções explícitas. Ganhou variante compacta opt-in; padrão permanece igual nos demais consumidores.                                                            | ThemeService único, persistência e tema efetivo existentes                                                 |
| LineCardComponent          | Compact, iconLeading e modelo LineCardPresentation já disponíveis; outras páginas ainda têm listas próprias. Reusar variantes antes de propor novo card.                                 | BusLine e modelo de apresentação; eventos de favorito/detalhes pertencem ao consumidor                     |
| MapComponent compartilhado | Ícones, popups, tamanho responsivo, seleção, múltiplos contextos de linha e geometria GTFS. Fora da mudança visual desta fase.                                                           | Leaflet, Theme tokens, schemas e conversão de geometria; sem alterações                                    |

## Duplicações identificadas

- Sete cabeçalhos mantêm seus próprios h1/subtítulo, flex, padding, borda, superfície e safe area. Títulos variam de 14 a 20 px, com alturas/paddings incompatíveis.
- Home usa ação de tema; demais páginas usam seletor de três ícones. Perfil repete a preferência no cabeçalho e no conteúdo. Estado e persistência já são centralizados em ThemeService: não criar outro serviço.
- Voltar é link em Paradas e callback em Detalhes. O padrão visual pode ser comum, mas a decisão de navegação deve permanecer na página.
- `.search-empty`, `.favorites-empty`, `.favorites-message`, `.nearby-state`, `.map-empty` e `.details-state` repetem mensagens, margens, cores e ações. Favoritos usa centralização automática e ícone de 80 px, gerando bastante espaço vazio. Não foram alterados nesta fase.
- Cards compactos compartilhados convivem com `.favorite-row`, rows de paradas, veículos e menus do perfil. Nem todas são entidades equivalentes: não unificar ações de domínio num único card genérico.
- Ícones de cabeçalho variam de 14 a 20 px; toques de 26/32/36 px coexistem com 44 px. Bordas/raios de 12/14/16/17/20/24 px são repetidos por página.
- Regras de ocultação de scrollbar já existem no contêiner app-content e na Home; device-shell define sua própria rolagem. Reutilizar o fluxo atual e não criar outro scroll vertical em cada página.

## Padrão compartilhado e contratos

### PageHeaderComponent — implementado

Componente de apresentação sem serviços HTTP, estado de sessão ou navegação implícita. Entradas: title e titleId obrigatórios; subtitle opcional; backHref opcional para RouterLink; backButton para callback; backLabel acessível; notificationsUnavailable opt-in. Saída backRequested delega a ação à página. Slots page-leading e page-actions permitem identidade e ações existentes, sem recriar avatar ou serviço de notificações. O sino indisponível é um span descritivo, nunca botão inerte; Favoritos não o ativa.

Superfície com tokens existentes, margens laterais 12 px e topo 8 px/safe area, raio 18 px, padding 6×8 px, mínimo 56 px; título 14 px/800 e subtítulo 10 px. Textos podem quebrar e o contêiner tem min-width zero. Voltar tem alvo mínimo 44 px e foco visível. Não há altura fixa, nova rolagem, overflow hidden no documento ou mudança de fonte/paleta.

### ThemeSwitcher compacto — implementado por variante

compact=false conserva as três opções existentes. compact=true apresenta ação principal circular: lua no tema efetivo claro e sol no escuro, inclusive em sistema. Sol reutiliza o dourado local #eab308 já aprovado na Home; tokens não são alterados. Área de toque 44 px e círculo visual 30 px. Menu nativo details/summary com alvo 44 px mantém claro/escuro/sistema, aria-pressed, persistência e devolução de foco ao fechar; Escape fecha o menu. Nenhuma implementação de ThemeService ou da Home foi modificada.

### Padrões definidos para fases seguintes, ainda não implementados

- Seção: title/titleId obrigatórios, subtitle opcional e slot de ações; h2 dentro da seção, sem novo scroll, gap 8 px e tipografia compacta. Criar componente apenas ao migrar ao menos dois usos equivalentes.
- Empty state: title/description e ícone opcionais, variante empty/error/loading com semântica distinta, slot de recuperação real; ícone 28–32 px, padding 16 px e nenhuma min-height de viewport ou centralização com margem automática. Manter vazio diferente de erro e indisponibilidade.
- Cards: primeiro reutilizar LineCard compact/iconLeading e seus eventos. Informações de transporte opcionais somente com fonte confiável. Menus, paradas e veículos mantêm contratos próprios; padronizar densidade visual sem convertê-los artificialmente em linhas.

## Alteração incremental e regressões

Favoritos é o único consumidor migrado: título/subtítulo/aria-labelledby preservados; import de PageHeader adicionado; ThemeSwitcher compacto projetado; CSS morto do cabeçalho removido. Lista, empty state, erro/retry, remover favorito, navegação, serviços e rotas não foram alterados. Nenhuma mudança em Home, /map, /lines/:id, GPS, polling, GTFS, Leaflet, BottomNav, estilos globais ou OPE-37.

Testes preparados para título/subtítulo/ID, projeção de ação, link e callback de voltar, ausência de notificações artificiais, variante padrão de tema, próxima ação claro/escuro, modo sistema nos dois temas efetivos, dourado, persistência e seleção de sistema. Regressão de Favoritos verifica cabeçalho, preservação da lista, consultas e ações existentes; testes de vazio/erro/retry, remoção e navegação foram mantidos.

Validação manual pendente: /favorites em 320/360/390 px, claro/escuro/sistema, 200% de texto, tabulação/Enter/Escape, retorno de foco, nomes longos, safe areas, menu sem overflow horizontal e moldura desktop. Confirmar isolamento de /home, /search, /map, /lines/:id, /profile e /stops e uma única BottomNav. Testes de componente não comprovam geometria de layout ou execução E2E.

## Sequência recomendada — sem migração automática

1. Validar visualmente Favoritos e o contrato de cabeçalho/tema desta fase.
2. Search: migrar somente a linha do título; preservar busca sticky, filtros, favoritos e ações.
3. NearbyStops: adaptar link de voltar e título; manter GPS/raio/lista/dialogs.
4. Profile: compor identidade e ações; resolver duplicação da seleção de tema sem remover preferências.
5. Estados vazios de Favoritos e Search: primeiro reuso comprovado; depois seções/cards equivalentes.
6. MapPage: migrar toolbar com medição manual da área útil e regressões Leaflet/polling.
7. LineDetails: migrar toolbar por callback, conservando resumo, patterns, veículos, paradas e mapa expandido.
8. Home: permanece referência aprovada; avaliar eventual adoção por equivalência estrita em fase própria, sem adaptá-la aos demais.

Sem commit, push, PR ou mudança de branch. Nenhuma dependência de backend é introduzida pela padronização visual.
