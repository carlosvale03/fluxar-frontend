import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ModalDeDetalhes } from "@/components/ui/modal-de-detalhes"
import { ModalDeFormulario } from "@/components/ui/modal-de-formulario"

describe("Layout dos modais padrão", () => {
  it("ModalDeFormulario aplica grid-cols-1, min-w-0 e overflow-x-clip para não cortar conteúdo largo", () => {
    render(
      <ModalDeFormulario
        aberto
        onFechar={vi.fn()}
        titulo="Entradas do mês"
        descricao="Descrição de teste"
        acoes={<button type="button">Salvar</button>}
      >
        <p>Conteúdo longo</p>
      </ModalDeFormulario>,
    )

    const dialog = screen.getByRole("dialog", { name: "Entradas do mês" })
    expect(dialog).toHaveClass("grid-cols-1", "min-w-0", "overflow-x-clip")
  })

  it("ModalDeDetalhes aplica grid-cols-1, min-w-0 e overflow-x-clip", () => {
    render(
      <ModalDeDetalhes
        aberto
        onFechar={vi.fn()}
        titulo="Detalhes da fatura"
        acoes={<button type="button">Fechar</button>}
      >
        <p>Conteúdo</p>
      </ModalDeDetalhes>,
    )

    const dialog = screen.getByRole("dialog", { name: "Detalhes da fatura" })
    expect(dialog).toHaveClass("grid-cols-1", "min-w-0", "overflow-x-clip")
  })

  it("DialogContent com layout auto aplica grid-cols-1 e min-w-0", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Modal simples</DialogTitle>
          <DialogDescription>Subtítulo</DialogDescription>
          <p>Corpo</p>
        </DialogContent>
      </Dialog>,
    )

    const dialog = screen.getByRole("dialog", { name: "Modal simples" })
    expect(dialog).toHaveClass("grid-cols-1", "min-w-0", "overflow-x-hidden")
  })
})
