import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { vi, describe, it, expect, beforeEach } from "vitest"

import SolicitarCorrecaoPage from "../SolicitarCorrecaoPage"
import { baixaFisicaService } from "../../service/baixas.service"
import type { BaixaFisicaDetail } from "../../types/baixas-fisicas.types"
import { useAuth } from "@/auth/useAuth"

// ===================== MOCKS =====================

const mockNavigate = vi.fn()

vi.mock("react-router-dom", async () => {
    const actual = await vi.importActual<typeof import("react-router-dom")>(
        "react-router-dom"
    )
    return {
        ...actual,
        useNavigate: () => mockNavigate,
    }
})

vi.mock("../../service/baixas.service", () => ({
    baixaFisicaService: {
        retrieve: vi.fn(),
        solicitarCorrecao: vi.fn(),
    },
}))

vi.mock("@/components/AppBreadcrumb", () => ({
    AppBreadcrumb: () => <nav data-testid="breadcrumb" />,
}))

vi.mock("@/auth/useAuth")

function mockUser(id = 1, isGestor = false) {
    vi.mocked(useAuth).mockReturnValue({
        user: {
            id,
            username: isGestor ? "gestor" : "usuario",
            nome: isGestor ? "Gestor" : "Usuário",
            email: "usuario@example.com",
            rf: "1234567",
            is_superuser: false,
            is_gestor_patrimonio: isGestor,
            is_operador_inventario: true,
            must_change_password: false,
            uo_ativa: null,
            ua_ativa: null,
            opcoes_escopo: { grupos: [] },
        },
        isLoading: false,
        isAuthenticated: true,
        mustChangePassword: false,
        login: vi.fn(),
        logout: vi.fn(),
        isLoggingIn: false,
        loginError: null,
        loginAsync: vi.fn(),
    })
}

// ===================== FACTORIES =====================

function makeBaixaDetail(
    overrides: Partial<BaixaFisicaDetail> = {}
): BaixaFisicaDetail {
    return {
        id: 1,
        status: "solicitada",
        status_display: "Solicitada",
        numero_processo_baixa: "PROC-001",
        numero_nbbpm: null,
        data_criacao: "2024-01-15T10:00:00Z",
        data_baixa: "2024-01-15",
        aprovado_por: null,
        data_aprovacao: null,
        unidade_administrativa_origem: {
            id: 1,
            sigla: "UA-01",
            codigo: "001",
            nome: "Unidade 01",
            status: "active",
        },
        criado_por: {
            id: 1,
            nome_completo: "João Silva",
            username: "joao",
            email: "joao@email.com",
        },
        itens: [
            {
                id: 1,
                bem: {
                    id: 10,
                    numero_patrimonial: "PAT-001",
                    nome: "Cadeira",
                    descricao: "Cadeira ergonômica",
                    status: "aprovado",
                },
            },
        ],
        url_enviar_solicitacao: null,
        url_aprovar: null,
        url_cancelar: null,
        url_gerar_nbbpm: null,
        ...overrides,
    }
}

function renderPage(id = "1") {
    return render(
        <MemoryRouter initialEntries={[`/baixas-fisicas/${id}/solicitar-correcao`]}>
            <Routes>
                <Route
                    path="/baixas-fisicas/:id/solicitar-correcao"
                    element={<SolicitarCorrecaoPage />}
                />
            </Routes>
        </MemoryRouter>
    )
}

// ===================== TESTS =====================

describe("SolicitarCorrecaoPage", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mockUser(1)
    })

    it("exibe loading inicialmente", () => {
        vi.mocked(baixaFisicaService.retrieve).mockReturnValue(new Promise(() => {}))

        renderPage()

        expect(screen.getByText("Carregando...")).toBeInTheDocument()
    })

    it("exibe baixa não encontrada quando retrieve falha", async () => {
        vi.mocked(baixaFisicaService.retrieve).mockRejectedValue(new Error("Not found"))

        renderPage()

        await waitFor(() => {
            expect(screen.getByText("Baixa não encontrada")).toBeInTheDocument()
        })
    })

    it("bloqueia e redireciona quando o usuário não é o criador da baixa", async () => {
        mockUser(99)
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(makeBaixaDetail({ id: 5 }))

        renderPage("5")

        await waitFor(() => {
            expect(mockNavigate).toHaveBeenCalledWith("/baixas-fisicas/5", { replace: true })
        })
        expect(
            screen.getByText("Você não tem permissão para solicitar correção desta baixa.")
        ).toBeInTheDocument()
        expect(screen.queryByText("Observações")).not.toBeInTheDocument()
    })

    it("permite acesso ao gestor que não é o criador da baixa", async () => {
        mockUser(99, true)
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(makeBaixaDetail({ id: 5 }))

        renderPage("5")

        await waitFor(() => {
            expect(screen.getByLabelText("Observações")).toBeInTheDocument()
        })
        expect(mockNavigate).not.toHaveBeenCalled()
    })

    it("bloqueia quando a baixa não está com status solicitada", async () => {
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(
            makeBaixaDetail({ id: 6, status: "aceita", status_display: "Aceita" })
        )

        renderPage("6")

        await waitFor(() => {
            expect(mockNavigate).toHaveBeenCalledWith("/baixas-fisicas/6", { replace: true })
        })
        expect(
            screen.getByText("Você não tem permissão para solicitar correção desta baixa.")
        ).toBeInTheDocument()
    })

    it("renderiza dados da baixa e itens somente leitura", async () => {
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(makeBaixaDetail())

        renderPage()

        await waitFor(() => {
            expect(screen.getByTestId("breadcrumb")).toBeInTheDocument()
            expect(screen.getAllByText("Solicitar correção").length).toBeGreaterThan(0)
            expect(screen.getByText("001 - Unidade 01")).toBeInTheDocument()
            expect(screen.getByText(/PAT-001/)).toBeInTheDocument()
            expect(screen.getByText(/Cadeira/)).toBeInTheDocument()
        })
    })

    it("mantém o botão habilitado com observação vazia, para permitir o feedback inline", async () => {
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(makeBaixaDetail())

        renderPage()

        await waitFor(() => {
            expect(screen.getByRole("button", { name: "Solicitar correção" })).toBeEnabled()
        })
    })

    it("envia solicitação de correção com motivo trimado", async () => {
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(makeBaixaDetail({ id: 7 }))
        vi.mocked(baixaFisicaService.solicitarCorrecao).mockResolvedValue(
            makeBaixaDetail({ id: 7, status: "aguardando_envio" })
        )

        renderPage("7")

        await waitFor(() => {
            expect(screen.getByLabelText("Observações")).toBeInTheDocument()
        })

        fireEvent.change(screen.getByLabelText("Observações"), {
            target: { value: "  Corrigir descrição do item  " },
        })
        fireEvent.click(screen.getByRole("button", { name: "Solicitar correção" }))

        await waitFor(() => {
            expect(baixaFisicaService.solicitarCorrecao).toHaveBeenCalledWith(7, {
                motivo: "Corrigir descrição do item",
            })
        })
    })

    it("exibe a validação inline no campo quando o motivo está em branco", async () => {
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(makeBaixaDetail())

        renderPage()

        await waitFor(() => {
            expect(screen.getByLabelText("Observações")).toBeInTheDocument()
        })

        fireEvent.change(screen.getByLabelText("Observações"), {
            target: { value: "   " },
        })
        fireEvent.click(screen.getByRole("button", { name: "Solicitar correção" }))

        await waitFor(() => {
            // A mensagem aparece tanto inline (FormMessage) quanto consolidada no banner.
            expect(
                screen.getAllByText("Descreva as orientações para a correção antes de enviar.").length
            ).toBeGreaterThan(0)
        })

        // O campo recebe o estado inválido (borda vermelha + label vermelha).
        expect(screen.getByLabelText("Observações")).toHaveAttribute("aria-invalid", "true")
        expect(baixaFisicaService.solicitarCorrecao).not.toHaveBeenCalled()
    })

    it("exibe o banner consolidado no topo e some ao preencher o motivo", async () => {
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(makeBaixaDetail())

        renderPage()

        await waitFor(() => {
            expect(screen.getByLabelText("Observações")).toBeInTheDocument()
        })

        fireEvent.click(screen.getByRole("button", { name: "Solicitar correção" }))

        const banner = await screen.findByTestId("banner-erros-validacao")
        expect(banner).toHaveTextContent("Descreva as orientações para a correção antes de enviar.")

        fireEvent.change(screen.getByLabelText("Observações"), {
            target: { value: "Corrigir item" },
        })

        await waitFor(() => {
            expect(screen.queryByTestId("banner-erros-validacao")).not.toBeInTheDocument()
        })
    })

    it("exibe erro retornado pelo serviço", async () => {
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(makeBaixaDetail())
        vi.mocked(baixaFisicaService.solicitarCorrecao).mockRejectedValue(
            new Error("Erro da API")
        )

        renderPage()

        await waitFor(() => {
            expect(screen.getByLabelText("Observações")).toBeInTheDocument()
        })

        fireEvent.change(screen.getByLabelText("Observações"), {
            target: { value: "Corrigir item" },
        })
        fireEvent.click(screen.getByRole("button", { name: "Solicitar correção" }))

        await waitFor(() => {
            expect(screen.getByRole("alert")).toHaveTextContent("Erro da API")
        })
    })

    it("botão Cancelar navega para a rota anterior", async () => {
        vi.mocked(baixaFisicaService.retrieve).mockResolvedValue(makeBaixaDetail())

        renderPage()

        await waitFor(() => {
            expect(screen.getByText("Cancelar")).toBeInTheDocument()
        })

        fireEvent.click(screen.getByText("Cancelar"))

        expect(mockNavigate).toHaveBeenCalledWith(-1)
    })
})
