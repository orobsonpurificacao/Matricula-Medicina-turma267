import { Link, useNavigate } from "react-router-dom"
import { alunoLocal, sair } from "../services/sessao"
import mascote from "../assets/mascote.webp"

// Cabeçalho comum. O escudo leva sempre para a tela dos quatro ícones.
export default function Topo() {
  const navigate = useNavigate()
  const aluno = alunoLocal() || {}
  return (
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
  )
}
