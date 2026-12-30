"""Virada de semestre: textos do site, encerramento com histórico e importação de turmas."""
import os
import re
import sqlite3
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_admin_atual
from app.database import _horario, engine, get_db
from app.models import (
    Aluno, Disciplina, HistoricoMatricula, Inscricao, PeriodoInscricao, ReservaVaga, Turma,
)
from app.planilha import ler_csv
from app.schemas import PeriodoOut

router = APIRouter(tags=["Semestre"])
BACKUP_DIR = "backups"

_SIGAA = re.compile(r"^([2-7]+)(?:([MT])([1-6]+)|(N)([1-4]+))$")
_LEGIVEL = re.compile(
    r"^(Seg|Ter|Qua|Qui|Sex|Sáb)(/(Seg|Ter|Qua|Qui|Sex|Sáb))* \d{2}:\d{2}[–-]\d{2}:\d{2}$"
)


class TextosUpdate(BaseModel):
    aviso_titulo: Optional[str] = Field(None, max_length=200)
    aviso_texto: Optional[str] = Field(None, max_length=500)
    prazo_inscricao: Optional[str] = Field(None, max_length=100)


class VirarSemestre(BaseModel):
    novo_semestre: str = Field(pattern=r"^20\d{2}\.[12]$")
    confirmacao: str


class ImportarTurmas(BaseModel):
    csv: str = Field(max_length=1_000_000)
    gravar: bool = False


def _periodo(db: Session) -> PeriodoInscricao:
    return db.query(PeriodoInscricao).filter(PeriodoInscricao.id == 1).one()


@router.get("/uploads/{nome}")
def ver_comprovante(nome: str, admin: Aluno = Depends(get_admin_atual)):
    """Histórico escolar enviado pelo aluno — só administrador abre."""
    caminho = os.path.join("uploads", os.path.basename(nome))
    if not os.path.isfile(caminho):
        raise HTTPException(404, "Arquivo não encontrado")
    return FileResponse(caminho, headers={"X-Content-Type-Options": "nosniff"})


@router.get("/admin/semestre")
def resumo(db: Session = Depends(get_db), admin: Aluno = Depends(get_admin_atual)):
    return {
        "turmas": db.query(Turma).count(),
        "inscricoes": db.query(Inscricao).count(),
        "aguardando_cr": [
            {"matricula": a.matricula, "nome": a.nome}
            for a in db.query(Aluno).filter(Aluno.precisa_atualizar == True).order_by(Aluno.nome)
        ],
        "arquivados": [
            s for (s,) in db.query(HistoricoMatricula.semestre_letivo).distinct()
            .order_by(HistoricoMatricula.semestre_letivo.desc())
        ],
    }


@router.patch("/admin/semestre/textos", response_model=PeriodoOut)
def editar_textos(
    data: TextosUpdate, db: Session = Depends(get_db), admin: Aluno = Depends(get_admin_atual)
):
    periodo = _periodo(db)
    for campo, valor in data.model_dump(exclude_unset=True).items():
        setattr(periodo, campo, (valor or "").strip() or None)
    db.commit()
    db.refresh(periodo)
    return periodo


def _backup(rotulo: str) -> str:
    if engine.dialect.name != "sqlite":
        raise HTTPException(400, "Backup automático só existe para SQLite. Faça o backup manual antes.")
    os.makedirs(BACKUP_DIR, exist_ok=True)
    nome = f"matricula-{rotulo}-{datetime.now():%Y%m%d-%H%M%S}.db"
    origem = engine.raw_connection()
    destino = sqlite3.connect(os.path.join(BACKUP_DIR, nome))
    try:
        origem.driver_connection.backup(destino)
    finally:
        destino.close()
        origem.close()
    return nome


@router.post("/admin/semestre/virar")
def virar_semestre(
    data: VirarSemestre, db: Session = Depends(get_db), admin: Aluno = Depends(get_admin_atual)
):
    """
    Encerra o semestre atual e prepara o próximo:
    backup do banco → inscrições viram histórico → turmas, inscrições e
    reservas saem → todo aluno precisa mandar o CR novo.
    Contas, senhas, administradores, prioridades e disciplinas ficam.
    """
    periodo = _periodo(db)
    if data.confirmacao.strip() != data.novo_semestre:
        raise HTTPException(400, "A confirmação não confere com o novo semestre")
    if data.novo_semestre <= periodo.semestre_letivo:
        raise HTTPException(400, f"O novo semestre precisa ser depois de {periodo.semestre_letivo}")
    if periodo.aberto:
        raise HTTPException(400, "Feche o período de inscrição antes de virar o semestre")

    anterior = periodo.semestre_letivo
    db.rollback()  # solta a leitura antes do backup
    backup = _backup(anterior)

    linhas = (
        db.query(Inscricao, Aluno, Turma, Disciplina)
        .join(Aluno, Aluno.id == Inscricao.aluno_id)
        .join(Turma, Turma.id == Inscricao.turma_id)
        .join(Disciplina, Disciplina.id == Turma.disciplina_id)
        .all()
    )
    for insc, aluno, turma, disc in linhas:
        db.add(HistoricoMatricula(
            semestre_letivo=anterior, aluno_id=aluno.id, cr=aluno.cr,
            disciplina_codigo=disc.codigo, disciplina_nome=disc.nome,
            turma_numero=turma.numero, turma_tipo=turma.tipo,
            professor=turma.professor, horario=turma.horario, status=insc.status.value,
        ))
    db.flush()
    db.query(Inscricao).delete()
    db.query(ReservaVaga).delete()
    db.query(Turma).delete()
    db.query(Aluno).update({
        Aluno.precisa_atualizar: True, Aluno.validado: False, Aluno.recusado: False,
        Aluno.motivo_recusa: None, Aluno.validado_por: None, Aluno.validado_em: None,
    })
    periodo = _periodo(db)
    periodo.semestre_letivo = data.novo_semestre
    periodo.escalonamento_liberado = False
    periodo.alocacao_liberada = False
    periodo.aviso_titulo = periodo.aviso_texto = periodo.prazo_inscricao = None
    db.commit()
    return {"arquivadas": len(linhas), "backup": backup, "semestre_letivo": data.novo_semestre}


def _converter_horario(texto: str) -> str | None:
    partes = texto.split()
    if partes and all(_SIGAA.match(p) for p in partes):
        return _horario(texto)
    if texto and all(_LEGIVEL.match(p.strip()) for p in texto.split(" / ")):
        return texto
    return None


@router.post("/admin/semestre/importar-turmas")
def importar_turmas(
    data: ImportarTurmas, db: Session = Depends(get_db), admin: Aluno = Depends(get_admin_atual)
):
    """Confere a planilha inteira; só grava se `gravar` e não houver nenhum erro."""
    linhas = ler_csv(data.csv, ["codigo", "disciplina", "semestre", "turma", "tipo", "professor", "horario", "vagas"])
    erros: list[str] = []
    disciplinas = {d.codigo: d for d in db.query(Disciplina).all()}
    existentes = {(t.disciplina.codigo, t.tipo, t.numero) for t in db.query(Turma).all()}
    novas_disciplinas = 0
    turmas: dict[tuple, Turma] = {}
    vinculos: list[tuple[int, tuple, str]] = []

    for n, l in linhas:
        codigo, tipo, numero = l["codigo"].upper(), l["tipo"].upper(), l["turma"]
        problemas = []
        if not codigo or not l["disciplina"]:
            problemas.append("código e nome da disciplina são obrigatórios")
        if tipo not in ("P", "T"):
            problemas.append("tipo deve ser P ou T")
        if not numero:
            problemas.append("falta o número da turma")
        if not l["semestre"].isdecimal():
            problemas.append("semestre deve ser um número (1 a 12)")
        if not l["vagas"].isdecimal() or int(l["vagas"]) < 1:
            problemas.append("vagas deve ser um número maior que zero")
        horario = _converter_horario(l["horario"])
        if horario is None:
            problemas.append(f"horário não reconhecido: “{l['horario']}” (use o código do SIGAA, ex.: 35M34)")
        chave = (codigo, tipo, numero)
        if chave in turmas:
            problemas.append(f"turma {tipo} {numero} de {codigo} repetida na planilha")
        elif chave in existentes:
            problemas.append(f"turma {tipo} {numero} de {codigo} já está cadastrada")
        if problemas:
            erros.append(f"Linha {n}: " + "; ".join(problemas))
            continue
        disc = disciplinas.get(codigo)
        if not disc:
            disc = Disciplina(codigo=codigo, nome=l["disciplina"], semestre=int(l["semestre"]), creditos=0)
            db.add(disc)
            disciplinas[codigo] = disc
            novas_disciplinas += 1
        turma = Turma(
            disciplina=disc, numero=numero, tipo=tipo, professor=l["professor"] or "A definir",
            horario=horario, vagas=int(l["vagas"]), vagas_ocupadas=0, vagas_reservadas=0,
        )
        db.add(turma)
        turmas[chave] = turma
        if tipo == "P" and l.get("teorica"):
            vinculos.append((n, chave, l["teorica"]))

    for n, chave, teorica in vinculos:
        if (chave[0], "T", teorica) not in turmas:
            erros.append(f"Linha {n}: a teórica {teorica} de {chave[0]} não está na planilha")

    resultado = {
        "turmas": len(turmas), "disciplinas_novas": novas_disciplinas, "erros": erros, "gravado": False,
        "previa": [
            {"disciplina": t.disciplina.nome, "turma": t.numero, "tipo": t.tipo,
             "professor": t.professor, "horario": t.horario, "vagas": t.vagas}
            for t in turmas.values()
        ],
    }
    if erros or not data.gravar:
        db.rollback()
        return resultado
    db.flush()
    for _, chave, teorica in vinculos:
        turmas[chave].turma_teorica_id = turmas[(chave[0], "T", teorica)].id
    db.commit()
    resultado["gravado"] = True
    return resultado
