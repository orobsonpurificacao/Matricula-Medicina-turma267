import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { disciplinaService, inscricaoService } from "../services/api"
import { alunoLocal, sair, usePeriodo } from "../services/sessao"
import { DIAS_ORDEM, parseHorario } from "../utils/grade"
import mascote from "../assets/mascote.webp"

const NOMES = { Seg: "Segunda", Ter: "Terça", Qua: "Quarta", Qui: "Quinta", Sex: "Sexta", Sáb: "Sábado" }
const OBSERVACAO = {
  pendente: "Aguardando análise",
  fila: "Fora das vagas",
  alternativa_pendente: "Alternativa em análise",
}

function Semana({ aulas }) {
  const hoje = DIAS_ORDEM[new Date().getDay() - 1]
  const [tudo, setTudo] = useState(false)
  const dias = DIAS_ORDEM.filter((d) => d !== "Sáb" || aulas.some((a) => a.dia === "Sáb"))
  // No celular, durante a semana, começa só pelo dia de hoje
  const recolher = dias.includes(hoje) && !tudo
  return (
    <>
    <ol className={`mt-6 grid border-t-2 border-grafite ${dias.length === 6 ? "md:grid-cols-6" : "md:grid-cols-5"}`}>
      {dias.map((dia) => {
        const doDia = aulas.filter((a) => a.dia === dia).sort((a, b) => a.inicio.localeCompare(b.inicio))
        const ehHoje = dia === hoje
        return (
          <li
            key={dia}
            aria-current={ehHoje ? "date" : undefined}
            className={`${recolher && !ehHoje ? "hidden" : "grid"} grid-cols-[5.5rem_1fr] gap-3 border-b border-linha px-3 py-4 md:block md:min-h-64 md:border-b-0 md:border-r md:last:border-r-0 ${ehHoje ? "bg-laranja" : ""}`}
          >
            <h3 className="font-titulo text-lg font-bold leading-6">
              {NOMES[dia]}
              {ehHoje && <span className="block font-corpo text-sm font-medium">Hoje</span>}
            </h3>
            {doDia.length === 0 ? (
              <p className={`md:mt-4 ${ehHoje ? "" : "text-pedra"}`}>Sem aulas</p>
            ) : (
              <ul className="flex flex-col gap-4 md:mt-4">
                {doDia.map((a) => (
                  <li key={a.chave} className="leading-snug">
                    <p className="text-sm tabular-nums">{a.inicio} às {a.fim}</p>
                    <p className="font-semibold">{a.disciplina}</p>
                    <p className={`text-sm ${ehHoje ? "" : "text-pedra"}`}>
                      {a.tipo === "T" ? "Teórica" : "Prática"}, turma {a.turma}
                    </p>
                    {OBSERVACAO[a.status] && <p className="text-sm font-semibold underline decoration-2 underline-offset-2">{OBSERVACAO[a.status]}</p>}
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ol>
    {dias.includes(hoje) && (
      <button
        onClick={() => setTudo(!tudo)}
        aria-expanded={tudo}
        className="mt-3 cursor-pointer py-2 font-semibold underline decoration-laranja decoration-2 underline-offset-4 md:hidden"
      >
        {tudo ? "Mostrar só hoje" : "Ver a semana toda"}
      </button>
    )}
    </>
  )
}

function Atalho({ para, nome, descricao }) {
  return (
    <li className="border-b border-linha">
      <Link
        to={para}
        className="group block py-4 outline-offset-2 focus-visible:outline-2 focus-visible:outline-laranja"
      >
        <span className="text-lg font-semibold decoration-laranja decoration-2 underline-offset-4 group-hover:underline">{nome}</span>
        <span className="mt-0.5 block text-pedra">{descricao}</span>
      </Link>
    </li>
  )
}

export default function Home() {
  const navigate = useNavigate()
  const periodo = usePeriodo()
  const aluno = alunoLocal() || {}
  const { matricula } = aluno
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    Promise.all([inscricaoService.minhas(matricula), disciplinaService.listar()])
      .then(([i, d]) => setDados({ inscricoes: i.data, disciplinas: d.data }))
      .catch(() => setErro(true))
  }, [matricula])

  const aulas = useMemo(() => {
    if (!dados) return []
    const nomes = Object.fromEntries(dados.disciplinas.flatMap((d) => d.turmas.map((t) => [t.id, d.nome])))
    return dados.inscricoes.flatMap((i) =>
      parseHorario(i.turma.horario).flatMap((h) =>
        h.dias.map((dia) => ({
          chave: `${i.id}-${dia}-${h.inicio}`, dia, inicio: h.inicio, fim: h.fim, status: i.status,
          disciplina: nomes[i.turma_id] || "Disciplina", tipo: i.turma.tipo, turma: i.turma.numero,
        }))),
    )
  }, [dados])

  const temInscricao = dados?.inscricoes.length > 0
  const liberada = (sim, texto) => (sim || aluno.is_admin ? texto : "Ainda não liberada pelos administradores")
  const acao = "inline-block rounded-md bg-grafite px-5 py-3 font-semibold text-white outline-offset-4 hover:bg-black focus-visible:outline-2 focus-visible:outline-laranja"

  return (
    <div className="min-h-dvh bg-white font-corpo lining-nums text-grafite">
      <header className="border-b border-linha">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 sm:px-8">
          <Link to="/home" className="mr-auto flex items-center gap-3 font-titulo text-xl font-bold">
            <img src={mascote} alt="" width="44" height="44" />
            Turma 267
          </Link>
          <nav className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
            {aluno.is_admin && <Link to="/admin" className="py-1 font-semibold hover:underline">Administração</Link>}
            <Link to="/trocar-senha" className="py-1 hover:underline">Trocar senha</Link>
            <button onClick={() => sair().then(() => navigate("/"))} className="cursor-pointer py-1 hover:underline">Sair</button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <section className="grid gap-6 py-10 md:grid-cols-[1fr_auto] md:items-end md:py-14">
          <div>
            <h1 className="font-titulo text-4xl font-bold leading-tight sm:text-5xl">Olá, {aluno.nome?.trim().split(/\s+/)[0]}</h1>
            <p className="mt-2 text-pedra">Matrícula {matricula}, CR {String(aluno.cr ?? "").replace(".", ",")}</p>
            {!aluno.validado && (
              <p className="mt-3 max-w-prose">
                Seu histórico está em análise. Você já pode escolher turmas, mas só disputa vaga depois que um administrador validar.
              </p>
            )}
          </div>
          {periodo && (
            <div className="max-w-md border-l-4 border-laranja pl-4 md:text-left">
              <p className="font-semibold">
                {periodo.aviso_titulo || `Pré-matrícula ${periodo.semestre_letivo} ${periodo.aberto ? "aberta" : "fechada"}`}
              </p>
              {periodo.aberto && periodo.prazo_inscricao && <p>Escolha suas turmas até {periodo.prazo_inscricao}.</p>}
              {periodo.aviso_texto && <p className="whitespace-pre-line text-pedra">{periodo.aviso_texto}</p>}
            </div>
          )}
        </section>

        <section aria-labelledby="semana">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="semana" className="font-titulo text-2xl font-bold">
              Sua semana{periodo ? ` em ${periodo.semestre_letivo}` : ""}
            </h2>
            {periodo?.aberto && temInscricao && <Link to="/disciplinas" className={acao}>Mudar turmas</Link>}
          </div>
          {erro && <p role="alert" className="mt-4 text-red-800">Não foi possível carregar suas turmas. Atualize a página para tentar de novo.</p>}
          {dados && temInscricao && <Semana aulas={aulas} />}
          {dados && !temInscricao && (
            <div className="mt-6 border-y-2 border-grafite py-10">
              <p className="max-w-prose text-lg">
                {periodo?.aberto
                  ? "Você ainda não escolheu turmas. Assim que escolher, seus horários aparecem aqui."
                  : "Você não tem turmas neste semestre. Quando a pré-matrícula abrir, a escolha é feita por aqui."}
              </p>
              {periodo?.aberto && <Link to="/disciplinas" className={`${acao} mt-5`}>Escolher turmas</Link>}
            </div>
          )}
        </section>

        <div className="mt-14 grid gap-x-16 gap-y-12 md:grid-cols-2">
          <section>
            <h2 className="font-titulo text-2xl font-bold">Matrícula</h2>
            <ul className="mt-3 border-t border-linha">
              <Atalho para="/minha-grade" nome="Minha grade" descricao="Horários e semestres anteriores" />
              <Atalho para="/alocacao" nome="Alocação" descricao={liberada(periodo?.alocacao_liberada, "Quem ficou em cada turma")} />
              <Atalho para="/escalonamento" nome="Escalonamento" descricao={liberada(periodo?.escalonamento_liberado, "Sua posição na ordem de escolha")} />
            </ul>
          </section>
          {aluno.pode_conteudo && (
            <section>
              <h2 className="font-titulo text-2xl font-bold">Estudo</h2>
              <ul className="mt-3 border-t border-linha">
                <Atalho para="/questoes" nome="Banco de questões" descricao="Treine e acompanhe seu desempenho (só você vê)" />
                <Atalho para="/curso" nome="Curso de dados públicos" descricao="Aulas, exercícios e materiais (só você vê)" />
              </ul>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
