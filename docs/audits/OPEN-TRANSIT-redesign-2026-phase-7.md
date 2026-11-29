# Open Transit — Redesign 2026 — Fase 7

## Referências e escopo

README, seções TELA 5: PARADAS PRÓXIMAS / TELA 6: PERFIL de prototipo-angular.txt e capturas 06-163319.png / 09-163347.png foram consultados somente para composição visual. Não foram importados dados ou mapas ilustrativos. AGENTS, arquitetura, engenharia, contratos e relatório de padronização anterior foram inspecionados. Branch mantida; alterações locais e arquivos pessoais preservados.

## Perfil

Cabeçalho compacto com avatar de 48 px e dados reais da sessão, mantendo o tratamento de cores existente. Contadores reduzidos para 52 px: favoritos vêm do serviço; históricos sem fonte continuam como — com descrição acessível, sem estatísticas simuladas. A aparência fica no primeiro card do corpo; os dois controles existentes continuam sincronizados pelo ThemeService. Opções visíveis agora dizem Claro, Escuro e Sistema, sem alteração da persistência ou lógica global.

Menu compacto preserva preferências, privacidade, informações e ajuda em seus dialogs. Propostas futuras ficam em details recolhível, conservando seu conteúdo. Instalação PWA, seus erros e logout permanecem. Não existe edição funcional do perfil nesta página; o conteúdo continua identificado como proposta futura, sem novo botão inerte.

## Paradas Próximas

PageHeader usa a variante plain já existente, conservando retorno à Home e subtítulo real do raio/limite. GPS explícito em botão de largura integral, com loading/disabled preservados. A antiga lista com trilho foi substituída por cards independentes: nome, endereço quando fornecido, distância formatada com unidade e códigos de linhas reais. Seleção usa borda e aria-pressed; o rótulo ATUAL foi removido para não sugerir posição do passageiro na parada selecionada. Não existe percurso implícito conectando paradas próximas.

Mapa, informações e caminhada continuam em controles separados de 44 px. Foram preservados IDs, ordenação por distância, raio de 500 m, limite de cinco paradas, coordenadas, origem da Home, consultas, cancelamento e GPS. Somente a formatação da distância mudou, sem cálculo espacial novo. Não foram criados ETA, parada atual, vínculo de linha ou trajetos fictícios. Tempos continuam aparecendo somente quando fornecidos no fluxo existente.

## BottomNav e preservação

BottomNav foi inspecionado e mantido: já apresenta cinco destinos oficiais, aparência flutuante, área de toque de 48 px, foco visível, estado ativo e safe areas. Não houve ajuste necessário nesta fase, nem mudança de rotas ou visibilidade. Home, Busca, Favoritos, Mapa, Detalhes e Timeline não foram alterados. Sem alterações em temas globais, tokens, ThemeService, serviços HTTP, endpoints, angular.json ou budgets.

CSS local consolidado: removidos estilos do trilho descartado e regras antigas de tamanhos de avatar; preservados focos e dialogs com rolagem funcional sem scrollbar visível. A rolagem principal continua no shell, sem nova rolagem vertical aninhada permanente.

## Testes e validação pendente

Perfil: mantidas verificações de conta, favoritos, indisponibilidade e logout; ajustadas expectativas dos rótulos traduzidos preservando os valores de tema. Preparadas regressões de agrupamento, preferência sistema/persistência, dialogs, acesso às preferências e conta sem dados. Paradas: preparados cards com nomes longos, endereço e distância reais de fixtures explícitas, seleção, preservação do DOM e ausência de requisições extras nos três temas, carregamento/vazio e apresentação da permissão negada. Testes existentes de GPS, consultas, retry, mapa, informações e navegação externa mantidos. BottomNav conserva sua cobertura anterior.

Testes, lint, build, benchmarks, HTTP e serviços não foram executados. Pendem comparação visual em 320/360/390 px nos três temas, toque/teclado, nomes/e-mails longos, tamanho processado dos estilos, dialogs, instalação PWA, logout e consulta real autorizada das paradas. Os mapas substituídos nos testes não comprovam Leaflet integrado. Sem commit, push ou PR. Encerramento exclusivo da Fase 7, sem novos escopos.
