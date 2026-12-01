import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import * as bemServiceModule from '../../services/bem.service'
import BemDetailPage from '../BemDetailPage'
import { useAuth } from '@/auth/useAuth'
import { toast } from 'sonner'

vi.mock('@/auth/useAuth', () => ({
  useAuth: vi.fn(),
}))

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}))

vi.mock(
  '@/modules/bem-patrimonial/bem/modals/HistoricoModal',
  () => ({
    default: ({ open }: any) =>
      open ? (
        <div data-testid="modal-historico">
          Modal Histórico
        </div>
      ) : null,
  })
)

vi.mock(
  '@/modules/bem-patrimonial/bem/components/ExcluirBemModal',
  () => ({
    default: ({ bem, deleting, onClose, onConfirm }: any) =>
      bem ? (
        <div data-testid="modal-excluir">
          <div>{bem.nome}</div>
          <button onClick={onClose} disabled={deleting}>
            Manter
          </button>
          <button onClick={onConfirm} disabled={deleting}>
            {deleting ? 'Excluindo...' : 'Excluir'}
          </button>
        </div>
      ) : null,
  })
)

const bemMock = {
  id: 1,
  nome: 'Notebook Dell',
  descricao: 'Notebook corporativo',
  numero_patrimonial: '123',
  numero_formato_antigo: false,
  sem_numeracao: false,
  valor_unitario: 5000,
  marca: 'Dell',
  modelo: 'Latitude',
  localizacao: 'Sala 1',
  numero_processo: 'PROC-01',
  numero_processo_baixa: null,
  status: 'ativo',
  status_display: 'Ativo',
  unidade_administrativa_codigo: '001',
  unidade_administrativa_nome: 'Escola Central',
  unidade_orcamentaria_nome: 'UO Central',
  criado_por_nome: 'Admin',
  criado_por_rf: '1234567',
  criado_em: '2026-05-21T15:41:13.610114-03:00',
}

const bemUoAtivaMock = {
  ...bemMock,
  unidade_orcamentaria_nome: '01.16.10 - GABINETE DO SECRETARIO',
}

const userGestorComAcesso = {
  is_gestor_patrimonio: true,
  ua_ativa: null,
  uo_ativa: null,
  opcoes_escopo: {
    grupos: [
      {
        uo: {
          id: 10,
          codigo: '01.16.10',
          nome: 'GABINETE DO SECRETARIO',
          label: '01.16.10 - GABINETE DO SECRETARIO',
          selecionavel: true,
          unidade_administrativa_id: null,
          unidade_orcamentaria_id: 10,
        },
        uas: [
          {
            id: 1,
            codigo: '001',
            nome: 'Escola Central',
            label: '001 - Escola Central',
            unidade_administrativa_id: 1,
            unidade_orcamentaria_id: 10,
          },
        ],
      },
    ],
  },
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/bens-patrimoniais/1']}>
      <Routes>
        <Route
          path="/bens-patrimoniais/:id"
          element={<BemDetailPage />}
        />
        <Route
          path="/bens-patrimoniais/:id/editar"
          element={<div>Editar Page</div>}
        />
        <Route
          path="/bens-patrimoniais"
          element={<div>Lista</div>}
        />
      </Routes>
    </MemoryRouter>
  )
}

describe('BemDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    vi.stubGlobal(
      'ResizeObserver',
      class ResizeObserver {
        observe() {
          // Não é necessário observar de fato em ambiente de teste (jsdom)
        }
        unobserve() {
          // Não é necessário desobservar de fato em ambiente de teste (jsdom)
        }
        disconnect() {
          // Não é necessário desconectar de fato em ambiente de teste (jsdom)
        }
      },
    )
  })

  it('deve mostrar loader inicialmente', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue(bemMock as any)

    ;(useAuth as any).mockReturnValue({ user: {} })

    renderPage()

    expect(
        document.querySelector('.animate-spin')
    ).toBeInTheDocument()
  })

  it('deve carregar e exibir dados do bem', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue(bemMock as any)

    ;(useAuth as any).mockReturnValue({
      user: {
        is_gestor_patrimonio: true,
        ua_ativa: null,
        uo_ativa: null,
        opcoes_escopo: userGestorComAcesso.opcoes_escopo,
      },
    })

    renderPage()

    expect(
      await screen.findByDisplayValue('Notebook Dell')
    ).toBeInTheDocument()

    expect(
      screen.getByDisplayValue('Sala 1')
    ).toBeInTheDocument()

    expect(screen.getByText('Status:')).toBeInTheDocument()
    expect(screen.getByTestId('bem-status-ativo')).toHaveTextContent('Ativo')
  })

  it('deve exibir botão Editar quando gestor e não baixa física', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue(bemMock as any)

    ;(useAuth as any).mockReturnValue({
      user: userGestorComAcesso,
    })

    renderPage()

    expect(
      await screen.findByText('Editar')
    ).toBeInTheDocument()
  })

  it('exibe Voltar antes das demais ações do cabeçalho', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue(bemMock as any)

    ;(useAuth as any).mockReturnValue({
      user: userGestorComAcesso,
    })

    renderPage()

    const voltar = await screen.findByRole('button', { name: 'Voltar' })
    const editar = screen.getByRole('button', { name: 'Editar' })

    expect(voltar.compareDocumentPosition(editar)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('deve exibir botão Editar quando gestor tem acesso à UA do bem', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue(bemUoAtivaMock as any)

    ;(useAuth as any).mockReturnValue({
      user: userGestorComAcesso,
    })

    renderPage()

    expect(
      await screen.findByText('Editar')
    ).toBeInTheDocument()
  })

  it('não deve exibir botão Editar se não for gestor', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue(bemMock as any)

    ;(useAuth as any).mockReturnValue({
      user: { is_gestor_patrimonio: false },
    })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    expect(screen.getByRole('button', { name: 'Editar' })).toBeDisabled()
  })

  it('deve abrir modal de histórico ao clicar no botão', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue(bemMock as any)

    ;(useAuth as any).mockReturnValue({ user: {} })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    fireEvent.click(screen.getByText('Histórico'))

    expect(
      await screen.findByTestId('modal-historico')
    ).toBeInTheDocument()
  })

  it('deve redirecionar e mostrar toast se houver erro', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockRejectedValue(new Error('Erro'))

    ;(useAuth as any).mockReturnValue({ user: {} })

    renderPage()

    expect(
      await screen.findByText('Lista')
    ).toBeInTheDocument()

    expect(toast.error).toHaveBeenCalledWith(
      'Erro ao carregar bem'
    )
  })

  it('deve renderizar null quando bem for null após loading', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(null as any)

    ;(useAuth as any).mockReturnValue({ user: {} })

    renderPage()

    await waitFor(() => {
      expect(
        screen.queryByText('Visualizar Cadastro do Bem Patrimonial')
      ).not.toBeInTheDocument()
    })
  })

  it('não deve exibir botão Editar se status for baixa_fisica mesmo sendo gestor', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue({
        ...bemMock,
        status: 'baixa_fisica',
        } as any)

    ;(useAuth as any).mockReturnValue({
        user: {
          is_gestor_patrimonio: true,
          ua_ativa: null,
          uo_ativa: null,
          opcoes_escopo: userGestorComAcesso.opcoes_escopo,
        },
    })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    expect(screen.getByRole('button', { name: 'Editar' })).toBeDisabled()
   })

   it('não deve exibir botão Editar se status for laudado_para_baixa mesmo sendo gestor', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue({
        ...bemMock,
        status: 'laudado_para_baixa',
        } as any)

    ;(useAuth as any).mockReturnValue({
        user: {
          is_gestor_patrimonio: true,
          ua_ativa: null,
          uo_ativa: null,
          opcoes_escopo: userGestorComAcesso.opcoes_escopo,
        },
    })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    expect(screen.getByRole('button', { name: 'Editar' })).toBeDisabled()
   })


   it('bloqueia Editar de bem transferido e exibe o motivo', async () => {
    const user = userEvent.setup()
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue({
        ...bemMock,
        status: 'transferido',
        status_display: 'Transferido',
        } as any)

    ;(useAuth as any).mockReturnValue({
        user: userGestorComAcesso,
    })

    renderPage()

    const editar = await screen.findByRole('button', { name: 'Editar' })
    expect(editar).toBeDisabled()

    await user.hover(editar)

    expect(
      (await screen.findAllByText('Este bem não pode ser editado por estar com status Transferido.')).length,
    ).toBeGreaterThan(0)
   })

   it('não deve exibir Editar se user for undefined', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(bemMock as any)

    ;(useAuth as any).mockReturnValue({
        user: undefined,
    })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    expect(screen.getByRole('button', { name: 'Editar' })).toBeDisabled()
   })
   
   it('deve navegar para edição ao clicar em Editar', async () => {
        vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(bemMock as any)

        ;(useAuth as any).mockReturnValue({
            user: {
              is_gestor_patrimonio: true,
              ua_ativa: null,
              uo_ativa: null,
              opcoes_escopo: userGestorComAcesso.opcoes_escopo,
            },
        })

        renderPage()

        fireEvent.click(await screen.findByText('Editar'))

        expect(
            await screen.findByText('Editar Page')
        ).toBeInTheDocument()
   })

  it('deve navegar para lista ao clicar em Voltar', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(bemMock as any)

    ;(useAuth as any).mockReturnValue({ user: {} })

    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Voltar' }))

    expect(
        await screen.findByText('Lista')
    ).toBeInTheDocument()
  })

  it('deve exibir botão Apagar e manter desabilitado se não for gestor', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue({ ...bemMock, status: 'aguardando_aprovacao' } as any)

    ;(useAuth as any).mockReturnValue({
      user: { is_gestor_patrimonio: false },
    })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    expect(screen.getByRole('button', { name: 'Apagar' })).toBeDisabled()
  })

  it('deve abrir modal de exclusão ao clicar em Apagar', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue({ ...bemMock, status: 'aguardando_aprovacao' } as any)

    ;(useAuth as any).mockReturnValue({
      user: userGestorComAcesso,
    })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }))

    expect(
      await screen.findByTestId('modal-excluir')
    ).toBeInTheDocument()

    expect(screen.getByText('Notebook Dell')).toBeInTheDocument()
  })

  it('deve fechar modal ao clicar em Manter', async () => {
    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue({ ...bemMock, status: 'aguardando_aprovacao' } as any)

    ;(useAuth as any).mockReturnValue({
      user: userGestorComAcesso,
    })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }))

    await screen.findByTestId('modal-excluir')

    fireEvent.click(screen.getByRole('button', { name: 'Manter' }))

    expect(
      screen.queryByTestId('modal-excluir')
    ).not.toBeInTheDocument()
  })

  it('deve excluir bem ao clicar em Excluir no modal', async () => {
    const deleteSpyFn = vi.spyOn(bemServiceModule.bemService, 'delete')
      .mockResolvedValue(undefined)

    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue({ ...bemMock, status: 'aguardando_aprovacao' } as any)

    ;(useAuth as any).mockReturnValue({
      user: userGestorComAcesso,
    })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }))

    await screen.findByTestId('modal-excluir')

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }))

    await waitFor(() => {
      expect(deleteSpyFn).toHaveBeenCalledWith(1)
    })

    expect(toast.success).toHaveBeenCalledWith('Bem excluído com sucesso')
  })

  it('deve exibir toast de erro ao falhar na exclusão', async () => {
    vi.spyOn(bemServiceModule.bemService, 'delete')
      .mockRejectedValue(new Error('Erro na API'))

    vi.spyOn(bemServiceModule.bemService, 'retrieve')
      .mockResolvedValue({ ...bemMock, status: 'aguardando_aprovacao' } as any)

    ;(useAuth as any).mockReturnValue({
      user: userGestorComAcesso,
    })

    renderPage()

    await screen.findByDisplayValue('Notebook Dell')

    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }))

    await screen.findByTestId('modal-excluir')

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Erro ao excluir bem')
    })

  })

  describe('Breadcrumb', () => {
    it('deve exibir o label "Visualizar Cadastro do Bem Patrimonial" como item ativo', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(bemMock as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()
      await screen.findByDisplayValue('Notebook Dell')

      const nav = screen.getByRole('navigation')
      const activeItem = within(nav)
        .getByText('Visualizar Cadastro do Bem Patrimonial')
        .closest('span')
      expect(activeItem).toHaveAttribute('aria-current', 'page')
      expect(
        screen.queryByText('Editar Cadastro do Bem Patrimonial')
      ).not.toBeInTheDocument()
    })

    it('o item "Bens Patrimoniais" do breadcrumb deve linkar para a listagem', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(bemMock as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()
      await screen.findByDisplayValue('Notebook Dell')

      const link = screen.getByRole('link', { name: 'Bens Patrimoniais' })
      expect(link).toHaveAttribute('href', '/bens-patrimoniais')
    })
  })

  describe('Auditoria (Criado por / Criado em)', () => {
    it('deve exibir o criador no padrao "Nome completo (RF)" usado em Conciliacoes', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(bemMock as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()

      expect(await screen.findByTestId('bem-criado-por-value')).toHaveTextContent(
        'Admin (RF 1234567)'
      )
    })

    it('deve exibir a data de criação formatada em pt-BR, sem timestamp ISO', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(bemMock as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()

      expect(await screen.findByTestId('bem-criado-em')).toHaveTextContent(
        '21/05/2026, às 15:41'
      )

      expect(
        screen.queryByText(/2026-05-21T15:41:13/)
      ).not.toBeInTheDocument()
    })

    it('deve explicitar a ausencia de autoria sem atribuir causa', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue({ ...bemMock, criado_por_nome: null, criado_por_rf: null } as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()

      const valor = await screen.findByTestId('bem-criado-por-value')
      /*
        Em Bem Patrimonial criado_por usa SET_NULL + null=True: o vazio pode vir
        de dado historico, usuario excluido ou criacao automatica. O texto e
        neutro para nao mascarar uma eventual falha atual de gravacao.
      */
      expect(valor).toHaveTextContent('Informação não disponível')
      expect(valor.textContent).not.toMatch(/migra/i)
      expect(valor).toHaveAttribute('data-autoria-indisponivel', 'true')
    })

    it('deve exibir mensagem alternativa quando não houver data de criação', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue({ ...bemMock, criado_em: null } as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()

      expect(
        await screen.findByText('Data de criação não disponível')
      ).toBeInTheDocument()
    })
  })

  describe('Campo Formato (select + tooltip)', () => {
    it('deve exibir os rótulos dos campos com a nomenclatura padronizada', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(bemMock as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()
      await screen.findByDisplayValue('Notebook Dell')

      expect(screen.getByText('Valor Unitário')).toBeInTheDocument()
      expect(screen.getAllByText('Número do Processo')).toHaveLength(1)
      expect(
        screen.queryByText('Número do Processo de Incorporação')
      ).not.toBeInTheDocument()
      expect(
        screen.queryByText('Número do Processo de Baixa')
      ).not.toBeInTheDocument()
    })

    it('deve exibir o tooltip informativo no campo Formato ao passar o mouse', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(bemMock as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      const user = userEvent.setup()
      renderPage()
      await screen.findByDisplayValue('Notebook Dell')

      const formatoLabel = screen.getByText('Formato')
      const tooltipTrigger = formatoLabel.parentElement?.querySelector('svg')
      expect(tooltipTrigger).toBeInTheDocument()

      await user.hover(tooltipTrigger!)

      const tooltipMatches = await screen.findAllByText(
        /Se marcado.*Formato anterior.*não valida o formato do número/s
      )
      expect(tooltipMatches.length).toBeGreaterThan(0)
    })
  })

  describe('Botão Apagar (visível apenas para status aguardando_aprovacao)', () => {
    it('deve exibir botão Apagar quando status for aguardando_aprovacao', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue({ ...bemMock, status: 'aguardando_aprovacao' } as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()
      await screen.findByDisplayValue('Notebook Dell')

      expect(screen.getByRole('button', { name: 'Apagar' })).toBeInTheDocument()
    })

    it('não deve exibir botão Apagar quando status não for aguardando_aprovacao (ex: ativo)', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue({ ...bemMock, status: 'ativo' } as any)
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()
      await screen.findByDisplayValue('Notebook Dell')

      expect(
        screen.queryByRole('button', { name: 'Apagar' })
      ).not.toBeInTheDocument()
    })

    it('não deve exibir botão Apagar para status baixa_fisica_aguardando_aprovacao', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve')
        .mockResolvedValue(
          { ...bemMock, status: 'baixa_fisica_aguardando_aprovacao' } as any
        )
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()
      await screen.findByDisplayValue('Notebook Dell')

      expect(
        screen.queryByRole('button', { name: 'Apagar' })
      ).not.toBeInTheDocument()
    })
  })

  describe('Valor unitário em R$', () => {
    it('deve exibir valor unitário no padrão R$ 1.234,56', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve').mockResolvedValue(
        { ...bemMock, valor_unitario: 1234.56 } as any
      )
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()
      await screen.findByDisplayValue('Notebook Dell')

      const valorInput = document.getElementById(
        'valor_unitario'
      ) as HTMLInputElement
      expect(valorInput.value).toContain('R$')
      expect(valorInput.value).toContain('1.234,56')
    })

    it('deve formatar string "5000" como moeda', async () => {
      vi.spyOn(bemServiceModule.bemService, 'retrieve').mockResolvedValue(
        { ...bemMock, valor_unitario: '5000' } as any
      )
      ;(useAuth as any).mockReturnValue({ user: userGestorComAcesso })

      renderPage()
      await screen.findByDisplayValue('Notebook Dell')

      const valorInput = document.getElementById(
        'valor_unitario'
      ) as HTMLInputElement
      expect(valorInput.value).toContain('5.000,00')
    })
  })

})
