"""
Banco de questões. O dono (CONTEUDO_MATRICULAS) cadastra; os alunos treinam e
comentam enquanto o módulo estiver ligado.
"""
import io
import json
import os
import random
import zipfile
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, ValidationError, field_validator, model_validator
from sqlalchemy import Integer, func
from sqlalchemy.orm import Session

from app.arquivos import apagar, salvar_upload
from app.auth import get_aluno_atual, get_aluno_questoes, get_dono_conteudo, questoes_liberado
from app.database import get_db
from app.models import Aluno, Arquivo, FeedbackQuestoes, ModuloSite, Questao, RespostaQuestao
from app.planilha import ler_csv

router = APIRouter(tags=["Banco de questões"])
DONO = [Depends(get_dono_conteudo)]
CONTEUDO_DIR = "conteudo"
IMAGENS = {".png", ".jpg", ".jpeg"}


class QuestaoIn(BaseModel):
    area: str = Field(min_length=1, max_length=100)
    tema: str = Field("", max_length=150)
    dificuldade: Literal["facil", "media", "dificil"] = "media"
    enunciado: str = Field(min_length=1)
    alternativas: list[str] = Field(min_length=2, max_length=5)
    correta: int = Field(ge=0)
    explicacao: str = ""
    fonte: str = Field("", max_length=255)
    ano: Optional[int] = Field(None, ge=1900, le=2100)
    direitos: Literal["autoral", "autorizada", "publica", "verificar"] = "verificar"
    imagem_id: Optional[int] = None
    publicada: bool = False

    @field_validator("alternativas")
    @classmethod
    def _sem_vazias(cls, v):
        v = [a.strip() for a in v]
        if not all(v):
            raise ValueError("Preencha todas as alternativas")
        return v

    @field_validator("area", "tema", "enunciado", "fonte")
    @classmethod
    def _aparar(cls, v):
        return v.strip()

    @model_validator(mode="after")
    def _correta_existe(self):
        if not self.area or not self.enunciado:
            raise ValueError("Área e enunciado são obrigatórios")
        if self.correta >= len(self.alternativas):
            raise ValueError("A alternativa correta não existe")
        return self


class ImportarQuestoes(BaseModel):
    csv: str = Field(max_length=5_000_000)
    gravar: bool = False


class Resposta(BaseModel):
    escolhida: int = Field(ge=0)


def _dict(q: Questao) -> dict:
    return {c.name: getattr(q, c.name) for c in Questao.__table__.columns}


def _get(db: Session, questao_id: int) -> Questao:
    q = db.get(Questao, questao_id)
    if not q:
        raise HTTPException(404, "Questão não encontrada")
    return q


def _get_visivel(db: Session, questao_id: int, aluno: Aluno) -> Questao:
    q = _get(db, questao_id)
    if not q.publicada and not aluno.pode_conteudo:
        raise HTTPException(404, "Questão não encontrada")
    return q


def _filtrar(q, area, tema, dificuldade, busca=None):
    if area:
        q = q.filter(Questao.area == area)
    if tema:
        q = q.filter(Questao.tema == tema)
    if dificuldade:
        q = q.filter(Questao.dificuldade == dificuldade)
    if busca:
        q = q.filter(Questao.enunciado.icontains(busca, autoescape=True))
    return q


@router.get("/questoes", dependencies=DONO)
def listar(
    area: str = "", tema: str = "", dificuldade: str = "", busca: str = "",
    direitos: str = "", pagina: int = 1, db: Session = Depends(get_db),
):
    q = _filtrar(db.query(Questao), area, tema, dificuldade, busca.strip())
    if direitos:
        q = q.filter(Questao.direitos == direitos)
    total = q.count()
    itens = q.order_by(Questao.id.desc()).offset((max(pagina, 1) - 1) * 20).limit(20).all()
    return {"total": total, "por_pagina": 20, "itens": [_dict(i) for i in itens]}


@router.get("/questoes/filtros")
def filtros(db: Session = Depends(get_db), aluno: Aluno = Depends(get_aluno_questoes)):
    temas: dict[str, list[str]] = {}
    q = db.query(Questao.area, Questao.tema)
    if not aluno.pode_conteudo:
        q = q.filter(Questao.publicada == True)
    for area, tema in q.distinct().order_by(Questao.area, Questao.tema):
        temas.setdefault(area, [])
        if tema:
            temas[area].append(tema)
    return temas


@router.get("/questoes/resumo")
def resumo(db: Session = Depends(get_db), aluno: Aluno = Depends(get_aluno_questoes)):
    """Total do banco e quantas o aluno já fez. Refazer a mesma questão conta uma vez só."""
    publicadas = db.query(Questao).filter(Questao.publicada == True)
    feitas = db.query(RespostaQuestao.questao_id).filter(RespostaQuestao.aluno_id == aluno.id)
    dados = {"publicadas": publicadas.count(), "feitas": publicadas.filter(Questao.id.in_(feitas)).count()}
    if aluno.pode_conteudo:
        dados["rascunhos"] = db.query(Questao).filter(Questao.publicada == False).count()
    return dados


@router.get("/questoes/desempenho")
def desempenho(db: Session = Depends(get_db), aluno: Aluno = Depends(get_aluno_questoes)):
    linhas = (
        db.query(Questao.area, func.count(RespostaQuestao.id), func.sum(RespostaQuestao.acertou.cast(Integer)))
        .join(RespostaQuestao, RespostaQuestao.questao_id == Questao.id)
        .filter(RespostaQuestao.aluno_id == aluno.id)
        .group_by(Questao.area).order_by(Questao.area).all()
    )
    return [{"area": a, "respondidas": n, "acertos": int(c or 0)} for a, n, c in linhas]


@router.get("/questoes/treino")
def treino(
    area: str = "", tema: str = "", dificuldade: str = "", quantidade: int = 10,
    db: Session = Depends(get_db), aluno: Aluno = Depends(get_aluno_questoes),
):
    """Sorteia questões publicadas. O gabarito não vai junto: só vem depois de responder."""
    ids = [i for (i,) in _filtrar(
        db.query(Questao.id).filter(Questao.publicada == True), area, tema, dificuldade)]
    sorteadas = random.sample(ids, min(len(ids), max(1, min(quantidade, 100))))
    por_id = {q.id: q for q in db.query(Questao).filter(Questao.id.in_(sorteadas))}
    campos = ("id", "area", "tema", "dificuldade", "enunciado", "alternativas", "fonte", "ano", "imagem_id")
    return [{c: getattr(por_id[i], c) for c in campos} for i in sorteadas]


@router.post("/questoes", status_code=201, dependencies=DONO)
def criar(data: QuestaoIn, db: Session = Depends(get_db)):
    q = Questao(**data.model_dump())
    db.add(q)
    db.commit()
    return _dict(q)


@router.put("/questoes/{questao_id:int}", dependencies=DONO)
def editar(questao_id: int, data: QuestaoIn, db: Session = Depends(get_db)):
    q = _get(db, questao_id)
    imagem_antiga = q.imagem_id
    for campo, valor in data.model_dump().items():
        setattr(q, campo, valor)
    db.commit()
    if imagem_antiga and imagem_antiga != q.imagem_id:
        _apagar_arquivo(db, imagem_antiga)
    return _dict(q)


@router.delete("/questoes/{questao_id:int}", status_code=204, dependencies=DONO)
def excluir(questao_id: int, db: Session = Depends(get_db)):
    q = _get(db, questao_id)
    imagem = q.imagem_id
    db.query(RespostaQuestao).filter(RespostaQuestao.questao_id == q.id).delete()
    db.query(FeedbackQuestoes).filter(FeedbackQuestoes.questao_id == q.id).delete()
    db.delete(q)
    db.commit()
    if imagem:
        _apagar_arquivo(db, imagem)


@router.post("/questoes/{questao_id:int}/responder")
def responder(
    questao_id: int, data: Resposta,
    db: Session = Depends(get_db), aluno: Aluno = Depends(get_aluno_questoes),
):
    q = _get_visivel(db, questao_id, aluno)
    if data.escolhida >= len(q.alternativas):
        raise HTTPException(422, "Alternativa inválida")
    acertou = data.escolhida == q.correta
    db.add(RespostaQuestao(questao_id=q.id, aluno_id=aluno.id, escolhida=data.escolhida, acertou=acertou))
    db.commit()
    return {"acertou": acertou, "correta": q.correta, "explicacao": q.explicacao}


_SEM_ACENTO = {"fácil": "facil", "média": "media", "medio": "media", "médio": "media", "difícil": "dificil",
               "pública": "publica"}


@router.post("/questoes/importar", dependencies=DONO)
def importar(data: ImportarQuestoes, db: Session = Depends(get_db)):
    """Entram como rascunho. Só grava se a planilha inteira estiver certa."""
    linhas = ler_csv(data.csv, ["area", "enunciado", "a", "b", "correta"])
    erros, novas = [], []
    ja_existem = {e for (e,) in db.query(Questao.enunciado)}
    for n, l in linhas:
        try:
            letras = [l.get(x, "") for x in "abcde"]
            while letras and not letras[-1]:
                letras.pop()
            correta = l["correta"].strip().upper()
            if len(correta) != 1 or correta not in "ABCDE":
                raise ValueError("a coluna correta deve ter uma letra de A a E")
            dif, dir_ = l.get("dificuldade", "").lower(), l.get("direitos", "").lower()
            q = QuestaoIn(
                area=l["area"], tema=l.get("tema", ""), enunciado=l["enunciado"], alternativas=letras,
                correta="ABCDE".index(correta), explicacao=l.get("explicacao", ""),
                fonte=l.get("fonte", ""), ano=l.get("ano") or None,
                dificuldade=_SEM_ACENTO.get(dif, dif) or "media",
                direitos=_SEM_ACENTO.get(dir_, dir_) or "verificar",
            )
            if q.enunciado in ja_existem:
                raise ValueError("enunciado repetido")
            ja_existem.add(q.enunciado)
            novas.append(q)
        except ValidationError as e:
            campos = ", ".join(sorted({str(x["loc"][0]) if x["loc"] else x["msg"].removeprefix("Value error, ") for x in e.errors()}))
            erros.append(f"Linha {n}: confira {campos}")
        except ValueError as e:
            erros.append(f"Linha {n}: {e}")
    gravado = data.gravar and not erros
    if gravado:
        db.add_all(Questao(**q.model_dump()) for q in novas)
        db.commit()
    return {"questoes": len(novas), "erros": erros, "gravado": gravado}


# ── Ligar/desligar, feedback e exportação ────────────────────────────────────

class Liberar(BaseModel):
    liberado: bool


class FeedbackIn(BaseModel):
    questao_id: Optional[int] = None
    tipo: Literal["gabarito", "enunciado", "outro", "plataforma"]
    texto: str = Field("", max_length=2000)

    @model_validator(mode="after")
    def _coerente(self):
        self.texto = self.texto.strip()
        if (self.questao_id is None) != (self.tipo == "plataforma"):
            raise ValueError("Tipo de comentário inválido")
        if self.tipo in ("outro", "plataforma") and not self.texto:
            raise ValueError("Escreva o seu comentário")
        return self


class Resolver(BaseModel):
    resolvido: bool


@router.get("/questoes/acesso")
def acesso(db: Session = Depends(get_db), aluno: Aluno = Depends(get_aluno_atual)):
    liberado = questoes_liberado(db)
    return {"liberado": liberado, "disponivel": liberado or aluno.pode_conteudo}


@router.put("/questoes/acesso", dependencies=DONO)
def mudar_acesso(data: Liberar, db: Session = Depends(get_db)):
    db.merge(ModuloSite(nome="questoes", liberado=data.liberado))
    db.commit()
    return {"liberado": data.liberado}


@router.post("/questoes/feedback", status_code=201)
def comentar(data: FeedbackIn, db: Session = Depends(get_db), aluno: Aluno = Depends(get_aluno_questoes)):
    if data.questao_id is not None:
        _get_visivel(db, data.questao_id, aluno)
    db.add(FeedbackQuestoes(aluno_id=aluno.id, **data.model_dump()))
    db.commit()


@router.get("/questoes/feedback", dependencies=DONO)
def listar_feedback(db: Session = Depends(get_db)):
    itens = db.query(FeedbackQuestoes).order_by(FeedbackQuestoes.resolvido, FeedbackQuestoes.id.desc()).limit(500)
    return [
        {"id": f.id, "tipo": f.tipo, "texto": f.texto, "resolvido": f.resolvido, "criado_em": f.criado_em,
         "aluno": f.aluno.nome, "questao": _dict(f.questao) if f.questao else None}
        for f in itens
    ]


@router.patch("/questoes/feedback/{feedback_id}", status_code=204, dependencies=DONO)
def resolver_feedback(feedback_id: int, data: Resolver, db: Session = Depends(get_db)):
    f = db.get(FeedbackQuestoes, feedback_id)
    if not f:
        raise HTTPException(404, "Comentário não encontrado")
    f.resolvido = data.resolvido
    db.commit()


@router.get("/questoes/exportar", dependencies=DONO)
def exportar(db: Session = Depends(get_db)):
    """ZIP com tudo o que vai para o site novo. Não leva nome nem matrícula de aluno."""
    imagens = {a.id: a for a in db.query(Arquivo).join(Questao, Questao.imagem_id == Arquivo.id)}
    questoes = []
    for q in db.query(Questao).order_by(Questao.id):
        item = _dict(q)
        img = imagens.get(item.pop("imagem_id"))
        item["imagem"] = f"imagens/{os.path.basename(img.caminho)}" if img else None
        n, certas = db.query(func.count(RespostaQuestao.id), func.sum(RespostaQuestao.acertou.cast(Integer))).filter(
            RespostaQuestao.questao_id == q.id).one()
        item["respostas"], item["acertos"] = n, int(certas or 0)
        questoes.append(item)
    feedback = [
        {"questao_id": f.questao_id, "tipo": f.tipo, "texto": f.texto, "resolvido": f.resolvido, "criado_em": f.criado_em}
        for f in db.query(FeedbackQuestoes).order_by(FeedbackQuestoes.id)
    ]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("banco.json", json.dumps({"versao": 1, "questoes": questoes, "feedback": feedback},
                                            ensure_ascii=False, indent=1, default=str))
        for a in imagens.values():
            if os.path.isfile(a.caminho):
                z.write(a.caminho, f"imagens/{os.path.basename(a.caminho)}")
    return Response(buf.getvalue(), media_type="application/zip", headers={
        "Content-Disposition": f'attachment; filename="banco-de-questoes-{date.today()}.zip"'})


# ── Arquivos (imagens de questões e materiais de aula) ───────────────────────

def _apagar_arquivo(db: Session, arquivo_id: int) -> None:
    arq = db.get(Arquivo, arquivo_id)
    if arq:
        caminho = arq.caminho
        db.delete(arq)
        db.commit()
        apagar(caminho)


@router.post("/questoes/imagem", status_code=201, dependencies=DONO)
def enviar_imagem(imagem: UploadFile = File(...), db: Session = Depends(get_db)):
    caminho, tamanho = salvar_upload(imagem, CONTEUDO_DIR, IMAGENS, 5)
    arq = Arquivo(nome=os.path.basename(imagem.filename or "imagem"), caminho=caminho, tamanho=tamanho)
    db.add(arq)
    db.commit()
    return {"id": arq.id, "nome": arq.nome}


@router.get("/conteudo/arquivos/{arquivo_id}")
def baixar(arquivo_id: int, db: Session = Depends(get_db), aluno: Aluno = Depends(get_aluno_questoes)):
    arq = db.get(Arquivo, arquivo_id)
    # Aluno só abre imagem de questão publicada; material de aula é do dono
    if not aluno.pode_conteudo and not db.query(Questao.id).filter(
        Questao.imagem_id == arquivo_id, Questao.publicada == True).first():
        raise HTTPException(404, "Arquivo não encontrado")
    if not arq or not os.path.isfile(arq.caminho):
        raise HTTPException(404, "Arquivo não encontrado")
    imagem = os.path.splitext(arq.caminho)[1] in IMAGENS
    return FileResponse(
        arq.caminho, filename=arq.nome,
        content_disposition_type="inline" if imagem else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )
