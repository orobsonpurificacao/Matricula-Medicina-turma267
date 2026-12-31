import { Link } from "react-router-dom"

export default function Voltar({ para = "/home", children = "Voltar ao início" }) {
  return (
    <Link to={para} className="mb-4 inline-flex items-center gap-2 rounded-md border-2 border-grafite px-4 py-2 font-semibold hover:bg-grafite hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja">
      <span aria-hidden="true">←</span>{children}
    </Link>
  )
}
