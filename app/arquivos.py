"""Validação e gravação de arquivos enviados."""
import os
import uuid

from fastapi import HTTPException, UploadFile

_ASSINATURAS = {
    ".pdf": (b"%PDF",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
}


def salvar_upload(arquivo: UploadFile, pasta: str, extensoes: set[str], max_mb: int) -> tuple[str, int]:
    """Grava com nome aleatório e devolve (caminho, tamanho). Recusa tipo ou tamanho fora do limite."""
    ext = os.path.splitext(arquivo.filename or "")[1].lower()
    if ext not in extensoes:
        raise HTTPException(422, "Tipo de arquivo não aceito. Use: " + ", ".join(sorted(e[1:].upper() for e in extensoes)))
    limite = max_mb * 1024 * 1024
    dados = arquivo.file.read(limite + 1)
    if len(dados) > limite:
        raise HTTPException(413, f"O arquivo deve ter no máximo {max_mb} MB")
    if ext in _ASSINATURAS and not dados.startswith(_ASSINATURAS[ext]):
        raise HTTPException(422, "O conteúdo do arquivo não corresponde ao tipo informado")
    os.makedirs(pasta, exist_ok=True)
    caminho = os.path.join(pasta, f"{uuid.uuid4().hex}{ext}")
    with open(caminho, "wb") as f:
        f.write(dados)
    return caminho, len(dados)


def apagar(caminho: str | None) -> None:
    if caminho and os.path.exists(caminho):
        os.remove(caminho)
