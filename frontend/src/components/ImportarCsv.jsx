import { useState } from "react"
import { mensagemErro } from "../services/api"
import { Aviso, Botao, Campo } from "./ui"

// Cola ou escolhe um CSV, confere e só depois grava.
export default function ImportarCsv({ modelo, nomeModelo, enviar, resumo, previa, aoGravar }) {
  const [csv, setCsv] = useState("")
  const [res, setRes] = useState(null)
  const [erro, setErro] = useState("")
  const [ocupado, setOcupado] = useState(false)

  function mudar(texto) {
    setCsv(texto)
    setRes(null)
    setErro("")
  }

  async function lerArquivo(e) {
    const arquivo = e.target.files[0]
    e.target.value = ""
    if (!arquivo) return
    const bytes = await arquivo.arrayBuffer()
    try {
      mudar(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
    } catch {
      mudar(new TextDecoder("windows-1252").decode(bytes)) // CSV salvo pelo Excel
    }
  }

  async function rodar(gravar) {
    setOcupado(true)
    setErro("")
    try {
      const { data } = await enviar(csv, gravar)
      setRes(data)
      if (data.gravado) {
        setCsv("")
        aoGravar?.()
      }
    } catch (err) {
      setErro(mensagemErro(err))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-4 text-sm font-semibold text-orange-700">
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent("\ufeff" + modelo)}`} download={nomeModelo} className="underline">
          Baixar modelo
        </a>
        <label className="cursor-pointer underline focus-within:ring-4 focus-within:ring-orange-100">
          Escolher arquivo CSV
          <input type="file" accept=".csv,.txt" onChange={lerArquivo} className="sr-only" />
        </label>
      </div>
      <Campo as="textarea" rotulo="Conteúdo da planilha" rows={7} value={csv} spellCheck={false}
        onChange={(e) => mudar(e.target.value)} placeholder={modelo} />
      <Aviso tipo="erro">{erro}</Aviso>
      {res?.erros.length > 0 && (
        <Aviso tipo="erro">
          <p className="font-semibold">Nada foi gravado. Corrija e confira de novo:</p>
          <ul className="mt-1 max-h-60 list-disc overflow-auto pl-5">{res.erros.map((e) => <li key={e}>{e}</li>)}</ul>
        </Aviso>
      )}
      {res && !res.erros.length && (
        <Aviso>{res.gravado ? "Gravado: " : "Tudo certo para gravar: "}{resumo(res)}</Aviso>
      )}
      {res && !res.gravado && !res.erros.length && previa?.(res)}
      <div className="flex gap-2">
        {res && !res.gravado && !res.erros.length
          ? <Botao onClick={() => rodar(true)} disabled={ocupado}>Gravar</Botao>
          : <Botao onClick={() => rodar(false)} disabled={ocupado || !csv.trim()}>Conferir planilha</Botao>}
      </div>
    </div>
  )
}
