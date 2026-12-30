import { useEffect, useState } from "react"
import { adminService, alunoService } from "./api"

export async function sair() {
  await alunoService.logout().catch(() => {})
  localStorage.removeItem("aluno")
}

export function alunoLocal() {
  try {
    return JSON.parse(localStorage.getItem("aluno") || "null")
  } catch {
    return null
  }
}

// Semestre letivo, avisos e prazo — editados pelo admin em /admin/semestre
export function usePeriodo() {
  const [periodo, setPeriodo] = useState(null)
  useEffect(() => {
    adminService.getPeriodo().then((r) => setPeriodo(r.data)).catch(() => {})
  }, [])
  return periodo
}
