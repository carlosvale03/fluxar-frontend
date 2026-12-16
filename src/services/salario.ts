import { api } from "./apiClient"
import type {
  AjustesDaDivisao,
  CategoriaNaParte,
  DivisaoDoSalario,
  EntradasDoMes,
  EscopoDoInsight,
  InsightsDaPartilha,
  ItemCategoriaEmLote,
  MesDoPlano,
  ModeloDeDivisao,
  PadroesDeGasto,
  PedidoAplicarSobMedida,
  PedidoPreviaSobMedida,
  PlanoDoMes,
  PlanoDoSalario,
  PlanoEnviado,
  PreviaSobMedida,
  RecebimentoDoSalario,
  ReferenciasDoSalario,
  RespostaAceitarSugestoes,
  RespostaAplicarInsight,
  RespostaAplicarSobMedida,
  RespostaCategoriaEmLote,
  RespostaDispensarInsight,
  RevisaoDaDivisao,
  SaidasDaDivisao,
} from "@/types/salario"

// Os ajustes e as saídas só vão no corpo quando têm algum item
function opcionais(adjustments?: AjustesDaDivisao, outflows?: SaidasDaDivisao) {
  const corpo: { adjustments?: AjustesDaDivisao; outflows?: SaidasDaDivisao } = {}
  if (adjustments && Object.keys(adjustments).length) corpo.adjustments = adjustments
  if (outflows && Object.keys(outflows).length) corpo.outflows = outflows
  return corpo
}

// Gestão do salário: todas as rotas dependem do recurso `gestao_do_salario`
// (SALARIO-16); o erro sobe para a tela, que chama tratarErro (AD-042).
export const salarioService = {
  // SALARIO-01 e SALARIO-02
  getModelos: async () => {
    const response = await api.get<ModeloDeDivisao[]>("/salary/models/")
    return response.data
  },

  // SALARIO-12 e SALARIO-14
  getPlano: async () => {
    const response = await api.get<PlanoDoSalario>("/salary/plan/")
    return response.data
  },

  // SALARIO-04 a SALARIO-12: substitui as partes na ordem enviada
  salvarPlano: async (plano: PlanoEnviado) => {
    const response = await api.put<PlanoDoSalario>("/salary/plan/", plano)
    return response.data
  },

  // SALARIO-14: grava só as categorias de receita que contam como salário,
  // sem mexer nas partes; devolve o plano como o GET
  salvarCategorias: async (ids: string[]) => {
    const response = await api.put<PlanoDoSalario>("/salary/categories/", { salary_categories: ids })
    return response.data
  },

  // SALARIO-24
  getPendentes: async () => {
    const response = await api.get<RecebimentoDoSalario[]>("/salary/pending/")
    return response.data
  },

  // SALARIO-29, SALARIO-30 e SALARIO-71: sem `outflows`, nada é descontado,
  // e cada saída vem com a parte sugerida
  revisar: async (
    receipt: string,
    adjustments?: AjustesDaDivisao,
    outflows?: SaidasDaDivisao,
    autoSuggestOutflows?: boolean,
  ) => {
    const response = await api.post<RevisaoDaDivisao>("/salary/divisions/preview/", {
      receipt,
      ...opcionais(adjustments, outflows),
      ...(autoSuggestOutflows ? { auto_suggest_outflows: true } : {}),
    })
    return response.data
  },

  // SALARIO-32 a SALARIO-37: a chave da tentativa vai em todo reenvio (AD-007);
  // SALARIO-68: as saídas escolhidas na revisão; SALARIO-74: o total que a
  // revisão mostrou, para o backend recusar se a divisão mudou desde então
  gerar: async (
    receipt: string,
    idempotencyKey: string,
    adjustments?: AjustesDaDivisao,
    outflows?: SaidasDaDivisao,
    expectedTotal?: string,
    planUpdatedAt?: string | null,
  ) => {
    const response = await api.post<DivisaoDoSalario>("/salary/divisions/", {
      receipt,
      idempotency_key: idempotencyKey,
      ...opcionais(adjustments, outflows),
      ...(expectedTotal !== undefined ? { expected_total: expectedTotal } : {}),
      ...(planUpdatedAt ? { plan_updated_at: planUpdatedAt } : {}),
    })
    return response.data
  },

  getDivisao: async (id: string) => {
    const response = await api.get<DivisaoDoSalario>(`/salary/divisions/${id}/`)
    return response.data
  },

  // SALARIO-45 e SALARIO-49: as divisões ainda no prazo, mais recentes primeiro
  getDivisoesRecentes: async () => {
    const response = await api.get<DivisaoDoSalario[]>("/salary/divisions/", { params: { undoable: true } })
    return response.data
  },

  // SALARIO-46 a SALARIO-51
  desfazer: async (id: string) => {
    const response = await api.post<DivisaoDoSalario>(`/salary/divisions/${id}/undo/`)
    return response.data
  },

  // SALARIO-52, SALARIO-53 e SALARIO-56
  getReferencias: async () => {
    const response = await api.get<ReferenciasDoSalario>("/salary/references/")
    return response.data
  },

  // Planejamento das partes: as rotas exigem `gestao_do_salario` e
  // `orcamentos` (PLANO-31)

  // PMES-54: só consulta a média de cada categoria, os 3 meses e o pote
  // (PMES-55: os padrões salvos e as recusas saíram)
  getPadroes: async (mes: MesDoPlano) => {
    const response = await api.get<PadroesDeGasto>("/salary/spending-patterns/", { params: mes })
    return response.data
  },

  // PLANO-04 e PMES-20: `part` null é "Fora dos potes"; a escolha vale para
  // todos os meses, e pode devolver o plano do mês atualizado
  moverCategoria: async (category: string, part: string | null, mes?: MesDoPlano) => {
    const response = await api.put<CategoriaNaParte>("/salary/category-parts/", {
      category,
      part,
      ...(mes ?? {}),
    })
    return response.data
  },

  // AD-068: a conta da categoria no pote, para todos os meses; null é a primeira
  trocarContaDaCategoria: async (category: string, part: string, account: string | null, mes?: MesDoPlano) => {
    const response = await api.put<CategoriaNaParte>("/salary/category-parts/", {
      category,
      part,
      account,
      ...(mes ?? {}),
    })
    return response.data
  },

  // PMES-18: grava o pote sugerido de todas as categorias a distribuir
  aceitarSugestoesDePote: async (mes?: MesDoPlano) => {
    const response = await api.post<RespostaAceitarSugestoes>(
      "/salary/category-parts/accept-suggestions/",
      mes ? mes : undefined,
    )
    return response.data
  },

  moverCategoriasEmLote: async (items: ItemCategoriaEmLote[], mes?: MesDoPlano) => {
    const response = await api.put<RespostaCategoriaEmLote>("/salary/category-parts/bulk/", {
      items,
      ...(mes ?? {}),
    })
    return response.data
  },

  // PMES-01 e PMES-04 a PMES-06: as receitas da janela do mês, com a
  // escolha, a sugestão e o mês em que cada uma já conta
  getEntradasDoMes: async (mes: MesDoPlano) => {
    const response = await api.get<EntradasDoMes>("/salary/month-plan/incomes/", { params: mes })
    return response.data
  },

  // PMES-03 e PMES-04: grava a escolha do mês e devolve o plano; sem ids,
  // apaga a escolha
  // AD-066: `destinations` leva só os destinos escolhidos ({id da entrada:
  // id do pote | null}, null é "Dividir entre os potes"); as outras entradas
  // mantêm o destino do mês ou recebem a sugestão
  confirmarEntradas: async (mes: MesDoPlano, transactions: string[], destinations?: Record<string, string | null>) => {
    const response = await api.put<PlanoDoMes>("/salary/month-plan/incomes/", {
      ...mes,
      transactions,
      ...(destinations && Object.keys(destinations).length ? { destinations } : {}),
    })
    return response.data
  },

  confirmarEntradasSugeridas: async (mes: MesDoPlano) => {
    const response = await api.post<PlanoDoMes>("/salary/month-plan/incomes/confirm-suggested/", mes)
    return response.data
  },

  // AD-066: troca o destino de uma entrada confirmada; `part` null é "Dividir
  // entre os potes". Devolve o plano do mês
  trocarDestino: async (mes: MesDoPlano, entrada: string, part: string | null) => {
    const response = await api.put<PlanoDoMes>(`/salary/month-plan/incomes/${entrada}/destination/`, { ...mes, part })
    return response.data
  },

  // PLANO-14 a PLANO-25: qualquer mês; sem mês, o atual
  getPlanoDoMes: async (
    mes?: MesDoPlano,
    opcoes?: { incluirDesfaziveis?: boolean; incluirInsights?: boolean },
  ) => {
    const includes: string[] = []
    if (opcoes?.incluirDesfaziveis) includes.push("undoable_divisions")
    if (opcoes?.incluirInsights) includes.push("insights")

    const params =
      mes || includes.length > 0
        ? {
            ...(mes ?? {}),
            ...(includes.length > 0 ? { include: includes.join(",") } : {}),
          }
        : undefined
    const response = await api.get<PlanoDoMes>("/salary/month-plan/", params ? { params } : undefined)
    return response.data
  },

  // PLANO-17: o valor esperado do mês; null apaga
  salvarValorEsperado: async (mes: MesDoPlano, expectedAmount: string | null) => {
    const response = await api.put<PlanoDoMes>("/salary/month-plan/", { ...mes, expected_amount: expectedAmount })
    return response.data
  },

  // PLANO-24 e PMES-39: o previsto só daquele mês (aplicado, grava a Rota)
  ajustarPrevisto: async (mes: MesDoPlano, category: string, value: string) => {
    const response = await api.put<PlanoDoMes>("/salary/month-plan/forecast/", { ...mes, category, value })
    return response.data
  },

  // PLANO-26 a PLANO-28: o plano vira as Rotas do mês
  aplicar: async (mes: MesDoPlano) => {
    const response = await api.post<PlanoDoMes>("/salary/month-plan/apply/", mes)
    return response.data
  },

  // PLANO-35 e PLANO-36
  incluirGastoPlanejado: async (mes: MesDoPlano, gasto: { description: string; category: string; value: string }) => {
    const response = await api.post<PlanoDoMes>("/salary/month-plan/planned/", { ...mes, ...gasto })
    return response.data
  },

  // AD-070: liga ou desliga o dinheiro em conta e, com `accounts`, grava as
  // contas que entram na soma
  escolherContas: async (mes: MesDoPlano, escolha: { show: boolean; accounts?: string[] }) => {
    const response = await api.put<PlanoDoMes>("/salary/month-plan/accounts/", { ...mes, ...escolha })
    return response.data
  },

  // AD-069: "Não repete mais" (repeats falso) ou desfazer (verdadeiro)
  marcarRepeticao: async (mes: MesDoPlano, repeticao: { key: string; category: string; repeats: boolean }) => {
    const response = await api.post<PlanoDoMes>("/salary/month-plan/repeats/", { ...mes, ...repeticao })
    return response.data
  },

  // PLANO-37
  excluirGastoPlanejado: async (id: string) => {
    const response = await api.delete<PlanoDoMes>(`/salary/month-plan/planned/${id}/`)
    return response.data
  },

  // Partilha Inteligente: prévia e aplicação do plano sob medida
  preverPlanoSobMedida: async (dados: PedidoPreviaSobMedida = {}) => {
    const response = await api.post<PreviaSobMedida>("/salary/smart-plan/preview/", dados)
    return response.data
  },

  aplicarPlanoSobMedida: async (dados: PedidoAplicarSobMedida = {}) => {
    const response = await api.post<RespostaAplicarSobMedida>("/salary/smart-plan/apply/", dados)
    return response.data
  },

  // Partilha Inteligente: aprendizado contínuo mês a mês
  getInsights: async () => {
    const response = await api.get<InsightsDaPartilha>("/salary/insights/")
    return response.data
  },

  aplicarInsight: async (dados: {
    insight_id: string
    scope?: EscopoDoInsight
    year?: number
    month?: number
  }) => {
    const response = await api.post<RespostaAplicarInsight>("/salary/insights/apply/", dados)
    return response.data
  },

  dispensarInsight: async (insightId: string) => {
    const response = await api.post<RespostaDispensarInsight>("/salary/insights/dismiss/", {
      insight_id: insightId,
    })
    return response.data
  },
}
