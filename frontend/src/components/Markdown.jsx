import { useRef, useState } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

function BlocoCodigo({ children }) {
  const ref = useRef(null)
  const [rotulo, setRotulo] = useState("Copiar")
  async function copiar() {
    try {
      await navigator.clipboard.writeText(ref.current.innerText)
      setRotulo("Copiado")
    } catch {
      setRotulo("Selecione e copie")
    }
    setTimeout(() => setRotulo("Copiar"), 2000)
  }
  return (
    <div className="relative my-4">
      <button type="button" onClick={copiar}
        className="absolute right-2 top-2 rounded-lg bg-slate-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-600">
        {rotulo}
      </button>
      <pre ref={ref} className="overflow-x-auto rounded-xl bg-slate-900 p-4 pt-11 text-sm leading-6 text-slate-100">{children}</pre>
    </div>
  )
}

const COMPONENTES = {
  pre: BlocoCodigo,
  code: ({ className, children }) => <code className={`font-mono ${className || ""}`}>{children}</code>,
  h1: (p) => <h2 className="mb-2 mt-6 text-xl font-bold text-slate-900">{p.children}</h2>,
  h2: (p) => <h2 className="mb-2 mt-6 text-lg font-bold text-slate-900">{p.children}</h2>,
  h3: (p) => <h3 className="mb-1 mt-5 font-semibold text-slate-900">{p.children}</h3>,
  p: (p) => <p className="my-3">{p.children}</p>,
  ul: (p) => <ul className="my-3 list-disc pl-6">{p.children}</ul>,
  ol: (p) => <ol className="my-3 list-decimal pl-6">{p.children}</ol>,
  a: (p) => <a href={p.href} target="_blank" rel="noopener noreferrer" className="text-orange-700 underline">{p.children}</a>,
  table: (p) => <div className="my-4 overflow-x-auto"><table className="w-full text-left text-sm">{p.children}</table></div>,
  th: (p) => <th className="border-b-2 border-slate-300 px-2 py-1.5 font-semibold">{p.children}</th>,
  td: (p) => <td className="border-b border-slate-200 px-2 py-1.5">{p.children}</td>,
}

export default function Markdown({ children }) {
  return (
    <div className="text-[15px] leading-7 text-slate-700">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTES}>{children}</ReactMarkdown>
    </div>
  )
}
