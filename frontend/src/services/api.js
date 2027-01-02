import axios from "axios"

const api = axios.create({
  baseURL: "/api",
})

// O login fica num cookie httpOnly que o navegador manda sozinho. O objeto
// "aluno" no localStorage serve só pra exibir nome e CR — não dá acesso a nada.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const detalhe = err.response?.data?.detail
    if (err.response?.status === 401 && String(detalhe).startsWith("Sessão expirada")) {
      localStorage.removeItem("aluno")
      if (window.location.pathname !== "/") window.location.assign("/")
    }
    return Promise.reject(err)
  },
)

// Mensagem legível a partir do erro da API (inclusive os de validação, que vêm em lista)
export function mensagemErro(err, padrao = "Algo deu errado. Tente novamente.") {
  const d = err.response?.data?.detail
  if (typeof d === "string") return d
  if (Array.isArray(d) && d[0]?.msg) return d[0].msg.replace(/^Value error, /, "")
  return padrao
}

export const alunoService = {
  cadastrar: (formData) => api.post("/alunos/", formData, {
    headers: { "Content-Type": "multipart/form-data" }
  }),
  buscar: (matricula) => api.get(`/alunos/${matricula}`),
  login: (matricula, senha) => {
    const form = new FormData()
    form.append("matricula", matricula)
    form.append("senha", senha)
    return api.post("/alunos/login", form)
  },
  eu: () => api.get("/alunos/eu"),
  logout: () => api.post("/alunos/logout"),
  historico: () => api.get("/alunos/eu/historico"),
  atualizarCR: (cr, arquivo) => {
    const form = new FormData()
    form.append("cr", cr)
    form.append("comprovante", arquivo)
    return api.post("/alunos/atualizar-cr", form)
  },
  trocarSenha: (matricula, senhaAtual, senhaNova) =>
    api.post(`/alunos/${matricula}/trocar-senha`, { senha_atual: senhaAtual, senha_nova: senhaNova }),
  reenviarComprovante: (matricula, arquivo) => {
    const form = new FormData()
    form.append("comprovante", arquivo)
    return api.post(`/alunos/${matricula}/reenviar-comprovante`, form, {
      headers: { "Content-Type": "multipart/form-data" }
    })
  },
}

export const disciplinaService = {
  listar: () => api.get("/disciplinas/"),
  criar: (data) => api.post("/disciplinas/admin/", data),
  editar: (id, data) => api.patch(`/disciplinas/admin/${id}`, data),
  excluir: (id) => api.delete(`/disciplinas/admin/${id}`),
}

export const turmaService = {
  criar: (data) => api.post("/disciplinas/admin/turmas", data),
  editar: (id, data) => api.patch(`/disciplinas/admin/turmas/${id}`, data),
  excluir: (id) => api.delete(`/disciplinas/admin/turmas/${id}`),
  criarReserva: (turmaId, referencia, posicao) =>
    api.post(`/disciplinas/admin/turmas/${turmaId}/reservas`, { referencia, posicao }),
  excluirReserva: (turmaId, reservaId) =>
    api.delete(`/disciplinas/admin/turmas/${turmaId}/reservas/${reservaId}`),
}

export const inscricaoService = {
  inscrever: (matricula, inscricoes) => api.post(`/inscricoes/${matricula}`, inscricoes),
  minhas: (matricula) => api.get(`/inscricoes/${matricula}`),
  cancelar: (matricula, inscricaoId) => api.delete(`/inscricoes/${matricula}/${inscricaoId}`),
  escolherAlternativa: (data) => api.post("/inscricoes/alternativa/escolher", data),
}

export const escalonamentoService = {
  listar: () => api.get("/escalonamento/lista"),
}

export const alocacaoService = {
  listar: () => api.get("/alocacao/lista"),
}

export const adminService = {
  alocar: () => api.post("/admin/alocar"),
  pendentes: () => api.get("/alunos/admin/pendentes"),
  todos: () => api.get("/alunos/admin/todos"),
  validar: (id) => api.patch(`/alunos/admin/${id}/validar`),
  rejeitar: (id, motivo) => api.patch(`/alunos/admin/${id}/rejeitar`, { motivo }),
  editarAluno: (id, dados) => api.patch(`/alunos/admin/${id}`, dados),
  estatisticas: () => api.get("/admin/estatisticas"),
  pendencias: () => api.get("/admin/pendencias"),
  getPeriodo: () => api.get("/admin/periodo"),
  abrirPeriodo: () => api.post("/admin/periodo/abrir"),
  fecharPeriodo: () => api.post("/admin/periodo/fechar"),
  liberarAlocacao: () => api.post("/admin/alocacao/liberar"),
  bloquearAlocacao: () => api.post("/admin/alocacao/bloquear"),
  liberarEscalonamento: () => api.post("/admin/escalonamento/liberar"),
  bloquearEscalonamento: () => api.post("/admin/escalonamento/bloquear"),
  administradores: () => api.get("/admin/administradores"),
  promover: (id) => api.post(`/admin/promover/${id}`),
  rebaixar: (id) => api.post(`/admin/rebaixar/${id}`),
  prioritarios: () => api.get("/admin/prioritarios"),
  definirPrioridade: (id, ativar, motivo, ordem) => api.post(`/admin/prioridade/${id}`, { ativar, motivo, ordem }),
  resetarSenha: (id) => api.post(`/admin/resetar-senha/${id}`),
}

export const semestreService = {
  resumo: () => api.get("/admin/semestre"),
  salvarTextos: (dados) => api.patch("/admin/semestre/textos", dados),
  virar: (novo_semestre, confirmacao) => api.post("/admin/semestre/virar", { novo_semestre, confirmacao }),
  importarTurmas: (csv, gravar) => api.post("/admin/semestre/importar-turmas", { csv, gravar }),
}

export const simuladorService = {
  oferta: () => api.get("/simulador"),
  trocar: (arquivo) => {
    const dados = new FormData()
    dados.append("pdf", arquivo)
    return api.post("/admin/simulador", dados)
  },
}

export const questaoService = {
  resumo: () => api.get("/questoes/resumo"),
  listar: (params) => api.get("/questoes", { params }),
  filtros: () => api.get("/questoes/filtros"),
  desempenho: () => api.get("/questoes/desempenho"),
  treino: (params) => api.get("/questoes/treino", { params }),
  salvar: (q) => (q.id ? api.put(`/questoes/${q.id}`, q) : api.post("/questoes", q)),
  excluir: (id) => api.delete(`/questoes/${id}`),
  responder: (id, escolhida) => api.post(`/questoes/${id}/responder`, { escolhida }),
  acesso: () => api.get("/questoes/acesso"),
  liberar: (liberado) => api.put("/questoes/acesso", { liberado }),
  comentar: (dados) => api.post("/questoes/feedback", dados),
  comentarios: () => api.get("/questoes/feedback"),
  resolver: (id, resolvido) => api.patch(`/questoes/feedback/${id}`, { resolvido }),
  importar: (csv, gravar) => api.post("/questoes/importar", { csv, gravar }),
  enviarImagem: (arquivo) => {
    const form = new FormData()
    form.append("imagem", arquivo)
    return api.post("/questoes/imagem", form)
  },
}

export const cursoService = {
  sumario: () => api.get("/curso"),
  roteiroInicial: () => api.post("/curso/roteiro-inicial"),
  salvarModulo: (m) => (m.id ? api.put(`/curso/modulos/${m.id}`, m) : api.post("/curso/modulos", m)),
  excluirModulo: (id) => api.delete(`/curso/modulos/${id}`),
  aula: (id) => api.get(`/curso/aulas/${id}`),
  salvarAula: (a) => (a.id ? api.put(`/curso/aulas/${a.id}`, a) : api.post("/curso/aulas", a)),
  excluirAula: (id) => api.delete(`/curso/aulas/${id}`),
  concluir: (id, sim) => (sim ? api.put : api.delete)(`/curso/aulas/${id}/concluida`),
  anexar: (id, arquivo) => {
    const form = new FormData()
    form.append("arquivo", arquivo)
    return api.post(`/curso/aulas/${id}/arquivos`, form)
  },
  removerAnexo: (id, arquivoId) => api.delete(`/curso/aulas/${id}/arquivos/${arquivoId}`),
}

export const calendarioService = {
  listar: () => api.get("/calendario"),
  salvar: (e) => (e.id ? api.put(`/calendario/${e.id}`, e) : api.post("/calendario", e)),
  excluir: (id) => api.delete(`/calendario/${id}`),
}

export const urlArquivo = (id) => `/api/conteudo/arquivos/${id}`

export default api
