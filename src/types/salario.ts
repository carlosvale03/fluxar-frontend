// Gestão do salário (SALARIO-01 a SALARIO-56). Dinheiro e percentuais vêm
// da API como texto com duas casas ("1500.00", "50.00"), como em AD-041.

export type RegraDaParte = "FIXED" | "PERCENT"
export type TipoDeDestino = "ACCOUNT" | "GOAL" | "SALARY_ACCOUNT"
export type ReferenciaDaParte = "ESSENCIAL" | "DISPENSAVEL" | ""

// SALARIO-01 e SALARIO-02: os modelos da literatura e o Personalizado
export interface ParteDoModelo {
  name: string
  rule_type: RegraDaParte
  value: string
  destination_type: TipoDeDestino | null
  reference: ReferenciaDaParte
}

export interface ModeloDeDivisao {
  code: string
  name: string
  author: string | null
  book: string | null
  parts: ParteDoModelo[]
}

// AD-066: uma conta do pote; a primeira (`primary`) recebe as transferências,
// e as outras também guardam o dinheiro dele
export interface ContaDoPote {
  id: string
  name: string
  primary: boolean
}

// AD-068: o que cabe numa conta do pote no mês (`amount`) e o que já chegou
// nela (`received`)
export interface ContaDoPoteNoMes extends ContaDoPote {
  amount: string
  received: string
}

// AD-066: um pote citado pela entrada (o destino dela)
export interface PoteDaEntrada {
  id: string
  name: string
}

// SALARIO-04 a SALARIO-07, SALARIO-55: uma parte do plano salvo
export interface ParteDoPlano {
  id: string
  name: string
  rule_type: RegraDaParte
  value: string
  destination_type: TipoDeDestino | null
  destination_name: string | null
  account: string | null
  goal: string | null
  // AD-066: as contas do pote, a que recebe as transferências antes das
  // outras, e os ids das contas a mais
  accounts?: ContaDoPote[]
  extra_accounts?: string[]
  reference: ReferenciaDaParte
  goal_monthly_needed: string | null
  goal_target_date: string | null
}

export interface PlanoDoSalario {
  has_plan: boolean
  parts: ParteDoPlano[]
  // SALARIO-14: ids das categorias de receita que contam como salário
  salary_categories: string[]
  // Partilha Inteligente: origem do plano salvo e ritmo escolhido
  plan_origin?: OrigemDoPlano
  pace?: RitmoDoPlano | ""
}

// Corpo do PUT /salary/plan/
export interface ParteEnviada {
  // AD-059: o id da parte que veio do plano salvo; parte nova vai sem id
  id?: string
  name: string
  rule_type: RegraDaParte
  value: string
  destination_type?: TipoDeDestino | null
  account?: string | null
  goal?: string | null
  // AD-066: as contas que também guardam o dinheiro do pote, além da primeira
  extra_accounts?: string[]
  reference?: ReferenciaDaParte
}

export interface PlanoEnviado {
  parts: ParteEnviada[]
  salary_categories?: string[]
}

// SALARIO-13, SALARIO-29: um item calculado
export interface ItemDaDivisaoCalculada {
  part_id: string | null
  name: string
  destination_type: TipoDeDestino | null
  destination_name: string | null
  amount: string
  reduced: boolean
  adjusted: boolean
  generates_transaction: boolean
  origin_account?: { id: string; name: string }
  // AD-068: a conta que recebe; um pote com mais de uma conta tem um item por
  // conta, juntos, e a soma dos `amount` é o valor do pote
  account_name?: string | null
  // SALARIO-66 e SALARIO-67: na revisão, o já gasto (saídas descontadas na
  // parte), o que será transferido e quanto as saídas passaram do valor
  spent?: string
  transfer?: string
  exceeded?: string
}

// SALARIO-24: um salário efetivado ainda não dividido
export interface RecebimentoDoSalario {
  id: string
  description: string
  amount: string
  date: string
  account: string
  account_name: string
  category: string | null
  category_name: string | null
  imported: boolean
}

// SALARIO-64 e SALARIO-65: uma saída da conta do salário desde o recebimento.
// CREDIT_CARD é a compra no cartão paga com a conta do salário (a data é a do
// pagamento e o destino é o nome do cartão)
export type TipoDeSaida = "EXPENSE" | "TRANSFER_OUT" | "INVOICE_PAYMENT" | "CREDIT_CARD"

export interface SaidaDoSalario {
  id: string
  date: string
  description: string
  amount: string
  type: TipoDeSaida
  destination_name: string | null
  destination_kind?: "GOAL" | "ACCOUNT" | null
  category_name: string | null
  suggested_part_id: string | null
  // A parte escolhida no pedido para a saída inteira, ecoada pela API
  part_id: string | null
  // AD-065: a repartição do pedido entre os potes, ou [] quando não foi repartida
  split: { part_id: string; amount: string }[]
  // AD-065: na transferência para outra conta do usuário, as saídas dessa
  // conta desde a transferência, só como ajuda para repartir; senão, null
  after_transfer: SaidasDepoisDaTransferencia | null
}

export interface SaidasDepoisDaTransferencia {
  account_name: string
  outflows: { date: string; description: string; amount: string; category_name: string | null }[]
}

// SALARIO-29 e SALARIO-30: a revisão, sem gravar nada. Com saídas
// descontadas, `total` e `free` já vêm descontados (SALARIO-72)
export interface RevisaoDaDivisao {
  receipt: RecebimentoDoSalario
  items: ItemDaDivisaoCalculada[]
  outflows: SaidaDoSalario[]
  total: string
  free: string
  date: string
  plan_updated_at?: string | null
}

// Ajustes da revisão: id da parte para o valor ("450.00")
export type AjustesDaDivisao = Record<string, string>

// AD-065: quanto de uma saída sai de um pote ("400.00")
export interface PartilhaDaSaida {
  part: string
  amount: string
}

// SALARIO-71 e AD-065: id da saída para o id da parte (a saída inteira), a
// lista de potes com valores (a saída repartida) ou null para não descontar
export type SaidasDaDivisao = Record<string, string | null | PartilhaDaSaida[]>

// SALARIO-68: uma saída descontada na divisão (campos nulos se ela foi
// apagada depois)
export interface SaidaDescontada {
  id: string | null
  date: string | null
  description: string | null
  amount: string | null
  type: TipoDeSaida | null
  part_name: string | null
  // AD-065: quanto saiu de cada pote; ausente nas divisões antigas
  parts?: { part_name: string | null; amount: string }[]
}

// SALARIO-44: uma transação criada pela divisão
export interface TransacaoDaDivisao {
  transfer_id: string | null
  out_transaction_id: string | null
  in_transaction_id: string | null
  kind: "TRANSFER" | "GOAL_DEPOSIT"
  part_name: string
  origin_account: { id: string | null; name: string | null }
  destination_type: TipoDeDestino | null
  destination_name: string | null
  account: string | null
  goal: string | null
  amount: string
  date: string
}

export interface DivisaoDoSalario {
  id: string
  receipt: {
    id: string
    amount: string
    account: string | null
    account_name: string | null
    date: string | null
    description: string | null
  }
  items: {
    // AD-068: o pote e a conta do item; um pote pode ter um item por conta
    part_id?: string | null
    account_name?: string | null
    name: string
    destination_type: TipoDeDestino | null
    destination_name: string | null
    amount: string
    reduced: boolean
    generates_transaction: boolean
    spent?: string
    transfer?: string
    exceeded?: string
  }[]
  // SALARIO-68: o que foi descontado; ausente nas divisões antigas
  outflows?: SaidaDescontada[]
  // SALARIO-77: quantas saídas descontadas mudaram ou foram apagadas depois
  // da divisão
  outflows_changed?: number
  transactions: TransacaoDaDivisao[]
  total: string
  free: string
  date: string
  created_at: string
  can_undo_until: string
  undone_at: string | null
}

// SALARIO-52, SALARIO-53 e SALARIO-56: o comprometido no mês e as médias
export interface MediaDaClasse {
  class_id: string | null
  class_name: string
  reference: ReferenciaDaParte
  average: string
}

export interface ReferenciasDoSalario {
  committed: {
    recurring_pending: string
    invoices_due: string
    total: string
  }
  history: {
    months_used: number
    salary_average: string
    expense_average: string
    difference_average: string
    by_class: MediaDaClasse[]
  }
  // PMES-50 e PMES-51: o total do mês atual quando ele tem entradas
  // confirmadas; senão, null
  month_salary: { year: number; month: number; amount: string } | null
}

// Planejamento das partes (PLANO-01 a PLANO-37). Dinheiro em texto com duas
// casas (AD-041); `deviation` é número (percentual com duas casas); datas em
// "AAAA-MM-DD".

// PMES-54: o painel "Médias de gasto" só consulta a média de cada
// categoria, os 3 meses que a formam e o pote dela. `part` null com
// `outside` falso é "A distribuir"; com `outside` verdadeiro, "Fora dos potes"
export interface GastoDoMes {
  year: number
  month: number
  spent: string
  // AD-066: o mês atípico, fora da média
  excluded?: boolean
}

// AD-066: o maior gasto do mês que ficou fora da média
export interface GastoAtipico {
  year: number
  month: number
  description: string
  amount: string
}

export interface PadraoDaCategoria {
  category: string
  category_name: string
  part: { id: string; name: string } | null
  outside: boolean
  average: string
  months: GastoDoMes[]
}

export interface PadroesDeGasto {
  months: MesDoPlano[]
  categories: PadraoDaCategoria[]
}

// PLANO-04 e PMES-20: o pote da categoria; null é "Fora dos potes"
export interface CategoriaNaParte {
  category: string
  part: string | null
  // AD-068: a conta escolhida no pote; null é a primeira
  account?: string | null
  month_plan?: PlanoDoMes
}

export interface ItemCategoriaEmLote {
  category: string
  part: string | null
  account?: string | null
}

export interface RespostaAceitarSugestoes {
  accepted: number
  month_plan?: PlanoDoMes
}

export interface RespostaCategoriaEmLote {
  updated: number
  month_plan?: PlanoDoMes
}

// PLANO-20 e PLANO-21: de onde vem um certo do mês; AD-069: `repeat` é o
// gasto que se repete todo mês e ainda não foi lançado
export type OrigemDoCerto = "recurring" | "card_or_installment" | "pending" | "repeat"

export interface CertoDoMes {
  // Nulo no gasto que se repete, que ainda não é uma transação
  id: string | null
  // AD-069: a chave do gasto que se repete, para "Não repete mais"
  key?: string | null
  description: string
  date: string
  amount: string
  origin: OrigemDoCerto
}

// AD-069: a situação de um gasto comprometido no mês
export type SituacaoDoComprometido = "paid" | "pending" | "expected" | "late"

export interface ItemDoComprometido extends CertoDoMes {
  status: SituacaoDoComprometido
  // Nulos na despesa pendente sem categoria
  category: string | null
  category_name: string | null
  // Nulo fora dos potes
  part: { id: string; name: string } | null
}

// AD-069: o dinheiro comprometido do mês e o que o salário ainda não comprometeu
export interface ComprometidoDoMes {
  total: string
  paid: string
  to_pay: string
  repeats: string
  outside: string
  late_count: number
  // Nulo quando o mês não tem total
  free: string | null
  items: ItemDoComprometido[]
  // AD-070: o dinheiro em conta, somado quando `show`
  accounts?: DinheiroEmConta
}

// AD-070: uma conta ativa no dinheiro em conta
export interface ContaNoComprometido {
  id: string
  name: string
  institution: string | null
  color: string | null
  balance: string
  // O salário do mês que caiu nela, que não conta de novo
  salary: string
  included: boolean
}

// AD-070: o dinheiro das contas marcadas, sem o salário do mês que caiu
// nelas, e o não comprometido com ele
export interface DinheiroEmConta {
  show: boolean
  balance: string
  salary: string
  balance_without_salary: string
  free: string
  included_count: number
  items: ContaNoComprometido[]
}

// PLANO-35: um gasto planejado só para o mês
export interface GastoPlanejado {
  id: string
  description: string
  amount: string
}

// PMES-53: de onde vem o previsto da categoria
export type OrigemDoPrevisto = "media" | "certos" | "ajuste" | "sem_media"

// PLANO-19, PLANO-21, PLANO-24 e PLANO-32: uma categoria no plano do mês.
// `spent` e `deviation` só vêm no mês atual
export interface CategoriaDoPlanoDoMes {
  category: string
  category_name: string
  // PMES-59: o ícone (nome do lucide) e a cor cadastrados na categoria
  category_icon: string | null
  category_color: string | null
  expense_class?: { id: string; name: string; color: string } | null
  part: string | null
  // AD-068: a conta da categoria no pote (a escolhida ou a primeira); null
  // fora dos potes ou num pote sem contas
  account?: { id: string; name: string } | null
  // PMES-35: a média do mês e os meses que a formam (menos de 3 com
  // histórico curto)
  average: string
  average_months: GastoDoMes[]
  // AD-066: o mês que ficou fora da média, com o maior gasto dele
  atypical?: GastoAtipico | null
  forecast_origin: OrigemDoPrevisto
  // PMES-38: o limite da Rota no mês anterior, quando é diferente do previsto
  last_month: { year: number; month: number; amount: string } | null
  certain_total: string
  certain: CertoDoMes[]
  planned: GastoPlanejado[]
  adjusted: string | null
  forecast: string
  without_budget?: boolean
  spent: string | null
  deviation: number | null
}

// PLANO-14, PLANO-18, PLANO-22 e PLANO-33: uma parte no plano do mês; o
// livre pode ser negativo e o excesso só vem quando o previsto passa do valor
export interface ParteDoPlanoDoMes {
  id: string
  name: string
  amount: string | null
  forecast_total: string
  free: string | null
  excess: string | null
  spent: string | null
  deviation: number | null
  // AD-066: as contas do pote e o que as divisões ativas já transferiram para
  // ele ou descontaram dele pelas saídas (AD-065)
  accounts?: ContaDoPote[]
  // AD-068: por conta, o que cabe nela no mês e o que já chegou
  accounts_split?: ContaDoPoteNoMes[]
  transferred?: string
  already_spent?: string
  // AD-069: os certos das categorias do pote, já dentro do previsto
  committed?: string
  // Partilha Inteligente: aderência entre o limite do pote e a média real de 3m
  historical_average?: string | null
  adherence_status?: StatusDeAderencia | null
  adherence_delta?: string | null
  categories: CategoriaDoPlanoDoMes[]
}

// PLANO-23: as categorias fora das partes. `categories` traz só as com
// previsto; `without_forecast`, as sem previsto, fora do total
export interface SemParteDoMes {
  forecast_total: string
  spent: string | null
  deviation: number | null
  categories: CategoriaDoPlanoDoMes[]
  without_forecast: CategoriaDoPlanoDoMes[]
}

// PMES-16, PMES-17 e PMES-23: uma categoria sem pote gravado, com o pote
// sugerido e a marca de nova
export interface CategoriaADistribuir extends CategoriaDoPlanoDoMes {
  suggested_part: { id: string; name: string } | null
  is_new: boolean
}

// PMES-03, PMES-07 e PMES-11 (AD-060): de onde vem o total do mês. Sem
// entradas nem valor esperado, a origem é null
export type OrigemDoTotal = "entradas" | "sugestao" | "informado"

// PMES-01 e PMES-08: uma receita que forma (ou pode formar) o total do mês
export interface EntradaDoMes {
  id: string
  date: string
  description: string
  account: string | null
  account_name: string | null
  category: string | null
  category_name: string | null
  amount: string
  status: string
  // Fluxo da Partilha, etapa 4 (AD-064): a divisão ativa da entrada e se ela
  // pode ser dividida agora. Na janela de escolha, os dois podem faltar
  division?: { id: string; date: string } | null
  can_divide?: boolean
  // AD-066: o destino gravado (null é "Dividir entre os potes"), o sugerido
  // para a entrada ainda não confirmada e o estado do dinheiro dela
  destination?: PoteDaEntrada | null
  suggested_destination?: PoteDaEntrada | null
  state?: EstadoDaEntrada
}

// AD-066: "Dividida em dd/mm", "A dividir" ou "Já está em {pote}"
export type EstadoDaEntrada = "dividida" | "a_dividir" | "ja_no_pote"

// PMES-01, PMES-04 a PMES-06: uma receita da janela do mês, na lista
export interface EntradaDaJanela extends EntradaDoMes {
  selected: boolean
  suggested: boolean
  // PMES-04: o mês em que a entrada já conta; null quando está livre
  used_in: MesDoPlano | null
}

export interface EntradasDoMes {
  window: { start: string; end: string }
  incomes: EntradaDaJanela[]
}

// PLANO-14 a PLANO-25: o plano de um mês; sem plano de divisão salvo, só os
// campos do mês
export interface PlanoDoMes {
  year: number
  month: number
  editable: boolean
  is_current_month: boolean
  has_plan: boolean
  applied: boolean
  applied_at: string | null
  // PMES-40: o assistente da primeira vez saiu da página (AD-064); a API
  // ainda manda o campo
  first_time: boolean
  total?: string | null
  total_origin?: OrigemDoTotal | null
  // PMES-07 e PMES-08: as entradas que formam o total
  incomes?: EntradaDoMes[]
  incomes_confirmed?: boolean
  // AD-066: a soma das entradas "Dividir", a base das regras do plano
  incomes_split_total?: string | null
  // PMES-13: a média de salário do histórico, só como dica
  salary_average?: string
  expected_amount?: string | null
  // PMES-12: o valor esperado deixou de contar porque o mês tem entradas
  expected_ignored?: boolean
  parts?: ParteDoPlanoDoMes[]
  unassigned?: SemParteDoMes
  // PMES-15 a PMES-17: as categorias sem pote gravado
  to_distribute?: CategoriaADistribuir[]
  suggestions_count?: number
  suggested_income_ids?: string[]
  has_active_divisions?: boolean
  unlinked_transferred?: string
  undoable_divisions?: DivisaoDoSalario[]
  // PMES-48: as Rotas que aplicar vai criar e atualizar; AD-066: só as
  // categorias que estão em potes contam
  apply_preview?: { create: number; update: number }
  committed?: ComprometidoDoMes
  // Partilha Inteligente: sugestões aprendidas mês a mês (quando include=insights)
  insights?: InsightsDaPartilha | null
}

// Mês do plano, como a API recebe
export interface MesDoPlano {
  year: number
  month: number
}

// Partilha Inteligente: plano sob medida (baseado em histórico real) e insights
export type OrigemDoPlano = "" | "SMART" | "TEMPLATE" | "CUSTOM"
export type RitmoDoPlano = "confortavel" | "equilibrado" | "acelerado"
export type EstabilidadeDeRenda = "stable" | "mixed" | "variable"
export type StatusDeAderencia = "aligned" | "tight" | "slack"

export interface OutlierResumo {
  description: string
  amount: string
  date: string
  category: string
}

export interface ResumoOutliers {
  excluded_expenses_count: number
  excluded_expenses_total: string
  excluded_expenses_sample: OutlierResumo[]
  excluded_incomes_count: number
  excluded_incomes_total: string
  excluded_incomes_sample: OutlierResumo[]
  expense_cutoff: string | null
  income_cutoff: string | null
}

export interface DiagnosticoSobMedida {
  months_analyzed: number
  monthly_income: string | null
  voucher_monthly: string | null
  income_stability: EstabilidadeDeRenda
  income_volatility_pct: number | null
  essential_pct: number | null
  discretionary_pct: number | null
  savings_rate_pct: number | null
  emergency_reserve_amount: string | null
  emergency_reserve_months: number | null
  emergency_reserve_target_months: number
  active_goals_count: number
  active_goals_monthly_needed: string | null
  outliers?: ResumoOutliers
  bullets: string[]
}

export interface CategoriaSugeridaSobMedida {
  id: string
  name: string
  icon?: string | null
  color?: string | null
  account?: string | null
}

export interface PoteSobMedida {
  role: string
  name: string
  rule_type: RegraDaParte
  value: string
  estimated_amount: string | null
  baseline_pct: number | null
  delta_pct: number | null
  destination_type: TipoDeDestino | null
  destination_name: string | null
  account: string | null
  goal: string | null
  extra_accounts: string[]
  reference: ReferenciaDaParte
  reason: string
  categories: CategoriaSugeridaSobMedida[]
}

export interface ResumoDoRitmo {
  savings_pct: number
  lifestyle_pct: number
}

export interface PreviaSobMedida {
  eligible?: boolean
  min_months_required?: number
  months_remaining?: number
  source: "history" | "insufficient_history"
  confidence: "very_high" | "high" | "medium" | "insufficient"
  needs_cold_start?: boolean
  pace: RitmoDoPlano
  pace_warning: string | null
  profile_label: string
  diagnosis: DiagnosticoSobMedida
  parts: PoteSobMedida[]
  paces_summary: Partial<Record<RitmoDoPlano, ResumoDoRitmo>>
}

export interface PedidoPreviaSobMedida {
  pace?: RitmoDoPlano
  monthly_income?: string | null
}

export interface PedidoAplicarSobMedida extends PedidoPreviaSobMedida {
  parts_override?: ParteEnviada[]
  year?: number
  month?: number
}

export interface RespostaAplicarSobMedida {
  plan: PlanoDoSalario
  categories_mapped: number
  month_plan?: PlanoDoMes
}

export type TipoDeInsight =
  | "income_drop"
  | "rebalance_pair"
  | "persistent_overshoot"
  | "goal_milestone"
  | "chronic_surplus"
  | "income_raise"

export type EscopoDoInsight = "plan_only" | "plan_and_current_month"

export interface ItemPreviewInsight {
  part_id: string | null
  name: string
  before_pct?: string | null
  after_pct?: string | null
  before_amount?: string | null
  after_amount?: string | null
  before_destination?: string | null
  after_destination?: string | null
}

export interface InsightDaPartilha {
  id: string
  type: TipoDeInsight
  priority: number
  title: string
  description: string
  cta_label: string
  supports_scope: boolean
  preview: ItemPreviewInsight[]
}

export interface InsightsDaPartilha {
  fresh_start_hint: boolean
  count: number
  top_insight: InsightDaPartilha | null
  items: InsightDaPartilha[]
}

export interface RespostaAplicarInsight {
  applied: boolean
  plan: PlanoDoSalario
  month_plan?: PlanoDoMes
  insights?: InsightsDaPartilha
}

export interface RespostaDispensarInsight {
  dismissed: boolean
  cooldown_days: number
  insights?: InsightsDaPartilha
}
