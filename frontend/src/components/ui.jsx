import { useNavigate } from "react-router-dom"

const CAMPO =
  "w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-100"

export function Pagina({ titulo, voltar = "/home", rotuloVoltar = "Início", acoes, largura = "max-w-3xl", children }) {
  const navigate = useNavigate()
  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white shadow-sm">
        <div className={`mx-auto flex ${largura} flex-wrap items-center gap-3 px-4 py-3`}>
          <button
            onClick={() => navigate(voltar)}
            className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            ← {rotuloVoltar}
          </button>
          <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{titulo}</h1>
          {acoes}
        </div>
      </header>
      <main className={`mx-auto flex ${largura} flex-col gap-4 px-4 py-6`}>{children}</main>
    </div>
  )
}

export function Cartao({ titulo, descricao, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {titulo && <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>}
      {descricao && <p className="mt-1 text-sm leading-6 text-slate-500">{descricao}</p>}
      <div className={titulo ? "mt-4" : ""}>{children}</div>
    </section>
  )
}

export function Botao({ tipo = "primario", className = "", ...props }) {
  const estilos = {
    primario: "bg-orange-500 text-white shadow-sm hover:bg-orange-600",
    secundario: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
    perigo: "border border-red-300 bg-white text-red-700 hover:bg-red-50",
  }
  return (
    <button
      type="button"
      {...props}
      className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus:ring-4 focus:ring-orange-100 disabled:cursor-not-allowed disabled:opacity-50 ${estilos[tipo]} ${className}`}
    />
  )
}

export function Campo({ rotulo, ajuda, as: Tag = "input", children, ...props }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {rotulo}
      <Tag {...props} className={`mt-1.5 font-normal ${CAMPO}`}>{Tag === "select" ? children : undefined}</Tag>
      {ajuda && <span className="mt-1 block text-xs font-normal text-slate-500">{ajuda}</span>}
    </label>
  )
}

export function Aviso({ tipo = "ok", children }) {
  if (!children) return null
  const estilos = {
    ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
    erro: "border-red-200 bg-red-50 text-red-800",
    info: "border-amber-200 bg-amber-50 text-amber-900",
  }
  return (
    <div role={tipo === "erro" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${estilos[tipo]}`}>
      {children}
    </div>
  )
}

export function Etiqueta({ children, destaque }) {
  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
      destaque ? "border-orange-200 bg-orange-50 text-orange-800" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
      {children}
    </span>
  )
}
