# Open Transit — Buscar, Paradas e controles de tema

## Escopo e referências

Fase 2 implementada nas duas páginas, seguindo home01.png e home02.png da Área de trabalho, abertas visualmente. A decisão posterior do mantenedor prevalece sobre a solicitação inicial de tema nos novos cabeçalhos: controles ficam somente na Home autenticada e no Perfil. Branch conferida, alterações locais anteriores preservadas. Sem execução de testes, lint, build, benchmarks, HTTP ou serviços e sem commit, push, PR ou mudança de branch.

## Mudanças visuais concretas

- Buscar: PageHeader substitui título/tema anteriores. Busca e filtros são projetados na mesma superfície arredondada, preservando o comportamento sticky. Campo de busca 44 px, fontes compactas, espaçamento de 6–8 px, chips com raio 10 px e área mínima de toque de 44 px. Resultados aproximados do cabeçalho com margens laterais 12 px.
- Cards de Buscar: LineCard continua responsável por dados, favorito e navegação; ativa-se a variante existente iconLeading, com ônibus quadrado, código/nome e percurso secundário. Skeleton ajustado para a mesma densidade (46 px, ícone 30 px e raio 13 px). Nenhuma métrica fictícia foi acrescentada.
- Paradas próximas: PageHeader integra título, link de voltar à Home e subtítulo real do raio/limite. Localização e origem consultada ocupam uma área compacta abaixo do título; removidos toolbar e chip de raio duplicados. Lista se aproxima do topo, com margens 12 px. Estados vazios/erro passam de padding vertical 24 para 16 px e raio 12 px, mantendo recuperação e mensagens.
- Compartilhado: PageHeader recebe slot page-content para conteúdo complementar; ações e conteúdo vazios ficam ocultos por :empty, sem reservar largura ou altura. Não foi criado outro cabeçalho nem uma implementação paralela de cards.

A rolagem continua no contêiner existente do AppShell, com a política de scrollbar já implementada. Não foi criado scroll vertical aninhado nem alterado overflow do documento, BottomNav, device-shell ou fontes/cores/tokens globais.

## Inventário de controles de tema

| Local encontrado            | Decisão aplicada                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------- |
| Home /home                  | Botão circular por ação e opção sistema existentes preservados integralmente            |
| Perfil /profile             | ThemeSwitcher e preferências completas claro/escuro/sistema preservados                 |
| Buscar /search              | Seletor removido e import substituído pelo PageHeader                                   |
| Mapa /map                   | Seletor/import removidos; GPS e filtros permanecem no mesmo toolbar                     |
| Favoritos /favorites        | Seletor/import removidos; PageHeader continua com título/subtítulo e sem coluna vazia   |
| Detalhes /lines/:id         | Seletor/import removidos; voltar, favorito e informações permanecem                     |
| Paradas /stops              | Seletor/import removidos; GPS e voltar preservados no PageHeader                        |
| Entrada pública /           | Seletor/import do Onboarding removidos, sem redesenhar a entrada                        |
| Login/cadastro              | Seletor/import de AuthLayout removidos; retorno, formulários e autenticação preservados |
| Navbar compartilhada        | Seletor/import removidos; marca, destinos e logout preservados                          |
| ThemeSwitcher compartilhado | Mantido como componente reutilizável; não alterado nesta fase                           |

O ThemeService não foi modificado. A preferência persistida e o listener do sistema continuam aplicando os tokens em toda a aplicação, mesmo nas páginas sem seletor. Classes de tema e leituras de ThemeService necessárias à apresentação de Detalhes e Perfil não foram removidas.

## Arquivos desta fase

- Buscar: search.component.ts, search.component.html, search.css e search.spec.ts.
- Paradas: nearby-stops.component.ts, nearby-stops.component.html, nearby-stops.component.css e nearby-stops.component.spec.ts.
- PageHeader: page-header.component.ts, page-header.component.css e page-header.component.spec.ts.
- Remoção de seletores: map-page.component.ts/html e seus testes; line-details.component.ts/html e seus testes; favorites.component.ts, favorites.html e favorites.spec.ts; onboarding.component.ts/html; auth-layout.component.ts; navbar.component.ts.
- Regressão de tema/navegação: app-shell.spec.ts.
- Este registro técnico.

Home, Perfil, ThemeService, ThemeSwitcher, MapComponent/Leaflet, serviços HTTP, GPS, GTFS, polling, rotas e dados de transporte não foram modificados.

## Testes preparados e validação pendente

- Buscar: cabeçalho compartilhado com busca/filtros projetados, abertura dos filtros, ausência de tema e cards iconLeading. Testes existentes de consulta, filtros, favoritos e ID interno de navegação preservados.
- Paradas: PageHeader, link de retorno, localização explícita, raio/limite, estado vazio e ausência de seletor. Testes existentes de GPS/permissões, consulta, recuperação, paradas e dialogs preservados.
- PageHeader: projeção de conteúdo e ações funcionais, semântica e retorno. Favoritos verifica coluna de ações vazia, ausência de tema e aplicação global das três preferências sem novas consultas.
- Mapa e Detalhes: ausência de tema com preservação de controles funcionais e cobertura anterior de mapa, seleção, percurso e paradas.
- AppShell: preferência persistida e classe global ao navegar entre Home, Buscar, Mapa, Favoritos, Detalhes, Paradas, Perfil e login. Os testes Home e Perfil existentes continuam cobrindo os controles que permanecem. As páginas do teste de shell são doubles; isso não substitui E2E das páginas reais.

Nenhum teste foi executado. Validação visual manual pendente em 320/360/390 px, claro/escuro/sistema, safe area, moldura OPE-37, nomes longos, teclado virtual, foco, tabulação e rolagem sem overflow horizontal. Não se afirma aprovação visual ou funcional a partir da revisão estática.

## Próximas páginas

Perfil, Mapa e Detalhes ainda aguardam migração visual completa em fases próprias. Nesta fase, Mapa e Detalhes receberam exclusivamente a remoção do seletor de tema. Preservar a área protagonista do mapa, seus controles/popups, seletor de percurso, veículos e paradas ao migrar futuramente. Nenhuma dependência de backend foi criada.
