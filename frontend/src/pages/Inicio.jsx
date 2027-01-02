import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import Topo from "../components/Topo"
import { calendarioService, questaoService } from "../services/api"
import { alunoLocal, usePeriodo } from "../services/sessao"

// Traço grafite com um único detalhe laranja em cada ícone
const L = "stroke-laranja"
const ICONES = {
  questoes: (
    <>
      <path d="M12 6h24v36H12z" /><path d="M18 6V3h12v3" />
      <path className={L} d="m17 17 2.5 2.5L24 15" /><path d="M28 17h4M17 27h15M17 34h15" />
    </>
  ),
  aluno: (
    <>
      <path d="M4 18 24 9l20 9-20 9z" /><path d="M12 22v11c0 3 6 6 12 6s12-3 12-6V22" />
      <path className={L} d="M44 18v13" /><circle className={L} cx="44" cy="34" r="2.5" />
    </>
  ),
  calendario: (
    <>
      <path d="M6 10h36v32H6zM6 19h36M15 5v9M33 5v9" />
      <path d="M14 27h3M31 27h3M14 34h3M22.5 34h3" /><path className={L} d="M21 24h6v6h-6z" />
    </>
  ),
  titulos: (
    <>
      <path d="M10 4h28v40H10z" /><path d="M16 10h16v8H16z" />
      <path d="M17 25h.01M24 25h.01M17 31h.01M24 31h.01M17 37h.01M24 37h.01M31 25h.01" /><path className={L} d="M31 31v6" />
    </>
  ),
  simulador: (
    <>
      <path d="M5 7h38v34H5zM5 15h38M17.5 7v34M30.5 7v34M5 28h38" /><path className={L} d="M20.5 18.5h7v6h-7z" />
    </>
  ),
  pesquisa: (
    <>
      <path d="M5 5v38h38" /><path d="M13 36v-8M21 36V22M29 36v-6" />
      <circle className={L} cx="31" cy="15" r="7" /><path className={L} d="m36 20 7 7" />
    </>
  ),
}

function Porta({ icone, nome, detalhe, para }) {
  const miolo = (
    <>
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round"
        aria-hidden="true" className="size-14 sm:size-24">{ICONES[icone]}</svg>
      <span className="mt-4 block sm:mt-6">
        <span className="block text-balance font-titulo text-lg font-bold leading-tight sm:text-2xl">{nome}</span>
        <span className="mt-1 block text-sm text-pedra sm:mt-2 sm:text-base">{detalhe}</span>
      </span>
    </>
  )
  const base = "flex h-full min-h-48 flex-col items-center justify-center rounded-2xl border-2 px-3 py-7 text-center sm:min-h-64 sm:px-8"
  return (
    <li>
      {para
        ? <Link to={para} className={`${base} border-grafite transition-colors hover:border-laranja hover:bg-[#fff1e8] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-laranja`}>{miolo}</Link>
        : <div className={`${base} border-dashed border-linha [&_svg]:opacity-40`}>{miolo}</div>}
    </li>
  )
}

export default function Inicio() {
  const aluno = alunoLocal() || {}
  const periodo = usePeriodo()
  const [semestre, setSemestre] = useState("")
  const [questoes, setQuestoes] = useState(false)
  useEffect(() => {
    questaoService.acesso().then((r) => setQuestoes(r.data.disponivel)).catch(() => {})
    calendarioService.listar().then((r) => setSemestre(r.data[0]?.semestre_letivo || "")).catch(() => {})
  }, [])

  const matricula = aluno.recusado ? "Reenvie seu histórico"
    : aluno.precisa_atualizar ? "Atualize seu CR"
    : `Pré-matrícula${periodo ? (periodo.aberto ? " aberta" : " fechada") : ""}`
  const dono = aluno.pode_conteudo

  return (
    <div className="flex min-h-dvh flex-col bg-white font-corpo lining-nums text-grafite">
      <Topo />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 pb-10 sm:px-8">
        <h1 className="py-8 font-titulo text-3xl font-bold sm:py-10 sm:text-4xl">Olá, {aluno.nome?.trim().split(/\s+/)[0]}</h1>
        <ul className="flex flex-wrap justify-center gap-4 sm:gap-6 [&>li]:w-[calc(50%-0.5rem)] sm:[&>li]:w-[calc(50%-0.75rem)] lg:[&>li]:w-[calc((100%-3rem)/3)]">
          <Porta icone="aluno" nome="Página do aluno" detalhe={matricula} para="/aluno" />
          <Porta icone="questoes" nome="Banco de Questões" detalhe={questoes ? "Residência e ENAMED" : "Residência e ENAMED, em breve"} para={questoes && "/questoes"} />
          <Porta icone="calendario" nome={`Calendário ${semestre}`} detalhe="Matrícula, aulas e feriados" para="/calendario" />
          <Porta icone="titulos" nome="Calculadora USP" detalhe="Prova de títulos da residência" para="/calculadora-usp" />
          <Porta icone="simulador" nome="Simulador de grade" detalhe="Monte seus horários" para="/simulador" />
          <Porta icone="pesquisa" nome="Pesquisa com dados públicos" detalhe={dono ? "Curso e materiais" : "Em breve"} para={dono && "/curso"} />
        </ul>
      </main>
    </div>
  )
}
