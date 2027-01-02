from sqlalchemy import (
    Column, Integer, String, Float, Boolean, ForeignKey,
    Date, DateTime, Enum, Text, JSON
)
from sqlalchemy.orm import relationship, declarative_base
from datetime import datetime
import enum
import os

Base = declarative_base()


class StatusInscricao(str, enum.Enum):
    pendente = "pendente"
    alocado = "alocado"
    fila = "fila"
    alternativa_pendente = "alternativa_pendente"


class Aluno(Base):
    __tablename__ = "alunos"
    id = Column(Integer, primary_key=True)
    matricula = Column(String(20), unique=True, nullable=False, index=True)
    nome = Column(String(100), nullable=False)
    email = Column(String(100), unique=True, nullable=False)
    cr = Column(Float, nullable=False)
    senha_hash = Column(String(200), nullable=False)
    comprovante_path = Column(String(255), nullable=True)
    validado = Column(Boolean, default=False)
    recusado = Column(Boolean, default=False)
    motivo_recusa = Column(String(255), nullable=True)
    validado_por = Column(String(150), nullable=True)
    validado_em = Column(DateTime, nullable=True)
    is_admin = Column(Boolean, default=False, nullable=False)
    prioridade = Column(Boolean, default=False, nullable=False)
    ordem_prioridade = Column(Integer, nullable=True)
    motivo_prioridade = Column(String(255), nullable=True)
    # Ligado na virada de semestre: precisa informar o CR novo e mandar o histórico.
    precisa_atualizar = Column(Boolean, default=False, nullable=False)
    criado_em = Column(DateTime, default=datetime.utcnow)
    inscricoes = relationship("Inscricao", back_populates="aluno")

    @property
    def pode_conteudo(self) -> bool:
        """Dono do banco de questões e do curso (variável CONTEUDO_MATRICULAS)."""
        donos = {m.strip() for m in os.getenv("CONTEUDO_MATRICULAS", "").split(",") if m.strip()}
        return bool(self.is_admin) and self.matricula in donos


class Sessao(Base):
    __tablename__ = "sessoes"
    id = Column(Integer, primary_key=True)
    token_hash = Column(String(64), unique=True, nullable=False, index=True)
    aluno_id = Column(Integer, ForeignKey("alunos.id"), nullable=False, index=True)
    expira_em = Column(DateTime, nullable=False)
    criado_em = Column(DateTime, default=datetime.utcnow)


class PeriodoInscricao(Base):
    """Singleton (sempre 1 linha, id=1). Controla se alunos podem se inscrever,
    se a tela de escalonamento está liberada, e se a tela de alocação está
    liberada pra consulta."""
    __tablename__ = "periodo_inscricao"
    id = Column(Integer, primary_key=True, default=1)
    aberto = Column(Boolean, default=False, nullable=False)
    escalonamento_liberado = Column(Boolean, default=False, nullable=False)
    alocacao_liberada = Column(Boolean, default=False, nullable=False)
    semestre_letivo = Column(String(10), default="2026.2", nullable=False)
    aviso_titulo = Column(String(200), nullable=True)
    aviso_texto = Column(String(500), nullable=True)
    prazo_inscricao = Column(String(100), nullable=True)
    atualizado_em = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Disciplina(Base):
    __tablename__ = "disciplinas"
    id = Column(Integer, primary_key=True)
    codigo = Column(String(20), unique=True, nullable=False)
    nome = Column(String(150), nullable=False)
    semestre = Column(Integer, nullable=False, default=0)
    creditos = Column(Integer, nullable=False, default=0)
    descricao = Column(Text, nullable=True)
    pre_requisitos = Column(Text, nullable=True)
    turmas = relationship("Turma", back_populates="disciplina")


class Turma(Base):
    __tablename__ = "turmas"
    id = Column(Integer, primary_key=True)
    disciplina_id = Column(Integer, ForeignKey("disciplinas.id"), nullable=False)
    numero = Column(String(10), nullable=False, default="01")
    tipo = Column(String(1), nullable=False, default="T")
    professor = Column(String(200), nullable=False)
    horario = Column(String(200), nullable=False)
    sala = Column(String(50), nullable=True)
    vagas = Column(Integer, nullable=False)
    vagas_ocupadas = Column(Integer, default=0)
    vagas_reservadas = Column(Integer, default=0, nullable=False)
    turma_teorica_id = Column(Integer, ForeignKey("turmas.id"), nullable=True)
    disciplina = relationship("Disciplina", back_populates="turmas")
    inscricoes = relationship("Inscricao", back_populates="turma")
    reservas = relationship("ReservaVaga", back_populates="turma", cascade="all, delete-orphan")


class ReservaVaga(Base):
    """
    Vaga reservada pelo admin pra um estudante que NÃO tem cadastro no
    sistema (ex: repetindo a disciplina, vindo de turma anterior). Não é
    um Aluno de verdade — só um registro com um texto livre (o que o
    admin escrever, ex: "Turma 265") e uma posição (1º, 2º, 3º entre as
    reservas), pra aparecer como linha de verdade na tela de alocação,
    ocupando a vaga visualmente.
    """
    __tablename__ = "reservas_vaga"
    id = Column(Integer, primary_key=True)
    turma_id = Column(Integer, ForeignKey("turmas.id"), nullable=False)
    referencia = Column(String(255), nullable=False)
    posicao = Column(Integer, nullable=False)
    criado_em = Column(DateTime, default=datetime.utcnow)
    turma = relationship("Turma", back_populates="reservas")

    @property
    def vagas_disponiveis(self):
        return self.vagas - self.vagas_ocupadas


class Inscricao(Base):
    __tablename__ = "inscricoes"
    id = Column(Integer, primary_key=True)
    aluno_id = Column(Integer, ForeignKey("alunos.id"), nullable=False)
    turma_id = Column(Integer, ForeignKey("turmas.id"), nullable=False)
    prioridade = Column(Integer, nullable=False, default=1)
    status = Column(Enum(StatusInscricao), default=StatusInscricao.pendente)
    criado_em = Column(DateTime, default=datetime.utcnow)
    atualizado_em = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    aluno = relationship("Aluno", back_populates="inscricoes")
    turma = relationship("Turma", back_populates="inscricoes")


class HistoricoMatricula(Base):
    """Cópia das inscrições de um semestre já encerrado. Não depende de turmas,
    que são apagadas na virada."""
    __tablename__ = "historico_matriculas"
    id = Column(Integer, primary_key=True)
    semestre_letivo = Column(String(10), nullable=False, index=True)
    aluno_id = Column(Integer, ForeignKey("alunos.id"), nullable=False, index=True)
    cr = Column(Float, nullable=False)
    disciplina_codigo = Column(String(20), nullable=False)
    disciplina_nome = Column(String(150), nullable=False)
    turma_numero = Column(String(10), nullable=False)
    turma_tipo = Column(String(1), nullable=False)
    professor = Column(String(200), nullable=False)
    horario = Column(String(200), nullable=False)
    status = Column(String(30), nullable=False)
    arquivado_em = Column(DateTime, default=datetime.utcnow)


class Arquivo(Base):
    """Imagem de questão ou material de aula. Fica fora da pasta pública."""
    __tablename__ = "arquivos"
    id = Column(Integer, primary_key=True)
    nome = Column(String(255), nullable=False)
    caminho = Column(String(255), nullable=False)
    tamanho = Column(Integer, nullable=False)
    aula_id = Column(Integer, ForeignKey("aulas.id"), nullable=True, index=True)


class Questao(Base):
    __tablename__ = "questoes"
    id = Column(Integer, primary_key=True)
    area = Column(String(100), nullable=False, index=True)
    tema = Column(String(150), nullable=False, default="")
    dificuldade = Column(String(10), nullable=False, default="media")
    enunciado = Column(Text, nullable=False)
    alternativas = Column(JSON, nullable=False)
    correta = Column(Integer, nullable=False)
    explicacao = Column(Text, nullable=False, default="")
    fonte = Column(String(255), nullable=False, default="")
    ano = Column(Integer, nullable=True)
    direitos = Column(String(20), nullable=False, default="verificar")
    imagem_id = Column(Integer, ForeignKey("arquivos.id"), nullable=True)
    publicada = Column(Boolean, nullable=False, default=False)
    criado_em = Column(DateTime, default=datetime.utcnow)
    atualizado_em = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class RespostaQuestao(Base):
    __tablename__ = "respostas_questoes"
    id = Column(Integer, primary_key=True)
    questao_id = Column(Integer, ForeignKey("questoes.id"), nullable=False, index=True)
    aluno_id = Column(Integer, ForeignKey("alunos.id"), nullable=False, index=True)
    escolhida = Column(Integer, nullable=False)
    acertou = Column(Boolean, nullable=False)
    criado_em = Column(DateTime, default=datetime.utcnow)


class Modulo(Base):
    __tablename__ = "modulos"
    id = Column(Integer, primary_key=True)
    titulo = Column(String(200), nullable=False)
    descricao = Column(Text, nullable=False, default="")
    ordem = Column(Integer, nullable=False, default=0)
    aulas = relationship("Aula", back_populates="modulo", order_by="Aula.ordem, Aula.id", cascade="all, delete-orphan")


class Aula(Base):
    __tablename__ = "aulas"
    id = Column(Integer, primary_key=True)
    modulo_id = Column(Integer, ForeignKey("modulos.id"), nullable=False, index=True)
    titulo = Column(String(200), nullable=False)
    ordem = Column(Integer, nullable=False, default=0)
    conteudo = Column(Text, nullable=False, default="")
    video_url = Column(String(300), nullable=False, default="")
    exercicios = Column(JSON, nullable=False, default=list)
    publicada = Column(Boolean, nullable=False, default=False)
    modulo = relationship("Modulo", back_populates="aulas")
    arquivos = relationship("Arquivo", order_by="Arquivo.id")


class ProgressoAula(Base):
    __tablename__ = "progresso_aulas"
    aula_id = Column(Integer, ForeignKey("aulas.id"), primary_key=True)
    aluno_id = Column(Integer, ForeignKey("alunos.id"), primary_key=True)
    concluida_em = Column(DateTime, default=datetime.utcnow)


class EventoCalendario(Base):
    """Calendário acadêmico. Começa com as datas oficiais e o admin edita na tela."""
    __tablename__ = "eventos_calendario"
    id = Column(Integer, primary_key=True)
    semestre_letivo = Column(String(10), nullable=False, index=True)
    titulo = Column(String(200), nullable=False)
    inicio = Column(Date, nullable=False)
    fim = Column(Date, nullable=False)
    tipo = Column(String(10), nullable=False)


class ModuloSite(Base):
    """Liga e desliga partes do site para os alunos. O dono do conteúdo sempre vê."""
    __tablename__ = "modulos_site"
    nome = Column(String(30), primary_key=True)
    liberado = Column(Boolean, nullable=False, default=False)


class OfertaSimulador(Base):
    """Turmas do semestre no simulador de grade, lidas do PDF do SIGAA. Uma linha só."""
    __tablename__ = "oferta_simulador"
    id = Column(Integer, primary_key=True)
    dados = Column(Text, nullable=False)
    atualizado_em = Column(DateTime, default=datetime.utcnow)


class FeedbackQuestoes(Base):
    """Sem questao_id, o comentário é sobre a plataforma."""
    __tablename__ = "feedback_questoes"
    id = Column(Integer, primary_key=True)
    questao_id = Column(Integer, ForeignKey("questoes.id"), nullable=True, index=True)
    aluno_id = Column(Integer, ForeignKey("alunos.id"), nullable=False)
    tipo = Column(String(20), nullable=False)
    texto = Column(Text, nullable=False, default="")
    resolvido = Column(Boolean, nullable=False, default=False)
    criado_em = Column(DateTime, default=datetime.utcnow)
    questao = relationship("Questao")
    aluno = relationship("Aluno")
