# Azimute · Brand Assets (Logo, Mascote Zimi & Tipografia)

Esta pasta reúne os arquivos públicos oficiais e as decisões visuais aprovadas para o **Azimute**, prontos para consulta, exportação e integração no frontend (`src/`).

---

## 1. Estrutura atual em `public/brand/`

```text
public/brand/
├── README.md                              # Este guia de organização, tipografia e integração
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
├── mascote/                               # Mascote oficial: Zimi (Papagaio Pirata)
│   ├── index.html                         # Vitrine interativa com motions e mouse tracking
│   ├── papagaio-01-no-rumo.svg            # 01 · Estado padrão / estável (000° N)
│   ├── papagaio-02-destino.svg            # 02 · Meta ou economia alcançada
│   ├── papagaio-03-desvio.svg             # 03 · Alerta de desvio na rota (%)
│   ├── papagaio-04-analisando.svg         # 04 · Lendo extrato / importação / fatura
│   ├── papagaio-05-boas-vindas.svg        # 05 · Onboarding / Partilha do salário
│   └── papagaio-06-dormindo.svg           # 06 · Empty state / sem lançamentos
└── tipografia/                            # Prévia comparativa de fontes
    └── index.html                         # Comparação visual (escolha aprovada: Opção 2)
```

> **Dica para produção:** os arquivos `index.html` dentro de `proa-esteira/`, `mascote/` e `tipografia/` são vitrines estáticas de conferência. Antes de publicar em produção, você pode removê-los (ou movê-los para fora de `public/`) se não quiser que fiquem acessíveis pelas rotas `/brand/.../index.html`.

---

## 2. Paleta alinhada ao Design System (`src/app/globals.css`)

* **Ouro Azimute (`--az-gold`):** `#F5A524` (proa da logo, bico, patas e detalhes das penas do Zimi)
* **Grafite Naval (`--az-canvas` / `--az-neutral-900`):** `#07090F` / `#0B1220` (tapa-olho, esteira no modo claro, detalhes das asas)
* **Verde Entrada (`--az-inflow`):** `#3ED6A0` (dark) / `#0B7A55` (light) — base harmônica da plumagem do Zimi
* **Texto Claro (`--az-text-primary`):** `#ECEEF2` / `#F8FAFC` (esteira no modo escuro, máscara facial e peito)

---

## 3. Tipografia Aprovada — Opção 2 (`Outfit` + `Inter` + `JetBrains Mono`)

Escolha validada na prévia comparativa (`public/brand/tipografia/index.html`) para substituir o conjunto anterior (`Archivo 125%` + `IBM Plex Sans` + `IBM Plex Mono`).

### Onde usar cada fonte

| Papel | Fonte | Pesos | Onde aplicar no sistema |
| :--- | :--- | :--- | :--- |
| **Display & Marca (`--font-display`)** | **Outfit** | `500`, `600`, `700` | Wordmark `AZIMUTE` (`logo.tsx`), títulos de página (`display-l`), títulos de seção/modal (`display-m`), títulos de card (`display-s`) e **saldos grandes em destaque (`display-xl` com `tabular-nums`)**. |
| **Interface & Corpo (`--font-sans`)** | **Inter** | `400`, `500`, `600`, `700` | Menus de navegação, textos corridos, descrições, botões, formulários, listas de transações, toasts e falas do **Zimi**. |
| **Instrumento & Dados (`--font-mono`)** | **JetBrains Mono** | `400`, `500`, `600` | Valores numéricos em tabelas e cards (`value-l`, `value-m` com `tabular-nums`), rótulos em caixa alta (`label` — ex. `000° N`, `POSIÇÃO CONSOLIDADA`, `DEZEMBRO · 2026`), badges de categoria e alertas de `%` de desvio. |

### Como configurar no código (`layout.tsx` e `globals.css`)

1. **`src/app/layout.tsx`:** trocar `Archivo`, `IBM_Plex_Sans` e `IBM_Plex_Mono` por:

```ts
import { Outfit, Inter, JetBrains_Mono } from "next/font/google";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});
```

Aplicar `${outfit.variable} ${inter.variable} ${jetbrainsMono.variable}` no `<html>`.

2. **`src/app/globals.css`:**
   * No `@theme`:
     * `--font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;`
     * `--font-mono: var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, monospace;`
     * `--font-display: var(--font-outfit), var(--font-inter), ui-sans-serif, sans-serif;`
   * Nas `@utility`:
     * **`display-xl`:** trocar `font-family: var(--font-mono)` por `font-family: var(--font-display)`, ajustar `font-weight: 600` e manter `font-variant-numeric: tabular-nums`.
     * **`display-l`, `display-m`, `display-s`:** remover `font-stretch: 125%` (que era específico da `Archivo`).
     * **`value-l`, `value-m`, `label`:** manter em `font-family: var(--font-mono)`.
3. **`src/components/layout/logo.tsx`:** remover `[font-stretch:125%]` do wordmark `Azimute`, usando `font-display font-semibold uppercase tracking-[0.1em]`.

---

## 4. Como organizar a integração da Logo e do Mascote em `src/`

### Passo A — Atualizar o Favicon e a Logo do sistema

1. **Favicon (`src/app/icon.svg`):** substituir pelo conteúdo de `public/brand/proa-esteira/proa-esteira-app-icon.svg`.
2. **Componente de Logo (`src/components/layout/logo.tsx`):** atualizar o `SimboloAzimute` com os dois polígonos da **Proa & Esteira** usando as classes de tema (`fill-gold` na proa e `fill-foreground` na esteira) para alternar automaticamente entre modo claro e escuro:
   * `viewBox="0 0 120 120"`
   * Proa: `points="60,14 82,64 60,48 38,64"`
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

---

## 5. Obrigatório na integração: atualizar a documentação do projeto

Quando o agente (ou desenvolvedor) aplicar a logo **Proa & Esteira**, o mascote **Zimi** e a nova tipografia (**Opção 2**) no código em `src/`, **os arquivos de documentação do repositório também devem ser atualizados** na mesma entrega para não ficarem defasados em relação ao sistema:

1. **`DESIGN.md`:**
   * Atualizar a **§4 Tipografia** substituindo `Archivo 125%`, `IBM Plex Sans` e `IBM Plex Mono` por **Outfit** (`--font-display`), **Inter** (`--font-sans`) e **JetBrains Mono** (`--font-mono`), incluindo a mudança do `display-xl` para `Outfit` (`tabular-nums`) e a remoção de `font-stretch: 125%`.
   * Atualizar a **§1 / §8** (e referências à logo provisória `AZ-06`) documentando a logo oficial **Proa & Esteira** e o mascote oficial **Zimi** (os 6 estados, paleta e regras de movimento reduzido).
2. **`PRODUCT.md`:**
   * Registrar o **Zimi** (papagaio pirata navegador da Ponte de Comando) como mascote oficial na identidade/tom de voz do produto e onde ele atua (*empty states*, Partilha, alertas de Desvio, importação e Destinos).
3. **`REDESIGN-BACKLOG.md`:**
   * Atualizar ou registrar os itens referentes à substituição da logo provisória (`AZ-06`), troca das fontes (`AZ-03` / `AZ-04`) e entrada do mascote Zimi.
4. **`README.md` (raiz do frontend):**
   * Atualizar qualquer referência às fontes antigas (`Archivo` / `IBM Plex`) ou instruções visuais que citem a marca antiga.
5. **`src/app/design-system/page.tsx`:**
   * Atualizar a vitrine viva interna do app com a nova escala tipográfica (`Outfit` + `Inter` + `JetBrains Mono`), a logo **Proa & Esteira** e os 6 estados do **Zimi**.
