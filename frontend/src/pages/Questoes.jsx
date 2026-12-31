import { useCallback, useEffect, useState } from "react"
import { mensagemErro, questaoService, urlArquivo } from "../services/api"
import { alunoLocal } from "../services/sessao"
import Alternativas, { EditorAlternativas } from "../components/Alternativas"
import ImportarCsv from "../components/ImportarCsv"
import { Aviso, Botao, Campo, Cartao, Etiqueta, Pagina } from "../components/ui"

const DIFICULDADES = { facil: "Fácil", media: "Média", dificil: "Difícil" }
const DIREITOS = {
  verificar: "A verificar",
  autoral: "Escrita por mim",
  autorizada: "Uso autorizado",
  publica: "Domínio público ou licença livre",
}
const VAZIA = {
  area: "", tema: "", dificuldade: "media", enunciado: "", alternativas: ["", "", "", "", ""], correta: 0,
  explicacao: "", fonte: "", ano: "", direitos: "verificar", imagem_id: null, publicada: false,
}
const MODELO = `area;tema;dificuldade;enunciado;a;b;c;d;e;correta;explicacao;fonte;ano;direitos
Histologia;Ovário;media;Texto da pergunta;Opção A;Opção B;Opção C;Opção D;;B;Por que B é a correta;Nome da prova;2026;autoral
`

function Filtros({ filtros, valor, aoMudar }) {
  const temas = filtros[valor.area] || []
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Campo as="select" rotulo="Área" value={valor.area} onChange={(e) => aoMudar({ ...valor, area: e.target.value, tema: "" })}>
        <option value="">Todas</option>
        {Object.keys(filtros).map((a) => <option key={a}>{a}</option>)}
      </Campo>
      <Campo as="select" rotulo="Tema" value={valor.tema} disabled={!temas.length} onChange={(e) => aoMudar({ ...valor, tema: e.target.value })}>
        <option value="">Todos</option>
        {temas.map((t) => <option key={t}>{t}</option>)}
      </Campo>
      <Campo as="select" rotulo="Dificuldade" value={valor.dificuldade} onChange={(e) => aoMudar({ ...valor, dificuldade: e.target.value })}>
        <option value="">Todas</option>
        {Object.entries(DIFICULDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Campo>
    </div>
  )
}

const TIPOS_FEEDBACK = { gabarito: "Gabarito errado", enunciado: "Enunciado confuso", outro: "Outro problema ou sugestão" }

function Comentario({ questaoId = null, rotulo }) {
  const [aberto, setAberto] = useState(false)
  const [tipo, setTipo] = useState(questaoId ? "gabarito" : "plataforma")
  const [texto, setTexto] = useState("")
  const [estado, setEstado] = useState("")
  const [erro, setErro] = useState("")

  async function enviar(e) {
    e.preventDefault()
    setErro("")
    setEstado("enviando")
    try {
      await questaoService.comentar({ questao_id: questaoId, tipo, texto })
      setEstado("enviado")
      setTexto("")
      setAberto(false)
    } catch (err) {
      setErro(mensagemErro(err))
      setEstado("")
    }
  }

  if (!aberto) {
    return (
      <p>
        {estado === "enviado" && <span role="status" className="mr-3">Comentário enviado. Obrigado!</span>}
        <button type="button" onClick={() => { setAberto(true); setEstado("") }} className="cursor-pointer underline underline-offset-4">{rotulo}</button>
      </p>
    )
  }
  return (
    <form onSubmit={enviar} className="flex flex-col gap-4 border-l-4 border-laranja pl-4">
      {questaoId && (
        <Campo as="select" rotulo="O que aconteceu?" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          {Object.entries(TIPOS_FEEDBACK).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Campo>
      )}
      <Campo as="textarea" rows={3} maxLength={2000} rotulo={questaoId ? "Detalhes" : "O que você achou? O que falta?"}
        ajuda="Seu nome vai junto, para tirarmos dúvidas se precisar." value={texto} onChange={(e) => setTexto(e.target.value)} />
      <Aviso tipo="erro">{erro}</Aviso>
      <div className="flex gap-2">
        <Botao type="submit" disabled={estado === "enviando"}>Enviar comentário</Botao>
        <Botao tipo="secundario" onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
    </form>
  )
}

function Resumo({ publicadas, feitas, rascunhos }) {
  const pct = publicadas ? (100 * feitas) / publicadas : 0
  return (
    <div>
      <dl className="flex flex-wrap gap-x-12 gap-y-4">
        <div className="flex flex-col-reverse">
          <dt className="text-pedra">{publicadas === 1 ? "questão no banco" : "questões no banco"}</dt>
          <dd className="font-titulo text-4xl font-semibold">{publicadas}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="text-pedra">você já fez</dt>
          <dd className="font-titulo text-4xl font-semibold">{feitas}</dd>
        </div>
      </dl>
      <div className="mt-4 h-2 bg-linha" aria-hidden="true"><div className="h-2 bg-laranja" style={{ width: `${pct}%` }} /></div>
      {rascunhos > 0 && (
        <p className="mt-2 text-sm text-pedra">
          {rascunhos === 1 ? "Mais 1 rascunho" : `Mais ${rascunhos} rascunhos`}, que só você vê.
        </p>
      )}
    </div>
  )
}

function Treino({ filtros }) {
  const [filtro, setFiltro] = useState({ area: "", tema: "", dificuldade: "" })
  const [quantidade, setQuantidade] = useState(10)
  const [lista, setLista] = useState(null)
  const [i, setI] = useState(0)
  const [escolhida, setEscolhida] = useState(null)
  const [retorno, setRetorno] = useState(null)
  const [acertos, setAcertos] = useState(0)
  const [desempenho, setDesempenho] = useState([])
  const [resumo, setResumo] = useState(null)
  const [erro, setErro] = useState("")
  const [ocupado, setOcupado] = useState(false)

  const carregarDesempenho = () => {
    questaoService.desempenho().then((r) => setDesempenho(r.data)).catch(() => {})
    questaoService.resumo().then((r) => setResumo(r.data)).catch(() => {})
  }
  useEffect(() => { carregarDesempenho() }, [])

  async function comecar() {
    setErro("")
    try {
      const { data } = await questaoService.treino({ ...filtro, quantidade })
      if (!data.length) return setErro("Ainda não há questões publicadas com esses filtros.")
      setLista(data)
      setI(0)
      setAcertos(0)
      setEscolhida(null)
      setRetorno(null)
    } catch (err) {
      setErro(mensagemErro(err))
    }
  }

  async function responder() {
    setOcupado(true)
    setErro("")
    try {
      const { data } = await questaoService.responder(lista[i].id, escolhida)
      setRetorno(data)
      if (data.acertou) setAcertos((a) => a + 1)
    } catch (err) {
      setErro(mensagemErro(err))
    } finally {
      setOcupado(false)
    }
  }

  function avancar() {
    if (i + 1 === lista.length) carregarDesempenho()
    setI(i + 1)
    setEscolhida(null)
    setRetorno(null)
    window.scrollTo(0, 0)
  }

  if (lista && i < lista.length) {
    const q = lista[i]
    return (
      <Cartao>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-auto text-sm font-semibold text-slate-600">Questão {i + 1} de {lista.length}</span>
          <Etiqueta destaque>{q.area}</Etiqueta>
          {q.tema && <Etiqueta>{q.tema}</Etiqueta>}
          <Etiqueta>{DIFICULDADES[q.dificuldade]}</Etiqueta>
        </div>
        <p className="mt-4 whitespace-pre-line leading-7 text-slate-900">{q.enunciado}</p>
        {q.imagem_id && <img src={urlArquivo(q.imagem_id)} alt="Imagem da questão" className="mt-4 max-h-[28rem] rounded-xl" />}
        <Alternativas opcoes={q.alternativas} escolhida={escolhida} gabarito={retorno?.correta} aoEscolher={setEscolhida} />
        {retorno && (
          <div className="mt-4">
            <Aviso tipo={retorno.acertou ? "ok" : "erro"}>
              <p className="font-semibold">{retorno.acertou ? "Você acertou." : `Resposta correta: ${"ABCDE"[retorno.correta]}.`}</p>
              {retorno.explicacao && <p className="mt-1 whitespace-pre-line leading-6">{retorno.explicacao}</p>}
            </Aviso>
          </div>
        )}
        {(q.fonte || q.ano) && <p className="mt-3 text-xs text-slate-500">Fonte: {[q.fonte, q.ano].filter(Boolean).join(", ")}</p>}
        <div className="mt-4"><Aviso tipo="erro">{erro}</Aviso></div>
        <div className="mt-4 flex justify-between gap-2">
          <Botao tipo="secundario" onClick={() => { setLista(null); carregarDesempenho() }}>Encerrar</Botao>
          {retorno
            ? <Botao onClick={avancar}>{i + 1 === lista.length ? "Ver resultado" : "Próxima"}</Botao>
            : <Botao onClick={responder} disabled={escolhida === null || ocupado}>Responder</Botao>}
        </div>
        <div className="mt-6 border-t border-linha pt-4"><Comentario key={q.id} questaoId={q.id} rotulo="Reportar problema nesta questão" /></div>
      </Cartao>
    )
  }

  return (
    <>
      {resumo && <Resumo {...resumo} />}
      {lista && (
        <Cartao titulo={`Você acertou ${acertos} de ${lista.length}`}>
          <p className="text-sm text-slate-600">Aproveitamento de {Math.round((100 * acertos) / lista.length)}%.</p>
        </Cartao>
      )}
      <Cartao titulo="Montar um treino">
        <div className="flex flex-col gap-4">
          <Filtros filtros={filtros} valor={filtro} aoMudar={setFiltro} />
          <Campo as="select" rotulo="Quantidade" value={quantidade} onChange={(e) => setQuantidade(Number(e.target.value))}>
            {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n} questões</option>)}
          </Campo>
          <Aviso tipo="info">{erro}</Aviso>
          <Botao onClick={comecar} className="self-start">Começar</Botao>
        </div>
      </Cartao>
      {desempenho.length > 0 && (
        <Cartao titulo="Seu desempenho por área">
          <ul className="flex flex-col gap-3 text-sm">
            {desempenho.map((d) => {
              const pct = Math.round((100 * d.acertos) / d.respondidas)
              return (
                <li key={d.area}>
                  <div className="flex justify-between"><span>{d.area}</span><span>{d.acertos} de {d.respondidas} ({pct}%)</span></div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-orange-500" style={{ width: `${pct}%` }} /></div>
                </li>
              )
            })}
          </ul>
        </Cartao>
      )}
    </>
  )
}

function Formulario({ inicial, filtros, aoSalvar, aoCancelar }) {
  const [q, setQ] = useState(inicial)
  const [erro, setErro] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const campo = (nome) => ({ value: q[nome] ?? "", onChange: (e) => setQ((a) => ({ ...a, [nome]: e.target.value })) })

  async function enviarImagem(e) {
    const arquivo = e.target.files[0]
    if (!arquivo) return
    setErro("")
    setOcupado(true)
    try {
      const { data } = await questaoService.enviarImagem(arquivo)
      setQ((a) => ({ ...a, imagem_id: data.id }))
    } catch (err) {
      setErro(mensagemErro(err))
    } finally {
      setOcupado(false)
    }
  }

  async function salvar(e) {
    e.preventDefault()
    setErro("")
    // Alternativas vazias no fim são descartadas; no meio, a API avisa.
    const alternativas = [...q.alternativas]
    while (alternativas.length > 2 && !alternativas.at(-1).trim()) alternativas.pop()
    if (q.correta >= alternativas.length) return setErro("A alternativa marcada como correta está vazia.")
    setOcupado(true)
    try {
      await questaoService.salvar({ ...q, alternativas, ano: q.ano ? Number(q.ano) : null })
      aoSalvar()
    } catch (err) {
      setErro(mensagemErro(err))
      setOcupado(false)
    }
  }

  return (
    <Cartao titulo={q.id ? "Editar questão" : "Nova questão"}>
      <form onSubmit={salvar} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo rotulo="Área" required maxLength={100} list="areas" placeholder="Ex.: Histologia" {...campo("area")} />
          <Campo rotulo="Tema" maxLength={150} list="temas" placeholder="Ex.: Ovário" {...campo("tema")} />
          <Campo as="select" rotulo="Dificuldade" {...campo("dificuldade")}>
            {Object.entries(DIFICULDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Campo>
          <datalist id="areas">{Object.keys(filtros).map((a) => <option key={a} value={a} />)}</datalist>
          <datalist id="temas">{(filtros[q.area] || []).map((t) => <option key={t} value={t} />)}</datalist>
        </div>
        <Campo as="textarea" rotulo="Enunciado" required rows={5} {...campo("enunciado")} />
        {q.imagem_id ? (
          <div>
            <img src={urlArquivo(q.imagem_id)} alt="Imagem da questão" className="max-h-64 rounded-xl" />
            <button type="button" onClick={() => setQ((a) => ({ ...a, imagem_id: null }))} className="mt-2 text-sm font-semibold text-red-700 underline">Remover imagem</button>
          </div>
        ) : (
          <Campo rotulo="Imagem (opcional)" ajuda="JPG ou PNG, até 5 MB" type="file" accept=".png,.jpg,.jpeg" onChange={enviarImagem} />
        )}
        <EditorAlternativas nome="correta" alternativas={q.alternativas} correta={q.correta}
          aoMudar={(alternativas, correta) => setQ((a) => ({ ...a, alternativas, correta }))} />
        <Campo as="textarea" rotulo="Comentário do gabarito" rows={4} {...campo("explicacao")} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo rotulo="Fonte" maxLength={255} placeholder="Prova ou livro" {...campo("fonte")} />
          <Campo rotulo="Ano" type="number" min={1900} max={2100} {...campo("ano")} />
          <Campo as="select" rotulo="Direito de uso" {...campo("direitos")}>
            {Object.entries(DIREITOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Campo>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" checked={q.publicada} onChange={(e) => setQ((a) => ({ ...a, publicada: e.target.checked }))} className="h-5 w-5 accent-orange-500" />
          Publicada (entra nos treinos)
        </label>
        <Aviso tipo="erro">{erro}</Aviso>
        <div className="flex gap-2">
          <Botao type="submit" disabled={ocupado}>Salvar questão</Botao>
          <Botao tipo="secundario" onClick={aoCancelar}>Cancelar</Botao>
        </div>
      </form>
    </Cartao>
  )
}

function Cadastro({ filtros, recarregarFiltros }) {
  const [filtro, setFiltro] = useState({ area: "", tema: "", dificuldade: "", busca: "", direitos: "" })
  const [pagina, setPagina] = useState(1)
  const [dados, setDados] = useState(null)
  const [editando, setEditando] = useState(null)
  const [publicando, setPublicando] = useState("")
  const [erro, setErro] = useState("")

  const carregar = useCallback(() => {
    questaoService.listar({ ...filtro, pagina }).then((r) => setDados(r.data)).catch((e) => setErro(mensagemErro(e)))
  }, [filtro, pagina])
  useEffect(() => { carregar() }, [carregar])

  const mudarFiltro = (f) => { setFiltro(f); setPagina(1) }
  const atualizar = () => { setEditando(null); carregar(); recarregarFiltros() }

  async function executar(acao) {
    setErro("")
    try {
      await acao()
      atualizar()
    } catch (err) {
      setErro(mensagemErro(err))
    }
  }

  // Publica todos os rascunhos que batem com os filtros da tela
  async function publicarRascunhos() {
    setErro("")
    try {
      const rascunhos = []
      const paginas = Math.ceil(dados.total / dados.por_pagina)
      for (let p = 1; p <= paginas; p++) {
        const { data } = await questaoService.listar({ ...filtro, pagina: p })
        rascunhos.push(...data.itens.filter((q) => !q.publicada))
      }
      if (!rascunhos.length) return setErro("Não há rascunhos nesta lista.")
      if (!confirm(`Publicar ${rascunhos.length} rascunho(s)? Eles passam a entrar nos treinos.`)) return
      for (let i = 0; i < rascunhos.length; i++) {
        setPublicando(`Publicando ${i + 1} de ${rascunhos.length}...`)
        await questaoService.salvar({ ...rascunhos[i], publicada: true })
      }
    } catch (err) {
      setErro(mensagemErro(err))
    } finally {
      setPublicando("")
      carregar()
      recarregarFiltros()
    }
  }

  if (editando) {
    return <Formulario inicial={editando} filtros={filtros} aoSalvar={atualizar} aoCancelar={() => setEditando(null)} />
  }
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / dados.por_pagina)) : 1
  return (
    <>
      <Cartao>
        <div className="flex flex-col gap-3">
          <Filtros filtros={filtros} valor={filtro} aoMudar={mudarFiltro} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Buscar no enunciado" type="search" value={filtro.busca} onChange={(e) => mudarFiltro({ ...filtro, busca: e.target.value })} />
            <Campo as="select" rotulo="Direito de uso" value={filtro.direitos} onChange={(e) => mudarFiltro({ ...filtro, direitos: e.target.value })}>
              <option value="">Todos</option>
              {Object.entries(DIREITOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Campo>
          </div>
        </div>
      </Cartao>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">{dados ? `${dados.total} questão(ões)` : "Carregando..."}</p>
        <div className="flex flex-wrap gap-2">
          {dados?.total > 0 && (
            <Botao tipo="secundario" disabled={!!publicando} onClick={publicarRascunhos}>{publicando || "Publicar rascunhos da lista"}</Botao>
          )}
          <Botao onClick={() => setEditando(VAZIA)}>Nova questão</Botao>
        </div>
      </div>
      <Aviso tipo="erro">{erro}</Aviso>
      {dados?.itens.map((q) => (
        <article key={q.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap gap-2">
            <Etiqueta destaque={q.publicada}>{q.publicada ? "Publicada" : "Rascunho"}</Etiqueta>
            <Etiqueta>{q.area}{q.tema && ` · ${q.tema}`}</Etiqueta>
            {q.direitos === "verificar" && <Etiqueta>Direito de uso a verificar</Etiqueta>}
          </div>
          <p className="mt-2 line-clamp-3 text-sm leading-6">{q.enunciado}</p>
          <div className="mt-3 flex gap-4 text-sm font-semibold">
            <button onClick={() => setEditando(q)} className="text-orange-700 underline">Editar</button>
            <button onClick={() => executar(() => questaoService.salvar({ ...q, publicada: !q.publicada }))} className="text-slate-600 underline">
              {q.publicada ? "Despublicar" : "Publicar"}
            </button>
            <button onClick={() => confirm("Excluir esta questão e as respostas dela? Não dá para desfazer.") && executar(() => questaoService.excluir(q.id))}
              className="ml-auto text-red-700 underline">Excluir</button>
          </div>
        </article>
      ))}
      {paginas > 1 && (
        <div className="flex items-center justify-center gap-4 text-sm">
          <Botao tipo="secundario" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anterior</Botao>
          {pagina} de {paginas}
          <Botao tipo="secundario" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Seguinte</Botao>
        </div>
      )}
    </>
  )
}

function Comentarios() {
  const [itens, setItens] = useState(null)
  const [erro, setErro] = useState("")
  const carregar = useCallback(() => {
    questaoService.comentarios().then((r) => setItens(r.data)).catch((e) => setErro(mensagemErro(e)))
  }, [])
  useEffect(() => { carregar() }, [carregar])
  if (erro) return <Aviso tipo="erro">{erro}</Aviso>
  if (itens?.length === 0) return <p>Nenhum comentário ainda. Eles aparecem aqui assim que alguém enviar.</p>
  return (
    <ul className="border-t border-linha">
      {itens?.map((f) => (
        <li key={f.id} className={`border-b border-linha py-5 ${f.resolvido ? "text-pedra" : ""}`}>
          <p className="font-semibold">{TIPOS_FEEDBACK[f.tipo] || "Sobre a plataforma"}</p>
          <p className="text-sm text-pedra">{f.aluno}, {new Date(`${f.criado_em}Z`).toLocaleDateString("pt-BR")}</p>
          {f.texto && <p className="mt-2 whitespace-pre-line">{f.texto}</p>}
          {f.questao && (
            <details className="mt-2">
              <summary className="cursor-pointer underline underline-offset-4">Ver a questão {f.questao.id}</summary>
              <p className="mt-2 whitespace-pre-line">{f.questao.enunciado}</p>
              <ol className="mt-2">{f.questao.alternativas.map((a, i) => (
                <li key={i} className={i === f.questao.correta ? "font-semibold" : ""}>{"ABCDE"[i]}) {a}{i === f.questao.correta && " (gabarito)"}</li>
              ))}</ol>
            </details>
          )}
          <button className="mt-3 cursor-pointer underline decoration-laranja decoration-2 underline-offset-4"
            onClick={() => questaoService.resolver(f.id, !f.resolvido).then(carregar).catch((e) => setErro(mensagemErro(e)))}>
            {f.resolvido ? "Reabrir" : "Marcar como resolvido"}
          </button>
        </li>
      ))}
    </ul>
  )
}

function Acesso({ liberado, aoMudar }) {
  const [erro, setErro] = useState("")
  async function mudar() {
    if (!liberado && !confirm("Abrir o banco de questões para toda a turma? Só as questões publicadas aparecem.")) return
    setErro("")
    try {
      await questaoService.liberar(!liberado)
      aoMudar()
    } catch (err) {
      setErro(mensagemErro(err))
    }
  }
  return (
    <>
      <Cartao titulo={liberado ? "Aberto para a turma" : "Fechado para a turma"}
        descricao={liberado
          ? "Os alunos veem as questões publicadas. Ao fechar, nada é apagado: some para eles e continua para você."
          : "Só você vê. Os alunos encontram “em breve” na tela inicial."}>
        <Botao tipo={liberado ? "perigo" : "primario"} onClick={mudar}>{liberado ? "Fechar para a turma" : "Abrir para a turma"}</Botao>
        <Aviso tipo="erro">{erro}</Aviso>
      </Cartao>
      <Cartao titulo="Levar para outro site"
        descricao="Baixa um arquivo com todas as questões, imagens, acertos por questão e comentários. Não inclui nome nem matrícula de ninguém.">
        <a href="/api/questoes/exportar" download className="inline-block rounded-md border border-pedra/50 px-5 py-3 font-semibold hover:bg-slate-50">Baixar banco completo</a>
      </Cartao>
    </>
  )
}

const ABAS = [["treinar", "Treinar"], ["cadastro", "Cadastro"], ["importar", "Importar"], ["comentarios", "Comentários"], ["acesso", "Acesso"]]

export default function Questoes() {
  const dono = alunoLocal()?.pode_conteudo
  const [aba, setAba] = useState("treinar")
  const [filtros, setFiltros] = useState({})
  const [acesso, setAcesso] = useState(null)
  const [erro, setErro] = useState("")
  const carregarFiltros = useCallback(() => {
    questaoService.filtros().then((r) => setFiltros(r.data)).catch(() => {})
  }, [])
  const carregarAcesso = useCallback(() => {
    questaoService.acesso().then((r) => setAcesso(r.data)).catch((e) => setErro(mensagemErro(e)))
  }, [])
  useEffect(() => { carregarFiltros(); carregarAcesso() }, [carregarFiltros, carregarAcesso])

  return (
    <Pagina titulo="Banco de Questões">
      <Aviso tipo="erro">{erro}</Aviso>
      {acesso && !acesso.disponivel && <p className="text-lg">O banco de questões não está disponível no momento.</p>}
      {acesso?.disponivel && (
        <>
          {dono && (
            <nav className="flex flex-wrap gap-x-6 gap-y-1 border-b border-linha">
              {ABAS.map(([k, nome]) => (
                <button key={k} onClick={() => setAba(k)} aria-current={aba === k ? "page" : undefined}
                  className={`cursor-pointer border-b-4 py-2 ${aba === k ? "border-laranja font-semibold" : "border-transparent text-pedra hover:text-grafite"}`}>
                  {nome}
                </button>
              ))}
            </nav>
          )}
          {aba === "treinar" && (
            <>
              <Treino filtros={filtros} />
              {!dono && (
                <div className="border-t border-linha pt-6">
                  <p className="mb-3 max-w-prose text-pedra">
                    Esta plataforma está em teste com a turma e pode mudar para outro endereço. Suas respostas e comentários ajudam a melhorá-la.
                  </p>
                  <Comentario rotulo="Dar minha opinião sobre a plataforma" />
                </div>
              )}
            </>
          )}
          {aba === "cadastro" && <Cadastro filtros={filtros} recarregarFiltros={carregarFiltros} />}
          {aba === "importar" && (
            <Cartao titulo="Importar questões" descricao="Uma linha por questão. Elas entram como rascunho, para você revisar antes de publicar.">
              <ImportarCsv modelo={MODELO} nomeModelo="modelo-questoes.csv" enviar={questaoService.importar} aoGravar={carregarFiltros}
                resumo={(r) => `${r.questoes} questão(ões).`} />
            </Cartao>
          )}
          {aba === "comentarios" && <Comentarios />}
          {aba === "acesso" && <Acesso liberado={acesso.liberado} aoMudar={carregarAcesso} />}
        </>
      )}
    </Pagina>
  )
}
