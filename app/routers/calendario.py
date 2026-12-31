"""Calendário acadêmico: todo aluno logado vê, administradores editam."""
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.orm import Session

from app.auth import get_admin_atual, get_aluno_atual
from app.database import get_db
from app.models import EventoCalendario

router = APIRouter(prefix="/calendario", tags=["Calendário"], dependencies=[Depends(get_aluno_atual)])

# SUPAC/UFBA, Calendário Acadêmico 2027.1, atualizado em 07/12/2026:
# https://supac.ufba.br/calendario-academico
UFBA_2027_1 = [
    ("Matrícula web", "2027-02-24", "2027-02-26", "matricula"),
    ("Resultado da matrícula web (até esta data)", "2027-03-08", "2027-03-08", "matricula"),
    ("Rematrícula web", "2027-03-09", "2027-03-11", "matricula"),
    ("Início do período letivo", "2027-03-15", "2027-03-15", "letivo"),
    ("Semana de Acolhimento Estudantil", "2027-03-15", "2027-03-19", "letivo"),
    ("Resultado da rematrícula (até esta data)", "2027-03-19", "2027-03-19", "matricula"),
    ("Matrícula extraordinária web", "2027-03-22", "2027-03-24", "matricula"),
    ("Paixão de Cristo", "2027-03-25", "2027-03-26", "sem_aula"),
    ("25% do semestre", "2027-04-14", "2027-04-14", "letivo"),
    ("Trancamento no SIGAA", "2027-04-14", "2027-05-15", "matricula"),
    ("Tiradentes", "2027-04-21", "2027-04-21", "sem_aula"),
    ("Dia Mundial do Trabalho", "2027-05-01", "2027-05-01", "sem_aula"),
    ("50% do semestre", "2027-05-15", "2027-05-15", "letivo"),
    ("Corpus Christi", "2027-05-27", "2027-05-27", "sem_aula"),
    ("75% do semestre", "2027-06-15", "2027-06-15", "letivo"),
    ("São João", "2027-06-23", "2027-06-25", "sem_aula"),
    ("Copa do Mundo Feminina: jogo em Salvador", "2027-06-29", "2027-06-29", "sem_aula"),
    ("Independência da Bahia", "2027-07-02", "2027-07-02", "sem_aula"),
    ("Copa do Mundo Feminina: jogo em Salvador", "2027-07-07", "2027-07-07", "sem_aula"),
    ("Copa do Mundo Feminina: jogo em Salvador", "2027-07-12", "2027-07-12", "sem_aula"),
    ("Prazo final para os professores fecharem as notas", "2027-07-27", "2027-07-27", "letivo"),
    ("Fim do período letivo", "2027-07-22", "2027-07-22", "letivo"),
]


def seed_calendario(db: Session) -> None:
    if db.query(EventoCalendario).count():
        return
    db.add_all(
        EventoCalendario(semestre_letivo="2027.1", titulo=t, tipo=tipo,
                         inicio=date.fromisoformat(i), fim=date.fromisoformat(f))
        for t, i, f, tipo in UFBA_2027_1
    )
    db.commit()


class EventoIn(BaseModel):
    semestre_letivo: str = Field(pattern=r"^20\d{2}\.[12]$")
    titulo: str = Field(min_length=1, max_length=200)
    inicio: date
    fim: date
    tipo: Literal["matricula", "letivo", "sem_aula", "turma"]

    @model_validator(mode="after")
    def _ordem(self):
        if self.fim < self.inicio:
            raise ValueError("A data final não pode ser antes da inicial")
        return self


class EventoOut(EventoIn):
    id: int
    model_config = {"from_attributes": True}


@router.get("", response_model=list[EventoOut])
def listar(db: Session = Depends(get_db)):
    """Eventos do semestre mais recente cadastrado."""
    ultimo = db.query(EventoCalendario.semestre_letivo).order_by(EventoCalendario.semestre_letivo.desc()).first()
    if not ultimo:
        return []
    return (
        db.query(EventoCalendario).filter(EventoCalendario.semestre_letivo == ultimo[0])
        .order_by(EventoCalendario.inicio, EventoCalendario.fim, EventoCalendario.id).all()
    )


@router.post("", response_model=EventoOut, status_code=201, dependencies=[Depends(get_admin_atual)])
def criar(data: EventoIn, db: Session = Depends(get_db)):
    e = EventoCalendario(**data.model_dump())
    db.add(e)
    db.commit()
    db.refresh(e)
    return e


@router.put("/{evento_id}", response_model=EventoOut, dependencies=[Depends(get_admin_atual)])
def editar(evento_id: int, data: EventoIn, db: Session = Depends(get_db)):
    e = db.get(EventoCalendario, evento_id)
    if not e:
        raise HTTPException(404, "Data não encontrada")
    for campo, valor in data.model_dump().items():
        setattr(e, campo, valor)
    db.commit()
    db.refresh(e)
    return e


@router.delete("/{evento_id}", status_code=204, dependencies=[Depends(get_admin_atual)])
def excluir(evento_id: int, db: Session = Depends(get_db)):
    e = db.get(EventoCalendario, evento_id)
    if not e:
        raise HTTPException(404, "Data não encontrada")
    db.delete(e)
    db.commit()
