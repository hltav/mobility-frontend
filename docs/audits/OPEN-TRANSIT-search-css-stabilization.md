# Open Transit — estabilização de busca e CSS

## Busca

O teste consultava `.compact-name` esperando o nome Lapa. A variante compact/iconLeading atual usa `homeDestination`, que retorna `line.destination.trim()` e recorre ao nome apenas quando não há destino. A fixture original tem nome/origem Lapa e destino Centro: receber Centro nesse elemento não indica filtro incorreto. O nome permanece no aria-label de `.compact-details`.

Corrigido somente o teste existente. Sua fixture agora distingue nome (Expresso Lapa), origem (Terminal Oeste), destino (Centro) e código (8000-10). Cada um dos quatro termos deve manter exatamente a linha esperada em filteredLines. O DOM deve conter seu código, destino no elemento visual e nome na descrição acessível, sem a linha da Sé. O registro não relacionado recebeu IDs próprios. A asserção de ausência para termo inexistente foi mantida. Implementação de busca e LineCard não foram alteradas.

## CSS local

Home: consolidados blocos repetidos de home-header, home-footer e line-filter; eliminadas declarações sobrescritas, ajustes de media query já iguais ao padrão e overrides sem uso de compact-route na variante iconLeading. Padding/raio do card e padding do ícone idênticos aos do componente compartilhado deixaram de ser repetidos; overrides efetivamente diferentes foram preservados.

Detalhes: consolidados line-summary, line-map-card e map-footer button. Removidos tamanhos de botão 36/32 px já anulados pela regra final de 44 px, declarações anuladas do título/endpoints, demo-badge/stops-note sem uso e regra de ícone em details-note sem ícone no template atual. Mantidos GTFS, veículos, seleção, timeline, modal e regras responsivas.

Nos dois arquivos, dimensões iguais dos app-icon reutilizam o contrato existente --icon-size do IconComponent. Declarações comuns foram agrupadas localmente com especificidade equivalente; nenhuma folha global, token de tema ou serviço foi alterado. A regra de tamanho do ícone dos endpoints que perdia por especificidade também foi removida. As dimensões efetivas foram mantidas.

## Tamanhos e limite da evidência

| Arquivo-fonte formatado |        Antes |      Depois | Redução |
| ----------------------- | -----------: | ----------: | ------: |
| home.component.css      | 10.771 bytes | 9.000 bytes |   16,4% |
| line-details.css        | 10.751 bytes | 9.538 bytes |   11,3% |

Esses números são bytes dos fontes, não tamanho emitido pelo Angular. Os 8,53/8,72 kB relatados pelo mantenedor eram dos artefatos do build. Sem compilar, não se pode afirmar o novo tamanho desses artefatos nem confirmar que ambos passaram no budget de 8 kB. A otimização foi implementada; essa confirmação permanece pendente do build manual.

angular.json foi comparado byte a byte com sua cópia anterior à fase e permanece idêntico, incluindo as alterações locais preexistentes. anyComponentStyle continua com maximumWarning 4kB e maximumError 8kB. Não houve aumento de budgets, mudança de configuração ou deslocamento de CSS para estilos globais.

Teste, lint, build, benchmark, HTTP e serviços não foram executados. git diff --check foi conferido estaticamente. Sem commit, push, PR ou troca de branch. Validação manual pendente: suíte completa, lint/build e comparação visual da Home e Detalhes em 320/360/390 px, claro/escuro, GPS, busca, favoritos, GTFS, veículos, timeline e mapa expandido.
