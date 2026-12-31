import { useState } from "react"
import { Navigate, useNavigate } from "react-router-dom"
import { alunoService, mensagemErro } from "../services/api"
import { alunoLocal, sair, usePeriodo } from "../services/sessao"
import { Aviso, Botao, Campo, Cartao } from "../components/ui"

export default function AtualizarCR() {
  const navigate = useNavigate()
  const periodo = usePeriodo()
  const aluno = alunoLocal()
  const [cr, setCr] = useState("")
  const [arquivo, setArquivo] = useState(null)
  const [erro, setErro] = useState("")
  const [enviando, setEnviando] = useState(false)

  if (!aluno) return <Navigate to="/" replace />
  if (!aluno.precisa_atualizar && !enviando) return <Navigate to="/aluno" replace />

  async function enviar(e) {
    e.preventDefault()
    const valor = Number(cr.trim().replace(",", "."))
    if (!cr.trim() || Number.isNaN(valor) || valor < 0 || valor > 10) return setErro("O CR deve estar entre 0 e 10.")
    if (!arquivo) return setErro("Anexe o histórico com o seu CR.")
    if (arquivo.size > 5 * 1024 * 1024) return setErro("O arquivo deve ter no máximo 5 MB.")
    setErro("")
    setEnviando(true)
    try {
      const { data } = await alunoService.atualizarCR(valor, arquivo)
      localStorage.setItem("aluno", JSON.stringify(data))
      navigate(periodo?.aberto ? "/disciplinas" : "/aluno")
    } catch (err) {
      setErro(mensagemErro(err, "Não foi possível enviar."))
      setEnviando(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-10 text-slate-800">
      <div className="mx-auto max-w-md">
        <Cartao titulo={`Atualize seu CR${periodo ? ` para ${periodo.semestre_letivo}` : ""}`}
          descricao={`Olá, ${aluno.nome}. Sua conta continua a mesma. Informe o CR atual e anexe o histórico para entrar no escalonamento deste semestre.`}>
          <form onSubmit={enviar} className="flex flex-col gap-4">
            <Campo rotulo="CR atual" inputMode="decimal" placeholder="Ex.: 8,75" value={cr} onChange={(e) => setCr(e.target.value)} />
            <Campo rotulo="Histórico com o CR" ajuda="PDF, JPG ou PNG, até 5 MB" type="file" accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => setArquivo(e.target.files[0] || null)} />
            <Aviso tipo="erro">{erro}</Aviso>
            <Botao type="submit" disabled={enviando}>{enviando ? "Enviando..." : "Enviar"}</Botao>
          </form>
          <div className="mt-5 flex justify-between text-sm font-semibold text-slate-600">
            {aluno.is_admin
              ? <button onClick={() => navigate("/admin")} className="underline">Painel do Administrador</button> : <span />}
            <button onClick={() => sair().then(() => navigate("/"))} className="underline">Sair</button>
          </div>
        </Cartao>
      </div>
    </div>
  )
}
