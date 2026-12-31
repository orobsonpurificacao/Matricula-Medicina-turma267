import { Link } from "react-router-dom"
import Topo from "./Topo"

const CAMPO =
  "w-full rounded-md border border-pedra/50 bg-white px-3.5 py-2.5 text-base text-grafite outline-none transition placeholder:text-slate-400 focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-laranja"

export function Pagina({ titulo, voltar = "/home", rotuloVoltar = "Início", acoes, largura = "max-w-4xl", children }) {
  return (
    <div className="min-h-dvh bg-white font-corpo lining-nums text-grafite">
      <Topo />
      <main className={`mx-auto flex ${largura} flex-col gap-6 px-5 pb-16 sm:px-8`}>
        <div className="flex flex-wrap items-end justify-between gap-4 pt-8 sm:pt-10">
          <div className="min-w-0">
            <Link to={voltar} className="text-pedra underline underline-offset-4 hover:text-grafite">{rotuloVoltar}</Link>
            <h1 className="mt-2 font-titulo text-3xl font-bold leading-tight sm:text-4xl">{titulo}</h1>
          </div>
          {acoes}
        </div>
        {children}
      </main>
    </div>
  )
}

export function Cartao({ titulo, descricao, children }) {
  return (
    <section className="border border-linha bg-white p-5 sm:p-6">
      {titulo && <h2 className="font-titulo text-xl font-bold">{titulo}</h2>}
      {descricao && <p className="mt-1 text-sm leading-6 text-slate-500">{descricao}</p>}
      <div className={titulo ? "mt-4" : ""}>{children}</div>
    </section>
  )
}

export function Botao({ tipo = "primario", className = "", ...props }) {
  const estilos = {
    primario: "bg-grafite text-white hover:bg-black",
    secundario: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
    perigo: "border border-red-300 bg-white text-red-700 hover:bg-red-50",
  }
  return (
    <button
      type="button"
      {...props}
      className={`rounded-md px-5 py-3 text-[15px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-laranja disabled:cursor-not-allowed disabled:opacity-50 ${estilos[tipo]} ${className}`}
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
