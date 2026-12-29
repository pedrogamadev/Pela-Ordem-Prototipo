# Pela Ordem: guia para quem mexe no código

Simulador de Tribunal do Júri. Produto no `README.md`, arquitetura em `docs/ARQUITETURA.md`, ordem de construção em `docs/EXECUCAO.md`.

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm install` | Instala o monorepo (Node 24, pnpm 10) |
| `pnpm verificar` | Biome → tsc → Vitest → validar-casos. O CI roda isso e o build do `apps/web` |
| `pnpm tela` | Jogo no navegador, com servidor local em memória. Usa a IA de `LLM_PROVEDOR` (`apps/api/.env`); sem ele, IA gravada. Aceita `--ia real`, `--ia fake` e `--velocidade N`. O painel técnico fica em `/painel`: custo, chamadas de IA, gabarito e troca da IA |
| `pnpm formatar` | Biome com correção |
| `pnpm validar-casos` | Zod + checagens dos casos em `cases/` |

## Regras

- O código controla o fluxo. A IA só gera falas. O `engine` é TypeScript puro: sem `Date.now()`, `Math.random()`, rede ou APIs do Node.
- Quem importa quem está em `docs/ARQUITETURA.md`, seção 3. Um teste de arquitetura falha se a regra quebrar.
- Nenhum SDK de IA fora de `apps/api/src/llm/provedores/`.
- Cada regra do rito tem teste com o artigo da lei no nome.
- Nunca enfraqueça, pule ou apague um teste.
- Commits em PT-BR, Conventional Commits.
- LF em código e configuração, CRLF em `.md` (`.gitattributes` cuida disso).
- O repositório é público: nada de chave, `.env` ou caminho local da máquina em arquivo versionado.
