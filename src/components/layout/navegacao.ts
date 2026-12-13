import type { Icon } from "@phosphor-icons/react"
import {
  ArrowsClockwise,
  BookOpenText,
  CalendarBlank,
  Compass,
  CreditCard,
  FileArrowUp,
  FlagPennant,
  GearSix,
  Layout,
  MapTrifold,
  Path,
  Scales,
  Stack,
  Tag,
  Users,
  Vault,
} from "@phosphor-icons/react"

export interface ItemDeNavegacao {
  nome: string
  // Rótulo curto de 1 palavra para a barra inferior do celular
  nomeCurto?: string
  // Linha de apoio em linguagem comum (PRODUCT.md §3, D-03)
  apoio: string
  href: string
  icone: Icon
  grupo?: "operacao" | "planejamento"
  destaque?: boolean
}

// D-12 e AZ-21: cinco destinos principais (com Partilha promovida pelo posicionamento D-18)
export const NAVEGACAO_PRINCIPAL: ItemDeNavegacao[] = [
  { nome: "Ponte de Comando", nomeCurto: "Comando", apoio: "Visão geral do mês", href: "/dashboard", icone: Compass },
  { nome: "Diário de Bordo", nomeCurto: "Diário", apoio: "Entradas e saídas", href: "/transacoes", icone: BookOpenText },
  { nome: "Partilha", nomeCurto: "Partilha", apoio: "Divisão planejada do salário", href: "/salario", icone: Scales },
  { nome: "Rotas", nomeCurto: "Rotas", apoio: "Limites de gasto por categoria", href: "/orcamentos", icone: Path },
  { nome: "Destinos", nomeCurto: "Destinos", apoio: "Metas de economia", href: "/metas", icone: FlagPennant },
]

// ... e o resto agrupado no mega-menu "Mais"
export const NAVEGACAO_MAIS: ItemDeNavegacao[] = [
  { nome: "Contas", apoio: "Saldos das contas e carteiras", href: "/contas", icone: Vault, grupo: "operacao" },
  { nome: "Cartões", apoio: "Faturas abertas e parcelamentos", href: "/cartoes", icone: CreditCard, grupo: "operacao" },
  { nome: "Recorrentes", apoio: "Lançamentos fixos e séries", href: "/transacoes/recorrentes", icone: ArrowsClockwise, grupo: "operacao" },
  { nome: "Cartas", apoio: "Relatórios", href: "/relatorios", icone: MapTrifold, grupo: "operacao", destaque: true },
  { nome: "Calendário", apoio: "Vencimentos e fechamentos", href: "/calendario", icone: CalendarBlank, grupo: "planejamento" },
  { nome: "Categorias", apoio: "Categorias e classes de gasto", href: "/categorias", icone: Stack, grupo: "planejamento" },
  { nome: "Marcadores", apoio: "Tags transversais livres", href: "/tags", icone: Tag, grupo: "planejamento" },
  { nome: "Importar", apoio: "Extratos OFX, CSV e XLSX", href: "/importar", icone: FileArrowUp, grupo: "planejamento", destaque: true },
]

export const NAVEGACAO_ADMIN: ItemDeNavegacao[] = [
  { nome: "Painel geral", apoio: "Saúde do sistema", href: "/admin/dashboard", icone: Layout },
  { nome: "Usuários", apoio: "Contas e planos", href: "/admin/usuarios", icone: Users },
  { nome: "Configurações", apoio: "Manutenção e limites", href: "/admin/configuracoes", icone: GearSix },
]

// AZ-21.2: o item acende também nas páginas filhas (/cartoes/12 acende Cartões).
// Um item mais específico da mesma lista (Recorrentes) vence o mais geral.
export function itemAtivo(pathname: string, itens: ItemDeNavegacao[]): string | null {
  const candidatos = itens
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)
  return candidatos[0]?.href ?? null
}

// Rotas sem a casca do app (cabeçalho, rodapé e menu inferior): AZ-21.6
const ROTAS_SEM_CASCA = ["/auth", "/termos/aceite", "/manutencao"]

export function semCasca(pathname: string): boolean {
  return ROTAS_SEM_CASCA.some((rota) => pathname === rota || pathname.startsWith(`${rota}/`))
}
