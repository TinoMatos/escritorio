# escritório

Um painel ao vivo para o [Claude Code](https://claude.com/claude-code). Enquanto o Claude trabalha, você vê:

- **Aba Claude:** um cérebro de circuitos no centro e uma "mesa" por ferramenta (Terminal, Leitura, Edição, Skill, Web, MCP, Agentes, Modelos) que acende quando é usada, com estatísticas de respostas e tokens e uma **linha do tempo** animada das ações.
- **Aba Skills:** todas as skills agrupadas por origem e todos os servidores MCP, com contagem de ferramentas, custo estimado em tokens e detalhe ao clicar.
- **Aba Agentes:** a equipe unidps desenhada em linhas finas, o líder no centro ligado aos especialistas (front-end, back-end, banco de dados, DevOps, QA e segurança), cada um com revisor e testador. Quem está trabalhando acende e a luz corre pela linha.
- **Equipe unidps embutida:** os agentes vêm na pasta `agents/` e aparecem como `escritorio:unidps`, `escritorio:unidps-backend` e assim por diante.
- **Roteador de modelo:** troca sozinho o modelo entre **Haiku, Sonnet e Opus** conforme a dificuldade da tarefa: tarefas simples vão para o Haiku (mais barato e rápido), as médias para o Sonnet e as pesadas ou complexas para o Opus. Assim você gasta menos tokens sem escolher o modelo à mão.

## Instalar

No Claude Code:

```
/plugin marketplace add TinoMatos/escritorio
/plugin install escritorio@mods-tino
```

Reinicie o Claude Code e abra o painel "Claude" (plugin escritório).

## Requisitos

- Claude Code com suporte a plugins de interface (mods).
- Os agentes da equipe citam a base de conhecimento local do autor; em outra máquina eles funcionam, mas sem essa base.

## Desenvolvimento

O código está em `hooks/register.tsx`, com testes em `hooks/register.test.tsx`. Valide com:

```
claude plugin validate .
```

## Licença

[MIT](LICENSE)
