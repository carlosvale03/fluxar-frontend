import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { EscolhaDoModelo } from "@/components/salario/EscolhaDoModelo"

// PMES-22: com um plano salvo, a troca de modelo avisa que as categorias
// voltam para "A distribuir" (AD-059, AD-061).

const AVISO = "As categorias voltam para A distribuir com as sugestões do novo modelo."

describe("Troca de modelo", () => {
  it("com um plano salvo, avisa antes que as categorias voltam para A distribuir", () => {
    render(<EscolhaDoModelo modelos={[]} referencias={null} onEscolher={vi.fn()} onCancelar={vi.fn()} temPlanoSalvo />)

    expect(screen.getByRole("note")).toHaveTextContent(AVISO)
  })

  it("na primeira escolha, sem plano salvo, não mostra o aviso", () => {
    render(<EscolhaDoModelo modelos={[]} referencias={null} onEscolher={vi.fn()} />)

    expect(screen.queryByText(AVISO)).not.toBeInTheDocument()
  })
})
