# Gestão ADM Reforço

Sistema de gestão administrativa e financeira para escolas de reforço escolar: alunos, mensalidades, contratos, agenda semanal, relatórios (Excel e PDF) e configurações.

**Stack:** Node.js + Express (API REST) · SQLite (banco embutido, sem instalar nada) · HTML/CSS/JavaScript puro no frontend · login com JWT.

## Como rodar (Windows)

1. Instale o **Node.js 22 LTS ou superior**: https://nodejs.org (só isso).
2. Dê dois cliques em **`iniciar.bat`**. Ele instala as dependências (se precisar), sobe o sistema e abre o navegador.

Ou pelo terminal:

```bash
npm install     # só na primeira vez
npm start       # http://localhost:3000
```

**Primeiro acesso:** usuário `admin` · senha `admin123`. O sistema avisa para trocar a senha em *Configurações*.

O banco é criado sozinho em `database/gestao.db` na primeira execução (as tabelas estão em `database/schema.sql`). Não precisa de MySQL.

## Configuração opcional

Copie `.env.example` para `.env` para mudar porta, usuário/senha inicial etc. Para acessar do celular na mesma rede Wi-Fi, use `HOST=0.0.0.0` e abra `http://IP-DO-COMPUTADOR:3000`.

## Módulos

| Tela | O que faz |
|---|---|
| Dashboard | Alunos ativos, recebido/a receber/atrasado, gráfico de 6 meses, aulas de hoje, vencimentos, inadimplentes, aniversariantes |
| Alunos | Cadastro, ficha, dias/horários de aula, inativar/reativar (não exclui quem tem pagamentos) |
| Financeiro | Gera as mensalidades do mês, registra pagamento, desfaz, cancela, cobrança avulsa e botão de cobrança por WhatsApp. **Atraso é automático** (pendente + vencida) |
| Contratos | Cria contrato numerado, gera mensalidades, encerra e imprime/salva em PDF |
| Agenda | Semana em colunas, cria aulas, marca realizada/faltou/cancelada e gera a semana a partir dos horários dos alunos |
| Relatórios | Financeiro, mensalidades, pagamentos, alunos e inadimplência; exporta **.xlsx** e imprime em **PDF** |
| Configurações | Dados da escola, conta, troca de senha e **backup** do banco |

## Estrutura

```
server.js            ponto de entrada
src/                 backend (app, db, auth, utils, routes/)
database/schema.sql  tabelas do banco
public/              telas (HTML), css/ e js/
tests/               teste automático da API  ->  npm test
iniciar.bat          atalho para Windows
```

## Observações

- **Backup:** *Configurações → Baixar backup*. Para restaurar, feche o sistema e substitua `database/gestao.db` pelo arquivo salvo.
- **PDF:** em *Relatórios* e no contrato, use "Imprimir / PDF" e escolha "Salvar como PDF" no navegador.
- **Contrato:** é um modelo básico e editável (cláusulas adicionais em Configurações). Peça para um profissional revisar antes de usar.
- **Mensalidade e pagamento** ficam na mesma tabela (`mensalidades`), evitando dados duplicados.
- Esta versão **não importa** dados do banco MySQL antigo.
