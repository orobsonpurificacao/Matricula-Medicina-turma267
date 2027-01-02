from fastapi import FastAPI
from app.database import engine, init_db
from app.routers import simulador, alunos, disciplinas, inscricoes, admin, escalonamento, alocacao, semestre, questoes, curso, calendario

app = FastAPI(
    title="Sistema de Matrícula",
    description="Escalonamento de disciplinas por Coeficiente de Rendimento",
    version="1.0.0",
)

# Sem CORS de propósito: o site e a API estão no mesmo domínio (/api), e o
# login é por cookie — nenhum outro site precisa chamar esta API.

app.include_router(alunos.router)
app.include_router(disciplinas.router)
app.include_router(inscricoes.router)
app.include_router(admin.router)
app.include_router(escalonamento.router)
app.include_router(alocacao.router)
app.include_router(semestre.router)
app.include_router(questoes.router)
app.include_router(curso.router)
app.include_router(calendario.router)
app.include_router(simulador.router)



@app.on_event("startup")
def startup():
    init_db()


@app.on_event("shutdown")
def shutdown():
    # Fecha as conexões pra o SQLite gravar tudo no arquivo principal.
    engine.dispose()


@app.get("/", tags=["Health"])
def root():
    return {"status": "ok", "docs": "/docs"}
