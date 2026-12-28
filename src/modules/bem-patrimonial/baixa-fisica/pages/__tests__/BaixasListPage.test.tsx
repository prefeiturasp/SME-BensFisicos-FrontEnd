import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest"

import BaixasListPage from "../BaixasListPage"
import { baixaFisicaService } from "../../service/baixas.service"
import { toast } from "sonner"
import { useAuth } from "@/auth/useAuth"

import type { BaixaFisica } from "../../types/baixas-fisicas.types"

// ===================== MOCKS =====================

const navigateMock = vi.fn()
const navigateAfterCommitMock = vi.hoisted(() => vi.fn((action: () => void) => action()))
const createObjectURLMock = vi.fn(() => "blob:excel")
const revokeObjectURLMock = vi.fn()

vi.mock("sonner", () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
    },
}))

vi.mock("react-router-dom", async () => {
    const actual = await vi.importActual<typeof import("react-router-dom")>(
        "react-router-dom"
    )

    return {
        ...actual,
        useNavigate: () => navigateMock,
    }
})

vi.mock("sonner", () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
    },
}))

vi.mock("../../service/baixas.service", () => ({
    baixaFisicaService: {
        list: vi.fn(),
        exportarExcel: vi.fn(),
        enviarSolicitacao: vi.fn(),
    },
}))

vi.mock("@/components/ui/DateRangePicker", () => ({
    DateRangePicker: ({ id }: { id?: string }) => (
        <input
            id={id}
            data-testid="date-range-picker"
            readOnly
            placeholder="Selecione o período"
        />
    ),
}))

vi.mock("@/components/AppBreadcrumb", () => ({
    AppBreadcrumb: () => <nav data-testid="breadcrumb" />,
}))

vi.mock("@/components/unsaved-changes/useUnsavedChanges", () => ({
    useUnsavedChanges: () => ({ navigateAfterCommit: navigateAfterCommitMock }),
}))

vi.mock("@/auth/useAuth")

function mockAuthenticatedUser(isGestor = true) {
    vi.mocked(useAuth).mockReturnValue({
        user: {
            id: 1,
            username: isGestor ? "gestor" : "operador",
            nome: isGestor ? "Gestor" : "Operador",
            email: "usuario@example.com",
            rf: "1234567",
            is_superuser: false,
            is_gestor_patrimonio: isGestor,
            is_operador_inventario: !isGestor,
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

function makeBaixa(overrides: Partial<BaixaFisica> = {}): BaixaFisica {
    return {
        id: 1,
        status: "aguardando_envio",
        status_display: "Em elaboração",
        numero_processo_baixa: "PROC-001",
        numero_nbbpm: null,
        nbbpm_id: null,
        total_itens: 1,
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
            username: "joao.silva",
            email: "joao.silva@email.com",
        },
        ...overrides,
    }
}

function makePaginatedResponse(results: BaixaFisica[], count = results.length) {
    return {
        results,
        count,
        next: null,
        previous: null,
    }
}

function makeBaixaAceita(overrides: Partial<BaixaFisica> = {}): BaixaFisica {
    return makeBaixa({
        status: "aceita",
        status_display: "Aceita",
        numero_processo_baixa: "6016.2025/0117371-7",
        ...overrides,
    })
}

function mockPaginas(paginas: Record<number, BaixaFisica[]>, total = 25) {
    vi.mocked(baixaFisicaService.list).mockImplementation(async (params) =>
        makePaginatedResponse(paginas[params?.page ?? 1] ?? [], total)
    )
}

function makeBaixaSolicitada(overrides: Partial<BaixaFisica> = {}): BaixaFisica {
    return makeBaixa({
        status: "solicitada",
        status_display: "Solicitada",
        ...overrides,
    })
}

function makeOutraUnidade() {
    return {
        ...makeBaixa().unidade_administrativa_origem,
        id: 2,
        sigla: "UA-02",
    }
}

const getCheckboxes = () => screen.getAllByRole("checkbox")

async function aguardarCheckboxes(total: number) {
    await waitFor(() => expect(getCheckboxes()).toHaveLength(total))
}

async function irParaProximaPagina() {
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }))
    await waitFor(() => expect(screen.getByText("UA-02")).toBeInTheDocument())
}

async function voltarParaPaginaAnterior(totalCheckboxes: number) {
    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }))
    await aguardarCheckboxes(totalCheckboxes)
}

function renderPage() {
    return render(
        <MemoryRouter>
            <BaixasListPage />
        </MemoryRouter>
    )
}

// ===================== TESTS =====================

describe("BaixasListPage", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mockAuthenticatedUser(true)

        Object.defineProperty(URL, "createObjectURL", {
            writable: true,
            configurable: true,
            value: createObjectURLMock,
        })

        Object.defineProperty(URL, "revokeObjectURL", {
            writable: true,
            configurable: true,
            value: revokeObjectURLMock,
        })

        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})

        vi.mocked(baixaFisicaService.list).mockResolvedValue(
            makePaginatedResponse([])
        )
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    describe("renderização inicial", () => {
        it("exibe loading inicialmente", () => {
            vi.mocked(baixaFisicaService.list).mockReturnValue(new Promise(() => {}))

            renderPage()

            expect(screen.getByText("Carregando...")).toBeInTheDocument()
        })

        it("exibe mensagem de lista vazia após carregar sem resultados", async () => {
            renderPage()

            await waitFor(() => {
                expect(
                    screen.getByText("Nenhum resultado encontrado.")
                ).toBeInTheDocument()
            })
        })

        it("exibe título e breadcrumb", async () => {
            renderPage()

            await screen.findByText("Nenhum resultado encontrado.")

            expect(
                screen.getByText("Baixa Física de Bens Patrimoniais")
            ).toBeInTheDocument()
            expect(screen.getByTestId("breadcrumb")).toBeInTheDocument()

            const card = screen
                .getByText("Pesquisa por Número, Nome ou NBBPM")
                .closest<HTMLElement>('[data-slot="card"]')
            const table = screen.getByRole("table")

            expect(card).toHaveClass("space-y-6", "p-6")
            expect(card).toContainElement(table)
            expect(table.parentElement).toHaveClass(
                "overflow-x-auto",
                "rounded-md",
                "border",
                "border-gray-200"
            )
        })

        it("chama list ao montar com ordenação padrão e página 1", async () => {
            renderPage()

            await waitFor(() => {
                expect(baixaFisicaService.list).toHaveBeenCalledWith(
                    expect.objectContaining({
                        ordering: "-data_criacao",
                        page: 1,
                    })
                )
            })
        })
    })

    describe("listagem", () => {
        it("exibe dados da baixa na tabela", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([makeBaixa()])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("UA-01")).toBeInTheDocument()
                expect(screen.getByText("João Silva")).toBeInTheDocument()
                expect(
                    screen.getByText("Em elaboração", { selector: "span" })
                ).toBeInTheDocument()
            })
        })

        it("renderiza status solicitada", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ status: "solicitada", status_display: "Solicitada" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Solicitada")).toBeInTheDocument()
            })
        })

        it("desabilita checkbox para status não selecionável", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ status: "recusada", status_display: "Recusada" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Recusada")).toBeInTheDocument()
            })

            const checkboxes = screen.getAllByRole("checkbox")
            expect(checkboxes[1]).toBeDisabled()
        })

        it("habilita checkbox para status aceita (selecionável para geração de NBBPM)", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ status: "aceita", status_display: "Aceita" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(
                    screen.getByText("Aceita", { selector: "span" })
                ).toBeInTheDocument()
            })

            const checkboxes = screen.getAllByRole("checkbox")
            expect(checkboxes[1]).not.toBeDisabled()
        })
    })

    describe("seleção", () => {
        it("seleciona baixa em elaboração e exibe botão Solicitar", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 5, status: "aguardando_envio" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("UA-01")).toBeInTheDocument()
            })

            fireEvent.click(screen.getAllByRole("checkbox")[1])

            expect(screen.getByText("Solicitar (1)")).toBeInTheDocument()
        })

        it("select-all seleciona baixas em elaboração e solicitadas", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 1, status: "aguardando_envio" }),
                    makeBaixa({ id: 2, status: "solicitada", status_display: "Solicitada" }),
                    makeBaixa({ id: 3, status: "aceita", status_display: "Aceita" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getAllByText("UA-01")).toHaveLength(3)
            })

            fireEvent.click(screen.getAllByRole("checkbox")[0])

            expect(screen.getByText("Solicitar (1)")).toBeInTheDocument()
            expect(screen.getByText("Aprovar")).toBeInTheDocument()
            expect(screen.getByText("Recusar")).toBeInTheDocument()
        })

        it("select-all desmarca todos quando todos já estão selecionados", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 1, status: "aguardando_envio" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("UA-01")).toBeInTheDocument()
            })

            const selectAll = screen.getAllByRole("checkbox")[0]
            fireEvent.click(selectAll)
            fireEvent.click(selectAll)

            expect(screen.queryByText(/Solicitar/)).not.toBeInTheDocument()
        })

        it("operador seleciona apenas baixas em elaboração e não vê ações de gestão", async () => {
            mockAuthenticatedUser(false)
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 1, status: "aguardando_envio" }),
                    makeBaixa({ id: 2, status: "solicitada", status_display: "Solicitada" }),
                    makeBaixa({ id: 3, status: "aceita", status_display: "Aceita" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Solicitada")).toBeInTheDocument()
            })

            const checkboxes = screen.getAllByRole("checkbox")
            expect(checkboxes[1]).toBeEnabled()
            expect(checkboxes[2]).toBeDisabled()
            expect(checkboxes[3]).toBeDisabled()

            fireEvent.click(checkboxes[1])

            expect(screen.getByText("Solicitar (1)")).toBeInTheDocument()
            expect(screen.queryByText("Aprovar")).not.toBeInTheDocument()
            expect(screen.queryByText("Recusar")).not.toBeInTheDocument()
            expect(screen.queryByText(/Gerar NBBPM/)).not.toBeInTheDocument()
        })

        it("operador não seleciona baixas solicitadas/aceitas ao usar selecionar todas", async () => {
            mockAuthenticatedUser(false)
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 1, status: "aguardando_envio" }),
                    makeBaixa({ id: 2, status: "solicitada", status_display: "Solicitada" }),
                    makeBaixa({ id: 3, status: "aceita", status_display: "Aceita" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Solicitada")).toBeInTheDocument()
            })

            fireEvent.click(screen.getAllByRole("checkbox")[0])

            expect(screen.getAllByRole("checkbox")[1]).toBeChecked()
            expect(screen.getAllByRole("checkbox")[2]).not.toBeChecked()
            expect(screen.getAllByRole("checkbox")[3]).not.toBeChecked()
            expect(screen.getByText("Solicitar (1)")).toBeInTheDocument()
            expect(screen.queryByText("Aprovar")).not.toBeInTheDocument()
            expect(screen.queryByText("Recusar")).not.toBeInTheDocument()
        })
    })

    describe("ações", () => {
        it("chama enviarSolicitacao ao clicar em Solicitar", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 5, status: "aguardando_envio" }),
                ])
            )
            vi.mocked(baixaFisicaService.enviarSolicitacao).mockResolvedValue(
                makeBaixa({ id: 5, status: "solicitada" }) as never
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("UA-01")).toBeInTheDocument()
            })

            fireEvent.click(screen.getAllByRole("checkbox")[1])
            fireEvent.click(screen.getByText("Solicitar (1)"))

            await waitFor(() => {
                expect(baixaFisicaService.enviarSolicitacao).toHaveBeenCalledWith(5)
            })
        })

        it("Aprovar navega para a tela de validação da baixa solicitada", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 7, status: "solicitada", status_display: "Solicitada" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Solicitada")).toBeInTheDocument()
            })

            fireEvent.click(screen.getAllByRole("checkbox")[1])
            fireEvent.click(screen.getByText("Aprovar"))

            expect(navigateAfterCommitMock).toHaveBeenCalledOnce()
            expect(navigateMock).toHaveBeenCalledWith("/baixas-fisicas/7")
        })

        it("Recusar também navega para a tela de validação da baixa solicitada", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 8, status: "solicitada", status_display: "Solicitada" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Solicitada")).toBeInTheDocument()
            })

            fireEvent.click(screen.getAllByRole("checkbox")[1])
            fireEvent.click(screen.getByText("Recusar"))

            expect(navigateAfterCommitMock).toHaveBeenCalledOnce()
            expect(navigateMock).toHaveBeenCalledWith("/baixas-fisicas/8")
        })

        it("exporta Excel com os filtros aplicados", async () => {
            vi.mocked(baixaFisicaService.exportarExcel).mockResolvedValue(new Blob())

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Nenhum resultado encontrado.")).toBeInTheDocument()
            })

            const relatorio = screen.getByRole("button", { name: "Relatório" })
            expect(relatorio.querySelector("svg.lucide-file-text")).toBeInTheDocument()
            expect(relatorio.querySelector("svg.lucide-chevron-down")).not.toBeInTheDocument()
            fireEvent.click(relatorio)

            await waitFor(() => {
                expect(baixaFisicaService.exportarExcel).toHaveBeenCalledWith({
                    unidade_administrativa_origem: undefined,
                    status: undefined,
                })
                expect(createObjectURLMock).toHaveBeenCalledWith(expect.any(Blob))
                expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled()
                expect(revokeObjectURLMock).toHaveBeenCalledWith("blob:excel")
            })
        })

        it("navega para home ao clicar em Voltar", async () => {
            renderPage()

            await waitFor(() => {
                expect(baixaFisicaService.list).toHaveBeenCalled()
            })

            const voltar = screen
                .getAllByRole("button")
                .find(b => b.querySelector("svg.lucide-arrow-left"))!
            fireEvent.click(voltar)

            expect(navigateMock).toHaveBeenCalledWith("/home")
        })

        it("navega entre páginas pela paginação", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([makeBaixa({ id: 1 })], 25)
            )
            renderPage()

            await waitFor(() => {
                expect(baixaFisicaService.list).toHaveBeenCalled()
            })

            fireEvent.click(screen.getByRole("button", { name: "Próxima página" }))
            await waitFor(() => {
                expect(baixaFisicaService.list).toHaveBeenCalledWith(
                    expect.objectContaining({ page: 2 })
                )
            })

            fireEvent.click(screen.getByRole("button", { name: "3" }))
            await waitFor(() => {
                expect(baixaFisicaService.list).toHaveBeenCalledWith(
                    expect.objectContaining({ page: 3 })
                )
            })

            fireEvent.click(screen.getByRole("button", { name: "Página anterior" }))
            await waitFor(() => {
                expect(baixaFisicaService.list).toHaveBeenCalledWith(
                    expect.objectContaining({ page: 2 })
                )
            })
        })

        it("navega para cadastro ao clicar em Adicionar Baixa", async () => {
            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Nenhum resultado encontrado.")).toBeInTheDocument()
            })

            fireEvent.click(screen.getByText("Adicionar Baixa"))

            expect(navigateMock).toHaveBeenCalledWith("/baixas-fisicas/novo")
        })

        it("exibe o botão Gerar NBBPM ao selecionar baixas aprovadas e navega com os IDs selecionados e o processo único no state", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 10, status: "aceita", status_display: "Aceita", numero_processo_baixa: "6016.2025/0117371-7" }),
                    makeBaixa({ id: 11, status: "aceita", status_display: "Aceita", numero_processo_baixa: "6016.2025/0117371-7" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(
                    screen.getAllByText("Aceita", { selector: "span" })
                ).toHaveLength(2)
            })

            expect(screen.queryByText(/Gerar NBBPM/)).not.toBeInTheDocument()

            const checkboxes = screen.getAllByRole("checkbox")
            fireEvent.click(checkboxes[1])
            fireEvent.click(checkboxes[2])

            expect(screen.getByText("Gerar NBBPM (2)")).toBeInTheDocument()

            fireEvent.click(screen.getByText("Gerar NBBPM (2)"))

            expect(navigateMock).toHaveBeenCalledWith("/baixas-fisicas/gerar-nbbpm", {
                state: { baixaIds: [10, 11], processo: "6016.2025/0117371-7" },
            })
            expect(toast.error).not.toHaveBeenCalled()
        })

        it("bloqueia com toast e não navega quando as baixas aceitas têm processos divergentes", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 10, status: "aceita", status_display: "Aceita", numero_processo_baixa: "6016.2025/0117371-7" }),
                    makeBaixa({ id: 11, status: "aceita", status_display: "Aceita", numero_processo_baixa: "6016.2025/0000000-0" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(
                    screen.getAllByText("Aceita", { selector: "span" })
                ).toHaveLength(2)
            })

            const checkboxes = screen.getAllByRole("checkbox")
            fireEvent.click(checkboxes[1])
            fireEvent.click(checkboxes[2])

            fireEvent.click(screen.getByText("Gerar NBBPM (2)"))

            expect(toast.error).toHaveBeenCalledWith(
                "As Baixas selecionadas possuem Números de Processo divergentes. A NBBPM só pode ser gerada com Baixas do mesmo Número de Processo."
            )
            expect(navigateMock).not.toHaveBeenCalled()
        })

        it("considera o processo igual após trim e navega normalmente", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 10, status: "aceita", status_display: "Aceita", numero_processo_baixa: "6016.2025/0117371-7" }),
                    makeBaixa({ id: 11, status: "aceita", status_display: "Aceita", numero_processo_baixa: "  6016.2025/0117371-7  " }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(
                    screen.getAllByText("Aceita", { selector: "span" })
                ).toHaveLength(2)
            })

            const checkboxes = screen.getAllByRole("checkbox")
            fireEvent.click(checkboxes[1])
            fireEvent.click(checkboxes[2])

            fireEvent.click(screen.getByText("Gerar NBBPM (2)"))

            expect(toast.error).not.toHaveBeenCalled()
            expect(navigateMock).toHaveBeenCalledWith("/baixas-fisicas/gerar-nbbpm", {
                state: { baixaIds: [10, 11], processo: "6016.2025/0117371-7" },
            })
        })

        it("exibe a NBBPM da baixa na listagem e '-' quando não há", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 10, status: "aceita", status_display: "Aceita", numero_nbbpm: "001.0000001/2026" }),
                    makeBaixa({ id: 11, status: "aceita", status_display: "Aceita", numero_nbbpm: null }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("001.0000001/2026")).toBeInTheDocument()
            })
            expect(screen.getByText("NBBPM")).toBeInTheDocument()
        })

        it("desabilita a seleção de baixa aceita que já possui NBBPM", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 10, status: "aceita", status_display: "Aceita", numero_nbbpm: "001.0000001/2026" }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("001.0000001/2026")).toBeInTheDocument()
            })

            const checkboxes = screen.getAllByRole("checkbox")
            expect(checkboxes[1]).toBeDisabled()
            expect(checkboxes[1]).toHaveAttribute("title", "Baixa já possui NBBPM")
            expect(screen.queryByText(/Gerar NBBPM/)).not.toBeInTheDocument()
        })

        it("mantém seleção em lote entre páginas e limita solicitada à página atual", async () => {
            mockPaginas({
                1: [
                    makeBaixaSolicitada({ id: 1 }),
                    makeBaixaSolicitada({ id: 2 }),
                    makeBaixa({ id: 3 }),
                    makeBaixaAceita({ id: 4 }),
                ],
                2: [
                    makeBaixaSolicitada({ id: 5, unidade_administrativa_origem: makeOutraUnidade() }),
                ],
            })

            renderPage()
            await aguardarCheckboxes(5)

            fireEvent.click(getCheckboxes()[1])
            expect(screen.getByText("Aprovar")).toBeInTheDocument()
            fireEvent.click(getCheckboxes()[2])
            expect(getCheckboxes()[1]).not.toBeChecked()
            expect(getCheckboxes()[2]).toBeChecked()

            fireEvent.click(getCheckboxes()[3])
            fireEvent.click(getCheckboxes()[4])
            expect(screen.getByText("Solicitar (1)")).toBeInTheDocument()
            expect(screen.getByText("Gerar NBBPM (1)")).toBeInTheDocument()

            await irParaProximaPagina()
            expect(screen.queryByText("Aprovar")).not.toBeInTheDocument()
            expect(screen.getByText("Solicitar (1)")).toBeInTheDocument()
            expect(screen.getByText("Gerar NBBPM (1)")).toBeInTheDocument()

            fireEvent.click(getCheckboxes()[1])
            fireEvent.click(screen.getByText("Aprovar"))
            expect(navigateMock).toHaveBeenCalledWith("/baixas-fisicas/5")

            await voltarParaPaginaAnterior(5)
            expect(getCheckboxes()[1]).not.toBeChecked()
            expect(getCheckboxes()[2]).not.toBeChecked()
            expect(getCheckboxes()[3]).toBeChecked()
            expect(getCheckboxes()[4]).toBeChecked()
            expect(screen.queryByText("Aprovar")).not.toBeInTheDocument()
            expect(screen.getByText("Solicitar (1)")).toBeInTheDocument()
            expect(screen.getByText("Gerar NBBPM (1)")).toBeInTheDocument()
        })

        it("selecionar todas marca a primeira solicitada e alterna corretamente", async () => {
            mockPaginas({
                1: [
                    makeBaixaSolicitada({ id: 1 }),
                    makeBaixaSolicitada({ id: 2 }),
                    makeBaixa({ id: 3 }),
                ],
            })

            renderPage()
            await aguardarCheckboxes(4)
            fireEvent.click(getCheckboxes()[2])

            fireEvent.click(getCheckboxes()[0])
            expect(screen.getByText("Solicitar (1)")).toBeInTheDocument()
            expect(screen.getByText("Aprovar")).toBeInTheDocument()
            expect(getCheckboxes()[0]).toBeChecked()
            expect(getCheckboxes()[1]).toBeChecked()
            expect(getCheckboxes()[2]).not.toBeChecked()
            expect(getCheckboxes()[3]).toBeChecked()

            fireEvent.click(getCheckboxes()[0])
            expect(screen.queryByText(/Solicitar/)).not.toBeInTheDocument()
            expect(screen.queryByText("Aprovar")).not.toBeInTheDocument()
            expect(getCheckboxes()[0]).not.toBeChecked()
        })

        it("envia solicitação para baixas em elaboração selecionadas em páginas diferentes", async () => {
            mockPaginas({
                1: [makeBaixa({ id: 10 })],
                2: [
                    makeBaixa({
                        id: 20,
                        unidade_administrativa_origem: makeOutraUnidade(),
                    }),
                ],
            })
            vi.mocked(baixaFisicaService.enviarSolicitacao).mockResolvedValue(
                makeBaixa({ status: "solicitada" }) as never
            )

            renderPage()
            await waitFor(() => {
                expect(screen.getByText("UA-01")).toBeInTheDocument()
            })
            fireEvent.click(getCheckboxes()[1])
            await irParaProximaPagina()
            fireEvent.click(getCheckboxes()[1])
            fireEvent.click(screen.getByText("Solicitar (2)"))

            await waitFor(() => {
                expect(baixaFisicaService.enviarSolicitacao).toHaveBeenCalledWith(10)
                expect(baixaFisicaService.enviarSolicitacao).toHaveBeenCalledWith(20)
                expect(toast.success).toHaveBeenCalledWith(
                    "Baixas Físicas solicitadas com sucesso."
                )
                expect(screen.queryByText(/Solicitar/)).not.toBeInTheDocument()
            })
        })

        it("mantém a seleção de baixas aceitas entre páginas e envia todos os IDs com o processo único", async () => {
            mockPaginas({
                1: [makeBaixaAceita({ id: 10 })],
                2: [
                    makeBaixaAceita({
                        id: 11,
                        unidade_administrativa_origem: makeOutraUnidade(),
                    }),
                ],
            })

            renderPage()
            await waitFor(() => {
                expect(screen.getByText("UA-01")).toBeInTheDocument()
            })
            fireEvent.click(getCheckboxes()[1])
            expect(screen.getByText("Gerar NBBPM (1)")).toBeInTheDocument()

            await irParaProximaPagina()
            fireEvent.click(getCheckboxes()[1])
            fireEvent.click(screen.getByText("Gerar NBBPM (2)"))

            expect(navigateMock).toHaveBeenCalledWith("/baixas-fisicas/gerar-nbbpm", {
                state: { baixaIds: [10, 11], processo: "6016.2025/0117371-7" },
            })
            expect(toast.error).not.toHaveBeenCalled()
        })

        it("selecionar todas marca baixas aceitas sem NBBPM quando não há em elaboração ou solicitada na página", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixaAceita({ id: 10 }),
                    makeBaixaAceita({ id: 11 }),
                    makeBaixaAceita({ id: 12, numero_nbbpm: "001.0000001/2026" }),
                ])
            )

            renderPage()
            await waitFor(() => {
                expect(screen.getAllByText("Aceita", { selector: "span" })).toHaveLength(3)
            })

            expect(getCheckboxes()[3]).toBeDisabled()
            fireEvent.click(getCheckboxes()[0])

            expect(screen.getByText("Gerar NBBPM (2)")).toBeInTheDocument()
            expect(getCheckboxes()[1]).toBeChecked()
            expect(getCheckboxes()[2]).toBeChecked()
            expect(getCheckboxes()[3]).not.toBeChecked()
        })

        it("bloqueia com toast e não navega quando baixas aceitas de páginas diferentes têm processos divergentes", async () => {
            mockPaginas({
                1: [makeBaixaAceita({ id: 10 })],
                2: [
                    makeBaixaAceita({
                        id: 11,
                        numero_processo_baixa: "6016.2025/0000000-0",
                        unidade_administrativa_origem: makeOutraUnidade(),
                    }),
                ],
            })

            renderPage()
            await waitFor(() => {
                expect(screen.getByText("UA-01")).toBeInTheDocument()
            })
            fireEvent.click(getCheckboxes()[1])

            await irParaProximaPagina()
            fireEvent.click(getCheckboxes()[1])
            fireEvent.click(screen.getByText("Gerar NBBPM (2)"))

            expect(toast.error).toHaveBeenCalledWith(
                "As Baixas selecionadas possuem Números de Processo divergentes. A NBBPM só pode ser gerada com Baixas do mesmo Número de Processo."
            )
            expect(navigateMock).not.toHaveBeenCalled()
        })

        it("nao permite selecionar baixa aceita que ja possui NBBPM", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({
                        id: 10,
                        status: "aceita",
                        status_display: "Aceita",
                        numero_nbbpm: "NBBPM-2024-001",
                    }),
                ])
            )

            renderPage()

            await waitFor(() => {
                expect(
                    screen.getAllByText("Aceita", { selector: "span" })
                ).toHaveLength(1)
            })

            // A Baixa ja gerou NBBPM: o checkbox fica desabilitado e explicado.
            const checkboxes = screen.getAllByRole("checkbox")
            expect(checkboxes[1]).toBeDisabled()
            expect(checkboxes[1]).toHaveAttribute("title", "Baixa já possui NBBPM")
        })
    })

    describe("filtros e ordenação", () => {
        it("aplica filtros por busca e status", async () => {
            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Nenhum resultado encontrado.")).toBeInTheDocument()
            })

            fireEvent.change(screen.getByLabelText("Pesquisa por Número, Nome ou NBBPM"), {
                target: { value: "PAT-001" },
            })
            fireEvent.change(screen.getByLabelText("Filtrar por Status"), {
                target: { value: "solicitada" },
            })
            fireEvent.click(screen.getByText("Filtrar"))

            await waitFor(() => {
                expect(baixaFisicaService.list).toHaveBeenLastCalledWith(
                    expect.objectContaining({
                        page: 1,
                        search: "PAT-001",
                        status: "solicitada",
                    })
                )
            })
        })

        it("limpa a seleção ao aplicar busca ou filtro", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([makeBaixaAceita({ id: 10 })], 25)
            )

            renderPage()
            await waitFor(() => {
                expect(screen.getByText("UA-01")).toBeInTheDocument()
            })
            fireEvent.click(getCheckboxes()[1])
            expect(screen.getByText("Gerar NBBPM (1)")).toBeInTheDocument()

            fireEvent.change(screen.getByLabelText("Pesquisa por Número, Nome ou NBBPM"), {
                target: { value: "10" },
            })
            fireEvent.click(screen.getByText("Filtrar"))

            await waitFor(() => {
                expect(screen.queryByText(/Gerar NBBPM/)).not.toBeInTheDocument()
            })
            expect(getCheckboxes()[1]).not.toBeChecked()
        })

        it("alterna ordenação ao clicar no cabeçalho", async () => {
            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Nenhum resultado encontrado.")).toBeInTheDocument()
            })

            fireEvent.click(screen.getByText(/Unidade Administrativa/))

            await waitFor(() => {
                expect(baixaFisicaService.list).toHaveBeenLastCalledWith(
                    expect.objectContaining({
                        ordering: "unidade_administrativa_origem__sigla",
                    })
                )
            })
        })
    })

    // ─────────────────────────────────────────────────────────────
    // Ações padronizadas (Visualizar / Editar)
    // ─────────────────────────────────────────────────────────────

    describe("ações da listagem", () => {

        it("exibe toast de erro quando a exportação falha", async () => {
            vi.mocked(baixaFisicaService.exportarExcel).mockRejectedValue(new Error("falha"))

            renderPage()

            await waitFor(() => {
                expect(screen.getByText("Nenhum resultado encontrado.")).toBeInTheDocument()
            })

            fireEvent.click(screen.getByRole("button", { name: "Relatório" }))

            await waitFor(() =>
                expect(toast.error).toHaveBeenCalledWith("Erro ao exportar Excel.")
            )
        })
    })

    describe("consulta histórica com NBBPM vinculada", () => {
        it("exibe número como link para o detalhe da NBBPM (listagem 200)", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 20, status: "aceita", status_display: "Aceita", nbbpm_id: 7, numero_nbbpm: "001.0000001/2026" }),
                ])
            )

            renderPage()

            const link = await screen.findByRole("link", { name: /Ver NBBPM 001\.0000001\/2026/ })
            expect(link).toBeInTheDocument()
            expect(link).toHaveTextContent("001.0000001/2026")
            expect(link.getAttribute("href")).toBe("/nbbpm/7")
        })

        it("mantém fallback para a baixa quando há número sem nbbpm_id", async () => {
            vi.mocked(baixaFisicaService.list).mockResolvedValue(
                makePaginatedResponse([
                    makeBaixa({ id: 20, status: "aceita", status_display: "Aceita", nbbpm_id: null, numero_nbbpm: "001.0000001/2026" }),
                ])
            )

            renderPage()

            const link = await screen.findByRole("link", { name: /Ver NBBPM 001\.0000001\/2026/ })
            expect(link.getAttribute("href")).toBe("/baixas-fisicas/20")
        })
    })
})
