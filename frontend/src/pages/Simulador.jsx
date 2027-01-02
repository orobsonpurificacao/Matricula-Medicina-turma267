import { useEffect, useMemo, useRef, useState } from "react"
import { Aviso, Botao, Pagina } from "../components/ui"
import { simuladorService } from "../services/api"
import { alunoLocal } from "../services/sessao"
import { MATRIZ } from "../utils/matriz"

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]
const HORAS = ["07:00", "07:55", "08:50", "09:45", "10:40", "11:35", "13:00", "13:55", "14:50", "15:45", "16:40", "17:35", "18:30", "19:25", "20:20", "21:15"]
const TURNO = { M: -1, T: 5, N: 11 }
const CORES = ["#ffd3b5", "#bfe3d0", "#c9d8f5", "#f5d0dd", "#e0d3f2", "#f6e3a1", "#b9e2e8", "#d9dcc0", "#efcdb9", "#cfd4da"]
const TIPOS = { P: "Prática", T: "Teórica", "": "Turma" }
const OBRIGATORIAS = MATRIZ.flat()
const CODIGOS = new Set(OBRIGATORIAS.map((d) => d.codigo))

// "2M12 4T3" -> [[0, 0], [0, 1], [2, 8]], ou seja, [dia, linha da grade]
const aulas = (horario) => horario.split(" ").flatMap((h) => {
  const [, dias, turno, blocos] = h.match(/(\d+)([MTN])(\d+)/)
  return [...dias].flatMap((d) => [...blocos].map((b) => [d - 2, TURNO[turno] + Number(b)]))
})
const fim = (i) => {
  const [h, m] = HORAS[i].split(":").map(Number)
  const t = h * 60 + m + 50
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`
}
function porExtenso(horario) {
  const textos = new Map()
  for (const h of horario.split(" ")) {
    const a = aulas(h)
    const linhas = [...new Set(a.map(([, i]) => i))].sort((x, y) => x - y)
    const dias = [...new Set(a.map(([d]) => DIAS[d]))].join(" e ").replace(/ e (?=.* e )/g, ", ")
    const faixas = []
    for (const i of linhas) {
      const ultima = faixas.at(-1)
      if (ultima && ultima[1] === i - 1 && i !== 6) ultima[1] = i
      else faixas.push([i, i])
    }
    textos.set(h, `${dias}, ${faixas.map(([x, y]) => `${HORAS[x]} às ${fim(y)}`).join(" e ")}`)
  }
  return [...textos.values()].join("; ")
}
const chaveDe = (codigo, t) => `${codigo}|${t.tipo}|${t.numero}`

function Semana({ escolhidas, aoAbrir }) {
  const grade = {}
  for (const e of escolhidas) for (const [d, i] of aulas(e.turma.horario)) (grade[`${d}-${i}`] ??= []).push(e)
  const usa = (teste) => Object.keys(grade).some((k) => teste(...k.split("-").map(Number)))
  const dias = usa((d) => d === 5) ? DIAS : DIAS.slice(0, 5)
  const horas = HORAS.slice(0, usa((d, i) => i > 11) ? 16 : 12)
  return (
    <table className="w-full table-fixed border-collapse text-center">
      <caption className="sr-only">Grade da semana</caption>
      <thead>
        <tr><th className="w-11 sm:w-16"><span className="sr-only">Hora</span></th>{dias.map((d) => <th key={d} scope="col" className="py-2 text-sm font-semibold sm:text-base">{d}</th>)}</tr>
      </thead>
      <tbody>
        {horas.map((hora, i) => (
          <tr key={hora} className={i % 2 ? "" : "bg-[#f3f4f5]"}>
            <th scope="row" className="h-9 text-xs font-medium sm:text-sm">{hora}</th>
            {dias.map((dia, d) => {
              const itens = grade[`${d}-${i}`] || []
              const choque = itens.length > 1
              return (
                <td key={dia} className={`p-0.5 align-middle ${choque ? "outline-2 -outline-offset-1 outline-red-600" : ""}`}>
                  {itens.map((e) => (
                    <button key={e.chave} type="button" onClick={() => aoAbrir(e.codigo)} title={`${e.nome}, ${TIPOS[e.turma.tipo].toLowerCase()} ${e.turma.numero}`}
                      aria-label={`${e.nome}${choque ? ", com choque de horário" : ""}`}
                      className="block w-full cursor-pointer overflow-hidden rounded-sm py-1.5 text-[10px] font-semibold leading-tight focus-visible:outline-3 focus-visible:outline-grafite sm:text-sm"
                      style={{ background: e.cor }}>{e.codigo}</button>
                  ))}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Celula({ d, estado, naGrade, ofertada, aoClicar }) {
  const fundo = {
    aberta: "border-grafite bg-[#c9d3ff]", pre: "border-[#d98a8a] bg-[#f8cccc]", libera: "border-[#7fb98a] bg-[#cdeed3]",
  }[estado] || "border-linha bg-[#f3f4f5] hover:border-grafite"
  return (
    <button type="button" onClick={aoClicar} aria-pressed={estado === "aberta"}
      className={`flex min-h-20 cursor-pointer flex-col justify-center rounded-md border-2 px-2 py-2 text-center focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja ${fundo} ${ofertada ? "" : "text-pedra"}`}>
      <span className="text-sm font-bold">{naGrade && <span className="text-[#b84300]" aria-label="na sua grade">✓ </span>}{d.codigo}</span>
      <span className="text-balance text-xs leading-4">{d.nome}</span>
      {!ofertada && <span className="text-xs">sem oferta</span>}
    </button>
  )
}

function Turmas({ disciplina, turmas, marcadas, choquesDe, aoEscolher }) {
  const grupos = ["T", "P", ""].map((tipo) => [tipo, turmas.filter((t) => t.tipo === tipo)]).filter(([, l]) => l.length)
  if (!grupos.length) return <p className="mt-3">Esta disciplina não está na oferta do semestre.</p>
  return grupos.map(([tipo, lista]) => (
    <fieldset key={tipo} className="mt-5">
      <legend className="font-titulo text-lg font-bold">{tipo ? TIPOS[tipo] : "Turmas"}</legend>
      <ul>
        {lista.map((t) => {
          const chave = chaveDe(disciplina.codigo, t)
          const marcada = marcadas.includes(chave)
          const choques = choquesDe(disciplina.codigo, t)
          return (
            <li key={chave} className="border-b border-linha last:border-0">
              <label className="flex cursor-pointer items-start gap-3 py-3">
                <input type="checkbox" checked={marcada} onChange={() => aoEscolher(disciplina.codigo, t)} className="mt-0.5 size-6 shrink-0 accent-laranja" />
                <span className="min-w-0">
                  <strong>Turma {t.numero}</strong> <span>{porExtenso(t.horario)}</span>
                  <span className="block text-sm text-pedra">{t.docente || "Docente a definir"}. {t.vagas} {t.vagas === 1 ? "vaga" : "vagas"}</span>
                  {choques.length > 0 && <span className="block text-sm font-semibold text-red-700">Choca com {choques.join(", ")}</span>}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </fieldset>
  ))
}

function TrocarOferta({ aoTrocar }) {
  const [msg, setMsg] = useState(null)
  const [enviando, setEnviando] = useState(false)
  async function enviar(e) {
    const arquivo = e.target.files[0]
    e.target.value = ""
    if (!arquivo) return
    setEnviando(true)
    setMsg(null)
    try {
      const { data } = await simuladorService.trocar(arquivo)
      setMsg(["ok", `Oferta de ${data.semestre} no ar: ${data.disciplinas} disciplinas e ${data.turmas} turmas, sem contar os internatos.`])
      aoTrocar()
    } catch (erro) {
      setMsg(["erro", erro.response?.status === 413 ? "O servidor recusou o arquivo por ser grande demais." : erro.response?.data?.detail || "Não consegui enviar. Tente de novo."])
    }
    setEnviando(false)
  }
  return (
    <section className="border-t-2 border-grafite pt-6">
      <h2 className="font-titulo text-2xl font-bold">Trocar a oferta</h2>
      <p className="mb-4 mt-2 max-w-prose leading-7">Só administradores veem isto. No SIGAA, abra as turmas do curso de Medicina, salve a página em PDF (Ctrl+P) e envie aqui. A oferta nova substitui a anterior.</p>
      <label className="inline-block cursor-pointer rounded-md bg-grafite px-5 py-3 font-semibold text-white focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-laranja hover:bg-black">
        {enviando ? "Lendo o PDF…" : "Enviar PDF do SIGAA"}
        <input type="file" accept="application/pdf" className="sr-only" disabled={enviando} onChange={enviar} />
      </label>
      {msg && <div className="mt-4"><Aviso tipo={msg[0]}>{msg[1]}</Aviso></div>}
    </section>
  )
}

export default function Simulador() {
  const aluno = alunoLocal()
  const [oferta, setOferta] = useState(null)
  const [erro, setErro] = useState(false)
  const [marcadas, setMarcadas] = useState([])
  const [aba, setAba] = useState("obrigatorias")
  const [aberta, setAberta] = useState(null)
  const painel = useRef(null)
  const memoria = (semestre) => `simulador-${semestre}-${aluno?.matricula}`

  const carregar = () => simuladorService.oferta().then(({ data }) => {
    const validas = new Set(data.disciplinas.flatMap((d) => d.turmas.map((t) => chaveDe(d.codigo, t))))
    let salvas = []
    try { salvas = JSON.parse(localStorage.getItem(memoria(data.semestre))) || [] } catch { /* começa vazia */ }
    setMarcadas(salvas.filter((c) => validas.has(c)))
    setOferta(data)
  }).catch(() => setErro(true))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar() }, [])

  const porCodigo = useMemo(() => Object.fromEntries((oferta?.disciplinas || []).map((d) => [d.codigo, d])), [oferta])
  const optativas = (oferta?.disciplinas || []).filter((d) => !CODIGOS.has(d.codigo)).map((d) => ({ ...d, pre: [] }))
  const todas = [...OBRIGATORIAS, ...optativas]

  const codigosNaGrade = [...new Set(marcadas.map((c) => c.split("|")[0]))]
  const escolhidas = marcadas.map((chave) => {
    const codigo = chave.split("|")[0]
    return {
      chave, codigo, nome: todas.find((d) => d.codigo === codigo).nome, cor: CORES[codigosNaGrade.indexOf(codigo) % CORES.length],
      turma: porCodigo[codigo].turmas.find((t) => chaveDe(codigo, t) === chave),
    }
  })
  const choquesDe = (codigo, turma) => {
    const meus = new Set(aulas(turma.horario).map(String))
    return [...new Set(escolhidas
      .filter((e) => !(e.codigo === codigo && e.turma.tipo === turma.tipo) && aulas(e.turma.horario).some((a) => meus.has(String(a))))
      .map((e) => (e.codigo === codigo ? `a ${TIPOS[e.turma.tipo].toLowerCase()} ${e.turma.numero}` : e.nome)))]
  }
  const comChoque = [...new Set(escolhidas.filter((e) => choquesDe(e.codigo, e.turma).length).map((e) => e.nome))]
  const faltaParte = codigosNaGrade.flatMap((codigo) => {
    const tipos = new Set(porCodigo[codigo].turmas.map((t) => t.tipo))
    const nome = todas.find((d) => d.codigo === codigo).nome
    return [...tipos].filter((t) => !marcadas.some((c) => c.startsWith(`${codigo}|${t}|`))).map((t) => `${TIPOS[t].toLowerCase()} de ${nome}`)
  })

  function guardar(novas) {
    setMarcadas(novas)
    try { localStorage.setItem(memoria(oferta.semestre), JSON.stringify(novas)) } catch { /* só não lembra na próxima visita */ }
  }
  // Uma turma de cada tipo por disciplina. Com teórica única, ela entra junto com a prática.
  function escolher(codigo, turma) {
    const chave = chaveDe(codigo, turma)
    if (marcadas.includes(chave)) return guardar(marcadas.filter((c) => c !== chave))
    const novas = [...marcadas.filter((c) => !c.startsWith(`${codigo}|${turma.tipo}|`)), chave]
    const teoricas = porCodigo[codigo].turmas.filter((t) => t.tipo === "T")
    if (turma.tipo === "P" && teoricas.length === 1 && !novas.includes(chaveDe(codigo, teoricas[0]))) novas.push(chaveDe(codigo, teoricas[0]))
    guardar(novas)
  }
  function abrir(codigo) {
    setAberta(codigo)
    setAba(CODIGOS.has(codigo) ? "obrigatorias" : "optativas")
    setTimeout(() => painel.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }))
  }

  const foco = todas.find((d) => d.codigo === aberta)
  const estadoDe = (d) => (!foco ? "" : d.codigo === foco.codigo ? "aberta" : foco.pre.includes(d.codigo) ? "pre" : d.pre.includes(foco.codigo) ? "libera" : "")
  const nomes = (codigos) => codigos.map((c) => OBRIGATORIAS.find((d) => d.codigo === c).nome).join(", ")
  const libera = foco ? OBRIGATORIAS.filter((d) => d.pre.includes(foco.codigo)).map((d) => d.codigo) : []

  const celula = (d) => (
    <Celula key={d.codigo} d={d} estado={estadoDe(d)} naGrade={codigosNaGrade.includes(d.codigo)} ofertada={!!porCodigo[d.codigo]} aoClicar={() => abrir(d.codigo)} />
  )
  const detalhes = foco && (
    <section ref={painel} className="col-span-full my-2 scroll-mt-4 border-2 border-grafite p-4 sm:p-6" aria-label={foco.nome}>
      <div className="flex items-start justify-between gap-4">
        <h3 className="font-titulo text-xl font-bold">{foco.codigo} {foco.nome}</h3>
        <button type="button" onClick={() => setAberta(null)} className="min-h-11 shrink-0 cursor-pointer font-semibold underline underline-offset-4">Fechar</button>
      </div>
      {foco.pre.length > 0 && <p className="mt-1 leading-7"><span className="bg-[#f8cccc] px-1.5 py-0.5 font-semibold">Precisa de</span> {nomes(foco.pre)}</p>}
      {libera.length > 0 && <p className="mt-1 leading-7"><span className="bg-[#cdeed3] px-1.5 py-0.5 font-semibold">Libera</span> {nomes(libera)}</p>}
      <Turmas disciplina={foco} turmas={porCodigo[foco.codigo]?.turmas || []} marcadas={marcadas} choquesDe={choquesDe} aoEscolher={escolher} />
    </section>
  )

  return (
    <Pagina titulo={`Simulador de grade ${oferta?.semestre || ""}`} largura="max-w-6xl">
      {erro && <Aviso tipo="erro">Não consegui carregar as turmas. Atualize a página para tentar de novo.</Aviso>}
      {oferta && !oferta.disciplinas.length && <p className="text-lg">A lista de turmas do semestre ainda não foi publicada.</p>}
      {oferta?.disciplinas.length > 0 && (
        <>
          <p className="max-w-prose leading-7">Toque em uma disciplina para ver as turmas e montar sua semana. É só uma simulação: não vale como pré-matrícula.</p>
          <div>
            <Semana escolhidas={escolhidas} aoAbrir={abrir} />
            <div className="mt-4 flex flex-col gap-2" aria-live="polite">
              {comChoque.length > 0 && <p className="font-semibold text-red-700">Choque de horário: {comChoque.join(", ")}.</p>}
              {faltaParte.length > 0 && <p>Falta escolher: {faltaParte.join("; ")}.</p>}
            </div>
            {marcadas.length > 0 && <Botao tipo="secundario" className="mt-4" onClick={() => confirm("Tirar todas as turmas da grade?") && guardar([])}>Limpar grade</Botao>}
          </div>

          <div>
            <div className="flex gap-6 border-b border-linha">
              {[["obrigatorias", "Obrigatórias"], ["optativas", "Optativas"]].map(([id, nome]) => (
                <button key={id} type="button" aria-pressed={aba === id} onClick={() => { setAba(id); setAberta(null) }}
                  className={`min-h-11 cursor-pointer border-b-4 pb-2 pt-3 ${aba === id ? "border-laranja font-semibold" : "border-transparent text-pedra"}`}>{nome}</button>
              ))}
            </div>
            {aba === "obrigatorias"
              ? MATRIZ.map((semestre, i) => (
                <section key={i} className="border-b border-linha py-4 sm:grid sm:grid-cols-[7rem_1fr]">
                  <h2 className="mb-2 font-titulo text-lg font-bold">{i + 1}º semestre</h2>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                    {semestre.map(celula)}
                    {semestre.some((d) => d.codigo === aberta) && detalhes}
                  </div>
                </section>
              ))
              : <div className="grid grid-cols-2 gap-2 py-4 sm:grid-cols-3 lg:grid-cols-5">{optativas.map(celula)}{foco && detalhes}</div>}
            <p className="mt-4 max-w-prose text-sm leading-6 text-pedra">
              Turmas da lista do SIGAA. Os pré-requisitos vêm da grade curricular de 2022.2, com os códigos novos, então confirme no SIGAA antes de se matricular.
            </p>
          </div>
        </>
      )}
      {aluno?.is_admin && <TrocarOferta aoTrocar={carregar} />}
    </Pagina>
  )
}
