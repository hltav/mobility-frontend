# OPE-38 — P3.2.1: ativação explícita e isolamento da fonte

Inspeção estática de frontend em 16/11/2026. Nenhum HTTP, teste, lint, build,
benchmark ou serviço executado pelo agente; sem commit, staging ou publicação.

## Diagnóstico

O environment de desenvolvimento permanece com `gtfsPreviewEnabled: false` por padrão.
Nessa condição o controle GTFS fica oculto, `/lines/1` carrega as paradas legadas e
`switchDirection()` pode consultar OSRM. As 14 paradas relatadas pelo mantenedor não
são a lista GTFS. Nenhum HTTP foi realizado para reconfirmar o dado nesta fase.

Além disso, a página sempre apresentava a seção legada de paradas, inclusive durante
a prévia, sem indicar claramente qual fonte estava desenhada. A proteção anterior
já cancelava a assinatura OSRM ao ativar a prévia; não foi comprovado em runtime que
houvesse chamada OSRM posterior a uma ativação válida. Foram acrescentadas guardas
de revisão e de renderização para tornar esse isolamento explícito.

## Procedimento local exato

1. Na cópia local, editar `src/environments/environment.ts` e definir
   `gtfsPreviewEnabled: true`. Manter o environment de produção inalterado/false.
2. O mantenedor deve aguardar a recompilação do servidor de desenvolvimento que já
   utiliza e recarregar `http://localhost:4200/lines/1`. Se a alteração não for refletida,
   reiniciar seu servidor local; o agente não o inicia nesta fase.
3. A fonte inicial aparece como **legado — OSRM/paradas, aproximado e não oficial**.
   Requisições OSRM anteriores à ativação correspondem a esse fluxo inicial.
4. No controle local GTFS, informar feed interno **1** e rota GTFS interna **971**.
   Clicar em **Carregar prévia**. O backend deve estar autorizado pelo operador com
   preview habilitado, autenticação vigente e permissões de leitura; nenhuma dessas
   configurações foi modificada aqui.
5. A prévia carregada ainda não significa pattern selecionado: o mapa permanece sem
   shape/paradas até uma escolha explícita. A interface distingue esses estados.
6. Escolher o pattern **1655**, se retornado pelo backend: referência confirmada pelo
   mantenedor de **19 paradas / 170 coordenadas**. Depois escolher **1656**, referência
   de **17 paradas / 197 coordenadas**. Os IDs não estão fixados no componente.
7. A indicação de fonte deve mostrar o pattern escolhido; a lista legada e os botões
   Ida/Volta ficam ocultos. A lista visível e os marcadores de paradas pertencem somente
   ao pattern escolhido, preservando ordem e repetições. Sem geometria, a página indica
   indisponibilidade e mantém as paradas sem criar um trajeto.

O endpoint no serviço é `${environment.apiUrl}/v1/gtfs/preview/feeds/{feed}/routes/{route}/journey-patterns`.
A base local já inclui `/api`. O contrato backend consultado em leitura permanece em
`../mobility_project/docs/OPE-38-BACKEND-CONTRACTS.md`; a rota está sob `auth:sanctum`.
O interceptor existente envia Bearer somente para a origem/caminho da própria API,
sem token no OSRM ou em tiles.

## Correções e limites

O estado da prévia bloqueia o início de OSRM. Ativação/troca invalidam a revisão do
percurso, cancelam a consulta anterior e esvaziam os pontos legados. A atribuição de
resposta OSRM exige revisão atual e prévia inativa. Os bindings também entregam lista
legada vazia ao mapa e o próprio renderizador rejeita `routePoints` em modo GTFS.

Não há associação de sentido GTFS ao veículo ou aos botões SPTrans. Os GPS, popups,
marcadores e polling de 10 segundos permanecem independentes. Sair da prévia retorna
explicitamente ao modo legado rotulado, sem apresentar OSRM como shape GTFS.

Testes preparados: ativação e mensagem da flag, prévia carregada versus selecionada,
patterns 1655/1656 com contagens em fixtures sintéticas, troca conjunta de shape/paradas,
ausência de novas consultas OSRM, resposta antiga cancelada, shape ausente, produção
bloqueada e veículos preservados. As coordenadas de teste não são o dataset real.

Pendente: validação manual do mantenedor, inclusive requisições e shapes reais,
temas e viewports. A flag continua false por padrão; não houve opt-in silencioso.
