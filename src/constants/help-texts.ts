export const HELP_CONTENTS = {
    SAVINGS_RATE: {
        title: "Poder de aporte",
        description: "Mostra qual parte das suas entradas ficou livre para guardar ou investir neste período. Manter esse ritmo garante folga e acelera seus Destinos."
    },
    NET_WORTH: {
        title: "Patrimônio",
        description: "Soma o dinheiro em contas, cofrinhos e investimentos e subtrai as faturas em aberto dos cartões. Mostra sua posição real após descontar o que já foi comprometido no crédito."
    },
    FOCUSED_MONITOR: {
        title: "Vigilância nas Cartas",
        description: "Permite escolher categorias ou marcadores específicos para acompanhar de perto. Compara o ritmo atual do mês com a sua média histórica."
    },
    SPENDING_FREQUENCY: {
        title: "Mapa de atividade",
        description: "Mostra em quais dias da semana você registra mais movimentações. Ajuda a perceber padrões como gastos concentrados no fim de semana."
    },
    INVESTMENT_ANALYSIS: {
        title: "Aportes e investimentos",
        description: "Acompanha o capital movido para suas contas de investimento. Esse valor representa reserva construída para o futuro, não gasto."
    },
    LIQUIDITY_RATIO: {
        title: "Reserva em liquidez",
        description: "Indica quantos meses de gasto o seu saldo disponível e em cofrinhos consegue cobrir hoje. Ajuda a medir segurança diante de imprevistos."
    },
    DAILY_CASH_FLOW: {
        title: "Corrente · Saldo dia a dia",
        description: "Mostra entradas e saídas ao longo dos dias do mês. Permite enxergar em quais datas o caixa fica mais pressionado."
    },
    TOTAL_BALANCE: {
        title: "Disponível em contas",
        description: "Soma dos saldos atuais das contas correntes e carteiras ativas. É o dinheiro pronto para usar nas obrigações do dia a dia."
    },
    NET_RESULT: {
        title: "Resultado do mês",
        description: "Diferença entre tudo que entrou e tudo que saiu no período. Positivo indica sobra no mês; negativo indica uso de reservas ou crédito."
    },
    CREDIT_MANAGEMENT: {
        title: "Uso dos cartões",
        description: "Acompanha quanto do limite dos seus cartões já está comprometido nas faturas atuais. Manter o uso abaixo de 50% preserva folga no mês seguinte."
    },
    BUDGETS: {
        title: "Rotas",
        description: "Limites de gasto definidos por categoria para o mês. O Azimute compara seus lançamentos com o teto e calcula o Desvio em percentual."
    },
    FINANCIAL_SCORE: {
        title: "Índice de Rumo",
        description: "Nota de 0 a 100 calculada a partir do seu poder de aporte, liquidez e cumprimento das Rotas. Quanto maior o índice, mais estável está o mês."
    },
    NEXT_BIG_EXPENSE: {
        title: "Próximo gasto elevado",
        description: "Identifica compromissos altos que costumam se repetir no histórico, como impostos anuais ou seguros. Ajuda a se preparar antes do vencimento."
    },
    PROJECTION: {
        title: "Projeção de trajetória",
        description: "Estima a evolução do seu patrimônio investido ao longo do tempo com base no seu ritmo atual de aportes e taxa de 8% ao ano."
    },
    SAFE_DAILY_SPEND: {
        title: "Limite diário seguro",
        description: "Calcula quanto pode ser gasto por dia até o fim do mês sem comprometer contas agendadas. Considera saldo atual, entradas previstas e saídas pendentes."
    },
    FIXED_VS_VARIABLE: {
        title: "Fixos vs. variáveis",
        description: "Separa despesas comprometidas todo mês (moradia, contas fixas) dos gastos variáveis do dia a dia. Mostra qual fatia da renda já nasce comprometida."
    },
    WEEKDAY_HABITS: {
        title: "Hábitos por dia da semana",
        description: "Calcula a média gasta em cada dia da semana no período selecionado. Ajuda a localizar dias em que o desvio costuma acontecer."
    }
} as const;

export type HelpTopic = keyof typeof HELP_CONTENTS;
