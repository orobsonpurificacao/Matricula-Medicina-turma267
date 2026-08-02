import { useNavigate } from "react-router-dom"

export default function Home() {
  const navigate = useNavigate()
  const aluno = JSON.parse(localStorage.getItem("aluno") || "{}")

  function sair() {
    localStorage.removeItem("aluno")
    navigate("/")
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-orange-200 bg-orange-50 text-xs font-semibold text-orange-700">
            {aluno.nome?.charAt(0) || "A"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-800">{aluno.nome}</p>
            <p className="text-xs text-slate-500">CR {aluno.cr} · Mat. {aluno.matricula}</p>
          </div>
          {aluno.is_admin && (
            <button
              onClick={() => navigate("/admin")}
              className="shrink-0 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 transition hover:bg-orange-100"
            >
              Painel do Administrador
            </button>
          )}
          <button
            onClick={() => navigate("/trocar-senha")}
            className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-50"
          >
            Trocar senha
          </button>
          <button
            onClick={sair}
            className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-50"
          >
            Sair
          </button>
        </div>
      </header>

      <div className="mx-auto flex max-w-3xl flex-col items-center px-4 py-12 text-center">

        <div className="mb-10 w-full rounded-3xl border border-orange-200 bg-orange-50 px-6 py-10 shadow-sm sm:px-10 sm:py-14">
          <p className="text-2xl font-bold text-orange-900 sm:text-3xl">
            Período de pré-matrícula encerrado.
          </p>
          <p className="mt-4 text-lg text-orange-800 sm:text-xl">
            Tenha um excelente 2026.2
          </p>
          <p className="mt-6 text-sm font-medium text-orange-700 sm:text-base">
            Período de matrícula no SIGAA: 03 a 05/08
          </p>
        </div>

        <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-3">
          <button
            onClick={() => navigate("/minha-grade")}
            className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm transition hover:border-orange-300"
          >
            <span className="text-2xl">📅</span>
            <span className="text-sm font-medium text-slate-700">Consultar minha grade</span>
          </button>
          <button
            onClick={() => navigate("/alocacao")}
            className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm transition hover:border-orange-300"
          >
            <span className="text-2xl">🏫</span>
            <span className="text-sm font-medium text-slate-700">Consultar Alocação</span>
          </button>
          <button
            onClick={() => navigate("/escalonamento")}
            className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm transition hover:border-orange-300"
          >
            <span className="text-2xl">📋</span>
            <span className="text-sm font-medium text-slate-700">Ver escalonamento</span>
          </button>
        </div>
      </div>
    </div>
  )
}
