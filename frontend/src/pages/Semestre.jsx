import { useCallback, useEffect, useState } from "react"
import { adminService, mensagemErro, semestreService } from "../services/api"
import ImportarCsv from "../components/ImportarCsv"
import { Aviso, Botao, Campo, Cartao, Pagina } from "../components/ui"

const MODELO = `codigo;disciplina;semestre;turma;tipo;professor;horario;vagas;teorica
ICSG03;Biofísica III A;2;01;P;Nome do professor;2M3;15;T01
ICSG03;Biofísica III A;2;T01;T;Nome do professor;2M12;88;
`

const proximo = (s) => {
  const [ano, n] = s.split(".").map(Number)
  return n === 1 ? `${ano}.2` : `${ano + 1}.1`
}

export default function Semestre() {
  const [periodo, setPeriodo] = useState(null)
  const [resumo, setResumo] = useState(null)
  const [textos, setTextos] = useState({ aviso_titulo: "", aviso_texto: "", prazo_inscricao: "" })
  const [novo, setNovo] = useState("")
  const [confirmacao, setConfirmacao] = useState("")
  const [msg, setMsg] = useState("")
  const [erro, setErro] = useState("")
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([adminService.getPeriodo(), semestreService.resumo()])
      setPeriodo(p.data)
      setResumo(r.data)
      setNovo(proximo(p.data.semestre_letivo))
      setTextos({
        aviso_titulo: p.data.aviso_titulo || "",
        aviso_texto: p.data.aviso_texto || "",
        prazo_inscricao: p.data.prazo_inscricao || "",
      })
    } catch (err) {
      setErro(mensagemErro(err))
    }
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function executar(acao, aoTerminar) {
    setOcupado(true)
    setErro("")
    setMsg("")
    try {
      const { data } = await acao()
      setMsg(aoTerminar(data))
      setConfirmacao("")
      await carregar()
    } catch (err) {
      setErro(mensagemErro(err))
    } finally {
      setOcupado(false)
      window.scrollTo(0, 0)
    }
  }

  const campoTexto = (nome) => ({
    value: textos[nome],
    onChange: (e) => setTextos((t) => ({ ...t, [nome]: e.target.value })),
  })

  return (
    <Pagina titulo="Semestre letivo" voltar="/admin" rotuloVoltar="Voltar ao painel">
      <Aviso>{msg}</Aviso>
      <Aviso tipo="erro">{erro}</Aviso>
      {periodo && resumo && (
        <>
          <Cartao titulo={`Semestre atual: ${periodo.semestre_letivo}`}>
            <p className="text-sm text-slate-600">
              {resumo.turmas} turmas e {resumo.inscricoes} inscrições.
              {resumo.arquivados.length > 0 && ` No histórico: ${resumo.arquivados.join(", ")}.`}
            </p>
            {resumo.aguardando_cr.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-amber-800">
                  {resumo.aguardando_cr.length} aluno(s) ainda não enviaram o CR novo
                </summary>
                <ul className="mt-2 max-h-60 overflow-auto text-slate-600">
                  {resumo.aguardando_cr.map((a) => <li key={a.matricula}>{a.nome} · {a.matricula}</li>)}
                </ul>
              </details>
            )}
          </Cartao>

          <Cartao titulo="Avisos do site" descricao="Aparecem na página inicial dos alunos e no rodapé do login.">
            <form className="flex flex-col gap-4" onSubmit={(e) => {
              e.preventDefault()
              executar(() => semestreService.salvarTextos(textos), () => "Avisos salvos.")
            }}>
              <Campo rotulo="Título" maxLength={200} placeholder="Ex.: Pré-matrícula encerrada" {...campoTexto("aviso_titulo")} />
              <Campo as="textarea" rows={3} rotulo="Texto" maxLength={500} placeholder="Ex.: Matrícula no SIGAA: dias e horários" {...campoTexto("aviso_texto")} />
              <Campo rotulo="Prazo das inscrições" maxLength={100} placeholder="Ex.: 20/02 às 23:59" {...campoTexto("prazo_inscricao")}
                ajuda="Só informa. O período fecha quando você clica em Fechar período no painel." />
              <Botao type="submit" disabled={ocupado} className="self-start">Salvar avisos</Botao>
            </form>
          </Cartao>

          <Cartao titulo="Importar turmas"
            descricao="Uma linha por turma. No horário, use o código do SIGAA (ex.: 35M34). A coluna teorica liga uma prática à teórica dela e pode ficar vazia.">
            <ImportarCsv modelo={MODELO} nomeModelo="modelo-turmas.csv" enviar={semestreService.importarTurmas} aoGravar={carregar}
              resumo={(r) => `${r.turmas} turma(s), ${r.disciplinas_novas} disciplina(s) nova(s).`}
              previa={(r) => (
                <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50"><tr>
                      {["Disciplina", "Turma", "Horário", "Professor", "Vagas"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {r.previa.map((t, i) => (
                        <tr key={i} className="border-t border-slate-100">
                          <td className="px-3 py-1.5">{t.disciplina}</td><td className="px-3 py-1.5">{t.tipo} {t.turma}</td>
                          <td className="px-3 py-1.5">{t.horario}</td><td className="px-3 py-1.5">{t.professor}</td>
                          <td className="px-3 py-1.5">{t.vagas}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )} />
          </Cartao>

          <Cartao titulo={`Encerrar ${periodo.semestre_letivo} e começar o próximo`}>
            <ul className="list-disc pl-5 text-sm leading-6 text-slate-600">
              <li>As inscrições atuais vão para o histórico de cada aluno.</li>
              <li>Todas as turmas, inscrições e vagas reservadas saem.</li>
              <li>Cada aluno precisará enviar o CR novo no próximo login.</li>
              <li>Contas, senhas, administradores, prioridades e disciplinas continuam.</li>
              <li>Um backup do banco é feito antes, no servidor.</li>
            </ul>
            {periodo.aberto ? (
              <div className="mt-4"><Aviso tipo="info">Feche o período de inscrição no painel antes de encerrar o semestre.</Aviso></div>
            ) : (
              <form className="mt-4 flex flex-col gap-4 sm:max-w-xs" onSubmit={(e) => {
                e.preventDefault()
                executar(() => semestreService.virar(novo, confirmacao),
                  (d) => `Semestre ${d.semestre_letivo} iniciado. ${d.arquivadas} inscrições foram para o histórico. Backup: ${d.backup}`)
              }}>
                <Campo rotulo="Novo semestre" value={novo} onChange={(e) => setNovo(e.target.value)} />
                <Campo rotulo={`Digite ${novo} para confirmar`} value={confirmacao} autoComplete="off" onChange={(e) => setConfirmacao(e.target.value)} />
                <Botao type="submit" tipo="perigo" disabled={ocupado || !novo || confirmacao !== novo}>
                  Encerrar {periodo.semestre_letivo} e iniciar {novo}
                </Botao>
              </form>
            )}
          </Cartao>
        </>
      )}
    </Pagina>
  )
}
