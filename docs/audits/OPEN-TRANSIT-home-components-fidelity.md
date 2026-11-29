# Open Transit — fidelidade dos componentes da Home

## Referências e impacto avaliados antes da alteração

Imagens home01.png e home02.png abertas visualmente na Área de trabalho do mantenedor. A referência pede avatar separado, saudação/localização em duas linhas, contêiner de cabeçalho destacado, navegação em barra arredondada com margem e célula ativa preenchida, e cards com ícone quadrado antes do código/nome. A etapa anterior apenas compactava dimensões; o código da linha ainda ocupava o quadrado do ícone e a navegação permanecia uma faixa sem margens.

BottomNav é compartilhado pelas áreas compactas Início, Buscar, Mapa, Favoritos e Perfil. O shell não o apresenta nas entradas públicas, paradas e detalhes da linha. As cinco opções, RouterLinkActive, aria-current e correspondência independente de query string devem ser preservados. A moldura desktop força nav estática no fluxo; a apresentação nova deve respeitar essa regra e o espaço de navegação, sem sobrepor conteúdo com nova posição fixa. Mudanças de altura podem ajustar a área útil do mapa, cujo ResizeObserver existente continua responsável pelo tamanho. Não há alteração de polling, marcadores ou páginas.

Antes de editar o componente foram preparados testes percorrendo os cinco destinos, verificando um único item ativo, labels, reuso dos links e preservação de query strings na correspondência. Nenhum teste executado. A variante de card será opt-in da Home para preservar outros consumidores.

## Implementação

- Cabeçalho da Home em superfície própria com margens de 12 px, topo de 8 px/safe area, contorno e raio de 18 px. Avatar de 28 px, texto compacto em duas linhas e controles agrupados. Tema continua com as três opções reais do ThemeSwitcher; notificações permanecem como indicação não interativa explicitamente indisponível. Não se inventou cidade, horário ou identidade.
- BottomNav recebeu CSS próprio encapsulado: margem lateral visual via padding do host, afastamento inferior com safe area, barra com raio 20 px, células de 48 px e ícones de 19 px. Célula ativa usa primary-soft/primary já existentes. O host continua na posição definida pelo shell; a moldura desktop pode manter nav estática no fluxo. Não foi adicionado position fixed global. O espaço ocupado fica no fluxo existente, evitando sobrepor conteúdo com uma nova camada fixa.
- LineCard ganhou entrada opcional iconLeading=false. A Home ativa a variante: o quadrado antes ocupado pelo código passa a conter o ícone de ônibus existente; código e nome compõem a linha principal; percurso secundário continua discreto; favoritos, detalhes e contador existente quando há buses preservados. Os demais consumidores não ativam a variante e mantêm seu layout. Nenhum campo HTTP ou dado foi acrescentado.
- Atalhos reais da Home foram preservados; Casa/Trabalho não foram adicionados sem suporte. GPS, busca, GTFS, Leaflet e polling não sofreram alterações.

Somente tokens existentes são utilizados. Nenhum token, ThemeService, ThemeSwitcher ou configuração de cor foi modificado. O fundo ativo se estende agora à célula completa; não se copia a paleta das imagens.

## Testes preparados e impacto

Novos testes de LineCard verificam variante ativada/desativada, código/nome, ícone, ausência de indicadores fictícios, emissão dos eventos com o mesmo objeto e semântica dos favoritos. Teste Home confere agrupamento do cabeçalho, adesão à variante e ausência de consultas extras. Testes de BottomNav percorrem todos os cinco destinos e preservam exatamente um aria-current, a identidade dos links, labels e rotas. Testes de shell existentes mantêm a cobertura de navegação ausente em detalhes/entradas públicas e presente em áreas autenticadas.

Efeito esperado fora da Home: apresentação arredondada do BottomNav em Buscar, Mapa, Favoritos e Perfil. A área útil pode variar ligeiramente por margens/safe area; a validação de sobreposição, teclado e leitura do mapa é manual. Não foi alterado o comportamento dessas páginas. LineCard padrão, MapComponent, /map, /lines/:id, estilos globais, rotas e moldura OPE-37 não foram editados.

Nenhum teste, lint, build, benchmark, HTTP ou serviço executado. Sem commit, push, PR ou mudança de branch. Validação pendente em 320/360/390 px, temas claro/escuro/sistema, safe area, moldura desktop, navegação por teclado e zoom de texto. Confirmar comparação renderizada com home01/home02 e que os cinco links ficam visíveis e clicáveis, inclusive Buscar, ausente na imagem complementar mas obrigatório no produto. A revisão estática não é aprovação visual.
