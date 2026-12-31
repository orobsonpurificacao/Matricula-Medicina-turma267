import { useState } from "react"
import { Botao, Campo, Pagina } from "../components/ui"
import { alunoLocal } from "../services/sessao"

// Edital COREME/FM nº 02/2026 (FMUSP, ingresso em 2027), item 2.4: áreas básicas e de acesso direto.
// Cada opção: [texto, pontos, quantas vezes pode contar]. A soma do item nunca passa de `max`.
const DEMAIS = [
  { n: 4, titulo: "Monitoria", max: 4, nota: "Cada monitoria conta em um nível só. Certificado da faculdade, com período e carga horária.", opcoes: [
    ["Mais de 2 semestres na mesma monitoria (mínimo de 192 h)", 4, 1],
    ["2 semestres na mesma monitoria (mínimo de 128 h)", 3, 1],
    ["1 semestre (mínimo de 64 h)", 1, 1],
  ] },
  { n: 5, titulo: "Iniciação científica", max: 14, nota: "O artigo precisa ser ligado à iniciação e estar publicado ou aceito em revista indexada (SciELO ou PubMed).", opcoes: [
    ["Com bolsa, 2 semestres ou mais, com artigo publicado", 14, 1],
    ["Com bolsa, 2 semestres, sem publicação (por projeto)", 2, 2],
    ["Sem bolsa, 2 semestres ou mais, com artigo publicado", 8, 1],
  ] },
  { n: 6, titulo: "Outras publicações", max: 10, nota: "Não vale repetir o artigo usado na iniciação científica.", opcoes: [
    ["Artigo em periódico indexado no PubMed", 10, 1],
    ["Artigo em periódico indexado no SciELO", 8, 1],
  ] },
  { n: 7, titulo: "Organização e participação em congressos", max: 5, nota: "“Entidade da AMB” é a sociedade médica reconhecida pela Associação Médica Brasileira.", opcoes: [
    ["Organizou congresso, simpósio ou jornada de entidade da AMB ou internacional", 4, 1],
    ["Organizou evento de liga, estudantes ou diretório acadêmico (por evento)", 1, 2],
    ["Participou de congresso, simpósio ou jornada de entidade da AMB ou internacional (por evento)", 1, 2],
    ["Participou de evento de liga, estudantes ou diretório acadêmico", 1, 1],
  ] },
  { n: 8, titulo: "Apresentação oral de trabalho", max: 8, nota: "O certificado deve dizer que você foi o apresentador.", opcoes: [
    ["Congresso ou simpósio internacional, com prêmio", 8, 1],
    ["Congresso ou simpósio internacional, sem prêmio", 7, 1],
    ["Congresso ou simpósio nacional de entidade da AMB, com prêmio", 6, 1],
    ["Congresso ou simpósio nacional de entidade da AMB, sem prêmio", 5, 1],
    ["Jornada de sociedade médica da AMB, com prêmio", 4, 1],
    ["Jornada de sociedade médica da AMB, sem prêmio", 3, 1],
    ["Jornada de liga, estudantes ou diretório acadêmico (por trabalho)", 1, 2],
  ] },
  { n: 9, titulo: "Apresentação de pôster", max: 4, nota: "O certificado deve dizer que você foi o autor responsável pela apresentação.", opcoes: [
    ["Congresso internacional", 4, 1],
    ["Congresso, simpósio ou jornada nacional de entidade da AMB", 3, 1],
    ["Evento de liga, estudantes ou diretório acadêmico", 1, 1],
  ] },
  { n: 10, titulo: "Extensão universitária", max: 5, nota: "Não valem liga acadêmica nem extensão ligada a disciplina. Cada grupo conta em um nível só.", opcoes: [
    ["Diretoria do grupo de extensão por 1 ano", 5, 1],
    ["Membro do grupo por 2 anos ou mais", 3, 1],
    ["Membro do grupo por 1 ano ou mais", 1, 1],
  ] },
  { n: 11, titulo: "Pós-graduação e residência concluídas", max: 8, nota: "Mestrado e doutorado acadêmicos, em Medicina I, II, III ou Saúde Coletiva.", opcoes: [
    ["Doutorado acadêmico", 8, 1],
    ["Mestrado acadêmico", 4, 1],
    ["Residência médica em outra área", 2, 1],
  ] },
  { n: 12, titulo: "Cursos de suporte de vida", max: 4, nota: "Presenciais, dentro da validade e certificados pela American Heart Association ou pelo American College of Surgeons.", opcoes: [
    ["ACLS, ATLS, PALS ou BLS (por curso)", 2, 2],
  ] },
  { n: 13, titulo: "Representação estudantil", max: 3, nota: "Centro ou diretório acadêmico, colegiado, representação de turma, atlética ou equipe esportiva. Não vale liga acadêmica.", opcoes: [
    ["2 anos ou mais (4 semestres)", 3, 1],
    ["1 ano ou mais (2 semestres)", 1, 1],
  ] },
]
const FACULDADE = [
  { n: 1, titulo: "Pós-graduação da faculdade", max: 15, nota: "Programas em Medicina I, II, III ou Saúde Coletiva. A nota de cada um está na Plataforma Sucupira, da CAPES.", opcoes: [
    ["Pelo menos 2 programas com nota 6 ou 7", 15, 1],
    ["Doutorado acadêmico com nota 4 ou 5 (por programa)", 3, 3],
    ["Só mestrado acadêmico (por programa)", 1.5, 2],
    ["Mestrado ou doutorado profissional (por programa)", 1, 2],
  ] },
  { n: 2, titulo: "Hospital de ensino", max: 12, nota: "Declaração da diretoria da faculdade.", opcoes: [
    ["Hospital de ensino próprio", 12, 1],
    ["Hospital de ensino conveniado", 3, 1],
  ] },
  { n: 3, titulo: "Formação dos professores", max: 8, unica: true, nota: "Titulação em Medicina I, II, III ou Saúde Coletiva. Declaração da diretoria da faculdade.", opcoes: [
    ["Mais de 80% de doutores", 8, 1],
    ["Mais de 60% até 80% de doutores", 4, 1],
    ["Mais de 50% até 60% de doutores ou mestres", 2, 1],
  ] },
]
const TODOS = [...FACULDADE, ...DEMAIS]
const FATORES = { 5: 1.2, 4: 1.1, 3: 1 }
const INICIAL = { itens: {}, enamed: "4" } // UFBA Salvador: conceito 4 no ENAMED 2025

const num = (v, casas = 0) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: 2 })
const pontos = (v) => `${num(v)} ${v > 1 ? "pontos" : "ponto"}`
const somar = (item, marcas = {}) => item.opcoes.reduce((s, [, p], i) => s + p * (marcas[i] || 0), 0)

function ler(chave) {
  try {
    return { ...INICIAL, ...JSON.parse(localStorage.getItem(chave)) }
  } catch {
    return INICIAL
  }
}

function Contador({ rotulo, valor, max, aoMudar }) {
  const estilo = "size-11 cursor-pointer rounded-md border-2 border-grafite text-xl font-bold leading-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja disabled:cursor-not-allowed disabled:border-linha disabled:text-pedra"
  return (
    <span className="flex shrink-0 items-center gap-1" role="group" aria-label={rotulo}>
      <button type="button" className={estilo} aria-label="Diminuir" disabled={valor === 0} onClick={() => aoMudar(valor - 1)}>−</button>
      <output className="w-8 text-center text-lg font-semibold">{valor}</output>
      <button type="button" className={estilo} aria-label="Aumentar" disabled={valor === max} onClick={() => aoMudar(valor + 1)}>+</button>
    </span>
  )
}

function Item({ item, marcas = {}, aoMudar }) {
  const soma = somar(item, marcas)
  const marcar = (i, v) => aoMudar(item.unica ? { [i]: v } : { ...marcas, [i]: v })
  return (
    <section className="border-t border-linha py-6" aria-labelledby={`item-${item.n}`}>
      <div className="flex items-baseline justify-between gap-4">
        <h3 id={`item-${item.n}`} className="font-titulo text-xl font-bold">{item.titulo}</h3>
        <p className={`shrink-0 ${soma ? "font-semibold" : "text-pedra"}`}>{num(Math.min(soma, item.max))} de {item.max}</p>
      </div>
      <p className="mt-1 max-w-prose text-sm leading-6 text-pedra">Item {item.n} do edital. {item.nota}</p>
      <ul className="mt-3">
        {item.opcoes.map(([texto, p, max], i) => {
          const valor = marcas[i] || 0
          const conteudo = (
            <span className="min-w-0 flex-1">{texto} <span className="whitespace-nowrap text-sm text-pedra">{pontos(p)}{max > 1 && `, até ${max} vezes`}</span></span>
          )
          return (
            <li key={texto}>
              {max > 1
                ? <div className="flex items-center gap-3 py-1.5">{conteudo}<Contador rotulo={texto} valor={valor} max={max} aoMudar={(v) => marcar(i, v)} /></div>
                : (
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5">
                    {conteudo}
                    <input type="checkbox" checked={valor === 1} onChange={(e) => marcar(i, e.target.checked ? 1 : 0)} className="mr-2 size-6 shrink-0 accent-laranja" />
                  </label>
                )}
            </li>
          )
        })}
      </ul>
      {soma > item.max && <p className="mt-2 text-sm font-semibold">Você somou {num(soma)}, mas este item vale no máximo {item.max}.</p>}
    </section>
  )
}

export default function CalculadoraUSP() {
  const chave = `titulos-usp-2027-${alunoLocal()?.matricula}`
  const [dados, setDados] = useState(() => ler(chave))
  function guardar(novo) {
    setDados(novo)
    try { localStorage.setItem(chave, JSON.stringify(novo)) } catch { /* sem armazenamento, só não lembra na próxima visita */ }
  }
  const mudarItem = (n, marcas) => guardar({ ...dados, itens: { ...dados.itens, [n]: marcas } })

  const base = TODOS.reduce((s, item) => s + Math.min(somar(item, dados.itens[item.n]), item.max), 0)
  const fator = FATORES[dados.enamed]
  const total = Math.min(100, Math.round(base * fator * 100) / 100)
  const lista = (itens) => itens.map((item) => <Item key={item.n} item={item} marcas={dados.itens[item.n]} aoMudar={(m) => mudarItem(item.n, m)} />)

  return (
    <Pagina titulo="Calculadora USP">
      <p className="max-w-prose leading-7">
        Some os seus pontos na prova de títulos da residência da USP-SP, para entrada direta (R1). Os valores são do edital de 2027, e a banca confere cada comprovante.
      </p>
      <div className="sticky top-0 z-10 -mx-5 border-y-2 border-grafite bg-white px-5 py-3 sm:-mx-8 sm:px-8" aria-live="polite">
        <p className="flex flex-wrap items-baseline gap-x-3">
          <strong className="font-titulo text-4xl font-bold">{num(total, total % 1 ? 2 : 0)}</strong>
          <span>de 100 pontos</span>
          <span className="text-sm text-pedra">{num(base)} × {num(fator, 2)} do ENAMED</span>
        </p>
        <div className="mt-2 h-2 bg-linha" aria-hidden="true"><div className="h-2 bg-laranja" style={{ width: `${total}%` }} /></div>
      </div>

      <div>
        <h2 className="mb-4 font-titulo text-2xl font-bold">O que você fez</h2>
        {lista(DEMAIS)}
      </div>
      <div>
        <h2 className="mb-2 font-titulo text-2xl font-bold">A sua faculdade</h2>
        <p className="mb-4 max-w-prose leading-7">Estes pontos são iguais para todos que se formam no mesmo curso.</p>
        {lista(FACULDADE)}
        <section className="border-t border-linha py-6">
          <Campo as="select" rotulo="Conceito da faculdade no ENAMED 2025 (item 14 do edital)" value={dados.enamed}
            onChange={(e) => guardar({ ...dados, enamed: e.target.value })}
            ajuda="Multiplica a soma de todos os itens, até o teto de 100. A UFBA de Salvador teve conceito 4.">
            <option value="5">Conceito 5 (× 1,20)</option>
            <option value="4">Conceito 4 (× 1,10)</option>
            <option value="3">Conceito 1, 2 ou 3 (× 1,00)</option>
          </Campo>
        </section>
      </div>

      <section className="border-t-2 border-grafite pt-6">
        <h2 className="font-titulo text-2xl font-bold">Quanto isso pesa</h2>
        <p className="mt-2 max-w-prose leading-7">
          A prova objetiva tem peso 9, e os títulos, peso 1. Seus {num(total, total % 1 ? 2 : 0)} pontos somam <strong>{num(total / 10, 2)}</strong> à nota final, que vai até 100.
        </p>
        <p className="mt-2 max-w-prose leading-7 text-pedra">
          As marcações ficam salvas só neste aparelho. As regras podem mudar a cada ano, então confira o edital do ano em que você for concorrer.
        </p>
        <Botao tipo="secundario" className="mt-4" onClick={() => confirm("Apagar todas as marcações?") && guardar(INICIAL)}>Limpar tudo</Botao>
      </section>
    </Pagina>
  )
}
