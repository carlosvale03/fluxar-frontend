"use client"

import * as React from "react"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface ConfirmacaoDestrutivaProps {
  aberta: boolean
  onAbertaChange: (aberta: boolean) => void
  // "Excluir o cartão Azul?"
  titulo: string
  // O impacto em linguagem comum: o que some junto e se dá para desfazer
  descricao: React.ReactNode
  // O botão repete o verbo e o objeto: "Excluir cartão"
  rotuloConfirmar: string
  // Quando preenchida, exige que o usuário digite a palavra para liberar o botão
  palavraConfirmacao?: string
  // Pode ser assíncrono; enquanto roda, o botão mostra o carregamento e o
  // diálogo não fecha. Se falhar, o diálogo continua aberto.
  onConfirmar: () => void | Promise<void>
}

// AZ-15 (DESIGN.md §5, Modais): o único jeito de confirmar uma ação que não
// tem desfazer. Substitui os Dialogs, AlertDialogs e window.confirm() avulsos.
export function ConfirmacaoDestrutiva({
  aberta,
  onAbertaChange,
  titulo,
  descricao,
  rotuloConfirmar,
  palavraConfirmacao,
  onConfirmar,
}: ConfirmacaoDestrutivaProps) {
  const [confirmando, setConfirmando] = React.useState(false)
  const [textoConfirmacao, setTextoConfirmacao] = React.useState("")
  const inputId = React.useId()

  React.useEffect(() => {
    setTextoConfirmacao("")
  }, [aberta])

  const exigePalavra = Boolean(palavraConfirmacao?.trim())
  const palavraValida =
    !exigePalavra ||
    textoConfirmacao.trim().toUpperCase() === (palavraConfirmacao ?? "").trim().toUpperCase()

  const confirmar = async () => {
    if (!palavraValida) return
    setConfirmando(true)
    try {
      await onConfirmar()
    } catch {
      // Continua aberto; quem confirma mostra o erro (toast ou mensagem)
      setConfirmando(false)
      return
    }
    setConfirmando(false)
    onAbertaChange(false)
  }

  return (
    <AlertDialog open={aberta} onOpenChange={(valor) => !confirmando && onAbertaChange(valor)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descricao}</AlertDialogDescription>
        </AlertDialogHeader>

        {exigePalavra && palavraConfirmacao && (
          <div className="space-y-2 rounded-xl border border-outflow/30 bg-surface p-3.5">
            <Label htmlFor={inputId} className="text-xs font-medium text-fg-secondary">
              Para confirmar esta exclusão em massa, digite{" "}
              <strong className="font-mono font-bold text-foreground">{palavraConfirmacao}</strong>{" "}
              abaixo:
            </Label>
            <Input
              id={inputId}
              value={textoConfirmacao}
              onChange={(e) => setTextoConfirmacao(e.target.value)}
              placeholder={`Digite ${palavraConfirmacao}`}
              disabled={confirmando}
              autoComplete="off"
            />
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={confirmando}>Cancelar</AlertDialogCancel>
          <Button
            variant="destructive"
            loading={confirmando}
            disabled={confirmando || !palavraValida}
            onClick={confirmar}
          >
            {rotuloConfirmar}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
