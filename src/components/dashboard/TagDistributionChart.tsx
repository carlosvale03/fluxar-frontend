"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { ChartEmptyState } from "@/components/dashboard/ChartEmptyState"
import { ArrowRight, Tag as TagIcon, LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { corDaSerie } from "@/lib/graficos"
import { RoscaDeDistribuicao } from "./rosca-de-distribuicao"

interface DistributionData {
    id: string
    name: string
    amount: number | string
    color?: string
}

interface TagDistributionChartProps {
    title: string
    description?: string
    data: DistributionData[]
    uniqueTotal?: string
    isLoading?: boolean
    icon?: LucideIcon
    iconColor?: string
    className?: string
    month?: number
    year?: number
    startDate?: string
    endDate?: string
}

export function TagDistributionChart({
    title,
    description,
    data,
    uniqueTotal,
    isLoading,
    icon: Icon = TagIcon,
    iconColor = "text-muted-foreground",
    className,
    month,
    year,
    startDate,
    endDate
}: TagDistributionChartProps) {
    const router = useRouter()
    // CONTRATO-16: os valores chegam como texto; a soma é feita em centavos.
    // Quando há multi-tags, usa uniqueTotal para não inflar o total central.
    const rawTotal = deCentavos(data.reduce((acc, curr) => acc + paraCentavos(curr.amount), 0))
    const totalAmount = uniqueTotal !== undefined && paraCentavos(uniqueTotal) > 0 ? uniqueTotal : rawTotal

    const handleTagClick = (item: DistributionData) => {
        const params = new URLSearchParams()

        if (item.id === 'others') {
            params.append('without_tag', 'true')
        } else {
            params.append('tagIds', item.id)
        }

        if (month) params.append('month', month.toString())
        if (year) params.append('year', year.toString())
        if (startDate) params.append('startDate', startDate)
        if (endDate) params.append('endDate', endDate)
        params.append('date_basis', 'report_date')

        router.push(`/transacoes?${params.toString()}`)
    }

    const hasData = data && data.length > 0 && data.some(d => paraCentavos(d.amount) > 0)

    return (
        <Card className={cn(className)}>
            <CardHeader className="pb-0">
                <CardTitle className="flex items-center gap-2">
                    <Icon className={cn("h-4 w-4", iconColor)} aria-hidden="true" />
                    <h3>{title}</h3>
                </CardTitle>
                {description && <CardDescription>{description}</CardDescription>}
            </CardHeader>
            <CardContent className="flex h-auto min-h-[320px] flex-col items-center justify-between gap-2 p-4 sm:flex-row sm:gap-4 sm:p-5 lg:gap-8 lg:p-6">
                {isLoading ? (
                    <Skeleton className="h-[300px] w-full" />
                ) : !hasData ? (
                    <ChartEmptyState
                        type="pie"
                        height="300px"
                        title="Nenhum lançamento com marcador neste período."
                        description="Marque os lançamentos para ver a divisão por marcador."
                        icon={TagIcon}
                        acao={
                            <Link
                                href="/tags"
                                className="inline-flex items-center gap-1 text-sm font-medium text-fg-secondary transition-colors duration-fast hover:text-foreground"
                            >
                                Ver marcadores <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                        }
                    />
                ) : (
                    <RoscaDeDistribuicao
                        total={formatarMoeda(totalAmount)}
                        rotuloDoTotal="Total"
                        fatias={data.map((item, index) => ({
                            chave: item.id ?? `${item.name}-${index}`,
                            nome: item.name,
                            valor: item.amount,
                            centavos: paraCentavos(item.amount),
                            cor: item.color || corDaSerie(index),
                            aoClicar: () => handleTagClick(item),
                        }))}
                    />
                )}
            </CardContent>
        </Card>
    )
}
