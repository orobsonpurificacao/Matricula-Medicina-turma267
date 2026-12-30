from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, UploadFile, File, Form
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Aluno, HistoricoMatricula, Inscricao
from app.schemas import AlunoOut, AlunoAdmin, RejeitarComprovante, TrocarSenhaInput, AlunoAdminUpdate
from app.arquivos import apagar, salvar_upload
from app.auth import (
    abrir_sessao, checar_tentativas, encerrar_sessoes, exigir_proprio_ou_admin,
    fechar_sessao, get_admin_atual, get_aluno_atual, limpar_falhas, registrar_falha,
)
from app.alocacao import realocar_turma
from passlib.context import CryptContext
import os
from datetime import datetime

router = APIRouter(prefix="/alunos", tags=["Alunos"])
UPLOAD_DIR = "uploads"
TIPOS_COMPROVANTE = {".pdf", ".jpg", ".jpeg", ".png"}
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

@router.post("/", response_model=AlunoOut, status_code=201)
def cadastrar_aluno(
    response: Response,
    matricula: str = Form(...),
    nome: str = Form(...),
    email: str = Form(...),
    cr: float = Form(...),
    senha: str = Form(...),
    comprovante: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    if db.query(Aluno).filter(Aluno.matricula == matricula.strip()).first():
        raise HTTPException(400, "Matricula ja cadastrada")
    if db.query(Aluno).filter(Aluno.email == email).first():
        raise HTTPException(400, "Email ja cadastrado")
    if not (0.0 <= cr <= 10.0):
        raise HTTPException(422, "CR deve estar entre 0 e 10")
    if len(senha) < 8:
        raise HTTPException(422, "Senha deve ter no minimo 8 caracteres")
    filepath, _ = salvar_upload(comprovante, UPLOAD_DIR, TIPOS_COMPROVANTE, 5)
    aluno = Aluno(
        matricula=matricula.strip(),
        nome=nome.strip(),
        email=email.strip(),
        cr=cr,
        senha_hash=pwd_context.hash(senha),
        comprovante_path=filepath,
    )
    db.add(aluno)
    db.commit()
    abrir_sessao(db, aluno, response)
    db.refresh(aluno)
    return aluno

@router.post("/login", response_model=AlunoOut)
def login(
    response: Response,
    matricula: str = Form(...),
    senha: str = Form(...),
    db: Session = Depends(get_db),
):
    aluno = db.query(Aluno).filter(Aluno.matricula == matricula.strip()).first()
    if not aluno:
        raise HTTPException(404, "Matricula nao encontrada")
    checar_tentativas(aluno.matricula)
    if not pwd_context.verify(senha, aluno.senha_hash):
        registrar_falha(aluno.matricula)
        raise HTTPException(401, "Senha incorreta")
    limpar_falhas(aluno.matricula)
    abrir_sessao(db, aluno, response)
    db.refresh(aluno)
    return aluno


@router.post("/logout", status_code=204)
def logout(response: Response, sessao267: str | None = Cookie(None), db: Session = Depends(get_db)):
    fechar_sessao(db, sessao267, response)


@router.get("/eu", response_model=AlunoOut)
def eu(aluno: Aluno = Depends(get_aluno_atual)):
    return aluno


@router.get("/eu/historico")
def meu_historico(aluno: Aluno = Depends(get_aluno_atual), db: Session = Depends(get_db)):
    """Turmas dos semestres já encerrados."""
    linhas = (
        db.query(HistoricoMatricula)
        .filter(HistoricoMatricula.aluno_id == aluno.id)
        .order_by(HistoricoMatricula.semestre_letivo.desc(), HistoricoMatricula.disciplina_nome)
        .all()
    )
    return [
        {
            "id": h.id, "semestre_letivo": h.semestre_letivo, "disciplina": h.disciplina_nome,
            "turma": h.turma_numero, "tipo": h.turma_tipo, "professor": h.professor,
            "horario": h.horario, "status": h.status,
        }
        for h in linhas
    ]


@router.post("/atualizar-cr", response_model=AlunoOut)
def atualizar_cr(
    cr: float = Form(...),
    comprovante: UploadFile = File(...),
    aluno: Aluno = Depends(get_aluno_atual),
    db: Session = Depends(get_db),
):
    """Início de semestre: CR novo + histórico. Volta pra fila de validação."""
    if not aluno.precisa_atualizar:
        raise HTTPException(400, "Seu CR deste semestre já foi enviado")
    if not (0.0 <= cr <= 10.0):
        raise HTTPException(422, "CR deve estar entre 0 e 10")
    novo, _ = salvar_upload(comprovante, UPLOAD_DIR, TIPOS_COMPROVANTE, 5)
    antigo = aluno.comprovante_path
    aluno.cr = cr
    aluno.comprovante_path = novo
    aluno.validado = False
    aluno.recusado = False
    aluno.motivo_recusa = None
    aluno.precisa_atualizar = False
    db.commit()
    apagar(antigo)
    db.refresh(aluno)
    return aluno


@router.get("/{matricula}", response_model=AlunoOut)
def buscar_aluno(
    matricula: str, db: Session = Depends(get_db), atual: Aluno = Depends(get_aluno_atual)
):
    exigir_proprio_ou_admin(matricula, atual)
    aluno = db.query(Aluno).filter(Aluno.matricula == matricula.strip()).first()
    if not aluno:
        raise HTTPException(404, "Aluno nao encontrado")
    return aluno

@router.get("/admin/pendentes", response_model=list[AlunoAdmin])
def listar_pendentes(db: Session = Depends(get_db), admin: Aluno = Depends(get_admin_atual)):
    return db.query(Aluno).filter(
        Aluno.validado == False, Aluno.recusado == False, Aluno.precisa_atualizar == False
    ).all()

@router.get("/admin/todos", response_model=list[AlunoAdmin])
def listar_todos(db: Session = Depends(get_db), admin: Aluno = Depends(get_admin_atual)):
    return db.query(Aluno).all()

@router.patch("/admin/{aluno_id}/validar", response_model=AlunoAdmin)
def validar_aluno(aluno_id: int, db: Session = Depends(get_db), admin: Aluno = Depends(get_admin_atual)):
    aluno = db.query(Aluno).filter(Aluno.id == aluno_id).first()
    if not aluno:
        raise HTTPException(404, "Aluno nao encontrado")

    if aluno.precisa_atualizar:
        raise HTTPException(400, "Esse aluno ainda não enviou o CR deste semestre")

    # LGPD: depois de validado, o histórico não precisa mais existir no
    # servidor — apaga o arquivo de verdade, não só o registro no banco.
    if aluno.comprovante_path and os.path.exists(aluno.comprovante_path):
        os.remove(aluno.comprovante_path)

    aluno.validado = True
    aluno.recusado = False
    aluno.motivo_recusa = None
    aluno.validado_por = admin.nome
    aluno.validado_em = datetime.utcnow()
    aluno.comprovante_path = None
    db.commit()

    # Reprocessa na hora as turmas em que esse aluno já está inscrito —
    # antes de validar, ele nunca competia (só quem tem validado=True
    # entra na disputa). Sem isso, a inscrição dele ficava "pendente"
    # pra sempre até outra pessoa mexer naquela turma.
    turmas_do_aluno = (
        db.query(Inscricao.turma_id)
        .filter(Inscricao.aluno_id == aluno_id)
        .distinct()
        .all()
    )
    for (turma_id,) in turmas_do_aluno:
        realocar_turma(db, turma_id)

    db.refresh(aluno)
    return aluno

@router.patch("/admin/{aluno_id}/rejeitar", response_model=AlunoAdmin)
def rejeitar_aluno(
    aluno_id: int,
    payload: RejeitarComprovante,
    db: Session = Depends(get_db),
    admin: Aluno = Depends(get_admin_atual),
):
    aluno = db.query(Aluno).filter(Aluno.id == aluno_id).first()
    if not aluno:
        raise HTTPException(404, "Aluno nao encontrado")
    aluno.validado = False
    aluno.recusado = True
    aluno.motivo_recusa = payload.motivo
    aluno.validado_por = admin.nome
    aluno.validado_em = datetime.utcnow()
    db.commit()

    # Se esse aluno já estava alocado em alguma turma (validado antes,
    # rejeitado agora por algum motivo), reprocessa pra liberar a vaga —
    # sem validado=True ele não pode mais ocupar vaga nenhuma.
    turmas_do_aluno = (
        db.query(Inscricao.turma_id)
        .filter(Inscricao.aluno_id == aluno_id)
        .distinct()
        .all()
    )
    for (turma_id,) in turmas_do_aluno:
        realocar_turma(db, turma_id)

    db.refresh(aluno)
    return aluno


@router.post("/{matricula}/trocar-senha")
def trocar_senha(
    matricula: str,
    payload: TrocarSenhaInput,
    sessao267: str | None = Cookie(None),
    db: Session = Depends(get_db),
    atual: Aluno = Depends(get_aluno_atual),
):
    """
    O próprio aluno troca a senha, sem precisar de admin — mas precisa
    saber a senha ATUAL. Os outros aparelhos logados são desconectados.
    Serve tanto pra trocar a senha temporária que um admin gerou quanto
    pra trocar a senha normal por vontade própria.
    """
    if atual.matricula != matricula.strip():
        raise HTTPException(403, "Você só pode trocar a sua própria senha")
    aluno = atual

    if not pwd_context.verify(payload.senha_atual, aluno.senha_hash):
        raise HTTPException(401, "Senha atual incorreta")

    if len(payload.senha_nova) < 8:
        raise HTTPException(400, "A nova senha precisa ter pelo menos 8 caracteres")

    aluno.senha_hash = pwd_context.hash(payload.senha_nova)
    encerrar_sessoes(db, aluno.id, exceto=sessao267)
    db.commit()
    return {"status": "ok"}


@router.patch("/admin/{aluno_id}", response_model=AlunoAdmin)
def editar_aluno(
    aluno_id: int,
    payload: AlunoAdminUpdate,
    db: Session = Depends(get_db),
    admin: Aluno = Depends(get_admin_atual),
):
    """
    Admin corrige dado que o aluno preencheu errado (ex: CR digitado
    diferente do que está no histórico) sem precisar rejeitar o cadastro
    inteiro e obrigar a pessoa a se cadastrar de novo.
    """
    aluno = db.query(Aluno).filter(Aluno.id == aluno_id).first()
    if not aluno:
        raise HTTPException(404, "Aluno nao encontrado")

    if aluno.pode_conteudo and aluno.id != admin.id:
        raise HTTPException(403, "Os dados dessa conta só podem ser editados por ela mesma")

    dados = payload.model_dump(exclude_unset=True)

    if "cr" in dados and dados["cr"] is not None:
        if not (0.0 <= dados["cr"] <= 10.0):
            raise HTTPException(422, "CR deve estar entre 0 e 10")

    if "email" in dados and dados["email"] is not None:
        email_em_uso = (
            db.query(Aluno)
            .filter(Aluno.email == dados["email"], Aluno.id != aluno_id)
            .first()
        )
        if email_em_uso:
            raise HTTPException(400, "Email já está em uso por outro aluno")

    if "matricula" in dados and dados["matricula"] is not None:
        dados["matricula"] = dados["matricula"].strip()
        matricula_em_uso = (
            db.query(Aluno)
            .filter(Aluno.matricula == dados["matricula"], Aluno.id != aluno_id)
            .first()
        )
        if matricula_em_uso:
            raise HTTPException(400, "Matrícula já está em uso por outro aluno")

    for campo, valor in dados.items():
        if valor is not None:
            setattr(aluno, campo, valor)

    db.commit()
    db.refresh(aluno)
    return aluno


@router.post("/{matricula}/reenviar-comprovante", response_model=AlunoOut)
def reenviar_comprovante(
    matricula: str,
    comprovante: UploadFile = File(...),
    db: Session = Depends(get_db),
    atual: Aluno = Depends(get_aluno_atual),
):
    """
    Aluno que teve o comprovante/histórico rejeitado manda um novo, sem
    precisar recriar a conta. Volta pro estado 'pendente' de novo, pra
    um admin validar (ou rejeitar de novo, se ainda estiver errado).
    """
    exigir_proprio_ou_admin(matricula, atual)
    aluno = db.query(Aluno).filter(Aluno.matricula == matricula.strip()).first()
    if not aluno:
        raise HTTPException(404, "Aluno nao encontrado")
    if not aluno.recusado:
        raise HTTPException(400, "Esse aluno não está com o comprovante rejeitado")

    filepath, _ = salvar_upload(comprovante, UPLOAD_DIR, TIPOS_COMPROVANTE, 5)

    antigo = aluno.comprovante_path
    aluno.comprovante_path = filepath
    aluno.recusado = False
    aluno.motivo_recusa = None
    aluno.validado = False
    db.commit()
    apagar(antigo)
    db.refresh(aluno)
    return aluno
