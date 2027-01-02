import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Cadastro from './pages/Cadastro'
import Disciplinas from './pages/Disciplinas'
import Inicio from './pages/Inicio'
import PaginaAluno from './pages/PaginaAluno'
import Calendario from './pages/Calendario'
import MinhaGrade from './pages/MinhaGrade'
import Confirmacao from './pages/Confirmacao'
import Resultado from './pages/Resultado'
import Escalonamento from './pages/Escalonamento'
import Alocacao from './pages/Alocacao'
import TrocarSenha from './pages/TrocarSenha'
import ReenviarComprovante from './pages/ReenviarComprovante'
import AtualizarCR from './pages/AtualizarCR'
import Admin from './pages/Admin'
import Semestre from './pages/Semestre'
import { alunoService } from './services/api'
import { alunoLocal } from './services/sessao'

// Baixadas só por quem abre essas telas
const Questoes = lazy(() => import('./pages/Questoes'))
const Curso = lazy(() => import('./pages/Curso'))
const Aula = lazy(() => import('./pages/Aula'))
const Simulador = lazy(() => import('./pages/Simulador'))
const CalculadoraUSP = lazy(() => import('./pages/CalculadoraUSP'))

function RotaLogada({ children }) {
  return alunoLocal() ? children : <Navigate to="/" replace />
}

// Área da pré-matrícula: exige CR do semestre e histórico em dia
function RotaProtegida({ children }) {
  const aluno = alunoLocal()
  if (!aluno) return <Navigate to="/" replace />
  if (aluno.recusado) return <Navigate to="/reenviar-comprovante" replace />
  if (aluno.precisa_atualizar) return <Navigate to="/atualizar-cr" replace />
  return children
}

function RotaProtegidaAdmin({ children }) {
  const aluno = alunoLocal()
  if (!aluno) return <Navigate to="/" replace />
  return aluno.is_admin ? children : <Navigate to="/disciplinas" replace />
}

// Curso: só o dono do conteúdo (a API confere de novo)
function RotaConteudo({ children }) {
  return alunoLocal()?.pode_conteudo ? <Suspense fallback={null}>{children}</Suspense> : <Navigate to="/home" replace />
}

export default function App() {
  // Confere a sessão ao abrir o site, pra não trabalhar com dados antigos
  const [pronto, setPronto] = useState(() => !alunoLocal())
  useEffect(() => {
    if (pronto) return
    alunoService.eu()
      .then((r) => localStorage.setItem('aluno', JSON.stringify(r.data)))
      .catch(() => {})
      .finally(() => setPronto(true))
  }, [pronto])
  if (!pronto) return null

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="/disciplinas" element={
          <RotaProtegida><Disciplinas /></RotaProtegida>
        } />
        <Route path="/home" element={
          <RotaLogada><Inicio /></RotaLogada>
        } />
        <Route path="/aluno" element={
          <RotaProtegida><PaginaAluno /></RotaProtegida>
        } />
        <Route path="/calendario" element={
          <RotaLogada><Calendario /></RotaLogada>
        } />
        <Route path="/minha-grade" element={
          <RotaProtegida><MinhaGrade /></RotaProtegida>
        } />
        <Route path="/confirmacao" element={
          <RotaProtegida><Confirmacao /></RotaProtegida>
        } />
        <Route path="/resultado" element={
          <RotaProtegida><Resultado /></RotaProtegida>
        } />
        <Route path="/escalonamento" element={
          <RotaProtegida><Escalonamento /></RotaProtegida>
        } />
        <Route path="/alocacao" element={
          <RotaProtegida><Alocacao /></RotaProtegida>
        } />
        <Route path="/trocar-senha" element={
          <RotaLogada><TrocarSenha /></RotaLogada>
        } />
        <Route path="/reenviar-comprovante" element={
          <RotaLogada><ReenviarComprovante /></RotaLogada>
        } />
        <Route path="/atualizar-cr" element={<AtualizarCR />} />
        <Route path="/admin/semestre" element={
          <RotaProtegidaAdmin><Semestre /></RotaProtegidaAdmin>
        } />
        <Route path="/calculadora-usp" element={<RotaLogada><Suspense fallback={null}><CalculadoraUSP /></Suspense></RotaLogada>} />
        <Route path="/simulador" element={<RotaLogada><Suspense fallback={null}><Simulador /></Suspense></RotaLogada>} />
        <Route path="/questoes" element={<RotaLogada><Suspense fallback={null}><Questoes /></Suspense></RotaLogada>} />
        <Route path="/curso" element={<RotaConteudo><Curso /></RotaConteudo>} />
        <Route path="/curso/aulas/:id" element={<RotaConteudo><Aula /></RotaConteudo>} />
        <Route path="/admin" element={
          <RotaProtegidaAdmin><Admin /></RotaProtegidaAdmin>
        } />
      </Routes>
    </BrowserRouter>
  )
}
