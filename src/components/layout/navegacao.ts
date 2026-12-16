import type { LucideIcon } from "lucide-react"
import {
  BookOpen,
  Calendar,
  Compass,
  CreditCard,
  Flag,
  Landmark,
  Layers,
  LayoutDashboard,
  Map,
  Repeat,
  Route,
  Scale,
  Settings,
  Tag,
  Upload,
  Users,
} from "lucide-react"

export interface ItemDeNavegacao {
  nome: string
  // Rótulo curto de 1 palavra para a barra inferior do celular
  nomeCurto?: string
  // Linha de apoio em linguagem comum (PRODUCT.md §3, D-03)
  apoio: string
  href: string
  icone: LucideIcon
  grupo?: "operacao" | "planejamento"
  destaque?: boolean
}

// D-12 e AZ-21: cinco destinos principais (com Partilha promovida pelo posicionamento D-18)
export const NAVEGACAO_PRINCIPAL: ItemDeNavegacao[] = [
  { nome: "Ponte de Comando", nomeCurto: "Comando", apoio: "Visão geral do mês", href: "/dashboard", icone: Compass },
  { nome: "Diário de Bordo", nomeCurto: "Diário", apoio: "Entradas e saídas", href: "/transacoes", icone: BookOpen },
  { nome: "Partilha", nomeCurto: "Partilha", apoio: "Divisão planejada do salário", href: "/salario", icone: Scale },
  { nome: "Rotas", nomeCurto: "Rotas", apoio: "Limites de gasto por categoria", href: "/orcamentos", icone: Route },
  { nome: "Destinos", nomeCurto: "Destinos", apoio: "Metas de economia", href: "/metas", icone: Flag },
]

// ... e o resto agrupado no mega-menu "Mais"
export const NAVEGACAO_MAIS: ItemDeNavegacao[] = [
  { nome: "Contas", apoio: "Saldos das contas e carteiras", href: "/contas", icone: Landmark, grupo: "operacao" },
  { nome: "Cartões", apoio: "Faturas abertas e parcelamentos", href: "/cartoes", icone: CreditCard, grupo: "operacao" },
  { nome: "Recorrentes", apoio: "Lançamentos fixos e séries", href: "/transacoes/recorrentes", icone: Repeat, grupo: "operacao" },
  { nome: "Cartas", apoio: "Relatórios", href: "/relatorios", icone: Map, grupo: "operacao" },
  { nome: "Calendário", apoio: "Vencimentos e fechamentos", href: "/calendario", icone: Calendar, grupo: "planejamento" },
  { nome: "Categorias", apoio: "Categorias e classes de gasto", href: "/categorias", icone: Layers, grupo: "planejamento" },
  { nome: "Marcadores", apoio: "Tags transversais livres", href: "/tags", icone: Tag, grupo: "planejamento" },
  { nome: "Central de dados", apoio: "Importe extratos, exporte e gerencie lotes", href: "/importar", icone: Upload, grupo: "planejamento" },
]

export const NAVEGACAO_ADMIN: ItemDeNavegacao[] = [
  { nome: "Painel geral", apoio: "Saúde do sistema", href: "/admin/dashboard", icone: LayoutDashboard },
  { nome: "Usuários", apoio: "Contas e planos", href: "/admin/usuarios", icone: Users },
  { nome: "Configurações", apoio: "Manutenção e limites", href: "/admin/configuracoes", icone: Settings },
]

// AZ-21.2: o item acende também nas páginas filhas (/cartoes/12 acende Cartões).
// Um item mais específico (/transacoes/recorrentes) vence o mais geral (/transacoes).
export function itemAtivo(pathname: string, itens: ItemDeNavegacao[]): string | null {
  const candidatos = itens
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)
  return candidatos[0]?.href ?? null
}

export function navegacaoAtiva(pathname: string): {
  ativoPrincipal: string | null
  ativoMais: string | null
} {
  const rota = itemAtivo(pathname, [...NAVEGACAO_PRINCIPAL, ...NAVEGACAO_MAIS])
  return {
    ativoPrincipal: NAVEGACAO_PRINCIPAL.some((i) => i.href === rota) ? rota : null,
    ativoMais: NAVEGACAO_MAIS.some((i) => i.href === rota) ? rota : null,
  }
}

// Rotas sem a casca do app (cabeçalho, rodapé e menu inferior): AZ-21.6
const ROTAS_SEM_CASCA = ["/auth", "/termos/aceite", "/manutencao"]

export function semCasca(pathname: string): boolean {
  return ROTAS_SEM_CASCA.some((rota) => pathname === rota || pathname.startsWith(`${rota}/`))
}
