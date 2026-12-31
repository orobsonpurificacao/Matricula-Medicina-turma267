import { useEffect, useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import { cursoService, mensagemErro, urlArquivo } from "../services/api"
import Alternativas, { EditorAlternativas } from "../components/Alternativas"
import Markdown from "../components/Markdown"
import { Aviso, Botao, Campo, Cartao, Etiqueta, Pagina } from "../components/ui"

const tamanho = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`)

function Exercicio({ numero, ex }) {
  const [escolhida, setEscolhida] = useState(null)
  const [corrigido, setCorrigido] = useState(false)
  return (
    <div className="border-t border-slate-100 py-4 first:border-0 first:pt-0">
      <p className="whitespace-pre-line text-sm font-medium leading-6 text-slate-900">{numero}. {ex.enunciado}</p>
      <Alternativas opcoes={ex.alternativas} escolhida={escolhida} gabarito={corrigido ? ex.correta : null} aoEscolher={setEscolhida} />
      {corrigido ? (
        <div className="mt-3">
          <Aviso tipo={escolhida === ex.correta ? "ok" : "erro"}>
            <p className="font-semibold">{escolhida === ex.correta ? "Você acertou." : "Ainda não."}</p>
            {ex.explicacao && <p className="mt-1 whitespace-pre-line">{ex.explicacao}</p>}
          </Aviso>
          <button onClick={() => { setCorrigido(false); setEscolhida(null) }} className="mt-2 text-sm font-semibold text-orange-700 underline">Tentar de novo</button>
        </div>
      ) : (
        <Botao className="mt-3" disabled={escolhida === null} onClick={() => setCorrigido(true)}>Corrigir</Botao>
      )}
    </div>
  )
}

function Editor({ inicial, modulos, aoSalvar, aoCancelar, aoExcluir }) {
  const [a, setA] = useState(inicial)
  const [erro, setErro] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [previa, setPrevia] = useState(false)
  const campo = (n) => ({ value: a[n], onChange: (e) => setA((x) => ({ ...x, [n]: e.target.value })) })
  const mudarEx = (i, dados) => setA((x) => ({ ...x, exercicios: x.exercicios.map((e, j) => (j === i ? { ...e, ...dados } : e)) }))

  async function executar(acao) {
    setErro("")
    setOcupado(true)
    try {
      return await acao()
    } catch (err) {
      setErro(mensagemErro(err))
    } finally {
      setOcupado(false)
    }
  }

  async function salvar(e) {
    e.preventDefault()
    const r = await executar(() => cursoService.salvarAula({ ...a, modulo_id: Number(a.modulo_id), ordem: Number(a.ordem) || 0 }))
    if (r) aoSalvar(r.data)
  }

  // Anexos são gravados na hora; o resto do formulário continua como está.
  async function anexar(e) {
    const arquivo = e.target.files[0]
    e.target.value = ""
    if (!arquivo) return
    const r = await executar(() => cursoService.anexar(a.id, arquivo))
    if (r) setA((x) => ({ ...x, arquivos: r.data.arquivos }))
  }

  async function removerAnexo(id) {
    if (!confirm("Remover este arquivo?")) return
    const r = await executar(() => cursoService.removerAnexo(a.id, id))
    if (r) setA((x) => ({ ...x, arquivos: x.arquivos.filter((f) => f.id !== id) }))
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4">
      <Cartao titulo="Aula">
        <div className="flex flex-col gap-4">
          <Campo rotulo="Título" required maxLength={200} {...campo("titulo")} />
          <div className="grid gap-4 sm:grid-cols-[1fr_6rem]">
            <Campo as="select" rotulo="Módulo" {...campo("modulo_id")}>
              {modulos.map((m) => <option key={m.id} value={m.id}>{m.titulo}</option>)}
            </Campo>
            <Campo rotulo="Ordem" type="number" {...campo("ordem")} />
          </div>
          <Campo rotulo="Vídeo do YouTube (opcional)" placeholder="https://youtu.be/..." {...campo("video_url")} />
        </div>
      </Cartao>
      <Cartao titulo="Texto" descricao="Use Markdown. Para código, coloque o trecho entre linhas com ``` — o aluno ganha um botão de copiar.">
        {previa ? <Markdown>{a.conteudo}</Markdown>
          : <Campo as="textarea" rows={16} rotulo="Conteúdo" {...campo("conteudo")} />}
        <button type="button" onClick={() => setPrevia(!previa)} className="mt-3 text-sm font-semibold text-orange-700 underline">
          {previa ? "Voltar a escrever" : "Ver como fica"}
        </button>
      </Cartao>
      <Cartao titulo="Exercícios">
        <div className="flex flex-col gap-6">
          {a.exercicios.map((ex, i) => (
            <div key={i} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4">
              <Campo as="textarea" rows={2} rotulo={`Exercício ${i + 1}`} value={ex.enunciado} onChange={(e) => mudarEx(i, { enunciado: e.target.value })} />
              <EditorAlternativas nome={`ex${i}`} alternativas={ex.alternativas} correta={ex.correta} aoMudar={(alternativas, correta) => mudarEx(i, { alternativas, correta })} />
              <Campo as="textarea" rows={2} rotulo="Explicação" value={ex.explicacao} onChange={(e) => mudarEx(i, { explicacao: e.target.value })} />
              <button type="button" onClick={() => setA((x) => ({ ...x, exercicios: x.exercicios.filter((_, j) => j !== i) }))}
                className="self-start text-sm font-semibold text-red-700 underline">Remover exercício</button>
            </div>
          ))}
          <Botao tipo="secundario" className="self-start"
            onClick={() => setA((x) => ({ ...x, exercicios: [...x.exercicios, { enunciado: "", alternativas: ["", "", "", ""], correta: 0, explicacao: "" }] }))}>
            Adicionar exercício
          </Botao>
        </div>
      </Cartao>
      <Cartao titulo="Arquivos para baixar">
        <ul className="mb-3 flex flex-col gap-2 text-sm">
          {a.arquivos.map((f) => (
            <li key={f.id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">{f.nome} · {tamanho(f.tamanho)}</span>
              <button type="button" onClick={() => removerAnexo(f.id)} className="font-semibold text-red-700 underline">Remover</button>
            </li>
          ))}
        </ul>
        <Campo rotulo="Enviar arquivo" type="file" ajuda="Planilhas, PDF, notebooks, scripts, ZIP e outros, até 25 MB" onChange={anexar} />
      </Cartao>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={a.publicada} onChange={(e) => setA((x) => ({ ...x, publicada: e.target.checked }))} className="h-5 w-5 accent-orange-500" />
        Aula pronta (sai de rascunho)
      </label>
      <Aviso tipo="erro">{erro}</Aviso>
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" disabled={ocupado}>Salvar aula</Botao>
        <Botao tipo="secundario" onClick={aoCancelar}>Cancelar</Botao>
        <Botao tipo="perigo" className="ml-auto" disabled={ocupado} onClick={async () => {
          if (confirm("Excluir esta aula e os arquivos dela? Não dá para desfazer.") && await executar(() => cursoService.excluirAula(a.id))) aoExcluir()
        }}>Excluir aula</Botao>
      </div>
    </form>
  )
}

export default function Aula() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const editando = params.get("editar") === "1"
  const [aula, setAula] = useState(null)
  const [modulos, setModulos] = useState([])
  const [erro, setErro] = useState("")

  useEffect(() => {
    let atual = true
    Promise.all([cursoService.aula(id), cursoService.sumario()])
      .then(([a, s]) => { if (atual) { setAula(a.data); setModulos(s.data); setErro("") } })
      .catch((e) => atual && setErro(mensagemErro(e)))
    window.scrollTo(0, 0)
    return () => { atual = false }
  }, [id, editando])

  const ordem = modulos.flatMap((m) => m.aulas)
  const pos = ordem.findIndex((a) => a.id === id)
  const concluida = ordem[pos]?.concluida
  const seguinte = ordem[pos + 1]

  async function marcar() {
    try {
      await cursoService.concluir(id, !concluida)
      setModulos((await cursoService.sumario()).data)
    } catch (e) {
      setErro(mensagemErro(e))
    }
  }

  const pronta = aula?.id === id
  return (
    <Pagina titulo={pronta ? aula.titulo : "Aula"} voltar="/curso" rotuloVoltar="Voltar ao curso"
      acoes={pronta && !editando && <Botao tipo="secundario" className="!px-3 !py-1.5 !text-xs" onClick={() => setParams({ editar: "1" })}>Editar</Botao>}>
      <Aviso tipo="erro">{erro}</Aviso>
      {pronta && editando && (
        <Editor key={id} inicial={aula} modulos={modulos} aoSalvar={(a) => { setAula(a); setParams({}) }}
          aoCancelar={() => setParams({})} aoExcluir={() => navigate("/curso")} />
      )}
      {pronta && !editando && (
        <>
          {!aula.publicada && <div><Etiqueta>Rascunho</Etiqueta></div>}
          {aula.video_id && (
            <iframe title={`Vídeo: ${aula.titulo}`} src={`https://www.youtube-nocookie.com/embed/${aula.video_id}`} allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin" className="aspect-video w-full rounded-2xl bg-slate-900" />
          )}
          {aula.conteudo.trim() && <Cartao><Markdown>{aula.conteudo}</Markdown></Cartao>}
          {aula.arquivos.length > 0 && (
            <Cartao titulo="Arquivos">
              <ul className="flex flex-col gap-2 text-sm">
                {aula.arquivos.map((f) => (
                  <li key={f.id}><a href={urlArquivo(f.id)} download className="font-medium text-orange-700 underline">{f.nome}</a> <span className="text-slate-500">{tamanho(f.tamanho)}</span></li>
                ))}
              </ul>
            </Cartao>
          )}
          {aula.exercicios.length > 0 && (
            <Cartao titulo="Exercícios">{aula.exercicios.map((ex, i) => <Exercicio key={`${id}-${i}`} numero={i + 1} ex={ex} />)}</Cartao>
          )}
          <div className="flex flex-wrap justify-between gap-2">
            <Botao tipo={concluida ? "secundario" : "primario"} onClick={marcar}>{concluida ? "Marcar como não concluída" : "Marcar como concluída"}</Botao>
            {seguinte && <Botao tipo="secundario" onClick={() => navigate(`/curso/aulas/${seguinte.id}`)}>Próxima: {seguinte.titulo}</Botao>}
          </div>
        </>
      )}
    </Pagina>
  )
}
