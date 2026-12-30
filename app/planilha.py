"""Leitura de CSV colado ou exportado do Excel/Sheets (aceita ; , ou tabulação)."""
import csv
import io

from fastapi import HTTPException


def ler_csv(texto: str, obrigatorias: list[str]) -> list[tuple[int, dict]]:
    """Devolve [(número da linha, {coluna: valor})]. Cabeçalho sem diferenciar maiúsculas."""
    texto = texto.lstrip("\ufeff").strip()
    if not texto:
        raise HTTPException(422, "Cole ou envie o conteúdo da planilha")
    cabecalho = texto.splitlines()[0]
    separador = max(";\t,", key=cabecalho.count)
    leitor = csv.reader(io.StringIO(texto), delimiter=separador)
    colunas = [c.strip().lower() for c in next(leitor)]
    faltando = [c for c in obrigatorias if c not in colunas]
    if faltando:
        raise HTTPException(422, "Faltam colunas na planilha: " + ", ".join(faltando))
    linhas = []
    for valores in leitor:
        if any(v.strip() for v in valores):
            valores += [""] * (len(colunas) - len(valores))
            linhas.append((leitor.line_num, {c: v.strip() for c, v in zip(colunas, valores)}))
    if not linhas:
        raise HTTPException(422, "A planilha não tem nenhuma linha de dados")
    return linhas
