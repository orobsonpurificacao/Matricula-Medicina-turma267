import importlib
import os
import shutil
import sys

import pytest
from fastapi.testclient import TestClient

PDF = {"comprovante": ("h.pdf", b"%PDF-1.4 teste", "application/pdf")}
LEGADO = os.getenv("BANCO_LEGADO")
sys.path.insert(0, os.getcwd())


@pytest.fixture
def api(tmp_path, monkeypatch):
    if LEGADO:
        shutil.copy(LEGADO, tmp_path / "matricula.db")
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("COOKIE_SECURE", "0")
    monkeypatch.setenv("CONTEUDO_MATRICULAS", "221000")
    for m in [m for m in sys.modules if m == "app" or m.startswith("app.")]:
        del sys.modules[m]
    main = importlib.import_module("app.main")
    with TestClient(main.app) as c:
        if not LEGADO:
            for i, cr in enumerate([9.1, 8.2, 7.3]):
                r = c.post("/alunos/", data=dict(matricula=f"22100{i}", nome=f"Aluno {i}", email=f"a{i}@x.com",
                                                 cr=cr, senha="senha1234"), files=PDF)
                assert r.status_code == 201, r.text
            from app.database import SessionLocal
            from app.models import Aluno, PeriodoInscricao
            db = SessionLocal()
            db.query(Aluno).update({"validado": True})
            db.query(Aluno).filter_by(matricula="221000").update({"is_admin": True})
            db.query(PeriodoInscricao).update({"aberto": True})
            db.commit(); db.close()
        c.cookies.clear()
        yield main.app


def entrar(app, mat, senha="senha1234"):
    c = TestClient(app)
    r = c.post("/alunos/login", data={"matricula": mat, "senha": senha})
    assert r.status_code == 200, r.text
    return c


def turmas(c, cod="ICSG03"):
    d = next(d for d in c.get("/disciplinas/").json() if d["codigo"] == cod)
    return d["turmas"]


def test_matricula_no_cabecalho_nao_da_acesso(api):
    c = TestClient(api, headers={"X-Aluno-Matricula": "221000"})
    for rota in ["/alunos/admin/todos", "/admin/estatisticas", "/alunos/221001", "/inscricoes/221001",
                 "/escalonamento/lista", "/alocacao/lista", "/uploads/x.pdf", "/questoes", "/curso", "/admin/semestre"]:
        assert c.get(rota).status_code == 401, rota
    assert c.post("/admin/resetar-senha/1").status_code == 401


def test_toda_rota_exige_login_menos_as_publicas(api):
    publicas = {("POST", "/alunos/"), ("POST", "/alunos/login"), ("POST", "/alunos/logout"),
                ("GET", "/admin/periodo"), ("GET", "/disciplinas/"), ("GET", "/disciplinas/{disciplina_id}"), ("GET", "/")}
    c = TestClient(api)
    for r in api.routes:
        for m in getattr(r, "methods", []):
            if not hasattr(r, "dependant") or (m, r.path) in publicas:
                continue
            caminho = r.path
            for p in r.dependant.path_params:
                caminho = caminho.replace("{%s}" % p.name, "1").replace("{%s:int}" % p.name, "1")
            assert c.request(m, caminho).status_code == 401, (m, r.path)


def test_aluno_so_mexe_no_que_e_seu(api):
    c = entrar(api, "221001")
    assert c.get("/alunos/221001").status_code == 200
    assert c.get("/alunos/221002").status_code == 403
    assert c.post("/inscricoes/221002", json=[]).status_code == 403
    assert c.get("/admin/estatisticas").status_code == 403
    assert c.get("/questoes").status_code == 403
    assert c.get("/curso").status_code == 403


def test_outro_admin_nao_ve_conteudo(api):
    dono = entrar(api, "221000")
    outro = dono.get("/alunos/221001").json()["id"]
    assert dono.post(f"/admin/promover/{outro}").status_code == 200
    c = entrar(api, "221001")
    assert c.get("/admin/estatisticas").status_code == 200
    assert c.get("/questoes").status_code == 403
    assert dono.get("/questoes").status_code == 200
    id_dono = dono.get("/alunos/eu").json()["id"]
    assert c.post(f"/admin/resetar-senha/{id_dono}").status_code == 403
    assert c.patch(f"/alunos/admin/{id_dono}", json={"matricula": "x"}).status_code == 403


def test_sessoes_e_senha(api):
    a, b = entrar(api, "221001"), entrar(api, "221001")
    r = a.post("/alunos/221001/trocar-senha", json={"senha_atual": "senha1234", "senha_nova": "outra5678"})
    assert r.status_code == 200
    assert a.get("/alunos/eu").status_code == 200
    assert b.get("/alunos/eu").status_code == 401
    a.post("/alunos/logout")
    assert a.get("/alunos/eu").status_code == 401
    c = TestClient(api)
    cods = [c.post("/alunos/login", data={"matricula": "221002", "senha": "x"}).status_code for _ in range(11)]
    assert cods == [401] * 10 + [429]


def test_upload_recusa_html(api):
    c = TestClient(api)
    d = dict(matricula="9", nome="n", email="n@x", cr=5, senha="senha1234")
    assert c.post("/alunos/", data=d, files={"comprovante": ("a.html", b"<script>")}).status_code == 422
    assert c.post("/alunos/", data=d, files={"comprovante": ("a.pdf", b"<script>")}).status_code == 422


def test_virada_completa(api):
    adm = entrar(api, "221000")
    al = entrar(api, "221001")
    t = turmas(al)[0]["id"]
    for c, m in ((adm, "221000"), (al, "221001")):
        assert c.post(f"/inscricoes/{m}", json=[{"turma_id": t}]).status_code == 201
    virar = {"novo_semestre": "2027.1", "confirmacao": "2027.1"}
    assert adm.post("/admin/semestre/virar", json=virar).status_code == 400  # período aberto
    adm.post("/admin/periodo/fechar")
    assert adm.post("/admin/semestre/virar", json={**virar, "confirmacao": "x"}).status_code == 400
    assert al.post("/admin/semestre/virar", json=virar).status_code == 403
    antes = adm.get("/admin/semestre").json()["inscricoes"]
    r = adm.post("/admin/semestre/virar", json=virar)
    assert r.status_code == 200, r.text
    assert r.json()["arquivadas"] == antes >= 2
    assert os.path.getsize("backups/" + r.json()["backup"]) > 10000
    assert adm.post("/admin/semestre/virar", json=virar).status_code == 400  # não vira duas vezes
    res = adm.get("/admin/semestre").json()
    assert (res["turmas"], res["inscricoes"], len(res["aguardando_cr"])) == (0, 0, 3)
    assert res["arquivados"] == ["2026.2"]
    assert al.get("/alunos/eu/historico").json()[0]["semestre_letivo"] == "2026.2"
    assert al.get("/alunos/eu").json()["precisa_atualizar"] is True
    assert adm.get("/admin/estatisticas").json()["comprovantes_pendentes"] == 0

    csv = ("codigo;disciplina;semestre;turma;tipo;professor;horario;vagas;teorica\n"
           "ICSG03;Biofísica III A;2;01;P;Fulana;2M3;1;T01\nICSG03;Biofísica III A;2;T01;T;Fulana;2M12;88;\n"
           "MED999;Nova;5;01;T;;35M34;30;\n")
    ruim = csv + "MED999;Nova;5;02;X;;99Z;0;\n"
    r = adm.post("/admin/semestre/importar-turmas", json={"csv": ruim, "gravar": True}).json()
    assert len(r["erros"]) == 1 and "Linha 5" in r["erros"][0] and not r["gravado"]
    r = adm.post("/admin/semestre/importar-turmas", json={"csv": csv}).json()
    assert r["turmas"] == 3 and not r["gravado"]
    assert adm.get("/admin/semestre").json()["turmas"] == 0
    r = adm.post("/admin/semestre/importar-turmas", json={"csv": csv, "gravar": True}).json()
    assert r["gravado"] and r["disciplinas_novas"] == 1, r
    ts = {x["numero"]: x for x in turmas(al)}
    assert ts["01"]["turma_teorica_id"] == ts["T01"]["id"] and ts["01"]["horario"] == "Seg 08:50–09:40"

    adm.post("/admin/periodo/abrir")
    alvo = [{"turma_id": ts["01"]["id"]}]
    assert al.post("/inscricoes/221001", json=alvo).status_code == 400  # falta CR
    for c, m, cr in ((adm, "221000", 7.0), (al, "221001", 9.5)):
        assert c.post("/alunos/atualizar-cr", data={"cr": cr}, files=PDF).status_code == 200
        assert c.post(f"/inscricoes/{m}", json=alvo).status_code == 201
        assert adm.patch(f"/alunos/admin/{c.get('/alunos/eu').json()['id']}/validar").status_code == 200
    assert al.get("/inscricoes/221001").json()[0]["status"] == "alocado"  # CR novo decide
    assert adm.get("/inscricoes/221000").json()[0]["status"] == "fila"
    assert [x["matricula"] for x in adm.get("/escalonamento/lista").json()] == ["221001", "221000"]


Q = dict(area="Histologia", tema="Ovário", enunciado="Qual?", alternativas=["a", "b", "c"], correta=1, explicacao="porque")


def test_questoes(api):
    c = entrar(api, "221000")
    img = c.post("/questoes/imagem", files={"imagem": ("l.png", b"\x89PNG\r\n\x1a\nxx")}).json()["id"]
    q = c.post("/questoes", json={**Q, "imagem_id": img}).json()
    assert c.get("/questoes/treino").json() == []  # rascunho não entra
    assert c.put(f"/questoes/{q['id']}", json={**Q, "imagem_id": img, "publicada": True}).status_code == 200
    t = c.get("/questoes/treino").json()[0]
    assert "correta" not in t and "explicacao" not in t
    assert c.get(f"/conteudo/arquivos/{img}").status_code == 200
    assert entrar(api, "221001").get(f"/conteudo/arquivos/{img}").status_code == 403
    assert c.post(f"/questoes/{q['id']}/responder", json={"escolhida": 1}).json()["acertou"]
    assert not c.post(f"/questoes/{q['id']}/responder", json={"escolhida": 0}).json()["acertou"]
    assert c.get("/questoes/desempenho").json() == [{"area": "Histologia", "respondidas": 2, "acertos": 1}]
    assert c.post("/questoes", json={**Q, "correta": 3}).status_code == 422
    csv = "area,enunciado,a,b,c,correta,dificuldade,ano\nFarmaco,\"Com, vírgula\",x,y,z,C,Difícil,2024\n"
    assert c.post("/questoes/importar", json={"csv": csv + "Farmaco,E2,x,y,,C,,\n", "gravar": True}).json()["erros"]
    assert c.post("/questoes/importar", json={"csv": csv, "gravar": True}).json()["gravado"]
    assert c.get("/questoes", params={"busca": "vírgula"}).json()["itens"][0]["dificuldade"] == "dificil"
    assert c.get("/questoes/filtros").json() == {"Farmaco": [], "Histologia": ["Ovário"]}
    assert c.delete(f"/questoes/{q['id']}").status_code == 204
    assert c.get(f"/conteudo/arquivos/{img}").status_code == 404


def test_curso(api):
    c = entrar(api, "221000")
    assert c.post("/curso/roteiro-inicial").status_code == 201
    assert c.post("/curso/roteiro-inicial").status_code == 400
    s = c.get("/curso").json()
    aula = c.get(f"/curso/aulas/{s[0]['aulas'][0]['id']}").json()
    corpo = {**aula, "video_url": "https://youtu.be/abcdefghijk", "publicada": True,
             "exercicios": [{"enunciado": "?", "alternativas": ["a", "b"], "correta": 0}]}
    r = c.put(f"/curso/aulas/{aula['id']}", json=corpo)
    assert r.status_code == 200 and r.json()["video_id"] == "abcdefghijk"
    assert c.put(f"/curso/aulas/{aula['id']}", json={**corpo, "video_url": "https://evil.com/x"}).status_code == 422
    for _ in range(2):
        assert c.put(f"/curso/aulas/{aula['id']}/concluida").status_code == 204
    assert c.get("/curso").json()[0]["aulas"][0]["concluida"]
    r = c.post(f"/curso/aulas/{aula['id']}/arquivos", files={"arquivo": ("base.csv", b"a,b")})
    arq = r.json()["arquivos"][0]["id"]
    assert "attachment" in c.get(f"/conteudo/arquivos/{arq}").headers["content-disposition"]
    assert c.post(f"/curso/aulas/{aula['id']}/arquivos", files={"arquivo": ("x.html", b"a")}).status_code == 422
    assert c.delete(f"/curso/modulos/{s[0]['id']}").status_code == 400
    assert c.delete(f"/curso/aulas/{aula['id']}").status_code == 204
    assert c.get(f"/conteudo/arquivos/{arq}").status_code == 404


def test_calendario(api):
    adm, al = entrar(api, "221000"), entrar(api, "221001")
    datas = {e["titulo"]: (e["inicio"], e["fim"]) for e in al.get("/calendario").json()}
    assert datas["Matrícula web"] == ("2027-02-24", "2027-02-26")
    assert datas["Início do período letivo"][0] == "2027-03-15"
    # Segunda a sábado entre início e fim, menos os dias sem aula, dá os 100 dias letivos da SUPAC
    from datetime import date, timedelta
    sem = set()
    for e in al.get("/calendario").json():
        if e["tipo"] == "sem_aula":
            i, f = date.fromisoformat(e["inicio"]), date.fromisoformat(e["fim"])
            sem |= {i + timedelta(n) for n in range((f - i).days + 1)}
    todos = [date(2027, 3, 15) + timedelta(n) for n in range((date(2027, 7, 22) - date(2027, 3, 15)).days + 1)]
    assert len([d for d in todos if d.weekday() < 6 and d not in sem]) == 100
    novo = dict(semestre_letivo="2027.1", titulo="Prova", inicio="2027-04-05", fim="2027-04-05", tipo="turma")
    assert al.post("/calendario", json=novo).status_code == 403
    r = adm.post("/calendario", json=novo)
    assert r.status_code == 201
    assert adm.put(f"/calendario/{r.json()['id']}", json={**novo, "fim": "2027-04-01"}).status_code == 422
    assert adm.delete(f"/calendario/{r.json()['id']}").status_code == 204


def test_questoes_para_a_turma(api):
    import io, json, zipfile
    dono, al = entrar(api, "221000"), entrar(api, "221001")
    img = dono.post("/questoes/imagem", files={"imagem": ("l.png", b"\x89PNG\r\n\x1a\nxx")}).json()["id"]
    pub = dono.post("/questoes", json={**Q, "imagem_id": img, "publicada": True}).json()["id"]
    rasc = dono.post("/questoes", json={**Q, "area": "Secreta", "enunciado": "Rascunho"}).json()["id"]
    dono.post("/curso/roteiro-inicial")
    mat = dono.post("/curso/aulas/1/arquivos", files={"arquivo": ("b.csv", b"a")}).json()["arquivos"][0]["id"]

    assert al.get("/questoes/acesso").json() == {"liberado": False, "disponivel": False}
    assert al.get("/questoes/treino").status_code == 403
    assert al.put("/questoes/acesso", json={"liberado": True}).status_code == 403
    assert dono.put("/questoes/acesso", json={"liberado": True}).status_code == 200

    assert [q["id"] for q in al.get("/questoes/treino").json()] == [pub]
    assert "Secreta" not in al.get("/questoes/filtros").json()
    assert al.post(f"/questoes/{rasc}/responder", json={"escolhida": 0}).status_code == 404
    assert al.post(f"/questoes/{pub}/responder", json={"escolhida": 1}).json()["acertou"]
    assert al.get(f"/conteudo/arquivos/{img}").status_code == 200
    assert al.get(f"/conteudo/arquivos/{mat}").status_code == 404
    for r in ("/questoes", "/questoes/feedback", "/questoes/exportar", "/curso"):
        assert al.get(r).status_code == 403, r
    assert al.post("/questoes", json=Q).status_code == 403
    assert al.put(f"/questoes/{pub}", json=Q).status_code == 403
    assert al.delete(f"/questoes/{pub}").status_code == 403
    assert al.post("/questoes/importar", json={"csv": "x"}).status_code == 403

    assert al.post("/questoes/feedback", json={"questao_id": pub, "tipo": "gabarito"}).status_code == 201
    assert al.post("/questoes/feedback", json={"questao_id": rasc, "tipo": "gabarito"}).status_code == 404
    assert al.post("/questoes/feedback", json={"tipo": "plataforma", "texto": " "}).status_code == 422
    assert al.post("/questoes/feedback", json={"tipo": "plataforma", "texto": "Gostei"}).status_code == 201
    f = dono.get("/questoes/feedback").json()
    assert len(f) == 2 and f[1]["questao"]["id"] == pub
    assert dono.patch(f"/questoes/feedback/{f[1]['id']}", json={"resolvido": True}).status_code == 204

    z = zipfile.ZipFile(io.BytesIO(dono.get("/questoes/exportar").content))
    texto = z.read("banco.json").decode()
    banco = json.loads(texto)
    assert len(banco["questoes"]) == 2 and len(banco["feedback"]) == 2
    assert banco["questoes"][0]["imagem"] in z.namelist() and banco["questoes"][0]["acertos"] == 1
    assert "221001" not in texto and "Aluno 1" not in texto

    dono.put("/questoes/acesso", json={"liberado": False})
    assert al.get("/questoes/treino").status_code == 403
    assert dono.get("/questoes/treino").status_code == 200
    assert dono.delete(f"/questoes/{pub}").status_code == 204
