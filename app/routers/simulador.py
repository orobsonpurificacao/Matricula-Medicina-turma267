import io
import json
import re
from datetime import datetime

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pypdf import PdfReader
from sqlalchemy.orm import Session

from app.auth import get_admin_atual, get_aluno_atual
from app.database import get_db
from app.models import Aluno, OfertaSimulador

router = APIRouter(tags=["Simulador de grade"])

_LIXO = re.compile(r"\d\d/\d\d/\d{4}, \d\d:\d\d |https?://|Apresentação |SIGAA|Período/")
_DISCIPLINA = re.compile(r"([A-Z]{3,4}[A-Z0-9]{2,5})(?:\.\d)? *- (.+)")
_TURMA = re.compile(r"(20\d\d\.\d) (\S+)(.*?) ?(\d+) ([2-7]+[MTN]\d+(?: [2-7]+[MTN]\d+)*)")
_DATAS = re.compile(r"\(\d\d/\d\d/\d{4} - \d\d/\d\d/\d{4}\)")
_TIPO = re.compile(r" ?- ?(PR[ÁA]TICA|TE[ÓO]RICA)$")
_MINUSCULAS = {"a", "à", "ao", "com", "da", "das", "de", "do", "dos", "e", "em", "na", "no", "para", "por", "sobre"}


def _nome(texto: str) -> str:
    """ANATOMIA DE SISTEMAS II -> Anatomia de Sistemas II"""
    palavras = texto.split()
    return " ".join(
        p if re.fullmatch(r"[IVX]+-?A?|ACCS?:?", p) else p.lower() if i and p.lower() in _MINUSCULAS else p.capitalize()
        for i, p in enumerate(palavras)
    )


def ler_oferta(texto: str) -> dict:
    """Lê o texto da página "Turmas" do curso no SIGAA. Internatos ficam de fora."""
    disciplinas: dict[str, dict] = {}
    atual, trecho, lidas, semestre = None, "", 0, ""
    for linha in (l.strip() for l in texto.replace("\xa0", " ").split("\n")):
        if not linha or _LIXO.match(linha):
            continue
        if not trecho:
            cab = _DISCIPLINA.fullmatch(linha)
            if cab:
                atual = cab
                continue
            if not re.match(r"20\d\d\.\d \S", linha):
                continue
        trecho = f"{trecho} {linha}".strip()
        if not _DATAS.search(trecho):
            continue
        m = _TURMA.fullmatch(_DATAS.split(trecho)[0].strip())
        if not m or not atual:
            raise HTTPException(400, f"Não entendi esta turma do PDF: “{trecho[:150]}”")
        trecho, lidas, semestre = "", lidas + 1, m[1]
        codigo, nome = atual[1], atual[2].strip()
        if nome.startswith("INTERNATO"):
            continue
        tipo = _TIPO.search(nome)
        disc = disciplinas.setdefault(codigo, {"codigo": codigo, "nome": _nome(_TIPO.sub("", nome)), "turmas": []})
        disc["turmas"].append({
            "numero": m[2], "tipo": tipo[1][0] if tipo else "", "docente": _nome(m[3].strip()).replace(" ,", ","),
            "vagas": int(m[4]), "horario": m[5],
        })
    total = re.search(r"(\d+) Turmas\s+Disponíveis", texto)
    if not total or int(total[1]) != lidas:
        raise HTTPException(
            400, f"O SIGAA informa {total[1] if total else '?'} turmas, mas li {lidas}. Nada foi alterado. "
            "Salve de novo a página inteira em PDF e confira se é a de turmas do curso.")
    return {"semestre": semestre, "disciplinas": list(disciplinas.values())}


@router.get("/simulador")
def oferta(db: Session = Depends(get_db), aluno: Aluno = Depends(get_aluno_atual)):
    o = db.get(OfertaSimulador, 1)
    return json.loads(o.dados) if o else {"semestre": "", "disciplinas": []}


@router.post("/admin/simulador")
def trocar_oferta(pdf: UploadFile = File(...), db: Session = Depends(get_db), admin: Aluno = Depends(get_admin_atual)):
    conteudo = pdf.file.read(10_000_001)
    if len(conteudo) > 10_000_000:
        raise HTTPException(400, "O PDF passa de 10 MB.")
    try:
        texto = "\n".join(p.extract_text() for p in PdfReader(io.BytesIO(conteudo)).pages)
    except Exception:
        raise HTTPException(400, "Não consegui abrir o arquivo. Envie o PDF da página de turmas do SIGAA.")
    dados = ler_oferta(texto)
    db.merge(OfertaSimulador(id=1, dados=json.dumps(dados, ensure_ascii=False), atualizado_em=datetime.utcnow()))
    db.commit()
    return {"semestre": dados["semestre"], "disciplinas": len(dados["disciplinas"]),
            "turmas": sum(len(d["turmas"]) for d in dados["disciplinas"])}
