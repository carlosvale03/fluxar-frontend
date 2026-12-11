# AZIMUTE — Design

> Sistema visual do redesign Fluxar → Azimute.
> Complementa o [PRODUCT.md](PRODUCT.md), que define tom de voz, glossário, módulos e roadmap.
> Status: paleta e tipografia validadas em 21/10/2026 com uma prévia navegável nos dois temas; documento revisado com *The Design of Everyday Things* (Don Norman) e o checklist do ui-ux-pro-max (seção 11).
> Este documento substitui integralmente o "Conceito 2: Fluxo & Fluidez" do Fluxar.

---

## 1. Identidade e moodboard

### Conceito

**Instrumento de precisão à noite.** A interface lembra um painel de navegação ou o mostrador de um relógio técnico: fundo escuro com leve tom azul-noturno, informação em branco frio, e um único metal precioso, o ouro, marcando o que importa agora. Nada brilha sem motivo.

Três ideias guiam as decisões:

1. **Mostrador:** números grandes em fonte monoespaçada, rótulos pequenos em caixa alta, marcas de referência (limite, tolerância, previsto) desenhadas como em um instrumento.
2. **Rumo:** o desvio é desenhado como ângulo (arco de bússola) ou distância de uma marca, e sempre acompanhado do número em %. A cor nunca é a única pista.
3. **Ouro escasso:** um elemento dourado por área. Quando tudo é destaque, nada é.

### Referências pesquisadas

| Referência | O que aproveitamos | O que descartamos |
|---|---|---|
| [Linear](https://linear.app) | Fundo quase preto com tom azulado, bordas de 1px, brilho fino no topo dos cards em vez de sombra, alta densidade sem aperto. É a referência principal. | — |
| [Raycast](https://www.raycast.com) | Botões claros em pílula, texto auxiliar em mono, sensação de ferramenta. | Vermelho da marca. |
| [Mercury](https://mercury.com) | Sobriedade de produto financeiro, uma única cor de destaque, muito respiro nas telas do produto. | O site de marketing com fotografia. |
| Prints enviados (portfólio "Jenny", portfólio "DevFusion", paleta "Black and Gold Elegance") | Ouro âmbar como único destaque, números grandes, rótulos pequenos em caixa alta, azul-noturno como tom de fundo. | Fotografia em destaque, selos circulares, brilho laranja intenso e cards com cantos recortados. |
| Mostradores de relógios técnicos e instrumentos náuticos | Marcas de escala, ponteiro, leitura contra uma referência. | Texturas e skeuomorfismo. |
| Base do ui-ux-pro-max (paletas e pares tipográficos) | A paleta "Fintech" da base confirma a direção: ouro (`#F59E0B`) sobre azul-noturno, com texto escuro sobre o ouro. O par "IBM Plex Sans + mono" aparece entre os recomendados para produtos técnicos e de dados. | A recomendação genérica gerada para "finanças pessoais" (glassmorphism, fontes manuscritas, verde como destaque) não combina com o posicionamento e foi rejeitada. |

A busca no Dribbble não carregou durante a pesquisa e não entrou no levantamento.

**Segundo levantamento (01/11/2026, para a Partilha).** Feito no Pinterest, no Design Spells, no Dribbble, no Awwwards e na coleção [awesome-opus5-5-videos](https://github.com/yihui-dev/awesome-opus5-5-videos):

| Referência | O que aproveitamos | O que descartamos |
|---|---|---|
| "Stash", de Reza Moradi (Dribbble) | Envelope que mostra o nível do que foi usado como um líquido com onda; valor que sobra em destaque; uma frase de ritmo ("cerca de R$ X por dia mantém o plano"). | Fundo creme, cartões em tons pastel e tipografia arredondada. |
| "Envelope", da sleek.design (Dribbble) | Faixa de "fundos não distribuídos" no topo; grupos com o total no cabeçalho, como os potes. | A paleta de papel e verde-sálvia. |
| Diagramas de fluxo de caixa (Dribbble, "money flow sankey") | Fitas que saem das entradas e se dividem nos destinos, com largura proporcional ao valor. | Gráficos que só enfeitam, sem número ao lado. |
| Listas de orçamento por categoria (Pinterest) | Ícone da categoria num quadrado tingido com a cor dela; nome legível e valor à direita. | Medidores de 270° com várias cores e números gigantes sem contexto. |
| Design Spells: conclusão de atividade no Strava | O botão da ação final se transforma no estado concluído, com um sinal curto de que deu certo. | Confete e animações longas. |
| Design Spells e a coleção de animações | Movimento feito com SVG e CSS: desenhar uma forma da esquerda para a direita, nível subindo, entrada em sequência. | Cenas 3D, partículas e brilho. |
| Awwwards (finanças e painéis) | Pouco: confirma que sites de finanças premiados usam um único arco ou linha de horizonte como assinatura, como a bússola do Azimute. | Painéis genéricos de template. |

### Assinatura visual

- **Logo oficial (Proa & Esteira):** proa triangular em ouro Azimute (`#F5A524`) e esteira em branco frio (`#F8FAFC` no escuro / `#0B1220` no claro), acompanhada do wordmark `AZIMUTE` em Outfit semibold, caixa alta. Assets em `public/brand/proa-esteira/` e componente em `src/components/layout/logo.tsx`.
- **Mascote oficial (Zimi):** papagaio pirata navegador nas cores do sistema (`#3ED6A0`, `#F5A524`, `#0B1220`), com 6 estados (`no-rumo`, `destino`, `desvio`, `analisando`, `boas-vindas`, `dormindo`), integrado em `src/components/brand/zimi.tsx` respeitando `prefers-reduced-motion`.
- **Marca de seleção:** linha de 2px em ouro sob o item ativo da navegação.
- **Ponteiro:** um ponto dourado com contorno da cor da superfície marca a posição atual em gráficos.

---

## 2. Princípios visuais

1. **Superfície antes de sombra.** A profundidade vem da troca de tom (canvas → surface → elevated) e de bordas de 1px. No escuro não há sombra projetada.
2. **Cor carrega significado.** Ouro = ação e foco. Verde = entrada. Vermelho = saída. Laranja = desvio e alerta. Azul = informação e tolerância. Neutros para todo o resto.
3. **Cor nunca sozinha.** Todo estado colorido também tem texto, sinal (+ / −), ícone ou marca de posição. Isso também resolve o par verde/vermelho para quem tem daltonismo.
4. **O que é clicável parece clicável.** Elementos interativos têm sinal visível sem depender do hover: botão com forma de botão, link com seta ou sublinhado, card clicável com seta no canto. Elementos estáticos não reagem ao mouse.
5. **O estado está à vista.** Período, filtros ativos e item de navegação atual ficam sempre visíveis.
6. **Números são o conteúdo.** Valores em JetBrains Mono (`value-l`, `value-m`) e saldos em destaque (`display-xl` em Outfit) com algarismos tabulares, alinhados à direita em tabelas.
7. **Densidade calma.** Espaçamento em múltiplos de 4px, linhas de tabela de 40px, cards com 20px de respiro interno.

---

## 3. Cores e design tokens

Todos os contrastes abaixo foram calculados com a fórmula de luminância relativa do WCAG 2.x.
Critérios: texto normal AA ≥ 4,5:1 e AAA ≥ 7:1; componentes e gráficos ≥ 3:1.

### 3.1 Tema escuro (padrão)

| Token | Hex | Uso | Contraste (surface `#0D121C`) |
|---|---|---|---|
| `canvas` | `#07090F` | Fundo da página | — |
| `surface` | `#0D121C` | Cards, tabelas, painéis | — |
| `elevated` | `#151C2B` | Popovers, modais, hover, item ativo | — |
| `border-subtle` | `#1E2738` | Divisórias e borda de cards | decorativa |
| `border-strong` | `#2E3A52` | Botão secundário, pílulas | decorativa |
| `border-input` | `#5C6882` | Borda de campos de formulário | 3,35 (AA componentes); 3,05 sobre elevated |
| `text-primary` | `#ECEEF2` | Texto principal e valores | 16,14 (AAA) |
| `text-secondary` | `#A4ADBE` | Texto de apoio | 8,30 (AAA) |
| `text-muted` | `#7A8599` | Rótulos, datas, legendas | 5,04 (AA); 4,58 sobre elevated |
| `accent` | `#F5A524` | Fundo do botão primário, ponteiro, seleção | 9,18 |
| `accent-hover` | `#FFB84D` | Hover do botão primário | — |
| `accent-ink` | `#0A0D14` | Texto sobre `accent` | 9,52 sobre accent; 11,30 sobre accent-hover |
| `accent-line` | `#F5A524` | Linhas, arcos e texto dourado | 9,18 |
| `inflow` | `#3ED6A0` | Entradas, destino atingido | 10,11 |
| `outflow` | `#FF6B6B` | Saídas, erro destrutivo | 6,75 |
| `warn` | `#FF8A3D` | Desvio e alertas | 7,99 |
| `info` | `#6EA8FF` | Informação, faixa de tolerância | 7,77 |

Valores sobre canvas e elevated: todos os textos e cores semânticas passam AA nos três fundos (pior caso: `text-muted` sobre elevated, 4,58).

### 3.2 Tema claro

| Token | Hex | Uso | Contraste (surface `#FFFFFF`) |
|---|---|---|---|
| `canvas` | `#F4F5F7` | Fundo da página | — |
| `surface` | `#FFFFFF` | Cards, tabelas, painéis | — |
| `elevated` | `#ECEFF3` | Hover, item ativo, trilhas de barra | — |
| `border-subtle` | `#E2E6EC` | Divisórias e borda de cards | decorativa |
| `border-strong` | `#CBD2DC` | Botão secundário, pílulas | decorativa |
| `border-input` | `#7D8798` | Borda de campos | 3,63; 3,14 sobre elevated |
| `text-primary` | `#0B1220` | Texto principal | 18,72 (AAA) |
| `text-secondary` | `#4A5568` | Texto de apoio | 7,53 (AAA) |
| `text-muted` | `#5E6A7D` | Rótulos, datas | 5,48 (AA); 4,75 sobre elevated |
| `accent` | `#F5A524` | Fundo do botão primário | 2,04 — **só como fundo, nunca como texto ou linha** |
| `accent-hover` | `#E8960F` | Hover do botão primário | — |
| `accent-ink` | `#0A0D14` | Texto sobre `accent` | 9,52; 8,14 sobre accent-hover |
| `accent-line` | `#9A5B00` | Linhas, arcos e texto dourado | 5,43 |
| `inflow` | `#0B7A55` | Entradas | 5,34 |
| `outflow` | `#C62F2F` | Saídas | 5,46 |
| `warn` | `#B93F0A` | Desvio e alertas | 5,56 |
| `info` | `#1F5FD6` | Informação, tolerância | 5,73 |

No claro, o ouro puro não tem contraste para linha ou texto. Por isso existe o token `accent-line`: no escuro ele é igual a `accent`; no claro, escurece para `#9A5B00`. Regra prática: **`accent` pinta fundos, `accent-line` desenha traços e letras.**

O brilho de 1px no topo dos cards existe só no escuro; no claro, o token `sheen` é transparente. Como o claro não tem brilho, os cards se separam do canvas pela borda `border-subtle` e pela diferença entre `#FFFFFF` e `#F4F5F7`.

### 3.3 Tokens auxiliares

| Token | Escuro | Claro | Uso |
|---|---|---|---|
| `tolerance` | `rgba(110,168,255,.10)` | `rgba(31,95,214,.08)` | Faixa de tolerância em gráficos |
| `sheen` | `rgba(236,238,242,.14)` | transparente | Brilho no topo dos cards |
| `focus-ring` | `accent` 2px + afastamento 2px | `accent-line` 2px + afastamento 2px | Foco visível (4,97:1 sobre canvas claro) |
| `scrim` | `rgba(7,9,15,.72)` | `rgba(11,18,32,.40)` | Fundo atrás de modais |

### 3.4 Séries de gráfico (categorias)

Para distribuições por categoria, marcador ou classe. Máximo de 5 séries com cor; o restante se agrupa em "Outros". Verde e vermelho ficam fora desta lista porque são reservados para entrada e saída. Com mais de 5 categorias, o gráfico de rosca dá lugar a barras horizontais.

| Ordem | Escuro | Claro | Contraste mínimo |
|---|---|---|---|
| 1 | `#F5A524` | `#9A5B00` | 9,18 / 5,43 |
| 2 | `#6EA8FF` | `#1F5FD6` | 7,77 / 5,73 |
| 3 | `#C39BFF` | `#7A4FD0` | 8,44 / 5,45 |
| 4 | `#FF8FB1` | `#B8336A` | 8,76 / 5,65 |
| 5 | `#8FD0E8` | `#0E7490` | 11,03 / 5,36 |
| Outros | `#A4ADBE` | `#4A5568` | 8,30 / 7,53 |

### 3.5 Arquitetura no Tailwind v4

O projeto já organiza as cores em três camadas em `src/app/globals.css` (primitivos → semânticos → `@theme`). A estrutura se mantém; mudam os valores e os nomes semânticos. O tema claro e o escuro trocam pela classe `.dark` que o `next-themes` aplica. Componentes usam só tokens semânticos, nunca hex direto.

```css
@theme {
  --color-canvas: var(--az-canvas);
  --color-surface: var(--az-surface);
  --color-elevated: var(--az-elevated);
  --color-border-subtle: var(--az-border-subtle);
  --color-border-strong: var(--az-border-strong);
  --color-border-input: var(--az-border-input);
  --color-fg: var(--az-text-primary);
  --color-fg-secondary: var(--az-text-secondary);
  --color-fg-muted: var(--az-text-muted);
  --color-gold: var(--az-gold);
  --color-gold-hover: var(--az-gold-hover);
  --color-gold-ink: var(--az-gold-ink);
  --color-gold-line: var(--az-gold-line);
  --color-inflow: var(--az-inflow);
  --color-outflow: var(--az-outflow);
  --color-warn: var(--az-warn);
  --color-info: var(--az-info);

  --font-display: var(--font-outfit), var(--font-inter), sans-serif;
  --font-sans: var(--font-plex-sans), sans-serif;
  --font-mono: var(--font-plex-mono), monospace;
}

:root {            /* tema claro */
  --az-canvas: #F4F5F7;
  /* ... demais valores da tabela 3.2 */
}

.dark {            /* tema escuro (padrão) */
  --az-canvas: #07090F;
  /* ... demais valores da tabela 3.1 */
}
```

**No código, o ouro se chama `gold`.** Os tokens `accent`, `accent-hover`, `accent-ink` e `accent-line` deste documento viram as utilidades `gold`, `gold-hover`, `gold-ink` e `gold-line` (`bg-gold`, `text-gold-line` …), porque `accent` já é o realce de hover dos componentes shadcn (menus, select, calendário). Os valores crus ficam em variáveis `--az-*` no `globals.css`.

Os nomes do shadcn que os componentes já usam (`background`, `card`, `primary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`) passam a apontar para os tokens novos, para que nada quebre antes da revisão de cada componente:

| Nome atual | Aponta para |
|---|---|
| `background` | `canvas` |
| `card`, `popover` | `surface`, `elevated` |
| `foreground` | `text-primary` |
| `primary` / `primary-foreground` | `gold` / `gold-ink` |
| `secondary`, `muted`, `accent` | `elevated` |
| `muted-foreground` | `text-secondary` |
| `destructive` / `destructive-foreground` | `outflow` / texto escuro `#0A0D14` no escuro (7,0:1) e branco no claro (5,46:1) |
| `border` | `border-subtle` |
| `input` | `border-input` (o `Input` passa a usar `border-input`, como o `Select` e o `Textarea`) |
| `ring` | `gold-line` |
| `brand-*`, `neutral-*` (legado do Fluxar) | escala do ouro e neutros novos, até a revisão dos componentes |
| `--finance-income`, `--finance-expense` (legado, usados inline nos gráficos) | `inflow`, `outflow` |

---

## 4. Tipografia

Três famílias gratuitas do Google Fonts, carregadas com `next/font/google`.

| Papel | Família | Link | Pesos e eixos | Por quê |
|---|---|---|---|---|
| Títulos, saldos `display-xl` e logotipo | **Outfit** | [fonts.google.com/specimen/Outfit](https://fonts.google.com/specimen/Outfit) | 500, 600, 700 | Geométrica moderna com ótimo equilíbrio entre presença técnica e clareza em saldos grandes (`tabular-nums`). |
| Corpo e interface | **Inter** | [fonts.google.com/specimen/Inter](https://fonts.google.com/specimen/Inter) | 400, 500, 600, 700 | Excelente legibilidade em densidade alta, tabelas, formulários e falas do mascote Zimi. |
| Números, valores e rótulos | **JetBrains Mono** | [fonts.google.com/specimen/JetBrains+Mono](https://fonts.google.com/specimen/JetBrains+Mono) | 400, 500, 600 | Algarismos de largura fixa alinham valores na casa decimal, como em um instrumento. |

```ts
import { Outfit, Inter, JetBrains_Mono } from "next/font/google"

const outfit = Outfit({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-outfit", display: "swap" })
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-inter", display: "swap" })
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-jetbrains-mono", display: "swap" })
```

### Escala

| Estilo | Família | Desktop (tamanho / linha) | Celular | Peso | Uso |
|---|---|---|---|---|---|
| `display-xl` | Outfit | 44 / 48 | 32 / 38 | 600 | Posição na Ponte de Comando (`tabular-nums`) |
| `display-l` | Outfit | 28 / 34 | 24 / 30 | 600 | Título de página |
| `display-m` | Outfit | 20 / 26 | 18 / 24 | 600 | Título de seção e de modal |
| `display-s` | Outfit | 16 / 22 | 16 / 22 | 600 | Título de card |
| `value-l` | JetBrains Mono | 22 / 28 | 20 / 26 | 500 | Indicadores |
| `value-m` | JetBrains Mono | 14 / 20 | 15 / 22 | 400 | Valores em tabela |
| `body` | Inter | 14 / 21 | 16 / 24 | 400 | Texto corrido e interface |
| `body-strong` | Inter | 14 / 21 | 16 / 24 | 600 | Botões, ênfase |
| `small` | Inter | 12 / 18 | 13 / 20 | 400 | Texto de apoio |
| `label` | JetBrains Mono | 12 / 16, caixa alta, espaçamento 0,06em | 12 / 16 | 400 | Rótulos de indicador, cabeçalho de tabela, pílulas |

Regras:
- Valores monetários sempre em mono com `font-variant-numeric: tabular-nums` e formatação `pt-BR` (`Intl.NumberFormat`).
- Centavos podem aparecer em `text-muted` no valor de destaque (R$ 48.210<span>,33</span>).
- **Nada abaixo de 12px.** No celular, o corpo sobe para 16px e os campos de formulário usam 16px, para o iOS não aplicar zoom ao focar.
- Títulos com espaçamento de letra de -0,01em; rótulos em caixa alta com +0,06em.
- Uma hierarquia de títulos por página (`h1` → `h2` → `h3`), sem pular níveis.
- Texto corrido com no máximo ~75 caracteres por linha.

---

## 5. Sistema de componentes

### Medidas gerais

| Item | Valor |
|---|---|
| Grade de espaçamento | 4px (4, 8, 12, 16, 20, 24, 32, 48) |
| Raio | 6px (itens de menu), 8px (botões e campos), 12px (cards e modais), 999px (pílulas) |
| Altura de controle | 36px no desktop (32px no modo compacto de tabelas); **44px no celular** |
| Alvo de toque | Mínimo de 44×44px no celular e 24×24px no desktop, com 8px entre alvos |
| Borda | 1px |
| Largura máxima de conteúdo | 1240px com 24px de margem lateral (16px no celular) |
| Breakpoints | 375 (celular), 768 (tablet), 1024 (desktop), 1440 (desktop largo) |

### Camadas (z-index)

| Camada | Valor | Uso |
|---|---|---|
| base | 0 | Conteúdo |
| sticky | 10 | Cabeçalho fixo, barra de ações de tabela |
| dropdown | 20 | Menus e popovers |
| overlay | 40 | Scrim de modal |
| modal | 50 | Modais e painéis laterais |
| toast | 100 | Avisos |

Elementos fixos nunca cobrem o elemento com foco do teclado; o conteúdo recebe espaço extra para não ficar escondido sob o cabeçalho ou o botão fixo do celular.

### Cards

- Fundo `surface`, borda `border-subtle`, raio 12px, preenchimento 20px.
- No escuro, brilho de 1px no topo: gradiente horizontal de transparente para `sheen` e de volta.
- Título em `display-s`; ação secundária do card ("Ver todos →") em `text-secondary` à direita.
- **Card clicável:** seta discreta no canto superior direito, cursor de mão, hover com fundo `elevated` e o card inteiro como alvo. **Card estático:** sem seta e sem hover. A diferença é visível antes de passar o mouse.
- Sem sombra projetada. Popovers e modais usam `elevated`; no claro recebem uma sombra suave (`0 8px 24px rgba(11,18,32,.08)`).

### Botões

| Variante | Fundo | Texto | Borda | Uso |
|---|---|---|---|---|
| Primária | `accent` | `accent-ink` | — | A ação principal da área. Uma por vez. |
| Secundária | transparente | `text-primary` | `border-strong` | Ações alternativas. |
| Fantasma | transparente | `text-secondary` | — | Ações terciárias e de linha. |
| Destrutiva | transparente | `outflow` | `outflow` | Excluir. Fica separada das ações principais, nunca ao lado da primária. |

Estados:
- **Hover:** primária vai para `accent-hover`; as demais ganham fundo `elevated`.
- **Pressionado:** escala 0,98 por 100ms, sem mudar o tamanho do layout.
- **Foco:** anel de 2px em `accent-line` com 2px de afastamento.
- **Carregando:** indicador no lugar do rótulo, largura mantida, novos cliques ignorados.
- **Desabilitado:** opacidade 0,45 e cursor de bloqueio. Sempre que possível, prefira manter o botão ativo e explicar o problema ao clicar; quando desabilitar for necessário, mostre o motivo em texto próximo (ex.: "Escolha uma conta para registrar").
- Botão só de ícone sempre tem `aria-label` e tooltip.

### Pílulas e badges

- Plex Mono, 12px, caixa alta, espaçamento 0,06em, raio 999px, borda `border-strong`, fundo transparente.
- A cor fica no texto: neutra (`text-secondary`), entrada, saída, alerta, info ou destino (`accent-line`).
- Pílula preenchida só em contagem numérica (ex.: notificações).
- **Chip de filtro ativo:** pílula com o valor do filtro e um "×" para remover, mais um link "Limpar filtros" no fim da lista.

### Campos de formulário

- **Rótulo sempre visível** acima do campo; placeholder só como exemplo de valor, nunca como rótulo.
- Fundo `surface` (escuro) ou branco (claro), borda `border-input`, raio 8px.
- Foco: borda `accent-line` + anel de foco.
- Campos obrigatórios marcados; texto de ajuda permanente abaixo dos campos complexos.
- **Validação ao sair do campo**, não a cada tecla. Erro abaixo do campo, em `small` na cor `outflow`, com ícone e ligado por `aria-describedby`. O valor digitado continua no campo.
- Formulário com vários erros: resumo no topo com links para cada campo, foco no resumo, e os erros continuam junto de cada campo.
- **Restrições que evitam erro:** MoneyInput aceita só números e formata enquanto digita; datas usam seletor; selects mostram só opções válidas para o contexto (ex.: só faturas abertas do cartão escolhido).
- Tipos corretos para teclado do celular (`inputmode="decimal"` em valores, `type="email"` em e-mail) e `autocomplete` nos campos de acesso.
- MoneyInput: valor em mono alinhado à direita, prefixo "R$" em `text-muted`.
- Modal com alterações não salvas pede confirmação antes de fechar.

### Alertas

- Listra lateral de 3px na cor do estado, sem cantos arredondados no lado da listra; fundo `surface`; borda de 1px nos outros lados.
- Ícone, pílula com o tipo ("DESVIO", "VENCIMENTO") e uma frase no formato do PRODUCT.md, com ação de texto à direita.
- Nunca preencher o fundo com a cor do estado. Isso mantém o laranja do alerta separado do ouro.
- Quando houver mais de um alerta no mesmo lugar, mostra-se o mais grave e um link com a contagem ("+2 desvios"), para nenhum alerta ficar escondido.

### Avisos temporários (toast) e desfazer

- Canto inferior direito no desktop, acima do menu inferior no celular.
- Fundo `elevated`, borda `border-strong`, ícone do estado e uma frase curta.
- Duração: 4s para confirmações; **5s com botão "Desfazer"** para exclusões simples.
- `aria-live="polite"`; o aviso não rouba o foco.
- Erros que exigem ação não usam toast: aparecem junto do campo ou como alerta na página.

### Modais e painéis

- Fundo `elevated`, raio 12px, `scrim` atrás.
- Cabeçalho com título em `display-m` e botão de fechar sempre visível; Esc fecha; o foco fica preso no modal e volta ao botão que o abriu.
- Rodapé com ações alinhadas à direita: secundária à esquerda, primária à direita.
- Confirmações destrutivas trazem o nome do item e o impacto no texto ("As 4 faturas e os 38 lançamentos serão excluídos"), e o botão repete o verbo ("Excluir cartão").
- Modal não é usado para navegação principal.

### Tabelas

- Linhas de 40px, divisória `border-subtle` entre linhas, sem listras alternadas.
- Cabeçalho em `label`. Data em mono `text-muted`; descrição em `body`; valor em `value-m` alinhado à direita.
- Valor de entrada com "+" e `inflow`; saída com "−" e `outflow`; transferência com "→" e `text-primary`.
- Hover da linha: fundo `elevated`. Coluna ordenável com ícone e `aria-sort`.
- Ações da linha visíveis no foco do teclado, não só no hover.
- Listas com mais de 50 itens usam paginação ou virtualização.
- No celular, a tabela vira lista de dois níveis (descrição e data em cima, valor à direita).

### Componentes de medição (novos)

| Componente | Desenho | Leitura | Uso |
|---|---|---|---|
| **Bússola** | Arco circular de 6px; trilha `border-subtle`; marca do norte (plano) em `text-primary`; zona de tolerância marcada na trilha; arco do desvio em `accent-line` dentro da tolerância e em `warn` fora dela. O ângulo é proporcional ao desvio, com fim de escala em 50%. | Desvio em % ao lado, com a tolerância ("12% · tolerância 15%"). | Desvio geral |
| **Anel de progresso** | Círculo de 5px; trilha `border-subtle`; progresso em `accent-line` (em andamento) ou `inflow` com ícone de check (concluído). | Percentual e data prevista ao lado. | Destinos |
| **Barra de rota** | Bullet chart: trilha de 6px em `elevated`; zona de tolerância em `tolerance`; preenchimento em `text-secondary`; marca vertical de 2px no limite. Acima do limite, preenchimento e valor em `warn` e ícone de alerta. | "R$ 1.416 / 1.200" e o desvio em %. | Rotas |

| **Pote** | Recipiente de 44×52px com borda de 2px na cor do pote e um líquido que sobe até a razão previsto ÷ valor; o topo do líquido é uma onda lenta. Acima de 100%, borda e líquido em `warn`. | "Previsto R$ 1.365 · Livre R$ 1.075" ao lado; "Passa R$ 190" quando estoura. | Potes da Partilha; serve também para Destinos e Rotas. |
| **Fluxo do dinheiro** | Fitas em SVG das entradas para os destinos, largura proporcional ao valor, cor de cada destino com opacidade de 30%, barra fina na chegada e o nome com o valor ao lado. | Rótulo para leitor de tela com cada origem e destino em reais. No celular vira a barra de 100% da divisão. | Etapa 2 (Entradas) da Partilha; candidato a bloco da Ponte de Comando. |

Os cinco têm o valor em texto visível e um rótulo para leitor de tela com valor, limite e situação ("Mercado: R$ 1.416 de R$ 1.200, 18% acima do limite"). A cor nunca é a única informação.

### Quadrado de categoria

Toda lista de categorias (Partilha, Rotas, Diário de Bordo, Cartas) mostra a categoria com um quadrado de 32 a 40px, cantos de 10px, fundo na cor da categoria com 15% de opacidade e o ícone dela na própria cor. Sem cor ou ícone cadastrados: cor neutra (`text-secondary`) e a inicial do nome. O nome da categoria usa `body-strong` com 15px, nunca menor que os valores da linha. As linhas têm 56px ou mais e se separam por divisória `border-subtle`.

### Barra de ação fixa

Telas que terminam numa única ação (aplicar o plano do mês, concluir uma importação) fixam no rodapé uma barra com o resumo do que a ação vai fazer e o botão dourado. É o único ouro da tela. No celular, a barra fica acima do menu inferior e o conteúdo reserva o espaço dela.

### Movimento e microinterações

| Token | Duração | Curva | Uso |
|---|---|---|---|
| `motion-fast` | 100ms | `ease-out` | Hover, pressionado, foco |
| `motion-base` | 180ms | `ease-out` | Abrir menus, trocar abas, expandir |
| `motion-slow` | 240ms | `ease-out` | Abrir modal e painel lateral |
| saída | ~70% da entrada | `ease-in` | Fechar menus e modais |
| `motion-enter` | 500ms, 50ms entre blocos | `ease-out-quart` `cubic-bezier(.25,1,.5,1)` | Entrada dos blocos de uma página, em sequência, subindo 10px |
| `motion-draw` | 900ms | `ease-out-quart` | Desenhar o fluxo do dinheiro e linhas de trajetória |
| `motion-fill` | 800ms | `ease-out-expo` `cubic-bezier(.16,1,.3,1)` | Nível de um pote ou barra mudando de valor |
| `motion-done` | 900ms, uma vez | `ease-out` | Botão da ação final virando o selo de concluído, com um pulso único em volta |

- Animar só `transform` e `opacity`, nunca largura, altura ou posição de layout.
- Modais e menus surgem a partir do elemento que os abriu (escala de 0,96 a 1 + opacidade).
- Indicadores numéricos fazem uma contagem curta (até 400ms) ao carregar o período.
- Ao trocar de período, os gráficos fazem uma transição suave da forma, sem redesenhar do zero.
- Animações nunca bloqueiam a interação e podem ser interrompidas.
- Brilho só no topo dos cards (1px) e no ponteiro do gráfico. Nada de neon ou sombra colorida.
- Mudança de lugar de um elemento (categoria que entra num pote, item que muda de grupo) usa transição de layout por transformação (`framer-motion`, `layout`/`layoutId`), nunca animação de largura ou altura.
- A onda do pote é o único movimento contínuo do produto: só roda com o pote visível e para com movimento reduzido.
- Com `prefers-reduced-motion`, todas as animações ficam desligadas e os valores aparecem prontos.

### Estados de carregamento

- Até 300ms: nada aparece, para evitar piscar.
- De 300ms a 1s: indicador discreto no próprio componente.
- Acima de 1s: skeleton com a forma do conteúdo, reservando o espaço para não deslocar a página.
- Falha de rede: mensagem no lugar do conteúdo com botão "Tentar de novo".

---

## 6. Gráficos

Biblioteca: Recharts, com um tema único compartilhado.

| Elemento | Escuro e claro |
|---|---|
| Grade | `border-subtle`, só linhas horizontais |
| Eixos | Plex Mono 12px, `text-muted`, sem linha de eixo, valores em formato `pt-BR` |
| Série real | `accent-line`, 2,5px |
| Série prevista | `text-muted`, 2px tracejado (5 5) |
| Tolerância | área `tolerance` |
| Ponto atual | círculo `accent` de 5px com contorno `surface` de 2px e rótulo do valor |
| Entradas / saídas | `inflow` / `outflow`, sempre com sinal no rótulo |
| Categorias | Séries da seção 3.4 |
| Tooltip | fundo `elevated`, borda `border-strong`, valores em mono; no claro, sombra suave |

Regras:
- **Tipo de gráfico pelo dado:** tendência no tempo → linha; comparação entre categorias → barras; proporção com até 5 partes → rosca; desvio contra limite → barra de rota (bullet).
- Legenda acima do gráfico, à direita do título. A legenda funciona como filtro: clicar em uma série esconde ou mostra a série.
- Granularidade sempre indicada ("por dia", "por mês").
- Tooltip abre no hover, no toque e no foco do teclado, com o mesmo conteúdo.
- Cada gráfico tem um resumo em texto (`aria-label`) com a conclusão principal e uma tabela equivalente acessível ("Ver como tabela").
- Estados próprios: carregando (skeleton com a forma do gráfico), sem dados (mensagem e ação, nunca eixo vazio) e erro (mensagem e "Tentar de novo").
- No celular, menos marcas no eixo e barras horizontais no lugar de verticais.

---

## 7. Ponte de Comando (tela principal)

### Hierarquia

1. **Posição:** o número mais importante da tela, em `display-xl`, com variação contra o mês anterior.
2. **Indicadores:** entradas, saídas, livre para o mês e desvio geral.
3. **Alertas:** o desvio mais grave do período, com a contagem dos demais.
4. **Trajetória e Rotas:** onde estou contra o previsto e quais rotas desviam.
5. **Diário de Bordo e Destinos:** o que aconteceu por último e para onde estou indo.

### Wireframe (desktop, 1240px)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ◈ AZIMUTE   Ponte de Comando · Diário de Bordo · Rotas · Destinos ·      │
│             Cartas · Mais ▾           [Buscar  Ctrl K]  [tema]  (CV)     │
│             ‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾ (linha de ouro no item ativo)               │
├──────────────────────────────────────────────────────────────────────────┤
│ Ponte de Comando · visão geral do mês         Período ◂ out/2026 ▸       │
│                                                                          │
│ POSIÇÃO                                                                  │
│ R$ 48.210,33                          [Importar extrato] [Registrar +]   │
│ ▲ 2,1% vs setembro · rumo mantido                                        │
├────────────────┬────────────────┬────────────────┬───────────────────────┤
│ ENTRADAS       │ SAÍDAS         │ LIVRE P/ O MÊS │ (◔) DESVIO GERAL      │
│ + R$ 12.400,00 │ − R$ 8.932,18  │ R$ 1.240,00    │     12%               │
│ 4 lançamentos  │ 61 lançamentos │ projeção 31/10 │     tolerância 15%    │
├────────────────┴────────────────┴────────────────┴───────────────────────┤
│ ▌⚠ DESVIO  Desvio de 18% em Mercado. Corrija até dia 25.                 │
│                                          Ver rota →   +2 desvios →       │
├──────────────────────────────────────────────┬───────────────────────────┤
│ TRAJETÓRIA · por dia  ─ Real ┄ Previsto ▒ Tol │ ROTAS                  ↗ │
│  50k ┤                          ▒▒▒▒▒▒▒▒▒▒▒   │ Moradia   2.100 / 2.200  │
│  48k ┤               ●R$ 48.210 ▒▒▒┄┄┄┄       │ ███████████████████▏│ −5%│
│  46k ┤      ╱‾‾╲╱‾‾‾      ┄┄┄┄▒▒▒▒             │ Mercado   1.416 / 1.200  │
│  44k ┤ ╱‾‾‾     ┄┄┄┄▒▒▒▒▒                      │ █████████████████│███+18%⚠│
│      └ 01 ──────────── 15 ──────────── 31     │ Transporte  380 / 600    │
│                             Ver como tabela   │ ████████████        │−37%│
├──────────────────────────────────────────────┼───────────────────────────┤
│ DIÁRIO DE BORDO                  Ver todos → │ DESTINOS               ↗ │
│ 20/10  Salário · Empresa X   RENDA  +9.800,00│ (●) Reserva   100% ✓      │
│ 19/10  Supermercado Central  MERCADO −412,37 │ (◕) Lisboa     62% mar/27 │
│ 18/10  Posto Azul            TRANSP. −180,00 │ (◔) Apto.      18% 2029   │
│ 17/10  Aporte · Reserva      DESTINO →500,00 │                           │
│ 16/10  Aluguel               MORADIA −2.100  │                           │
└──────────────────────────────────────────────┴───────────────────────────┘
```

A seta `↗` no canto de Rotas e Destinos indica card clicável (leva ao módulo). Os indicadores do topo são estáticos.

### Grade e responsividade

- **Desktop (≥ 1024px):** indicadores em 4 colunas iguais, espaço de 12px; corpo em 2 colunas na proporção 2:1.
- **Tablet (768 a 1023px):** indicadores em 2×2; corpo em uma coluna, na ordem Trajetória, Rotas, Diário, Destinos.
- **Celular (< 768px):** menu inferior com 5 destinos; Posição com 32px; indicadores em 2×2; "Registrar" como botão fixo acima do menu inferior; o conteúdo recebe espaço para não ficar escondido sob ele.

### Personalização

O personalizador de blocos que já existe (`dashboard-customizer`) continua. O layout acima é o padrão; os blocos atuais (distribuição por categoria, por classe, por marcador, comparativo mensal, patrimônio por conta) entram como blocos opcionais com o mesmo tratamento de card. Reordenar blocos tem alternativa por botões (subir e descer), não só arrastar.

---

## 7.1 Partilha: o fluxo do mês

A Partilha (`/salario`) é a tela que o produto mais se propõe a entregar (D-18). É um caminho só, de cima para baixo, para um mês: **Plano → Entradas → Potes → Aplicação** (`fluxo.md` do backend, AD-064 e AD-066). O usuário monta uma vez quais categorias e quais contas são de cada pote, e o mês seguinte começa do mesmo ponto. Não existe outra seção que divida o salário. Ela precisa responder, só de passar o olho: como o salário se divide, quanto entrou, para onde vai, o que falta decidir e o que fazer agora.

### Estrutura

- **Coluna única** de até 1080px; todas as seções têm a mesma largura. 48px entre as etapas.
- **Topo:** "Partilha" (`h1`, o único da página) com a linha de apoio, o seletor do mês (‹ Novembro de 2026 ›) e o indicador das 4 etapas: "Passo N de 4" e uma âncora por etapa, com o número num círculo e o estado em texto (Concluída, A da vez, Pendente). A da vez tem borda e fundo `info` e `aria-current="step"`; a concluída troca o número pelo check em `inflow`. Clicar rola suavemente até a seção e põe o foco nela (sem rolagem animada com movimento reduzido).
- **Cada etapa** é uma `section` com o mesmo cabeçalho: número no círculo, título (`h2`) em Archivo 20px, uma linha de explicação em 15px `text-secondary`, à direita o selo do estado com ícone e o que falta ("Confirme as entradas", "2 categorias a distribuir", "Falta aplicar nas Rotas") e, abaixo do selo, as ações secundárias da etapa.
- **Conteúdo numa superfície só:** `bg-card`, borda de 1px, cantos de 12px, 24px de respiro (16px no celular). Sem cartão dentro de cartão: listas internas usam divisórias `border-subtle`; destaques usam fundo tingido sem borda.

### As etapas

1. **Plano.** O modelo ("Modelo Seis potes", com a obra), a barra de 100% da divisão sobre o salário do mês e os potes numa grade de 1, 2 ou 3 colunas, em blocos da mesma altura a partir de 2 colunas. Cada bloco tem o fundo tingido com a cor do pote (9%), o ponto da cor, o nome em 15px/600, a regra em mono (55%, R$ 500,00), a explicação do pote em até 3 linhas com "Saber mais" e, no rodapé, onde o dinheiro fica: as contas do pote, uma por linha com o ícone de banco, a primeira com "recebe as transferências" e as outras com "também guarda" em 13px `text-secondary`; a meta ("Meta Viagem"); ou "Fica na conta onde a entrada caiu". Sem destino, "Escolher para onde vai" em `warn`. Ações: "Trocar de modelo" e "Editar plano"; o editor e a escolha do modelo abrem no mesmo lugar. No editor, o pote com destino em conta ganha "Outras contas do pote" (ou "Também guarda em N contas"), que abre, num fundo `elevated`, a lista das contas ativas com caixa de marcar, sem a primeira; as marcadas vão em `extra_accounts`. Sem plano salvo, a etapa é a escolha do modelo, e as etapas 2 a 4 ficam pendentes com uma linha do que falta.
2. **Entradas.** "Salário de novembro" com o total em `display-xl` (centavos em `text-muted`), a origem e a média como dica. Cada entrada é uma linha: data em mono, descrição sem truncar e conta, valor em `inflow` alinhado à direita, e o estado com ícone e texto: "Dividida em dd/mm" (`inflow`, check), "A dividir" (`warn`, relógio) ou "Já está em {pote}" (`inflow`, cofrinho), quando a entrada "Tudo para" caiu numa conta do pote. Abaixo da descrição, o destino da entrada: com as entradas confirmadas, um seletor de 40px ("Dividir entre os potes" ou "Tudo para {pote}") que grava na hora; antes de confirmar, o destino sugerido em texto com o selo "Sugerido" (fundo `info` a 10% e ícone). No painel "Escolher entradas", cada entrada marcada tem o mesmo seletor. No celular a linha quebra em duas. Abaixo, na mesma superfície, o fluxo do dinheiro: as entradas "Dividir" passam pelo coletor (as regras do plano), e as "Tudo para" vão numa fita própria, na cor do pote, direto até ele; cada entrada diz "Dividir" ou "Tudo para {pote}" na caixa dela. Ações: "Categorias de salário" (painel lateral) e "Escolher entradas" (painel lateral das receitas da janela do mês).
3. **Potes.** "A distribuir" no topo, num bloco tingido com `info` a 5%, sem borda; depois a lista dos potes com divisórias e "Fora dos potes" por último. Cada pote é uma linha: o pote (medição) na cor dele, o nome em 16px/600, a regra, a barra do previsto, "Previsto R$ X · Já saiu R$ Y · N categorias", o valor em mono e o livre em `inflow` ou "Passa R$ X" em `warn` com ícone; abaixo, as contas do pote, "R$ X já transferidos de R$ Y" depois de alguma divisão no mês e o botão de informação com a linha curta da explicação. Abre e fecha as categorias; o pote estourado vem aberto. O pote de guardar (sem categoria) vira uma linha compacta: ponto da cor, nome, regra, "Guardado em {conta}" (ou "Guardado na meta {meta}") com o ícone de banco, "Adicionar categorias" discreto em 13px `text-secondary` e o valor; a falta de categorias não é pendência. A categoria com mês atípico diz na origem "Média sem outubro: gasto atípico (Moto R$ 23.223,00)". Ações: "Médias de gasto" (antes "Padrões de gasto"; o painel marca o mês fora da média em `warn`, com ícone e o valor riscado) e "Novo gasto planejado".
4. **Aplicação.** Duas linhas de ação, nesta ordem, cada uma com ícone, título, explicação, o estado em texto e ícone e o botão à direita: **Limites nas Rotas** ("Vai criar N Rotas e atualizar M", contando só as categorias em potes, com "Só as categorias que estão em potes viram Rota."; depois, o selo "Aplicado") e **Dinheiro nos potes** (cada entrada a dividir com "Dividir", que abre a revisão da divisão; as divididas com o estado; a que já está numa conta do pote com "Já está em {pote}", sem botão; e as divisões recentes com "Desfazer"). Na revisão, o pote sem transferência aparece em "Ficam na conta da entrada" com "Fica em {conta da entrada}".

### Barra de ação fixa

Fixa no rodapé da página (acima do menu inferior no celular), ocupando o próprio espaço no fim da página para não cobrir o conteúdo: previsto de total, livre, "N potes passam do valor" ou "Todos os potes cabem", e a **próxima ação do mês** como o único botão dourado da página, na ordem das etapas: "Confirmar entradas" (abre a escolha das entradas), "Distribuir 19 categorias" (rola até a faixa "A distribuir" e põe o foco nela), "Aplicar nas Rotas", "Dividir Bolsa IC" (a primeira entrada "A dividir") e, com tudo feito, o selo "Mês aplicado". O mês passado só oferece dividir. O indicador de etapas e o selo de cada etapa seguem a mesma ordem. Com o editor do plano aberto, pede para salvar o plano.

### Wireframe (desktop)

```
PARTILHA                                                   ‹ Novembro de 2026 ›
O salário do mês, do plano até o dinheiro em cada pote
Passo 4 de 4
[✓ Plano · Concluída] [✓ Entradas · Concluída] [✓ Potes · Concluída] [④ Aplicação · A da vez]

(✓) Plano                                                        (✓ Concluída)
    Como o salário se divide…                     ⇄ Trocar de modelo [✎ Editar plano]
┌──────────────────────────────────────────────────────────────────────────────┐
│ Modelo Seis potes · T. Harv Eker, Os Segredos da Mente Milionária (2005)       │
│ ████████████████████████▌██████▌█████▌██████▌█████▌███                        │
│ ┌ ● Necessidades   55% ┐ ┌ ● Liberdade fin.  10% ┐ ┌ ● Poupança …     10% ┐   │
│ │ Saídas do dia a dia… │ │ Dinheiro para investir│ │ Guardar para compras│   │
│ │ ⌂ Banco Inter        │ │ ⌂ Mercado Pago        │ │ ⚠ Escolher para onde│   │
│ │   recebe as transf.  │ │   recebe as transf.   │ │                     │   │
│ │ ⌂ Vale alimentação   │ │                       │ │                     │   │
│ │   também guarda      │ │                       │ │                     │   │
│ └──────────────────────┘ └───────────────────────┘ └─────────────────────┘   │
└──────────────────────────────────────────────────────────────────────────────┘

(✓) Entradas                         ⚙ Categorias de salário [✎ Escolher entradas]
┌──────────────────────────────────────────────────────────────────────────────┐
│ Salário de novembro                                                          │
│ R$ 4.437,00    2 entradas confirmadas · Média dos últimos meses R$ 4.703,69  │
│ 30/10  Bolsa IC           Nubank            R$ 4.000,00      ◷ A dividir      │
│        [Dividir entre os potes ˅]                                             │
│ 30/10  Vale alimentação   Caju                R$ 437,00   ⛁ Já está em Necess.│
│        [Tudo para Necessidades ˅]                                             │
│ ──────────────────────────────────────────────────────────────────────────── │
│ [fluxo das entradas para os potes]                                           │
└──────────────────────────────────────────────────────────────────────────────┘

(3) Potes                            ⚙ Médias de gasto  ≡+ Novo gasto planejado
┌──────────────────────────────────────────────────────────────────────────────┐
│ ░ A distribuir (2)  (▣ Lanche R$ 56 · Sugerido: Diversão [Aceitar]) [Aceitar…]│
│ ▟▙ Necessidades 55%  ██████████░░░░░            R$ 2.440,35  Livre R$ 1.075 ˅ │
│    Previsto R$ 1.365 · Já saiu R$ 300 · 2 categorias                         │
│    ⌂ Banco Inter recebe as transferências · ⌂ Vale alimentação também guarda │
│    ⇄ R$ 1.800,00 já transferidos de R$ 2.440,35                               │
│    ⓘ Saídas do dia a dia: moradia, alimentação…                              │
│ ● Liberdade 10%  ⓘ  ⌂ Guardado em Mercado Pago  + Adicionar categorias R$ 400│
│ Fora dos potes · 1 categoria                       Total previsto R$ 150,00 ˅ │
└──────────────────────────────────────────────────────────────────────────────┘

(4) Aplicação                                          (◉ Falta aplicar nas Rotas)
┌──────────────────────────────────────────────────────────────────────────────┐
│ ⛕ Limites nas Rotas · ◉ Vai criar 8 Rotas e atualizar 2    [Aplicar nas Rotas]│
│ ──────────────────────────────────────────────────────────────────────────── │
│ ⑂ Dinheiro nos potes · ◉ 1 entrada a dividir                                  │
│    Bolsa IC  30/10 · Nubank                     R$ 4.000,00        [Dividir]  │
│    Vale      30/10 · Caju                         R$ 437,00  ⛁ Já está em Nec.│
│    Divisões recentes · Vale: R$ 437,00, recebida em 30/10/2026   ↶ Desfazer   │
└──────────────────────────────────────────────────────────────────────────────┘
══════════════════════════════════════════════════════════════════════════════
 Previsto R$ 2.118,90 de R$ 4.437 · Livre R$ 2.318 · ⚠ 1 pote passa  [Aplicar nas Rotas]
```

### Tipografia, cor e alinhamento

- Nada abaixo de 13px; corpo em 14 a 15px; nome de categoria e de pote em 15 a 16px com peso 600; valores em Plex Mono de 14 a 16px com `tabular-nums`, alinhados à direita; o total em `display-xl`; rótulos e valores na mesma linha de base.
- Cor só por tokens. O mesmo pote tem a mesma cor (`--az-serie-N` pela posição no plano, `corDaParte`/`varDaParte`) no bloco da etapa 1, no fluxo, no nível e na barra do previsto da etapa 3. O ouro aparece só na próxima ação da barra fixa. Sem borda colorida só na lateral: avisos usam fundo tingido e ícone (AD-062).
- Alvos de 40px ou mais; foco visível em todos os controles; todo estado tem ícone e texto, além da cor.

### Movimento da tela

- Ao abrir: o topo e as quatro etapas entram em sequência (`motion-enter`, 50ms entre elas), o fluxo se desenha (`motion-draw`) e o líquido de cada pote sobe (`motion-fill`).
- Abrir e fechar um pote: as categorias aparecem e saem por opacidade e transformação (`framer-motion`), sem animar a altura.
- Aceitar uma sugestão: a pílula vai até o pote (transição de layout `layoutId`).
- Aplicar: a ação vira o selo "Aplicado" com o pulso único (`motion-done`), e a barra passa para a próxima ação.
- Com `prefers-reduced-motion`, tudo aparece pronto e a onda fica parada.

### Celular

Em 375px, sem rolagem horizontal: o indicador vira uma grade de 2 por 2; o seletor de destino da entrada ocupa a largura da linha; o cabeçalho da etapa põe o selo e as ações abaixo do título; a grade de potes vira 1 coluna (sem altura igualada); a linha da entrada quebra em duas; os potes ficam fechados, menos os estourados; as pílulas de "A distribuir" quebram a sugestão para baixo; a barra fixa fica acima do menu inferior e o fim da página reserva o espaço dela.

---

## 8. Ícones e imagens

- Ícones: Lucide (já instalado), traço de 1,5px, um único estilo (contorno) em todo o produto. Tamanhos: 16px na interface, 20px em destaque.
- Ícone ao lado de texto visível é decorativo (`aria-hidden="true"`); ícone sozinho tem nome acessível.
- Ícones que carregam significado têm contraste de 3:1 ou mais.
- Sem emoji, sem ilustrações coloridas e sem fotografia dentro do produto. Estados vazios usam um ícone de linha e texto.
- Avatar: iniciais em mono sobre `elevated` com borda `border-strong`.

---

## 9. Acessibilidade

- Contraste mínimo AA em todo texto, nos dois temas (verificado nas tabelas da seção 3).
- Bordas de campos, ícones com significado e elementos gráficos com 3:1 ou mais.
- Foco sempre visível com o anel de `accent-line`; nunca remover `outline` sem substituto; elementos fixos não cobrem o foco.
- Link "Pular para o conteúdo" no início da página; na troca de rota, o foco vai para o título da nova página.
- Ordem de tabulação igual à ordem visual; tudo operável por teclado, inclusive tooltips de gráfico e reordenação de blocos.
- Cor nunca é a única informação: sinal, texto, ícone ou posição acompanham cada estado.
- Gráficos com resumo em texto e tabela equivalente.
- Alvos de toque de 44×44px no celular e 24×24px no desktop.
- Avisos em `aria-live="polite"`; erros de formulário em `role="alert"` ou ligados ao campo.
- Login aceita gerenciador de senhas e colar.
- `prefers-reduced-motion` respeitado em todas as animações.
- Zoom do navegador nunca bloqueado; a interface funciona com texto ampliado em 200%.

---

## 10. Prévia de referência

A prévia validada é uma página HTML estática com a Ponte de Comando, as amostras de todos os tokens e um alternador entre os temas escuro e claro. Ela foi gerada fora do repositório; ao iniciar a Fase 1 (tarefa AZ-08), seu conteúdo serve de base para a página `/design-system`. A prévia é anterior a esta revisão: ainda mostra o desvio em graus e não tem o menu "Mais".

---

## 11. Revisão de usabilidade

A primeira versão destes documentos foi revisada com o diagnóstico de *The Design of Everyday Things* (descoberta, avaliação, recuperação de erro, mapeamento e restrições, 2 pontos cada) e com o checklist do ui-ux-pro-max (acessibilidade, toque, navegação, formulários, movimento e gráficos).

**Nota da primeira versão: 4/10.** Depois das correções: **9/10**, a confirmar com o teste com 5 usuários (AZ-37).

| Problema encontrado | Princípio | Correção |
|---|---|---|
| Desvio exibido em graus: o usuário não sabe se 12° é muito ou pouco. | Avaliação, modelo mental | Desvio e tolerância em %; o arco é só o desenho (D-09). |
| Termos como "Ancoradouros", "Rumos" e "Almanaque" exigiam decorar o glossário; "Rumos" colidia com "rumo mantido". | Descoberta, conhecimento no mundo | Termos comuns mantidos para conta, categoria e calendário; linha de apoio permanente nos demais (D-03, D-11). |
| Erro de exemplo com metáfora ("Coordenada inválida"). | Mensagens de erro | Erros em linguagem comum, com a correção e preservando o que foi digitado. |
| Nenhum caminho de desfazer. | Recuperação de erro | Toast com "Desfazer" por 5s e modal com impacto para exclusões em cascata (D-10). |
| Um único alerta na Ponte de Comando escondia os demais. | Avaliação, estado visível | Alerta mais grave + contagem dos outros. |
| Nove itens na barra principal. | Navegação | Cinco destinos principais e o menu "Mais" (D-12). |
| Cards clicáveis e estáticos com a mesma aparência. | Sinais (signifiers) | Seta no canto e hover só nos clicáveis. |
| Filtros e período podiam ficar fora de vista. | Erro de modo | Cabeçalho padrão com período e chips de filtros ativos. |
| Texto de 11px e controles de 40px no celular. | Toque e legibilidade | Mínimo de 12px, corpo de 16px no celular, alvos de 44px. |
| Gráficos sem estados de carregamento, vazio e erro, nem alternativa acessível. | Gráficos e dados | Estados próprios, tooltip por teclado, tabela equivalente e legenda clicável. |
| Movimento sem tokens nem regra de saída. | Movimento | Tokens de duração, saída mais rápida que entrada, só `transform` e `opacity`. |
