import { useCallback, useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { cursoService, mensagemErro } from "../services/api"
import { Aviso, Botao, Campo, Cartao, Etiqueta, Pagina } from "../components/ui"

function FormModulo({ inicial, aoSalvar, aoCancelar }) {
  const [m, setM] = useState(inicial)
  const campo = (n) => ({ value: m[n], onChange: (e) => setM({ ...m, [n]: e.target.value }) })
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); aoSalvar({ ...m, ordem: Number(m.ordem) || 0 }) }}>
      <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
        <Campo rotulo="Título do módulo" required maxLength={200} {...campo("titulo")} />
        <Campo rotulo="Ordem" type="number" {...campo("ordem")} />
      </div>
      <Campo as="textarea" rows={2} rotulo="Descrição" {...campo("descricao")} />
      <div className="flex gap-2">
        <Botao type="submit">Salvar módulo</Botao>
        <Botao tipo="secundario" onClick={aoCancelar}>Cancelar</Botao>
      </div>
    </form>
  )
}

export default function Curso() {
  const navigate = useNavigate()
  const [modulos, setModulos] = useState(null)
  const [editando, setEditando] = useState(null) // id do módulo ou "novo"
  const [erro, setErro] = useState("")

  const carregar = useCallback(() => (
    cursoService.sumario().then((r) => setModulos(r.data)).catch((e) => setErro(mensagemErro(e)))
  ), [])
  useEffect(() => { carregar() }, [carregar])

  async function executar(acao) {
    setErro("")
    try {
      const r = await acao()
      setEditando(null)
      await carregar()
      return r
    } catch (err) {
      setErro(mensagemErro(err))
    }
  }

  async function novaAula(m) {
    const r = await executar(() => cursoService.salvarAula({ modulo_id: m.id, titulo: "Nova aula", ordem: Math.max(0, ...m.aulas.map((a) => a.ordem)) + 1 }))
    if (r) navigate(`/curso/aulas/${r.data.id}?editar=1`)
  }

  const aulas = (modulos || []).flatMap((m) => m.aulas)
  const feitas = aulas.filter((a) => a.concluida).length

  return (
    <Pagina titulo="Pesquisa com dados públicos">
      <Aviso tipo="erro">{erro}</Aviso>
      {modulos?.length === 0 && editando !== "novo" && (
        <Cartao titulo="O curso ainda está vazio"
          descricao="Você pode começar com um roteiro de 5 módulos e 14 aulas em rascunho, só com títulos e objetivos, ou montar do zero.">
          <div className="flex flex-wrap gap-2">
            <Botao onClick={() => executar(cursoService.roteiroInicial)}>Usar roteiro sugerido</Botao>
            <Botao tipo="secundario" onClick={() => setEditando("novo")}>Criar primeiro módulo</Botao>
          </div>
        </Cartao>
      )}
      {aulas.length > 0 && (
        <div>
          <p className="text-sm text-slate-600">{feitas} de {aulas.length} aulas concluídas</p>
          <div className="mt-1.5 h-2 rounded-full bg-slate-200">
            <div className="h-2 rounded-full bg-orange-500" style={{ width: `${(100 * feitas) / aulas.length}%` }} />
          </div>
        </div>
      )}
      {modulos?.map((m) => (
        <Cartao key={m.id} titulo={editando === m.id ? undefined : m.titulo} descricao={editando === m.id ? undefined : m.descricao}>
          {editando === m.id ? (
            <FormModulo inicial={m} aoSalvar={(d) => executar(() => cursoService.salvarModulo(d))} aoCancelar={() => setEditando(null)} />
          ) : (
            <>
              <ol className="divide-y divide-slate-100">
                {m.aulas.map((a) => (
                  <li key={a.id}>
                    <Link to={`/curso/aulas/${a.id}`} className="flex items-center gap-3 py-3 text-sm hover:text-orange-700">
                      <span aria-label={a.concluida ? "Concluída" : "Não concluída"}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${a.concluida ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300"}`}>
                        {a.concluida && "✓"}
                      </span>
                      <span className="min-w-0 flex-1">{a.titulo}</span>
                      {!a.publicada && <Etiqueta>Rascunho</Etiqueta>}
                    </Link>
                  </li>
                ))}
              </ol>
              <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
                <button onClick={() => novaAula(m)} className="text-orange-700 underline">Adicionar aula</button>
                <button onClick={() => setEditando(m.id)} className="text-slate-600 underline">Editar módulo</button>
                {m.aulas.length === 0 && (
                  <button onClick={() => confirm("Excluir este módulo?") && executar(() => cursoService.excluirModulo(m.id))} className="ml-auto text-red-700 underline">Excluir</button>
                )}
              </div>
            </>
          )}
        </Cartao>
      ))}
      {editando === "novo" ? (
        <Cartao>
          <FormModulo inicial={{ titulo: "", descricao: "", ordem: (modulos?.length || 0) + 1 }}
            aoSalvar={(d) => executar(() => cursoService.salvarModulo(d))} aoCancelar={() => setEditando(null)} />
        </Cartao>
      ) : modulos?.length > 0 && (
        <Botao tipo="secundario" className="self-start" onClick={() => setEditando("novo")}>Adicionar módulo</Botao>
      )}
    </Pagina>
  )
}
