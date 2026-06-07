# Atlas do Fogo — Tocantins (2022–2024)

Atlas interativo de área queimada no Tocantins, com mapa de polígonos de fogo, coroplético
municipal multimodo, sobreposição com Unidades de Conservação / Terras Indígenas, linha do tempo
animada e um painel analítico com índice de vulnerabilidade municipal.

> **Achados-chave:**
> - **~17,6% do Tocantins** queimou ao menos uma vez em 2022–2024 (área *distinta* = 48.902 km²).
>   A soma anual (66.376 km²) é maior por **reincidência** (fator ~1,36×) — não confundir os dois.
> - **~54%** de toda a área queimada (acumulada) ocorreu **dentro de Terras Indígenas e Unidades
>   de Conservação** — sendo as TIs as mais atingidas.

## Como abrir
Basta dar **duplo-clique em `index.html`** (os dados estão embutidos em `data.js`, então funciona direto pelo navegador, sem servidor).
> É necessária internet para o mapa-base e as bibliotecas (Leaflet/Chart.js via CDN).

### Modo ao vivo (focos INPE)
Para a camada **Focos ativos hoje** (Programa Queimadas / INPE), recomenda-se servidor local:

```bash
# na raiz do projeto — servidor com API /api/live/focos
python3 scripts/serve.py
# abra http://localhost:8000
```

Atualizar cache offline de focos (sem servidor):
```bash
python3 scripts/fetch_focos_live.py   # gera webmap/live_focos.json
```

Alternativa simples (só arquivos estáticos):
```bash
cd webmap && python3 -m http.server 8000
```

## O que tem
- **Aba Mapa**: polígonos de área queimada por ano com **linha do tempo animada (▶)**, hover de
  destaque, e coroplético municipal em **4 modos** — km² absoluto, % do território, **recorrência**
  (nº de anos com fogo) e **índice de vulnerabilidade**. Camadas de UC, TI e filtro "só fogo em UC/TI".
  **Monitoramento ao vivo**: focos ativos do INPE (CSV 10 min + diário, WMS TerraBrasilis), filtrados
  para Tocantins, com atualização automática a cada 10 min.
- **Aba Painel**: KPIs animados e seções temáticas — panorama temporal, onde o fogo se concentra,
  **áreas protegidas & vulnerabilidade** (fogo dentro × fora de UC/TI, recorrência, mapa de bolhas
  de vulnerabilidade), fatores ambientais (vegetação, solo, região) e a metodologia da seleção (Pareto).
- **Aba Metodologia**: fontes, cálculo geodésico, índice de vulnerabilidade, impacto em áreas
  protegidas, critério de seleção e limitações conhecidas.

## Área acumulada × área distinta
Somar os 3 anos dá a área **acumulada** (66.376 km²), que superestima o território atingido porque a
mesma área pode queimar em mais de um ano. A área **distinta** (união geodésica dos polígonos dos 3
anos = 48.902 km², ~17,6% do estado) responde "quanto do TO queimou ao menos uma vez". O painel deixa
os dois explícitos, com o **fator de reincidência** (acumulada ÷ distinta ≈ 1,36×).

## Índice de vulnerabilidade municipal
Combina três dimensões normalizadas por município: **intensidade** (% do território queimado, 0,45),
**recorrência** (anos com fogo significativo, 0,30) e **sensibilidade** (fração do território em
UC/TI, 0,25), em escala 0–100. É um indicador relativo de priorização — não uma medida absoluta de risco.

## Correção importante — "Fogo × proximidade de rodovias"
O campo `distance` de `rod_fogo.xlsx` (valores 0,02–0,10) foi gerado por **anéis de buffer em graus**,
porque a camada está em CRS **geográfico** (graus). A versão anterior do dashboard interpretava esses
valores como **metros** ("≤ 100 m"), o que é fisicamente impossível (implicaria centenas de milhares de
km de estradas). Convertendo corretamente (1° ≈ 111,32 km), as faixas reais são **~2,2 a ~11 km**.

A leitura correta: em 2022, ~79% de toda a área queimada ocorreu **a até ~11 km** de uma rodovia
(2023 ~57%, 2024 ~61%) — forte associação do fogo ao **acesso por estradas**, mas em escala de
quilômetros, não de metros. As faixas são **acumuladas** (a de ~11 km já inclui as menores).

> Ressalva: buffers medidos em graus são levemente distorcidos (leste-oeste ≠ norte-sul); os km são aproximados.

## Coroplético municipal: absoluto vs. normalizado
- **km² absoluto** destaca municípios grandes (Lagoa da Confusão, Formoso do Araguaia…).
- **% do território queimado** revela a intensidade relativa (Lagoa da Confusão ~89%, Tocantínia ~83%…).
A proporção soma 2022–2024 e pode passar de 100% se a mesma área queimou em anos diferentes.

## Por que só 10% dos polígonos?
O vetor original tem **19.403 polígonos** — pesado demais para o navegador. Foram ranqueados por
**área queimada (geodésica)** e mantidos os **10% maiores por ano** (1.942 no total). Análise de Pareto:
esses 10% concentram **~87% de toda a área queimada**, então o mapa fica leve preservando quase toda a
informação relevante. Geometrias simplificadas (~165 m) para fluidez.

## Reprodutibilidade
Todo o `data.js` é gerado a partir dos dados-fonte por `scripts/analyze.py`:
```bash
# na raiz do projeto (com o ambiente Python que tem geopandas/pandas)
python3 scripts/analyze.py   # regrava webmap/data.js
```

## Publicar no GitHub Pages
1. Suba **apenas esta pasta** como repositório (ela é autossuficiente).
2. No GitHub: **Settings → Pages → Source: Deploy from a branch → branch `main` / `/ (root)`**.
3. O site fica disponível em `https://<usuario>.github.io/<repositorio>/`.

> Não suba o `.rar` (2,3 GB, acima do limite de 100 MB do GitHub) nem a pasta `.venv/`.

## MapBiomas vs INPE (fogo ao vivo)
- **MapBiomas** não oferece API de fogo em tempo real. O Monitor do Fogo é **mensal**; o MapBiomas Alerta é para **desmatamento**.
- **INPE Queimadas** é a fonte usada aqui para quase tempo real (CSV ~10 min, WMS `ams1h:active-fire-today`).

## Permissões no Cursor (para o agente de IA)
Quando o assistente roda comandos (baixar dados INPE, instalar pacotes, git), o Cursor pode pedir permissão:
- **Allow / Permitir** — aprova aquela ação.
- **Network / full_network** — necessário para acessar APIs externas (INPE, CDN).
- **All** — desativa o sandbox para comandos que precisam de acesso amplo ao sistema.
- Em **Cursor Settings → Features → Agent**, você pode ajustar o comportamento padrão do sandbox.

## Estrutura
- `index.html`, `styles.css`, `app.js`, `live-fire.js` — aplicação
- `data.js` — dados históricos embutidos (~12 MB), gerado por `scripts/analyze.py`
- `live_focos.json` — cache opcional de focos ao vivo (`scripts/fetch_focos_live.py`)
- `scripts/serve.py` — servidor local com proxy `/api/live/focos`
