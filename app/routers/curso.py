"""Curso de dados públicos — por enquanto só o dono do conteúdo acessa."""
import os
from urllib.parse import parse_qs, urlparse

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy.orm import Session, selectinload

from app.arquivos import apagar, salvar_upload
from app.auth import get_dono_conteudo
from app.database import get_db
from app.models import Aluno, Arquivo, Aula, Modulo, ProgressoAula

router = APIRouter(prefix="/curso", tags=["Curso"], dependencies=[Depends(get_dono_conteudo)])
MATERIAIS = {".pdf", ".csv", ".xlsx", ".docx", ".pptx", ".zip", ".py", ".r", ".ipynb",
             ".sql", ".txt", ".parquet", ".dbc", ".dbf", ".png", ".jpg", ".jpeg"}

# Roteiro inicial: só títulos e objetivos, tudo como rascunho.
ROTEIRO = [
    ("Fundamentos", "O que são dados públicos de saúde e como transformar uma dúvida em pergunta de pesquisa.", [
        ("O que são dados públicos em saúde", "Reconhecer as principais fontes e o que cada uma registra."),
        ("Da dúvida à pergunta de pesquisa", "Definir população, desfecho, período e local antes de baixar qualquer dado."),
        ("Ética, LGPD e limites dos dados secundários", "Saber o que pode ser feito com dados públicos e o que eles não respondem."),
    ]),
    ("Fontes de dados", "Os sistemas de informação e o que cada linha da base representa.", [
        ("SIH: internações hospitalares", "Entender a AIH como unidade de registro e suas consequências."),
        ("SIM: mortalidade", "Ler a declaração de óbito e a causa básica."),
        ("PNAD Contínua e população do IBGE", "Obter denominadores e indicadores sociais."),
    ]),
    ("Obter e preparar", "Do download à base limpa.", [
        ("TabNet: tabelas sem programar", "Extrair uma primeira tabela e conferir os totais."),
        ("Baixar microdados com Python", "Montar um download que possa ser repetido."),
        ("Limpeza e CID-10", "Tratar idade, sexo, município e códigos de diagnóstico."),
    ]),
    ("Analisar", "Indicadores e comparações corretas.", [
        ("Taxas brutas e padronizadas", "Calcular e interpretar taxas por idade."),
        ("Tendência temporal", "Descrever mudanças ao longo dos anos sem exagerar conclusões."),
        ("Gráficos e mapas", "Escolher a visualização certa para cada pergunta."),
    ]),
    ("Comunicar", "Do resultado ao resumo de congresso e ao artigo.", [
        ("Escrever métodos reproduzíveis", "Descrever fonte, data de extração e filtros."),
        ("Projeto final", "Conduzir um estudo descritivo completo."),
    ]),
]


def id_youtube(url: str) -> str | None:
    p = urlparse(url)
    host = (p.hostname or "").removeprefix("www.").removeprefix("m.")
    if host == "youtu.be":
        vid = p.path.strip("/")
    elif host in ("youtube.com", "youtube-nocookie.com"):
        partes = p.path.strip("/").split("/")
        vid = parse_qs(p.query).get("v", [""])[0] if partes[0] == "watch" else (
            partes[1] if len(partes) > 1 and partes[0] in ("embed", "shorts", "live") else "")
    else:
        return None
    return vid if len(vid) == 11 and all(c.isalnum() or c in "-_" for c in vid) else None


class ModuloIn(BaseModel):
    titulo: str = Field(min_length=1, max_length=200)
    descricao: str = ""
    ordem: int = 0


class Exercicio(BaseModel):
    enunciado: str = Field(min_length=1)
    alternativas: list[str] = Field(min_length=2, max_length=5)
    correta: int = Field(ge=0)
    explicacao: str = ""

    @model_validator(mode="after")
    def _valido(self):
        if self.correta >= len(self.alternativas) or not all(a.strip() for a in self.alternativas):
            raise ValueError("Exercício com alternativa vazia ou sem resposta correta")
        return self


class AulaIn(BaseModel):
    modulo_id: int
    titulo: str = Field(min_length=1, max_length=200)
    ordem: int = 0
    conteudo: str = Field("", max_length=200_000)
    video_url: str = Field("", max_length=300)
    exercicios: list[Exercicio] = []
    publicada: bool = False

    @field_validator("video_url")
    @classmethod
    def _youtube(cls, v):
        v = v.strip()
        if v and not id_youtube(v):
            raise ValueError("Use um link de vídeo do YouTube")
        return v



def _modulo(db: Session, id_: int) -> Modulo:
    m = db.get(Modulo, id_)
    if not m:
        raise HTTPException(404, "Módulo não encontrado")
    return m


def _aula(db: Session, id_: int) -> Aula:
    a = db.get(Aula, id_)
    if not a:
        raise HTTPException(404, "Aula não encontrada")
    return a


def _aula_dict(a: Aula) -> dict:
    return {
        "id": a.id, "modulo_id": a.modulo_id, "titulo": a.titulo, "ordem": a.ordem,
        "conteudo": a.conteudo, "video_url": a.video_url, "video_id": id_youtube(a.video_url),
        "exercicios": a.exercicios, "publicada": a.publicada,
        "arquivos": [{"id": f.id, "nome": f.nome, "tamanho": f.tamanho} for f in a.arquivos],
    }


@router.get("")
def sumario(db: Session = Depends(get_db), aluno: Aluno = Depends(get_dono_conteudo)):
    feitas = {i for (i,) in db.query(ProgressoAula.aula_id).filter(ProgressoAula.aluno_id == aluno.id)}
    modulos = db.query(Modulo).options(selectinload(Modulo.aulas)).order_by(Modulo.ordem, Modulo.id).all()
    return [
        {"id": m.id, "titulo": m.titulo, "descricao": m.descricao, "ordem": m.ordem, "aulas": [
            {"id": a.id, "titulo": a.titulo, "ordem": a.ordem, "publicada": a.publicada, "concluida": a.id in feitas}
            for a in m.aulas]}
        for m in modulos
    ]


@router.post("/roteiro-inicial", status_code=201)
def roteiro_inicial(db: Session = Depends(get_db)):
    if db.query(Modulo).count():
        raise HTTPException(400, "O curso já tem módulos")
    for i, (titulo, descricao, aulas) in enumerate(ROTEIRO, 1):
        db.add(Modulo(titulo=titulo, descricao=descricao, ordem=i, aulas=[
            Aula(titulo=t, ordem=j, conteudo=f"**Objetivo:** {obj}\n", exercicios=[])
            for j, (t, obj) in enumerate(aulas, 1)]))
    db.commit()


@router.post("/modulos", status_code=201)
def criar_modulo(data: ModuloIn, db: Session = Depends(get_db)):
    m = Modulo(**data.model_dump())
    db.add(m)
    db.commit()
    return {"id": m.id}


@router.put("/modulos/{modulo_id}")
def editar_modulo(modulo_id: int, data: ModuloIn, db: Session = Depends(get_db)):
    m = _modulo(db, modulo_id)
    for campo, valor in data.model_dump().items():
        setattr(m, campo, valor)
    db.commit()
    return {"id": m.id}


@router.delete("/modulos/{modulo_id}", status_code=204)
def excluir_modulo(modulo_id: int, db: Session = Depends(get_db)):
    m = _modulo(db, modulo_id)
    if m.aulas:
        raise HTTPException(400, "Exclua ou mova as aulas deste módulo primeiro")
    db.delete(m)
    db.commit()


@router.post("/aulas", status_code=201)
def criar_aula(data: AulaIn, db: Session = Depends(get_db)):
    _modulo(db, data.modulo_id)
    a = Aula(**data.model_dump())
    db.add(a)
    db.commit()
    return _aula_dict(a)


@router.get("/aulas/{aula_id}")
def ver_aula(aula_id: int, db: Session = Depends(get_db)):
    return _aula_dict(_aula(db, aula_id))


@router.put("/aulas/{aula_id}")
def editar_aula(aula_id: int, data: AulaIn, db: Session = Depends(get_db)):
    a = _aula(db, aula_id)
    _modulo(db, data.modulo_id)
    for campo, valor in data.model_dump().items():
        setattr(a, campo, valor)
    db.commit()
    return _aula_dict(a)


@router.delete("/aulas/{aula_id}", status_code=204)
def excluir_aula(aula_id: int, db: Session = Depends(get_db)):
    a = _aula(db, aula_id)
    caminhos = [f.caminho for f in a.arquivos]
    db.query(Arquivo).filter(Arquivo.aula_id == a.id).delete()
    db.query(ProgressoAula).filter(ProgressoAula.aula_id == a.id).delete()
    db.expire(a)
    db.delete(a)
    db.commit()
    for c in caminhos:
        apagar(c)


@router.put("/aulas/{aula_id}/concluida", status_code=204)
def concluir(aula_id: int, db: Session = Depends(get_db), aluno: Aluno = Depends(get_dono_conteudo)):
    _aula(db, aula_id)
    db.merge(ProgressoAula(aula_id=aula_id, aluno_id=aluno.id))
    db.commit()


@router.delete("/aulas/{aula_id}/concluida", status_code=204)
def reabrir(aula_id: int, db: Session = Depends(get_db), aluno: Aluno = Depends(get_dono_conteudo)):
    db.query(ProgressoAula).filter_by(aula_id=aula_id, aluno_id=aluno.id).delete()
    db.commit()


@router.post("/aulas/{aula_id}/arquivos", status_code=201)
def anexar(aula_id: int, arquivo: UploadFile = File(...), db: Session = Depends(get_db)):
    a = _aula(db, aula_id)
    caminho, tamanho = salvar_upload(arquivo, "conteudo", MATERIAIS, 25)
    db.add(Arquivo(nome=os.path.basename(arquivo.filename), caminho=caminho, tamanho=tamanho, aula_id=a.id))
    db.commit()
    db.refresh(a)
    return _aula_dict(a)


@router.delete("/aulas/{aula_id}/arquivos/{arquivo_id}", status_code=204)
def remover_anexo(aula_id: int, arquivo_id: int, db: Session = Depends(get_db)):
    f = db.query(Arquivo).filter_by(id=arquivo_id, aula_id=aula_id).first()
    if not f:
        raise HTTPException(404, "Arquivo não encontrado")
    caminho = f.caminho
    db.delete(f)
    db.commit()
    apagar(caminho)
