# Publicar esta versão na VPS

Faça com o período de inscrição fechado. Todos precisarão entrar de novo uma vez.

## 1. Conferir se a produção é igual ao GitHub

Na pasta do projeto na VPS:

    git status --short
    git diff

Se aparecer alteração em `app/` ou `frontend/src/`, **pare**: há código em
produção que não está no GitHub. Faça commit dela antes de aplicar o patch.

## 2. Backup do banco

O SQLite pode ter dados recentes fora do arquivo principal (modo WAL).
Este comando junta tudo e faz uma cópia, com o container ainda ligado:

    docker exec matricula267-api python -c "import sqlite3; o=sqlite3.connect('matricula.db'); d=sqlite3.connect('uploads/antes.db'); o.backup(d); d.close(); print(o.execute('PRAGMA wal_checkpoint(TRUNCATE)').fetchone())"
    mv uploads/antes.db ~/matricula-antes.db
    ls -lh ~/matricula-antes.db

O resultado deve começar com `(0,`. Tire o arquivo de `uploads/` na mesma hora,
como acima: na versão antiga essa pasta é pública.

## 3. Aplicar

    git checkout -b semestre-questoes-curso
    git am -3 semestre-questoes-curso.patch

## 4. Definir quem vê o banco de questões e o curso

No arquivo `.env`, ao lado do `docker-compose.yml`, com a sua matrícula:

    CONTEUDO_MATRICULAS=SUA_MATRICULA

A conta também precisa ser administradora. Sem essa linha, ninguém vê as telas.

## 5. Subir

    docker compose up -d --build
    docker logs --tail 30 matricula267-api
    cd frontend && npm ci && npm run build
    cp -r /var/www/matricula267/dist ~/dist-antes
    cp -r dist/* /var/www/matricula267/dist/

Se não houver Node na VPS, gere o build no seu computador e envie com
`scp -P 22022 -r dist/* root@143.95.223.21:/var/www/matricula267/dist/`.
Para anexos de até 25 MB, o bloco do site precisa de
`client_max_body_size 26m;` (depois: `nginx -t && systemctl reload nginx`).

## 6. Virar o semestre

Painel → Semestre letivo: encerrar 2026.2, importar as turmas e editar os
avisos. Depois, no painel, abrir o período.

## 7. Abrir o Banco de Questões

Banco de Questões → Cadastro: publicar as questões. Depois, em Acesso, abrir
para a turma. No mesmo lugar dá para fechar e baixar o banco completo.

## Voltar atrás

    docker compose down
    cp ~/matricula-antes.db matricula.db
    git checkout main
    docker compose up -d --build
    cp -r ~/dist-antes/* /var/www/matricula267/dist/

O backup feito pela virada fica em `backups/`.
