"""
Sessão de login por cookie.

O navegador guarda um token aleatório num cookie httpOnly (JavaScript não lê);
o banco guarda só o hash dele. Toda rota que age em nome de alguém descobre
quem é a pessoa por aqui — nunca por matrícula enviada pelo cliente.
"""
import hashlib
import os
import secrets
import time
from datetime import datetime, timedelta

from fastapi import Cookie, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Aluno, ModuloSite, Sessao

COOKIE = "sessao267"
DURACAO = timedelta(days=30)
# Só desligue (COOKIE_SECURE=0) em desenvolvimento sem HTTPS.
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "1") != "0"

_MAX_FALHAS = 10
_JANELA_SEGUNDOS = 300
_falhas: dict[str, list[float]] = {}


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def abrir_sessao(db: Session, aluno: Aluno, response: Response) -> None:
    db.query(Sessao).filter(Sessao.expira_em < datetime.utcnow()).delete()
    token = secrets.token_urlsafe(32)
    db.add(Sessao(token_hash=_hash(token), aluno_id=aluno.id, expira_em=datetime.utcnow() + DURACAO))
    db.commit()
    response.set_cookie(
        COOKIE, token, max_age=int(DURACAO.total_seconds()),
        httponly=True, secure=COOKIE_SECURE, samesite="lax", path="/",
    )


def fechar_sessao(db: Session, token: str | None, response: Response) -> None:
    if token:
        db.query(Sessao).filter(Sessao.token_hash == _hash(token)).delete()
        db.commit()
    response.delete_cookie(COOKIE, path="/", httponly=True, secure=COOKIE_SECURE, samesite="lax")


def encerrar_sessoes(db: Session, aluno_id: int, exceto: str | None = None) -> None:
    """Derruba os logins da pessoa (usado quando a senha muda). Não faz commit."""
    q = db.query(Sessao).filter(Sessao.aluno_id == aluno_id)
    if exceto:
        q = q.filter(Sessao.token_hash != _hash(exceto))
    q.delete()


def get_aluno_atual(
    sessao267: str | None = Cookie(None), db: Session = Depends(get_db)
) -> Aluno:
    aluno = None
    if sessao267:
        aluno = (
            db.query(Aluno)
            .join(Sessao, Sessao.aluno_id == Aluno.id)
            .filter(Sessao.token_hash == _hash(sessao267), Sessao.expira_em > datetime.utcnow())
            .first()
        )
    if not aluno:
        raise HTTPException(401, "Sessão expirada. Entre novamente.")
    return aluno


def get_admin_atual(aluno: Aluno = Depends(get_aluno_atual)) -> Aluno:
    if not aluno.is_admin:
        raise HTTPException(403, "Acesso restrito ao administrador")
    return aluno


def get_dono_conteudo(aluno: Aluno = Depends(get_aluno_atual)) -> Aluno:
    """Banco de questões e curso: só as matrículas em CONTEUDO_MATRICULAS."""
    if not aluno.pode_conteudo:
        raise HTTPException(403, "Área restrita")
    return aluno


def questoes_liberado(db: Session) -> bool:
    m = db.get(ModuloSite, "questoes")
    return bool(m and m.liberado)


def get_aluno_questoes(aluno: Aluno = Depends(get_aluno_atual), db: Session = Depends(get_db)) -> Aluno:
    """Treino: qualquer aluno enquanto o banco de questões estiver ligado."""
    if not aluno.pode_conteudo and not questoes_liberado(db):
        raise HTTPException(403, "O banco de questões não está disponível no momento")
    return aluno


def exigir_proprio_ou_admin(matricula: str, aluno: Aluno) -> None:
    if aluno.matricula != matricula.strip() and not aluno.is_admin:
        raise HTTPException(403, "Você só pode acessar os seus próprios dados")


def checar_tentativas(matricula: str) -> None:
    agora = time.monotonic()
    recentes = [t for t in _falhas.get(matricula, []) if agora - t < _JANELA_SEGUNDOS]
    if recentes:
        _falhas[matricula] = recentes
    else:
        _falhas.pop(matricula, None)
    if len(recentes) >= _MAX_FALHAS:
        raise HTTPException(429, "Muitas tentativas. Aguarde 5 minutos e tente de novo.")


def registrar_falha(matricula: str) -> None:
    _falhas.setdefault(matricula, []).append(time.monotonic())


def limpar_falhas(matricula: str) -> None:
    _falhas.pop(matricula, None)
