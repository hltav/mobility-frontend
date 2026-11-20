# OPE-38 — P3.3 — Carregamento automático

Abrir `/lines/:id` usa o ID interno da rota para carregar journey patterns operacionais, independentemente do GPS. Trocas de linha cancelam a consulta anterior e descartam resultados obsoletos.

Em desenvolvimento, `environment.gtfsPreviewEnabled: true` habilita exclusivamente para linhas internas 1 e 2 o vínculo local com feed 1 / rota GTFS 971. A fonte é escolhida antes da consulta; erros operacionais nunca ativam prévia. Produção substitui essa configuração por uma lista vazia e bloqueia prévia.

O primeiro pattern com geometria válida na ordem da resposta é escolhido por apresentação; caso não exista, seleciona-se o primeiro para informar indisponibilidade. Isso não confirma direção operacional. Rótulos usam origem/destino retornados, depois headsign, depois numeração de percurso. Nenhum nome é inventado.

Mapa compacto, expandido e lista usam o mesmo pattern. Não são carregadas paradas legadas nem OSRM nesta página. GPS e polling de dez segundos permanecem separados. O formulário técnico anterior permanece como componente isolado, sem montagem na experiência normal.

Testes preparados para carga operacional, prévia das linhas 1/2, produção, troca de linha, erros HTTP, indisponibilidade, seleção sincronizada, contagens 19/17 e 170/197 e preservação GPS. Nenhum teste, lint, build ou HTTP executado. Validação manual pendente.

Publicação e matching operacional dependem do backend. Origem/destino confiáveis dependem dos campos retornados; não há associação entre veículos e direções GTFS.
