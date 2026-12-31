import { useCallback, useEffect, useState } from "react"
import Topo from "../components/Topo"
import Voltar from "../components/Voltar"
import { Aviso, Botao, Campo } from "../components/ui"
import { calendarioService, mensagemErro } from "../services/api"
import { alunoLocal } from "../services/sessao"

const TIPOS = {
  matricula: { nome: "Matrícula", cor: "bg-laranja text-grafite" },
  letivo: { nome: "Período letivo", cor: "bg-grafite text-white" },
  sem_aula: { nome: "Sem aula", cor: "bg-[#d5d9de] text-grafite" },
  turma: { nome: "Turma 267", cor: "bg-[#ffd9bf] text-grafite" },
}
const PRIORIDADE = ["sem_aula", "matricula", "letivo", "turma"]
const VAZIO = { titulo: "", inicio: "", fim: "", tipo: "turma" }

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const data = (s) => new Date(`${s}T12:00:00`)
const curta = (s) => `${s.slice(8)}/${s.slice(5, 7)}`
const quando = (e) => (e.inicio === e.fim ? curta(e.inicio) : `${curta(e.inicio)} a ${curta(e.fim)}`)
const dias = (e) => Math.round((data(e.fim) - data(e.inicio)) / 864e5)

// Prazos longos (ex.: trancamento) marcam só o primeiro e o último dia
function eventosDoDia(eventos, dia) {
  return eventos
    .filter((e) => (dias(e) > 14 ? dia === e.inicio || dia === e.fim : e.inicio <= dia && dia <= e.fim))
    .sort((a, b) => PRIORIDADE.indexOf(a.tipo) - PRIORIDADE.indexOf(b.tipo))
}

function Mes({ chave, eventos, hoje, aoEditar }) {
  const [ano, mes] = chave.split("-").map(Number)
  const nome = new Date(ano, mes - 1, 1).toLocaleDateString("pt-BR", { month: "long" })
  const vazios = new Date(ano, mes - 1, 1).getDay()
  const total = new Date(ano, mes, 0).getDate()
  const doMes = eventos.filter((e) => e.inicio.startsWith(chave))
  return (
    <section className="grid gap-6 border-t border-linha py-8 md:grid-cols-[19rem_1fr] md:gap-14">
      <div>
        <h2 className="font-titulo text-2xl font-bold first-letter:uppercase">{nome}</h2>
        <div aria-hidden="true" className="mt-3 grid grid-cols-7 gap-1 text-center text-sm tabular-nums">
          {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i} className="pb-1 text-pedra">{d}</span>)}
          {Array.from({ length: vazios }, (_, i) => <span key={`v${i}`} />)}
          {Array.from({ length: total }, (_, i) => {
            const dia = `${chave}-${String(i + 1).padStart(2, "0")}`
            const [e] = eventosDoDia(eventos, dia)
            return (
              <span key={dia} className={`flex aspect-square items-center justify-center ${e ? `font-semibold ${TIPOS[e.tipo].cor}` : ""} ${dia === hoje ? "outline-2 outline-grafite" : ""}`}>
                {i + 1}
              </span>
            )
          })}
        </div>
      </div>
      <ul className="md:pt-11">
        {doMes.length === 0 && <li className="text-pedra">Nenhuma data neste mês.</li>}
        {doMes.map((e) => (
          <li key={e.id} className={`grid grid-cols-[8rem_1fr_auto] items-baseline gap-3 py-2 ${e.fim < hoje ? "text-pedra" : ""}`}>
            <span className="tabular-nums">{quando(e)}</span>
            <span>
              <span className="font-semibold">{e.titulo}</span>
              <span className="block text-sm text-pedra">{TIPOS[e.tipo].nome}</span>
            </span>
            {aoEditar && <button onClick={() => aoEditar(e)} aria-label={`Editar ${e.titulo}`} className="cursor-pointer text-sm underline underline-offset-4">Editar</button>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Formulario({ inicial, semestre, aoTerminar }) {
  const [e, setE] = useState({ semestre_letivo: semestre, ...inicial })
  const [erro, setErro] = useState("")
  const campo = (n) => ({ value: e[n], onChange: (ev) => setE({ ...e, [n]: ev.target.value }) })
  async function executar(acao) {
    setErro("")
    try {
      await acao()
      aoTerminar(true)
    } catch (err) {
      setErro(mensagemErro(err))
    }
  }
  return (
    <form className="mb-10 flex flex-col gap-4 border-2 border-grafite p-5"
      onSubmit={(ev) => { ev.preventDefault(); executar(() => calendarioService.salvar({ ...e, fim: e.fim || e.inicio })) }}>
      <h2 className="font-titulo text-xl font-bold">{e.id ? "Editar data" : "Nova data"}</h2>
      <Campo rotulo="O que acontece" required maxLength={200} placeholder="Ex.: Prova de Farmacologia" {...campo("titulo")} />
      <div className="grid gap-4 sm:grid-cols-4">
        <Campo rotulo="Início" type="date" required {...campo("inicio")} />
        <Campo rotulo="Fim" type="date" ajuda="Vazio se for um dia só" {...campo("fim")} />
        <Campo as="select" rotulo="Tipo" {...campo("tipo")}>
          {Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t.nome}</option>)}
        </Campo>
        <Campo rotulo="Semestre" required pattern="20[0-9]{2}\.[12]" {...campo("semestre_letivo")} />
      </div>
      <Aviso tipo="erro">{erro}</Aviso>
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" className="!bg-grafite">Salvar data</Botao>
        <Botao tipo="secundario" onClick={() => aoTerminar(false)}>Cancelar</Botao>
        {e.id && <Botao tipo="perigo" className="ml-auto" onClick={() => confirm("Excluir esta data do calendário?") && executar(() => calendarioService.excluir(e.id))}>Excluir data</Botao>}
      </div>
    </form>
  )
}

export default function Calendario() {
  const admin = alunoLocal()?.is_admin
  const [eventos, setEventos] = useState(null)
  const [erro, setErro] = useState("")
  const [editando, setEditando] = useState(null)
  const carregar = useCallback(() => {
    calendarioService.listar().then((r) => setEventos(r.data)).catch((e) => setErro(mensagemErro(e)))
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const hoje = iso(new Date())
  const semestre = eventos?.[0]?.semestre_letivo || ""
  const proximo = eventos?.find((e) => e.fim >= hoje)
  const meses = []
  if (eventos?.length) {
    const d = data(`${eventos[0].inicio.slice(0, 7)}-01`)
    const fim = eventos.reduce((m, e) => (e.fim > m ? e.fim : m), "").slice(0, 7)
    for (; iso(d).slice(0, 7) <= fim; d.setMonth(d.getMonth() + 1)) meses.push(iso(d).slice(0, 7))
  }
  const abrir = (e) => { setEditando(e); window.scrollTo(0, 0) }

  return (
    <div className="min-h-dvh bg-white font-corpo lining-nums text-grafite">
      <Topo />
      <main className="mx-auto max-w-5xl px-5 pb-16 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 py-8 sm:py-10">
          <div>
            <Voltar />
            <h1 className="font-titulo text-4xl font-bold sm:text-5xl">Calendário {semestre}</h1>
            {proximo && (
              <p className="mt-3 text-lg">
                {proximo.inicio <= hoje ? "Acontecendo agora" : "Próxima data"}: <strong>{proximo.titulo}</strong>, {quando(proximo)}
              </p>
            )}
          </div>
          {admin && !editando && <Botao className="!bg-grafite" onClick={() => abrir(VAZIO)}>Adicionar data</Botao>}
        </div>
        <Aviso tipo="erro">{erro}</Aviso>
        {editando && <Formulario key={editando.id || "nova"} inicial={editando} semestre={semestre}
          aoTerminar={(mudou) => { setEditando(null); if (mudou) carregar() }} />}
        <ul className="mb-6 flex flex-wrap gap-x-6 gap-y-2">
          {Object.entries(TIPOS).filter(([k]) => eventos?.some((e) => e.tipo === k)).map(([k, t]) => (
            <li key={k} className="flex items-center gap-2"><span className={`size-4 ${t.cor}`} />{t.nome}</li>
          ))}
        </ul>
        {eventos?.length === 0 && <p>Nenhuma data cadastrada ainda.</p>}
        {meses.map((m) => <Mes key={m} chave={m} eventos={eventos} hoje={hoje} aoEditar={admin && abrir} />)}
        <p className="border-t border-linha pt-6 text-pedra">
          Datas oficiais podem mudar. Confira sempre no{" "}
          <a href="https://supac.ufba.br/calendario-academico" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">site da SUPAC</a>.
        </p>
      </main>
    </div>
  )
}
