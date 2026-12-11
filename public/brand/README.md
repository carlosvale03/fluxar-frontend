# Azimute · Brand Assets (Logo & Mascote Zimi)

Esta pasta reúne os arquivos públicos oficiais da identidade visual do **Azimute**, prontos para consulta, exportação e integração futura no frontend (`src/`).

---

## 1. Estrutura atual em `public/brand/`

```text
public/brand/
├── README.md                              # Este guia de organização e integração
├── proa-esteira/                          # Logo oficial (Proa & Esteira)
│   ├── index.html                         # Vitrine local com todas as variantes
│   ├── proa-esteira-escuro.svg            # Principal para fundo escuro (#F5A524 + #F8FAFC)
│   ├── proa-esteira-claro.svg             # Principal para fundo claro (#F5A524 + #0F172A)
│   ├── proa-esteira-mono-escuro.svg       # Monocromático branco (#F8FAFC)
│   ├── proa-esteira-mono-claro.svg        # Monocromático escuro (#0F172A)
│   ├── proa-esteira-current-color.svg     # Versão 1 cor com currentColor
│   ├── proa-esteira-app-icon.svg          # Ícone quadrado arredondado (favicon / app icon)
│   ├── proa-esteira-lockup-escuro.svg     # Logo + wordmark AZIMUTE (escuro)
│   └── proa-esteira-lockup-claro.svg      # Logo + wordmark AZIMUTE (claro)
└── mascote/                               # Mascote oficial: Zimi (Papagaio Pirata)
    ├── index.html                         # Vitrine interativa com motions e mouse tracking
    ├── papagaio-01-no-rumo.svg            # 01 · Estado padrão / estável (000° N)
    ├── papagaio-02-destino.svg            # 02 · Meta ou economia alcançada
    ├── papagaio-03-desvio.svg             # 03 · Alerta de desvio na rota (%)
    ├── papagaio-04-analisando.svg         # 04 · Lendo extrato / importação / fatura
    ├── papagaio-05-boas-vindas.svg        # 05 · Onboarding / Partilha do salário
    └── papagaio-06-dormindo.svg           # 06 · Empty state / sem lançamentos
└── tipografia/                            # Prévia comparativa de fontes (Atual vs Opções 1, 2 e 3)
    └── index.html                         # Grade comparativa (Space Grotesk, Outfit, Plus Jakarta, DM Sans, Inter, Instrument Serif, JetBrains Mono)
```

> **Dica para produção:** os arquivos `index.html` dentro de `proa-esteira/` e `mascote/` são vitrines estáticas de conferência visual. Antes de publicar em produção, você pode removê-los (ou movê-los para fora de `public/`) caso não queira que fiquem acessíveis pelas rotas `/brand/proa-esteira/index.html` e `/brand/mascote/index.html`.

---

## 2. Paleta alinhada ao Design System (`src/app/globals.css`)

* **Ouro Azimute (`--az-gold`):** `#F5A524` (proa da logo, bico, patas e detalhes das penas do Zimi)
* **Grafite Naval (`--az-canvas` / `--az-neutral-900`):** `#07090F` / `#0B1220` (tapa-olho, esteira no modo claro, detalhes das asas)
* **Verde Entrada (`--az-inflow`):** `#3ED6A0` (dark) / `#0B7A55` (light) — base harmônica da plumagem do Zimi
* **Texto Claro (`--az-text-primary`):** `#ECEEF2` / `#F8FAFC` (esteira no modo escuro, máscara facial e peito)

---

## 3. Como organizar na integração em `src/`

### Passo A — Atualizar o Favicon e a Logo do sistema

1. **Favicon (`src/app/icon.svg`):** substituir pelo conteúdo de `public/brand/proa-esteira/proa-esteira-app-icon.svg`.
2. **Componente de Logo (`src/components/layout/logo.tsx`):** atualizar o `SimboloAzimute` com os dois polígonos da **Proa & Esteira** usando as classes de tema (`fill-gold` na proa e `fill-foreground` na esteira) para alternar automaticamente entre modo claro e escuro:
   * Proa: `points="60,14 82,64 60,48 38,64"` (`viewBox="0 0 120 120"`)
   * Esteira: `points="33,75 60,59 87,75 100,104 82,104 60,79 38,104 20,104"`

### Passo B — Transformar o Zimi em componente React interativo

Em vez de carregar os `.svg` via `<img>` (o que trava a troca fluida de estado e impede interação com o cursor), crie um componente único em `src/components/brand/zimi.tsx` (ou `src/components/layout/zimi.tsx`) usando o `framer-motion` já instalado no projeto:

* **Props sugeridas:**
  * `estado`: `'no-rumo' | 'destino' | 'desvio' | 'analisando' | 'boas-vindas' | 'dormindo'`
  * `tamanho?: number` (padrão `64` ou `48`)
  * `interativo?: boolean` (ativa reação no hover/clique e movimento leve acompanhando o ponteiro)
  * `className?: string`
* **Cuidado obrigatório em SVG no React:** usar `useId()` do React para prefixar os IDs de `<linearGradient>` (`pbody-${id}`, `pwing-${id}`, `pbeak-${id}`, `pcrest-${id}`, `pbelly-${id}`, `ppatch-${id}`). Isso evita conflito quando houver dois Zimis na mesma tela.
* **Acessibilidade:** respeitar `prefers-reduced-motion` via `useReducedMotion()` do `framer-motion` (desativando flutuação/pulo quando o usuário preferir movimento reduzido) e manter `aria-hidden="true"` quando o Zimi for decorativo junto de texto.

### Passo C — Onde usar cada estado do Zimi nas telas

| Estado | Quando exibir |
| :--- | :--- |
| `no-rumo` | Ponte de Comando (dashboard) quando todas as rotas estão dentro da tolerância; avatares de dica padrão. |
| `destino` | Meta financeira batida, reserva concluída ou fechamento do mês no verde. |
| `desvio` | Alertas de Rota quando uma categoria ultrapassa a faixa de tolerância (`%` de desvio). |
| `analisando` | Fluxo de importação de extrato/fatura (`importar`) durante leitura e mapeamento. |
| `boas-vindas` | Onboarding, boas-vindas e tela da **Partilha** no dia em que o salário cai. |
| `dormindo` | *Empty states* (contas, cartões, categorias ou metas ainda sem lançamentos). |

### Passo D — Documentar no Design System interno

* Adicionar uma seção para a **Logo Proa & Esteira** e os **6 estados do Zimi** em `src/app/design-system/page.tsx` para facilitar testes visuais no tema claro/escuro dentro da própria aplicação.
