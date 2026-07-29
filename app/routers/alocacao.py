from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session, joinedload
from pydantic import BaseModel
from typing import List, Optional
from app.database import get_db
from app.models import Aluno, Disciplina, Turma, Inscricao, PeriodoInscricao, StatusInscricao
from app.ranking import mapa_posicoes

router = APIRouter(prefix="/alocacao", tags=["Alocação"])


class AlunoAlocado(BaseModel):
    matricula: str
    nome: str
    posicao_escalonamento: int
    status: StatusInscricao
    reservada: bool = False


class TurmaAlocacao(BaseModel):
    turma_id: int
    numero: str
    tipo: str
    horario: str
    professor: str
    vagas: int
    vagas_ocupadas: int
    vagas_reservadas: int
    alunos: List[AlunoAlocado]


class DisciplinaAlocacao(BaseModel):
    disciplina_id: int
    codigo: str
    nome: str
    semestre: int
    pre_requisitos: str | None = None
    turmas: List[TurmaAlocacao]


@router.get("/lista", response_model=List[DisciplinaAlocacao])
def listar_alocacao(
    db: Session = Depends(get_db),
    x_aluno_matricula: Optional[str] = Header(None, alias="X-Aluno-Matricula"),
):
    """
    Mostra quem está alocado (ou em fila) em cada turma, agrupado por
    disciplina — diferente do escalonamento, que é uma lista geral sem
    relação com disciplina nenhuma. Só fica visível pros alunos depois
    que um admin libera explicitamente (ver /admin/alocacao/liberar) —
    admin sempre vê, mesmo sem liberar, pra poder conferir antes.
    """
    aluno_atual = None
    if x_aluno_matricula:
        aluno_atual = db.query(Aluno).filter(Aluno.matricula == x_aluno_matricula.strip()).first()

    if not aluno_atual or not aluno_atual.is_admin:
        periodo = db.query(PeriodoInscricao).filter(PeriodoInscricao.id == 1).first()
        if not periodo or not periodo.alocacao_liberada:
            raise HTTPException(403, "Alocação em processamento. Aguarde liberação.")

    posicoes = mapa_posicoes(db)

    disciplinas = (
        db.query(Disciplina)
        .options(joinedload(Disciplina.turmas))
        .order_by(Disciplina.semestre, Disciplina.nome)
        .all()
    )

    resultado = []
    for d in disciplinas:
        turmas_com_dados = []
        for t in sorted(d.turmas, key=lambda x: (x.tipo, x.numero)):
            inscricoes = (
                db.query(Inscricao)
                .options(joinedload(Inscricao.aluno))
                .filter(Inscricao.turma_id == t.id)
                .all()
            )
            if not inscricoes and not t.reservas:
                continue

            # Mesma ordem usada pra alocar de verdade (prioridade + CR),
            # não CR isolado — assim a tela bate com a decisão real.
            ordenadas = sorted(inscricoes, key=lambda i: posicoes.get(i.aluno_id, 10**9))

            # Reservas aparecem primeiro, na posição que o admin definiu —
            # ocupam vaga de verdade, não é só uma nota de rodapé.
            reservas_ordenadas = sorted(t.reservas, key=lambda r: r.posicao)
            alunos = [
                AlunoAlocado(
                    matricula=r.referencia,
                    nome="Vaga reservada aluno turma anterior",
                    posicao_escalonamento=r.posicao,
                    status=StatusInscricao.alocado,
                    reservada=True,
                )
                for r in reservas_ordenadas
            ] + [
                AlunoAlocado(
                    matricula=i.aluno.matricula,
                    nome=i.aluno.nome,
                    posicao_escalonamento=posicoes.get(i.aluno_id, 0),
                    status=i.status,
                )
                for i in ordenadas
            ]

            turmas_com_dados.append(TurmaAlocacao(
                turma_id=t.id,
                numero=t.numero,
                tipo=t.tipo,
                horario=t.horario,
                professor=t.professor,
                vagas=t.vagas,
                vagas_ocupadas=t.vagas_ocupadas,
                vagas_reservadas=t.vagas_reservadas,
                alunos=alunos,
            ))

        if turmas_com_dados:
            resultado.append(DisciplinaAlocacao(
                disciplina_id=d.id,
                codigo=d.codigo,
                nome=d.nome,
                semestre=d.semestre,
                pre_requisitos=d.pre_requisitos,
                turmas=turmas_com_dados,
            ))

    return resultado
