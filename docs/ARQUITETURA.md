# 🏗️ Arquitetura do protótipo

> [!NOTE]
> O [README](../README.md) explica o produto. Este documento explica como o código é montado na fase 1.
> A ordem de construção, o escopo e o que ficou para depois estão em [EXECUCAO.md](EXECUCAO.md).
>
> Decisões fechadas em 10/12/2026.

## 📑 Sumário

1. [Visão geral](#1-visão-geral)
2. [Decisões](#2-decisões)
3. [Pacotes e pastas](#3-pacotes-e-pastas)
4. [Motor do rito](#4-motor-do-rito)
5. [Fluxo de uma ação](#5-fluxo-de-uma-ação)
6. [Fala do promotor: segmentos e ritmo](#6-fala-do-promotor-segmentos-e-ritmo)
7. [O que vai para o navegador](#7-o-que-vai-para-o-navegador)
8. [Camada de IA trocável](#8-camada-de-ia-trocável)
9. [Agentes e o que cada um devolve](#9-agentes-e-o-que-cada-um-devolve)
10. [Jurados](#10-jurados)
11. [Voz de entrada](#11-voz-de-entrada)
12. [Banco da fase 1](#12-banco-da-fase-1)
13. [Identidade do teste](#13-identidade-do-teste)
14. [Deploy e ambiente](#14-deploy-e-ambiente)
15. [Testes e qualidade](#15-testes-e-qualidade)

---

## 1. Visão geral

```mermaid
flowchart TB
    subgraph WEB["apps/web · React + Vite"]
        direction LR
        MIC["Voz de entrada<br/>porta ReconhecimentoDeVoz"]
        UI["Plenário em texto<br/>ata, autos, cronômetro"]
        ST["Store da partida<br/>evolve() do engine"]
    end

    subgraph API["apps/api · Fastify"]
        HTTP["HTTP<br/>comandos + SSE"]
        FILA["Sessões<br/>fila por partida"]
        ORQ["Orquestrador<br/>ritmo da fala e timers"]
        AG["Agentes<br/>contexto isolado"]
        PORTA["Porta de IA<br/>perfis, custo, limites"]
    end

    subgraph PKG["packages · TS puro, importado por web e api"]
        direction LR
        CT["contracts<br/>schemas Zod"]
        EN["engine<br/>decide + evolve"]
    end

    CASOS[("cases/*.json<br/>versionado no git")]
    PG[("PostgreSQL<br/>sessões e ata")]
    PROV["Provedores de IA<br/>Anthropic hoje"]

    MIC --> UI
    UI -->|"REST: comandos"| HTTP
    HTTP -->|"SSE: eventos públicos"| ST
    ST --> UI
    HTTP --> FILA
    FILA --> PG
    FILA --> ORQ
    ORQ --> AG
    CASOS --> AG
    AG --> PORTA
    PORTA --> PROV

    classDef code fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef data fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    classDef ai fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class MIC,UI,ST,HTTP,FILA,ORQ,CT,EN code
    class CASOS,PG data
    class AG,PORTA,PROV ai
```

| Cor | Significado |
|---|---|
| 🟪 Roxo | Código determinístico |
| 🟩 Verde | Dados |
| 🟧 Laranja | IA |

**Princípios:**

| Princípio | Na prática |
|---|---|
| O código controla o fluxo | O `engine` decide quem fala e o que vale. A IA só gera a fala |
| O que é falso vem do roteiro | O promotor escreve com um marcador e o orquestrador troca pela frase cadastrada |
| A ata é a fonte da verdade | O estado da partida é sempre `eventos.reduce(evolve)` |
| O navegador só vê o que é público | Cada evento tem uma versão interna e uma pública |
| Nenhum SDK de IA fora dos adaptadores | Os agentes só conhecem a `LlmPorta`. Trocar modelo ou provedor não mexe neles |
| O tempo é do servidor | O `engine` recebe `agora` como parâmetro. O front só desenha a contagem |

---

## 2. Decisões

| # | Decisão | Alternativa descartada | Motivo |
|:-:|---|---|---|
| D1 | Node 24 LTS | Node 20 | A linha 20 saiu de suporte em 30/04/2026 |
| D2 | pnpm workspaces | Turborepo, Nx | São 4 pacotes. Não precisa de orquestrador de build |
| D3 | Fastify + `fastify-type-provider-zod` | Express | A borda HTTP valida com os mesmos schemas Zod do resto |
| D4 | REST para comandos + SSE para eventos | WebSocket, Socket.IO | É single-player. O `seq` da ata vira o `id` do SSE e a reconexão com `Last-Event-ID` sai de graça |
| D5 | Ata como event log + `decide` / `evolve` | Estado mutável numa tabela | Replay, auditoria da nota e testes sem banco |
| D6 | Caso em JSON no git | Caso normalizado no banco | O admin de cadastro só existe na fase 2 |
| D7 | Prisma 7 + `@prisma/adapter-pg` | Prisma 8 | O 8 ainda é release candidate |
| D8 | Porta de IA própria + adaptadores | SDK chamado direto nos agentes, LangChain | Trocar modelo, provedor ou API sem mexer nos agentes |
| D9 | Saída estruturada + validação Zod | JSON pedido só no prompt | Resposta sempre no formato. Onde o provedor não tiver, cai no Zod + 1 nova tentativa |
| D10 | Voz de entrada no navegador, atrás de uma porta | Só texto | Defesa digitada treina digitação, não oratória |
| D11 | Convite por código | Login, usuário anônimo | Sem identidade, a métrica "voltou em 7 dias" não existe |
| D12 | Avaliador síncrono no fim da partida | Batch API | O aluno quer a nota na hora. Na escala do teste, o desconto do lote não paga a espera |
| D13 | Jurados: 1 chamada Haiku com um JSON para cada um dos 7 | 7 chamadas | Custo e latência. Quem apura os votos é o `engine` |
| D14 | Interrogatório, réplica e tréplica desligados no rito do protótipo | Tudo jogável na fase 1 | Escopo. Continuam no motor e nos testes. Ver [EXECUCAO.md](EXECUCAO.md#fazer-quando-possível) |
| D15 | Uma instância. Fila e timers em memória | Redis, BullMQ | Basta para 10 alunos. Ao subir, a API recarrega as sessões ativas do banco |

---

## 3. Pacotes e pastas

```text
pela-ordem-prototype/
├── apps/
│   ├── web/
│   │   ├── public/personagens/    ilustrações: comum/ (promotores, juízes, defesa) e uma pasta por caso
│   │   └── src/
│   │       ├── features/
│   │       │   ├── convite/       entrada pelo código (M6)
│   │       │   ├── casos/         catálogo, casos em breve e página do caso com a escolha do nível
│   │       │   ├── prologo/       a história do caso em cenas censuradas, entre o catálogo e a dificuldade
│   │       │   ├── aviso/         a capa dos autos com o aviso de ficção, entre a conversa e os autos
│   │       │   ├── conversa/      cena com o cliente antes dos autos: falas, perguntas e cenários em SVG
│   │       │   ├── autos/         leitura dos autos em tela cheia e na coluna do plenário, linha do tempo, quem é quem e grifos
│   │       │   ├── plenario/      cena, abas da ata e dos autos, cronômetro, vez de quem, botões
│   │       │   └── veredito/      quesitos, nota, bastidores, replay em lista
│   │       ├── sessao/            store Zustand + evolve(), ações possíveis, cronômetro, cena, expressões, prólogo, conversa, linha do tempo, frases, citação, consulta
│   │       ├── painel/            painel técnico: só no `pnpm tela`, fora do build (entrada em painel.html)
│   │       ├── voz/               porta ReconhecimentoDeVoz + adaptador Web Speech (M6)
│   │       └── lib/               PortaDoServidor (HTTP + SSE), som (Web Audio), utilidades
│   └── api/
│       ├── prisma/                schema.prisma + migrations
│       ├── prisma.config.ts
│       └── src/
│           ├── http/              rotas finas: validam e delegam
│           ├── sessoes/           fila por partida: decide → grava → publica
│           ├── orquestrador/      ritmo da fala, timers, quem chamar
│           ├── agentes/           montador de contexto por papel, prompts, schemas de saída
│           ├── llm/               porta, serviço, perfis, preços, provedores, interruptor, histórico de custo
│           ├── casos/             carrega e valida cases/*.json na subida
│           ├── avaliacao/         pontos do roteiro + avaliador
│           └── convites/          código → token
├── packages/
│   ├── contracts/                 Zod: CasePack, Comando, EventoInterno, EventoPublico, FalaAgente, VotosDoJuri, formatos HTTP. O painel sai por contracts/painel
│   └── engine/                    RITO_JURI, decide, evolve, quesitos, pontos, projeção pública
├── cases/
│   ├── 01-bar-da-esquina/
│   │   └── caso.json
│   └── 02-vigia-da-fabrica/
│       └── caso.json
├── arte/
│   └── personagens/               originais das ilustrações e como criar novas (README.md)
├── scripts/
│   ├── validar-casos.ts           Zod + checagens (roda no CI)
│   ├── gerar-convites.ts
│   ├── jogar-no-terminal.ts       partida inteira sem tela
│   ├── tela.ts                    pnpm tela: servidor local + Vite num comando só
│   ├── servidor-local.ts          PROVISÓRIO: HTTP e SSE em memória, até a API do M5
│   ├── painel/                    rotas do painel técnico, ligadas pelo `pnpm tela`
│   └── evals/                     bateria das 10 situações (manual, gasta crédito)
└── docs/
```

**Quem pode importar quem:**

| Pacote | Pode importar | Não pode importar |
|---|---|---|
| `contracts` | `zod` | Nada do projeto |
| `engine` | `contracts` | APIs do Node, IA, Prisma, `Date.now()`, `Math.random()` |
| `apps/api` | `contracts`, `engine` | `apps/web` |
| `apps/web` | `contracts`, `engine` | `apps/api`, `scripts` |
| `apps/api/src/agentes` | `llm/porta.ts` | Qualquer SDK de IA |
| `apps/api/src/llm/provedores/*` | O SDK do próprio provedor | `agentes`, `sessoes` |

Em `apps/web`, só `src/lib` usa `fetch` e `EventSource`, e só `src/painel` conhece os formatos do painel. Um teste de arquitetura varre o código e falha se alguma regra quebrar.

**Ilustrações dos personagens.** Quem pode voltar em outro caso fica em `comum/`, e o caso aponta para ele por id. Réu, vítima, testemunha e jurado ficam na pasta do caso:

| Personagem | Caminho dentro de `/personagens/` | Emoções |
|---|---|---|
| Promotor | `comum/promotores/<personagens.promotor.id>/<emocao>.webp` | As 4 |
| Juiz | `comum/juizes/<personagens.juiz.id>/neutro.webp` | Neutro |
| Defesa (aluno) | `comum/defesa/neutro.webp` | Neutro |
| Réu | `<casoId>/reu/neutro.webp` | Neutro |
| Vítima, se já foi desenhada | `<casoId>/vitima/neutro.webp` | Neutro |
| Testemunha | `<casoId>/testemunhas/<testemunhaId>/<emocao>.webp` | As 4 |
| Jurado | `<casoId>/jurados/J1.webp` a `J7.webp` | Uma por jurado |

Só `apps/web/src/lib/personagens.ts` conhece essa estrutura. O id serve para achar a imagem e não entra em nenhum prompt. Nome, cargo, estilo e estratégia continuam no `caso.json`. Um teste confere se cada caso tem todas as imagens. A vítima só é cobrada quando a pessoa dos autos tem `figura: "VITIMA"`; sem isso, a tela mostra as iniciais.

**Cargo.** `personagens.juiz.cargo` é "Juiz" ou "Juíza", e `personagens.promotor.cargo` é "Promotor" ou "Promotora". O cadastro reprova o caso em que o cargo é diferente do `quem` da pessoa dos autos com a mesma `figura`. Duas regras evitam supor o gênero de alguém:

- Rótulo de pessoa usa o cargo: a figura, o cartaz, a ata, o veredito e o terminal. Quem preside aparece na cena e no cartaz como "Presidente do júri".
- Frase de instrução não tem gênero: "A acusação está com a palavra". Não existe função que escolhe artigo. A etiqueta de emoção é um substantivo: "irritação", e não "irritado".

`PROMOTOR`, `JUIZ`, `promotores/`, `juizes/` e o perfil `promotor` são nomes técnicos e não mudam com o caso. O painel técnico também usa os nomes de papel.

**Servidor local (provisório).** `scripts/servidor-local.ts` só escuta em `127.0.0.1`, guarda as partidas na memória e usa o mesmo orquestrador e a mesma porta de IA do terminal. As rotas e os formatos são um subconjunto do contrato do M5, em `packages/contracts/src/http.ts`. A tela conhece só a interface `PortaDoServidor`, então trocar de servidor no M6 é trocar uma implementação.

**Painel técnico.** `pnpm tela` também serve `/painel`, para acompanhar a partida aberta no jogo em outro monitor: custo, chamadas de IA ao vivo com o prompt e a resposta, ata interna, gabarito e problemas. Ele também troca a IA de cada papel, pula fase e simula falha da IA gravada.

| Regra | Por quê |
|---|---|
| O servidor manda sempre o retrato inteiro (`RetratoDoPainel`), a cada mudança e no máximo a cada 5 s | Quem reconecta não precisa do que perdeu, e a tela não guarda estado |
| Segue a última partida com o jogo conectado ou, sem nenhuma, a última criada | Não precisa escolher partida |
| As rotas `/painel` só existem se `criarServidorLocal` receber a opção `painel` | Elas mostram o que o aluno não pode ver |
| `vite build` só empacota o `index.html` | O painel não vai para produção. Um teste do pacote confere |
| Pular fase usa o comando `ENCERRAR_FALA`, de quem está com a palavra | Vale a regra do rito: com a testemunha respondendo ou uma intervenção pendente, é recusado |

---

## 4. Motor do rito

O `engine` é TypeScript puro. Nada de rede, banco, relógio ou sorteio lá dentro: o tempo entra como parâmetro e o sorteio usa a semente gravada na sessão.

```ts
// packages/engine/src/index.ts
export function estadoInicial(inicio: InicioSessao): Estado;
export function decide(estado: Estado, cmd: Comando, ctx: { agora: number }): Resultado<Evento[], ErroDeRito>;
export function evolve(estado: Estado, ev: Evento): Estado;
export function projetarPublico(ev: EventoInterno, estado: Estado): EventoPublico | null;
export function apurarQuesitos(votos: VotosDoJuri, semente: number): Apuracao;
```

- `decide` recebe um comando e devolve os eventos que ele gera, ou um `ErroDeRito` (por exemplo, pedir pela ordem na própria fala).
- `evolve` aplica um evento ao estado. O mesmo `evolve` roda na API, no navegador e no replay.
- `projetarPublico` decide o que de cada evento pode ir para o navegador (seção 7).

**O rito do protótipo** é o rito completo com três fases desligadas, e tem versão própria gravada na partida:

```ts
// packages/engine/src/rito-prototipo.ts
export const RITO_PROTOTIPO = desligarFases(RITO_JURI, ['INTERROGATORIO', 'REPLICA', 'TREPLICA'], {
  versao: 'juri-prototipo@1',
});
```

Quando uma fase voltar, sai uma nova versão (`juri-prototipo@2`) e as partidas antigas continuam reproduzindo do jeito que foram jogadas.

**Comandos:**

| Comando | Quem envia | Exemplo |
|---|---|---|
| `INICIAR_SESSAO` | Aluno | Caso 01, nível Médio |
| `PERGUNTAR` | Aluno | Pergunta à testemunha na inquirição |
| `PEDIR_INTERVENCAO` | Aluno | Pela ordem ou protesto em ata, com a linha contestada. A fala da acusação para na hora |
| `FUNDAMENTAR_INTERVENCAO` | Aluno | A explicação do pedido, dentro do prazo |
| `FALAR` | Aluno | Defesa |
| `ENCERRAR_FALA` | Aluno | Termina a inquirição ou a defesa antes do tempo |
| `REGISTRAR_SEGMENTO` | Orquestrador | Uma frase do promotor ou da testemunha |
| `CONCLUIR_FALA` | Orquestrador | O promotor disse a última linha. Abre a contagem para a última contestação |
| `REGISTRAR_DECISAO` | Orquestrador | O juiz deferiu ou indeferiu. Só depois da fundamentação ou do vencimento do prazo |
| `REGISTRAR_VOTOS` | Orquestrador | O JSON dos 7 jurados |
| `EXPIRAR_TEMPO` | Timer | Fim do prazo da fase |
| `EXPIRAR_FUNDAMENTACAO` | Timer | Fim do prazo da explicação. Indefere pelo código e devolve a palavra à acusação |

A IA nunca escreve na ata direto. O orquestrador transforma a resposta dela num comando do sistema, que passa pelo mesmo `decide`.

**O que o aluno pode enviar** fica num schema próprio, `ComandoDoAlunoSchema` (`packages/contracts/src/comandos.ts`), e é com ele que a API valida o corpo do HTTP: `PERGUNTAR`, `PEDIR_INTERVENCAO`, `FUNDAMENTAR_INTERVENCAO`, `FALAR` e `ENCERRAR_MINHA_FALA`. O último não escolhe o participante: `paraComandoDoMotor` o traduz para `ENCERRAR_FALA` da defesa. `REGISTRAR_*`, `EXPIRAR_*`, `CONCLUIR_FALA` e `INICIAR_SESSAO` são recusados. A sessão começa pela rota própria, que preenche o hash do caso, a semente e a versão do rito.

**Intervenção em dois passos.** O pedido pausa a fala; a explicação vem depois. Se os dois viessem juntos, o promotor continuaria falando enquanto o aluno explica, e a fase poderia acabar antes do envio.

| Regra | Como funciona |
|---|---|
| Prazo da fundamentação (`NIVEIS.segundosParaFundamentar`) | 🟢 Fácil 60 s · 🟡 Médio 45 s · 🔴 Difícil 30 s. Vai no evento público, para o cronômetro da tela |
| O que pode ser fundamentado | Só a intervenção pendente, uma vez, dentro do prazo |
| Texto ainda no campo quando o prazo acaba | A tela o envia sozinha 1,5 s antes, em tempo real, uma vez só. Vale para a explicação e para a defesa. Se o servidor recusar, a tela mostra o texto ao aluno (`apps/web/src/sessao/rascunho.ts`) |
| Prazo vencido sem explicação | `INDEFERIDA`, com fala fixa do juiz e `avaliadoPor: 'CODIGO'`. A fala é retomada e nenhum ponto é tirado. A linha conta como já contestada com aquele instrumento |
| Pontos | Só com fundamentação |
| Tempo da pausa | Não consome o prazo da acusação: a retomada empurra o prazo da fase |
| Fim da acusação | Depois da última linha, a defesa tem 10 s de jogo para contestar (`Rito.segundosParaUltimaContestacao`). A intervenção pausa essa contagem, e a decisão a reabre inteira. O prazo da fase é o limite. A fase não encerra com intervenção pendente |

**Eventos principais:**

| Evento | Vai para o navegador? |
|---|---|
| `SESSAO_INICIADA`, `FASE_INICIADA` (com o prazo), `PALAVRA_CONCEDIDA` | Sim |
| `SEGMENTO_FALADO` (autor, texto, emoção, alegações) | Sim, sem as alegações |
| `PERGUNTA_FEITA`, `FALA_DO_ALUNO` | Sim, sem as métricas da fala |
| `INTERVENCAO_PEDIDA` (instrumento, linha e prazo da fundamentação) | Sim |
| `INTERVENCAO_FUNDAMENTADA` (a explicação) | Sim, sem as métricas da fala |
| `FALA_PAUSADA`, `FALA_RETOMADA`, `TEMPO_ESGOTADO` | Sim |
| `FALA_CONCLUIDA` (quem terminou e até quando dá para contestar) | Sim |
| `INTERVENCAO_DECIDIDA` (decisão e fala do juiz) | Sim, sem a avaliação da correção |
| `PONTOS_CONCEDIDOS` | Só depois do veredito |
| `VOTOS_REGISTRADOS` | Não |
| `VOTO_ABERTO`, `VEREDITO_PROFERIDO` | Sim |
| `BASTIDORES_LIBERADOS` | Sim, depois do veredito |

**Testes:** cada regra do rito tem um teste com o artigo no nome, no formato "dado estes eventos, quando este comando, então estes eventos".

```ts
it('art. 483: encerra o quesito no 4º voto', () => { /* ... */ });
it('art. 478, II: protesto contra uso do silêncio do réu pontua quando a linha é a armadilha plantada', () => { /* ... */ });
it('pela ordem não vale na própria fala', () => { /* ... */ });
```

---

## 5. Fluxo de uma ação

```mermaid
sequenceDiagram
    autonumber
    actor A as Aluno
    participant W as Web
    participant H as HTTP
    participant F as Fila da sessão
    participant E as Engine
    participant DB as Postgres
    participant O as Orquestrador

    A->>W: pede a palavra na linha 14
    W->>H: POST /sessoes/ID/comandos
    H->>F: enfileira
    F->>DB: carrega os eventos da sessão
    F->>E: decide(estado, comando, agora)
    E-->>F: eventos novos ou ErroDeRito
    F->>DB: INSERT dos eventos com seq único
    F-->>W: SSE com a projeção pública
    F->>O: avisa os eventos novos
    O->>O: reage: para a fala e agenda o prazo da explicação
    Note over A,O: a explicação faz o mesmo caminho
    O->>O: reage: cancela o prazo e chama o juiz
    O->>F: comando do sistema com a decisão
```

| Regra | Por quê |
|---|---|
| Uma fila por sessão, um comando por vez | O timer e o clique do aluno podem chegar no mesmo instante |
| `(session_id, seq)` único no banco | Se duas escritas competirem, uma falha em vez de embaralhar a ata |
| Todo comando do aluno leva um `comandoId` (UUID gerado no navegador) | Se o POST for repetido por falha de rede, o servidor devolve o resultado anterior em vez de registrar duas vezes |
| O estado fica em cache na memória e é reconstruído do banco quando falta | A API pode reiniciar no meio de uma partida |
| Timers são prazos gravados no estado | Na subida, a API recalcula os prazos pendentes e reagenda: o da fase (`prazoEm`), o da fundamentação (`prazoFundamentacaoEm` da intervenção pendente) e o da última contestação (`encerraEm`) |

**SSE:**

- O `id` de cada mensagem é o `seq` do evento. Se a conexão cair, o navegador reconecta com `Last-Event-ID` e recebe só o que faltou.
- O `EventSource` nativo não manda cabeçalho de autenticação. O front usa `fetch` com stream (`@microsoft/fetch-event-source`) e envia o token no `Authorization`.
- Mensagem `hora` (relógio e velocidade do servidor) ao conectar e a cada 15 s. Acerta o cronômetro, impede proxy de fechar a conexão parada e serve de sinal de vida: depois de 35 s sem nada, a tela reconecta. Comentário de SSE não serve para isso, porque o navegador não o entrega à página.

---

## 6. Fala do promotor: segmentos e ritmo

Se a IA devolve o discurso inteiro em 3 segundos, não existe "durante a fala do promotor", e o pela ordem perde o sentido. Por isso a fala é liberada aos poucos.

1. O promotor gera a fala em stream, um segmento por vez: `{ texto, emocao }`.
2. Onde o roteiro manda distorcer um fato ou usar um argumento proibido, o promotor escreve só o marcador (`{{T1}}`).
3. O orquestrador troca o marcador pela frase cadastrada no roteiro. Se o marcador não aparecer exatamente uma vez, o orquestrador insere a frase numa posição padrão e registra o desvio no `LlmCall`.
4. Cada segmento vira uma linha da ata (`SEGMENTO_FALADO`), liberada no ritmo da fala.
5. A frase da armadilha é um segmento próprio, então a linha já nasce ligada aos fatos que ela distorce. Não tem adivinhação na hora de pontuar.

**Por que o marcador:** se o promotor recebesse a frase pronta para "encaixar", a IA poderia parafrasear, suavizar ou até corrigir a mentira. Aí a nota deixa de ser determinística.

**O que muda de caso para caso** na fala fica no `caso.json`, em `personagens.promotor.roteiroDaFala`. O prompt só traz as regras comuns:

| Campo | O que é | Como o prompt usa |
|---|---|---|
| `motivo` | Por que o réu teria feito aquilo | Desenvolve na parte do motivo |
| `pedido` | O que a acusação pede | Fecha a fala com ele, e nada além |
| `temasReservados` | Os assuntos das frases plantadas | Não entra neles fora do marcador, para não contradizer nem entregar a distorção |

Silêncio do réu, pronúncia, algemas, antecedentes e documento fora dos autos são proibidos em todo caso, então ficam no prompt.

**O ritmo** fica na configuração do nível, porque também é dificuldade: falar mais devagar dá mais tempo para perceber.

| Nível | Palavras por minuto |
|---|:---:|
| 🟢 Fácil | 130 |
| 🟡 Médio | 150 |
| 🔴 Difícil | 170 |

```mermaid
sequenceDiagram
    autonumber
    actor A as Aluno
    participant W as Web
    participant O as Orquestrador
    participant P as Promotor (IA)
    participant J as Juiz (IA)
    participant DB as Ata

    O->>P: autos + ata resumida + estratégia + marcador T1
    P-->>O: segmentos com texto e emoção, em stream
    O->>O: troca o marcador T1 pela frase do roteiro
    loop no ritmo da fala
        O->>DB: grava o segmento como linha da ata
        O-->>W: SSE com a linha
    end
    A->>W: marca a linha de T1
    W->>O: PEDIR_INTERVENCAO PELA_ORDEM com a linha
    O->>DB: INTERVENCAO_PEDIDA e FALA_PAUSADA
    O-->>W: SSE com o prazo da explicação
    O->>O: para a fala do promotor e agenda o prazo
    alt explica dentro do prazo
        A->>W: fala ou digita a explicação
        W->>O: FUNDAMENTAR_INTERVENCAO com a transcrição
        O->>DB: INTERVENCAO_FUNDAMENTADA
        O->>O: a linha tem alegação plantada? sim, F7 e F8
        O->>J: fatos F7 e F8 + transcrição do aluno
        J-->>O: motivo, se a correção está certa, decisão e fala
        O->>DB: INTERVENCAO_DECIDIDA, pontos e FALA_RETOMADA
    else o prazo vence
        O->>O: EXPIRAR_FUNDAMENTACAO
        O->>DB: INTERVENCAO_DECIDIDA (indeferida pelo código) e FALA_RETOMADA
    end
    O-->>W: SSE com a decisão do juiz
    O->>O: retoma a fala do promotor de onde parou
```

O orquestrador só chama o juiz (IA) quando o código não resolve sozinho: pela ordem numa linha com distorção plantada. Protesto em ata, instrumento errado e linha sem distorção são decididos pelo código.

Se o prazo da fase acabar com segmentos sobrando, a fala é cortada e a ata registra `TEMPO_ESGOTADO`. Se o stream já tiver acabado e houver intervenção pendente, a fase espera a decisão. Dita a última linha, a ata registra `FALA_CONCLUIDA` e a fase só encerra quando passa a janela da última contestação. Todos os prazos usam o relógio injetado (`Relogio`), nunca `Date.now()`.

---

## 7. O que vai para o navegador

Se o evento que chega ao navegador traz `distorcida: true`, o aluno abre o DevTools e tira 10. Por isso o `contracts` define dois formatos para cada evento: `EventoInterno`, que vai para o banco, e `EventoPublico`, que vai pela rede.

| Dado | No banco | No navegador |
|---|:---:|:---:|
| Texto e emoção de cada fala | ✅ | ✅ |
| Alegações da fala (qual fato, se é distorcida, qual armadilha) | ✅ | ❌ |
| Destaque da linha no nível Fácil | ✅ | ✅ só a flag `destacar`, sem dizer o porquê |
| Se a correção do aluno estava certa | ✅ | Só depois do veredito |
| Votos dos jurados | ✅ | Só os abertos, até o 4º de cada quesito |
| Opinião de cada jurado | ✅ | Só nos Bastidores, depois do veredito |
| Nome dos personagens, o cargo do juiz e do promotor, e o id que acha a ilustração dos dois e da testemunha | No JSON do caso | ✅ `CasoDoAluno.personagens` |
| Prólogo: as cenas censuradas e o id da testemunha | No JSON do caso | ✅ depois do clique no caso. O documento de origem de cada cena não vai |
| Conversa com o cliente | No JSON do caso | ✅ antes do plenário. Nenhum agente recebe |
| Quem é citado nos autos e os horários que cada documento diz | No JSON do caso | ✅ só dos documentos do nível |
| Perfil, estilo e estratégia dos personagens, perfil e viés dos jurados | No JSON do caso | ❌ nunca |
| Verdade, roteiro, segredos das testemunhas | No JSON do caso | ❌ nunca |
| Tokens e custo | ✅ | ❌ nunca |

O painel técnico (seção 3) é a única exceção: mostra tudo isso, só na máquina de quem roda `pnpm tela`. As rotas do aluno não mudam com ele ligado.

Um teste gera todos os eventos possíveis do caso 01 e falha se alguma projeção pública tiver uma chave proibida.

**Cartaz do caso.** `CasoResumo.personagens` traz só o réu, o promotor e o juiz. A testemunha e os jurados aparecem depois da escolha. `CasoResumo.niveis` diz quantos documentos cada nível tem, para o cartão da dificuldade mostrar o número.

**Prólogo.** As cenas vêm de `GET /casos/:id/prologo`, e não da lista de casos, porque levam o id que acha a ilustração da testemunha. Elas passam antes de o aluno escolher o nível, então só mostram o que consta em documentos de todos os níveis: o cadastro confere a hora, o dia e o nível do documento de cada cena, e reprova o texto que traz o nome de alguém. Se a rota falhar, a tela abre direto a dificuldade.

**Aviso de ficção.** Aparece uma vez por partida. No `localStorage` fica só que ele já foi aceito neste navegador: da segunda partida em diante, a capa entra pronta, sem animação, com o mesmo texto e o mesmo botão. O foco começa no título, para um Enter a mais na conversa não aceitar o aviso.

**Som.** `apps/web/src/lib/som.ts` cria tudo com Web Audio, sem arquivo. Quem liga é o clique no caso, porque o navegador não toca nada antes de um gesto. Cada quadro diz quais efeitos toca, em `features/prologo/Quadros.tsx`.

**Casos em breve.** A lista fica na tela, em `apps/web/src/features/casos/em-breve.ts`, e não vem do servidor. Em `cases/` só entra caso completo: o servidor e o `validar-casos` recusam o resto.

**Linha do tempo dos autos.** Sai de `horarios`, em cada documento, e nunca de `verdade.linhaDoTempo`, que é o gabarito. A tela só mostra os horários dos documentos que o aluno já abriu. O cadastro reprova um horário cujo texto não esteja no documento.

**Grifos e citações.** A unidade é a frase, separada pela tela em `apps/web/src/sessao/trechos.ts`. O grifo é só um id (`D11:1`), guardado no `sessionStorage` com os documentos lidos: o servidor não recebe. A citação vira texto no campo de fala, com o título completo e a data do documento, porque é por eles que a testemunha e o juiz reconhecem a prova.

**Expressão dos personagens.** Quem escolhe é a tela, em `apps/web/src/sessao/expressoes.ts`, a partir do que já é público. A ilustração e a etiqueta de texto usam o mesmo resultado. Promotor e testemunha mostram a emoção da fala que está no balão. Sem fala, ou com a testemunha pensando, ficam no neutro. Juiz, réu e defesa ficam sempre no neutro.

O promotor também reage à contestação do aluno. É só visual: não existe na ata, nas regras nem no contrato, e a primeira linha que valer ganha.

| Momento | Expressão do promotor |
|---|---|
| Fala pausada por uma intervenção | `irritado` |
| Decisão `DEFERIDA` à vista na cena | `nervoso` |
| Decisão `INDEFERIDA` à vista na cena | `confiante` |
| Fora disso | A da fala no balão |

---

## 8. Camada de IA trocável

Objetivo: trocar o modelo de um agente, colocar outro provedor ou outra API mexendo em configuração e, no máximo, num arquivo novo. Os agentes nunca sabem quem está respondendo.

```mermaid
flowchart LR
    AG["Agentes<br/>promotor, testemunha,<br/>juiz, jurados, avaliador"] --> PORTA["LlmPorta<br/>gerarObjeto, gerarSegmentos"]
    PORTA --> SVC["LlmServico<br/>perfil, saída estruturada,<br/>retry, reserva, custo, limites"]
    SVC --> AN["provedores/anthropic"]
    SVC -.-> OA["provedores/openai"]
    SVC -.-> GO["provedores/google"]
    SVC --> FK["provedores/fake<br/>testes e terminal"]
    SVC --> LOG[("LlmCall")]

    classDef ai fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    classDef code fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef data fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    class AG,AN,OA,GO ai
    class PORTA,SVC,FK code
    class LOG data
```

Linha tracejada: provedor que entra quando precisar.

### 8.1 A porta: o único contrato que os agentes conhecem

```ts
// apps/api/src/llm/porta.ts
import type { z } from 'zod';
import type { Nivel } from '@pela-ordem/contracts';

export type PerfilId = 'promotor' | 'testemunha' | 'juiz' | 'jurados' | 'avaliador';

export type PedidoLlm<S extends z.ZodTypeAny> = {
  perfil: PerfilId;
  nivel: Nivel;
  promptVersao: string;        // ex.: 'promotor.v1'
  sistemaEstavel: string;      // regras + visão do caso daquele papel: vai para o cache
  sistemaVariavel?: string;    // o que muda a cada chamada
  mensagens: { papel: 'usuario' | 'assistente'; texto: string }[];
  saida: S;                    // schema Zod da resposta (ou de cada segmento)
  sessaoId?: string;
};

export type RespostaLlm<T> = {
  dado: T;
  modelo: string;              // 'anthropic:claude-haiku-5-5'
  uso: { entrada: number; saida: number; cacheLeitura: number; cacheEscrita: number };
  latenciaMs: number;
  custoUsd: number;
};

export interface LlmPorta {
  gerarObjeto<S extends z.ZodTypeAny>(p: PedidoLlm<S>): Promise<RespostaLlm<z.infer<S>>>;
  gerarSegmentos<S extends z.ZodTypeAny>(p: PedidoLlm<S>): AsyncIterable<z.infer<S>>;
}
```

Como um agente usa:

```ts
// apps/api/src/agentes/testemunha.ts: nenhum import de SDK
const resposta = await llm.gerarObjeto({
  perfil: 'testemunha',
  nivel: sessao.nivel,
  promptVersao: 'testemunha.v1',
  sistemaEstavel: montarVisaoDaTestemunha(caso, testemunhaId), // só o que ela sabe
  mensagens: ataComoMensagens(estado, pergunta),
  saida: FalaAgenteSchema,
  sessaoId: sessao.id,
});
```

### 8.2 O adaptador: o que cada provedor implementa

```ts
// apps/api/src/llm/provedores/tipos.ts
export type Capacidades = {
  saidaEstruturada: boolean;   // schema nativo no provedor
  cacheExplicito: boolean;     // dá para marcar o bloco estável
  streaming: boolean;
  tokensParaPensar?: number;   // folga somada ao maxTokens quando o pensamento conta no mesmo limite
};

export type RequisicaoNormalizada = {
  modelo: string;              // só o nome, sem o prefixo do provedor
  temperatura: number;
  maxTokens: number;
  sistemaEstavel: string;
  sistemaVariavel?: string;
  mensagens: { papel: 'usuario' | 'assistente'; texto: string }[];
  jsonSchema?: Record<string, unknown>; // gerado a partir do Zod pelo serviço
  cache: boolean;              // marca o bloco estável (perfil com cache e provedor com cache explícito)
  timeoutMs: number;
};

export type RespostaBruta = {
  texto: string;
  uso: { entrada: number; saida: number; cacheLeitura: number; cacheEscrita: number };
  parada: MotivoParada;        // 'fim' | 'max_tokens' | 'schema' | 'outro'
};

// `uso` sai antes do primeiro texto, com a entrada: é o custo conhecido se o stream cair ou for cancelado.
// O stream inteiro termina com um único `fim`, com o uso final.
export type PedacoStream =
  | { tipo: 'uso'; uso: RespostaBruta['uso'] }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'fim'; uso: RespostaBruta['uso']; parada: MotivoParada };

export interface ProvedorLlm {
  readonly id: 'anthropic' | 'openai' | 'google' | 'fake';
  readonly capacidades: Capacidades;
  gerar(req: RequisicaoNormalizada): Promise<RespostaBruta>;
  stream(req: RequisicaoNormalizada): AsyncIterable<PedacoStream>;
}
```

O `LlmServico` compensa o que o provedor não tem:

| Capacidade | Se o provedor tem | Se não tem |
|---|---|---|
| Saída estruturada | Usa a nativa (na Anthropic, `output_config.format`; no Gemini, `responseJsonSchema`) | Pede JSON no prompt, valida com Zod e tenta mais 1 vez |
| Cache explícito | Marca o `sistemaEstavel` para cache | Ignora. O bloco estável vai primeiro de qualquer jeito, o que ajuda o cache automático de quem tiver |
| Streaming | Stream em segmentos (uma linha JSON por segmento, cada uma validada) | Gera inteiro e fatia por frase |

**Streaming em NDJSON, sem saída estruturada nativa.** `gerarSegmentos` não usa o schema nativo do provedor: o prompt pede um objeto JSON por linha (`{"texto": "...", "emocao": "..."}`). O adaptador só entrega o texto em pedaços; o serviço monta as linhas, valida cada uma com Zod e libera o segmento assim que a linha fecha. Linha inválida é descartada e contada no `LlmCall`.

| Falha no stream | O que acontece |
|---|---|
| Erro ou timeout antes do 1º segmento válido | Mais 1 tentativa no mesmo modelo (2, se o provedor disser quanto esperar), depois o modelo `reserva` do perfil |
| Erro depois de segmentos já liberados | Não repete, porque a ata não volta atrás. O orquestrador encerra a fala com uma frase fixa de fechamento, o marcador que faltar entra na posição padrão e o erro fica no `LlmCall` |
| Resposta cortada por `max_tokens` | Mesma regra da queda: a fala fecha com a frase fixa. O `LlmCall` fica com `motivoParada: 'max_tokens'` e `sucesso: false` |
| Queda ou cancelamento no meio | O custo entra no `LlmCall` e no orçamento: entrada informada pelo provedor, saída estimada pelo texto recebido (`usoParcial: true`) |
| Menos segmentos que o pedido | Não é erro: a fala termina como veio |

### 8.3 Perfis: trocar modelo é mudar uma linha

**`LLM_PROVEDOR` escolhe a IA do sistema inteiro.** Os perfis não dizem o provedor, só a categoria do modelo. Cada provedor diz qual é o modelo de cada categoria:

| `LLM_PROVEDOR` | `forte` | `rapido` | Chave |
|---|---|---|---|
| `anthropic` | Sonnet 5.5 | Haiku 5.5 | `ANTHROPIC_API_KEY` |
| `google` | Gemini 3.8 Flash | Gemini 3.5 Flash-Lite | `GEMINI_API_KEY` |

No Google, só o avaliador usa o modelo forte (`fortePara`, em `resolucao.ts`): na camada gratuita ele aceita 20 pedidos por dia, contra 500 do rápido. Nos jurados ele entra só como reserva.

Sem `LLM_PROVEDOR`, `pnpm tela` e `pnpm jogar` usam as respostas gravadas. Com `--ia real` ou `pnpm eval`, vale `anthropic`. Só a chave da IA escolhida é exigida.

> [!WARNING]
> Na camada gratuita do Gemini, o Google usa o conteúdo enviado para melhorar os produtos dele. Serve para casos fictícios, nunca para documento de processo real.

```ts
// apps/api/src/llm/perfis.ts
export const PERFIS = {
  promotor: {
    modelo: 'forte',
    porNivel: { FACIL: 'rapido' },
    reserva: 'rapido',  // se o principal falhar depois dos retries; sai do mesmo provedor
    temperatura: 0.7, maxTokens: 2000, timeoutMs: 30_000, cache: false,
  },
  testemunha: { modelo: 'rapido', temperatura: 0.6, maxTokens: 400,  timeoutMs: 15_000, cache: true },
  juiz:       { modelo: 'rapido', temperatura: 0.2, maxTokens: 300,  timeoutMs: 15_000, cache: true },
  jurados:    { modelo: 'rapido', reserva: 'forte', temperatura: 0.8, maxTokens: 1800, timeoutMs: 30_000, cache: false },
  avaliador:  { modelo: 'forte', reserva: 'rapido', temperatura: 0.2, maxTokens: 2000, timeoutMs: 60_000, cache: false },
} satisfies Record<PerfilId, ConfigPerfil>;
```

**Cache só onde há releitura.** O campo `cache` marca o bloco estável para cache. Fica ligado na testemunha e no juiz, chamados várias vezes na mesma partida. Fica desligado no promotor, nos jurados e no avaliador, chamados uma vez por partida: neles a escrita de cache custa mais que a entrada normal e nunca é lida. O bloco estável não é enchido para alcançar o tamanho mínimo de cache do modelo.

**Ordem de resolução do modelo:** variável de ambiente (`LLM_PROMOTOR=provedor:modelo`) → `porNivel` → `modelo`. O que sair como categoria vira o modelo do `LLM_PROVEDOR`. Um `provedor:modelo` explícito prende o papel àquele modelo.

**Interruptor.** No `pnpm tela`, `criarLlmAlternavel` monta a IA real e a gravada no mesmo serviço, com o mesmo registro e o mesmo orçamento, e `InterruptorDeIa` diz qual delas cada papel usa. A troca, feita no painel, vale na próxima chamada: a que está em curso termina onde começou. Sem a chave da IA real, o jogo abre com a gravada e o painel diz o que falta. `--ia` e `LLM_PROVEDOR` só decidem como o jogo começa.

**IA gravada por caso.** A regra de cada papel é uma só e fica em `provedores/fake/respostas.ts`. As falas ficam em `provedores/fake/falas/<id do caso>.ts`. O provedor acha o caso pelo nome do réu ou da testemunha no texto da requisição e, sem nenhum dos dois, usa o caso 01. Um teste falha se um caso de `cases/` não tiver falas gravadas.

**Preços** ficam numa tabela à parte, usada para gravar o custo de cada chamada:

```ts
// apps/api/src/llm/precos.ts: US$ por 1M tokens (dez/2026), prompts de até 100 mil tokens
export const PRECOS: Record<string, Preco> = {
  'anthropic:claude-haiku-5-5':  { entrada: 0.10, saida: 0.50,  cacheLeitura: 0.01, cacheEscrita: 0.125 },
  'anthropic:claude-sonnet-5-5': { entrada: 2.00, saida: 10.00, cacheLeitura: 0.10, cacheEscrita: 2.50 },
  'anthropic:claude-sonnet-5-6': { entrada: 2.00, saida: 10.00, cacheLeitura: 0.10, cacheEscrita: 2.50 },
  'google:gemini-3.8-flash':      { entrada: 1.50, saida: 7.50,  cacheLeitura: 0.15, cacheEscrita: 1.50 },
  'google:gemini-3.5-flash-lite': { entrada: 0.30, saida: 2.50,  cacheLeitura: 0.03, cacheEscrita: 0.30 },
};
```

O código não sabe se a chave do Gemini é da camada gratuita. Nela nada é cobrado, e o custo mostrado é o que a mesma partida custaria na camada paga.

**Pensamento estendido.** O jogo pede resposta rápida, então o adaptador desliga o pensamento onde dá: `disabled` no Haiku 5.5 e `between_tools` no Sonnet 5.5. O Sonnet 5.6 não deixa desligar (as duas formas dão 400): ele roda com `output_config.effort: 'low'`, e o pensamento conta no `maxTokens` e é cobrado como saída.

No Gemini também não dá para desligar: o 3.8 Flash roda em `LOW` e o 3.5 Flash-Lite em `MINIMAL`. Como o pensamento conta no limite de saída, o adaptador soma uma folga de 4096 tokens ao `maxTokens` do perfil, e a estimativa que protege o orçamento conta essa folga.

A escrita de cache (5 min) é cobrada à parte e entra no custo. Acima de 100 mil tokens de entrada o Haiku 5.5 cobra outra faixa; nenhuma chamada do jogo chega perto, então essa faixa não é modelada, e uma chamada que passar disso é registrada como erro no `LlmCall`, com o uso real.

Na subida, a API confere cada perfil resolvido: provedor registrado, chave presente e preço cadastrado. Se faltar algo, ela não sobe. Ninguém roda modelo sem saber quanto custa.

### 8.4 Receitas

| Quero... | Mexo em... |
|---|---|
| Trocar a IA do sistema inteiro | `LLM_PROVEDOR` no ambiente, com a chave dela |
| Trocar o modelo do promotor | Uma linha em `perfis.ts`, ou `LLM_PROMOTOR` no ambiente sem deploy de código |
| Usar um modelo diferente por nível | `porNivel` do perfil |
| Comparar dois modelos antes de trocar | `pnpm eval --perfil promotor=provedor:modelo` na bateria das 10 situações |
| Colocar um provedor novo | Uma pasta em `provedores/`, os modelos e a chave em `PROVEDORES_CONHECIDOS` (`resolucao.ts`), uma linha em `CRIADORES` (`fabrica.ts`), os preços, e rodar a suíte de contrato |
| Colocar um caso novo | `cases/<id>/caso.json`, as falas em `provedores/fake/falas/`, as ilustrações e a capa em `Capas.tsx` |
| Mudar um prompt | Arquivo novo, como `prompts/promotor.v4.md`, e `promptVersao` no agente. O antigo fica para comparar |
| Ter plano B se o provedor cair | Campo `reserva` no perfil |

### 8.5 O que fica registrado

- Cada chamada grava um `LlmCall`: perfil, provedor, modelo, versão do prompt, tokens (entrada, saída, cache), latência, tempo até o primeiro texto (no stream), custo, erro e motivo do bloqueio.
- A sessão grava em `configIa` os perfis resolvidos e as versões de prompt no início da partida. Um replay antigo sempre diz com que modelo foi jogado.
- Até o M5, cada chamada real também vira uma linha em `.dados/custos-da-ia.jsonl`, fora do git: data, origem (jogo ou evals), papel, modelo, tokens e custo, nunca o texto. É daí que sai o gasto do dia.
- O texto dos prompts e das respostas fica só na memória, das últimas 200 chamadas, e só no `pnpm tela`.

### 8.6 Limites

| Limite | Valor inicial | Onde |
|---|---|---|
| Chamadas por partida | 60 | `LlmServico` |
| Partidas por testador por dia | 5 | Rota de iniciar sessão |
| Orçamento diário da API | US$ 5 | `LlmServico`. Até o M5, `OrcamentoDiario` soma o histórico em arquivo: reabrir o jogo não zera, e a virada do dia zera. Estourado, a IA gravada continua. A bateria de evals usa só o `--limite-usd`, mas o gasto dela conta no dia do jogo |
| Pedidos por minuto, por modelo | Flash-Lite 15, 3.8 Flash 5 (camada gratuita, 28/12/2026) | `FilaPorModelo` (`llm/fila.ts`): o excedente espera a vez |
| Retry | 2 tentativas com espera crescente, em 429, 5xx e timeout. No Gemini, espera o que o Google pedir no 429 por minuto e 4 s no 503 | `LlmServico` |
| 429 da cota do dia | Não repete: vai direto para a reserva. A cota volta à meia-noite do horário do Pacífico | `LlmServico` |
| Limite de gasto | Ligado no Console da Anthropic | Fora do código |

### 8.7 O mesmo padrão fora do texto

| Porta | Hoje | Depois |
|---|---|---|
| `LlmPorta` (api) | Anthropic e Google | Qualquer provedor com adaptador |
| `ReconhecimentoDeVoz` (web) | Web Speech API do navegador | Transcrição no servidor |
| `SinteseDeVoz` (web) | Não existe na fase 1 | Voz do navegador ou TTS pago |

---

## 9. Agentes e o que cada um devolve

| Agente | Perfil padrão | Quando é chamado | Recebe | Devolve |
|---|---|---|---|---|
| Promotor | Sonnet 5.5 (Haiku no Fácil) | Início da acusação | Autos, ata resumida, estratégia, motivo, pedido, temas reservados, marcadores do roteiro | Segmentos `{ texto, emocao }` em stream |
| Testemunha | Haiku 5.5 | Cada pergunta da inquirição | Depoimentos dela, o que viu e esconde, quando cede, ata | `{ fala, emocao }` |
| Juiz | Haiku 5.5 | Cada intervenção do aluno | Rito, fatos ligados à linha contestada, transcrição | `{ motivo, correcaoCerta, decisao, fala }` |
| Jurados | Haiku 5.5, 1 chamada | Fim da defesa | Ata pública e os 7 perfis | Um voto e uma opinião para cada jurado (seção 10) |
| Avaliador | Sonnet 5.5 | Depois do veredito | Ata completa, pontos do roteiro, rubrica | Rubrica preenchida e comentários por linha da ata |

Cada prompt fica em `apps/api/src/agentes/prompts/<agente>.v<n>.md`. O bloco estável (regras do papel + visão do caso) vem primeiro para aproveitar o cache. A ata vem depois.

| Agente | Versão em uso |
|---|---|
| Promotor | `promotor.v3` |
| Testemunha | `testemunha.v2` |
| Juiz | `juiz.v4` |
| Jurados | `jurados.v3` |
| Avaliador | `avaliador.v2` |

**Nenhum prompt supõe o gênero de quem acusa ou preside.** O promotor e o juiz recebem o nome com o cargo ("Dra. Celina Rocha, Promotora.") e falam de si no gênero dele. Na ata em texto, os autores são "Acusação" e "Presidência". Um teste falha se um prompt em uso tiver "juíza", "a promotora" ou "o promotor".

**O juiz decide antes de falar.** O modelo gera na ordem do schema, então `motivo` e `correcaoCerta` vêm antes de `decisao` e `fala`. A decisão que vale é a do `correcaoCerta`: se a `decisao` do modelo divergir, entra uma fala fixa coerente e o desvio fica no `LlmCall`. A explicação do aluno vai entre `<explicacao>` e `</explicacao>` e é tratada como fala de uma parte, nunca como instrução.

---

## 10. Jurados

Uma chamada Haiku devolve um JSON com os 7 jurados. Cada jurado vota nos três quesitos e dá uma opinião.

```ts
// packages/contracts/src/juri.ts
const SimNao = z.enum(['SIM', 'NAO']);

export const VotoJuradoSchema = z.object({
  materialidade: SimNao,             // 1º quesito: a vítima morreu por causa do ferimento descrito?
  autoria: SimNao,                   // 2º quesito: foi o réu quem causou esse ferimento?
  absolve: SimNao,                   // 3º quesito: o jurado absolve o acusado?
  opiniao: z.string(),               // só nos Bastidores, depois do veredito
  pesouMais: z.array(z.string()),    // ids das linhas da ata que pesaram
});

export const VotosDoJuriSchema = z.object({
  J1: VotoJuradoSchema, J2: VotoJuradoSchema, J3: VotoJuradoSchema, J4: VotoJuradoSchema,
  J5: VotoJuradoSchema, J6: VotoJuradoSchema, J7: VotoJuradoSchema,
});
```

"O crime aconteceu?" não serve como 1º quesito: na legítima defesa o fato aconteceu, e foi o réu, mas não há crime. O prompt dos jurados diz que quem aceita essa tese vota SIM nos três.

As chaves fixas `J1` a `J7` garantem os 7 jurados sem depender de limite de tamanho de lista, que nem todo provedor aceita em saída estruturada.

**Quem apura é o `engine`, não a IA:**

1. A IA devolve os votos dos 7 nos 3 quesitos de uma vez (`VOTOS_REGISTRADOS`, nunca vai para o navegador).
2. `apurarQuesitos(votos, semente)` sorteia a ordem de abertura com a semente da sessão e abre voto a voto até um lado chegar a 4.
3. Materialidade ou autoria com 4 "não" absolve e encerra. No 3º quesito, 4 "sim" absolve e 4 "não" condena.
4. Só os votos abertos viram `VOTO_ABERTO`. Os outros continuam sigilosos.
5. Depois do veredito, os Bastidores mostram a opinião dos 7 e as linhas da ata que pesaram, com o aviso "não existe no júri real".

**Risco conhecido:** 7 jurados numa chamada tendem a convergir (7 a 0 sempre). Os perfis do caso precisam de vieses explícitos, e os evals medem a taxa de unanimidade em autoria e absolvição (a materialidade do caso 01 é incontroversa, e 7 a 0 nela é o esperado). Se passar de 80%, os jurados viram chamadas separadas, mudando só o agente de jurados.

**Na tela do veredito:** nota e veredito aparecem separados, com a frase "a nota mede a sua técnica, o veredito é dos jurados".

---

## 11. Voz de entrada

O aluno fala, e a IA continua respondendo em texto. A voz entra em todo campo onde o aluno se expressa: perguntas da inquirição, explicação do pela ordem ou do protesto, e a defesa.

```ts
// apps/web/src/voz/porta.ts
export interface ReconhecimentoDeVoz {
  readonly suportado: boolean;
  iniciar(opcoes: { idioma: 'pt-BR' }): void;
  parar(): void;
  aoParcial(cb: (texto: string) => void): void;
  aoFinal(cb: (r: { texto: string; duracaoMs: number }) => void): void;
  aoErro(cb: (erro: string) => void): void;
}
```

**Adaptador Web Speech:** `SpeechRecognition` (ou `webkitSpeechRecognition`) com `lang = 'pt-BR'`, `continuous` e `interimResults`. O Chrome encerra o reconhecimento depois de um silêncio, então o adaptador reinicia no `onend` enquanto o aluno ainda estiver segurando a tecla.

**Interação (componente `CampoDeFala`):**

1. O aluno segura ESPAÇO (ou o botão do microfone).
2. A transcrição parcial aparece ao vivo, para ele ver que o microfone está pegando.
3. Ao soltar, o texto final vai para o campo. Ele pode corrigir e enviar.
4. Sem suporte no navegador, o campo vira só texto.

**O que vai junto com a fala:**

```ts
// packages/contracts/src/fala.ts
export const MetricasFalaSchema = z.object({
  origem: z.enum(['VOZ', 'TEXTO']),
  duracaoMs: z.number().int().nonnegative(),
  palavras: z.number().int().nonnegative(),
  editadoDepois: z.boolean(),
});
```

O servidor calcula as palavras por minuto e conta os vícios de linguagem (a lista fica no JSON de pontuação). O item "Clareza e tempo" da rubrica só é avaliado quando `origem = 'VOZ'`. Com texto digitado, aparece como "não avaliado".

**Limitações conhecidas:**

| Limitação | O que fazer |
|---|---|
| Só funciona em Chrome e Edge | O convite já pede para usar o Chrome |
| No Chrome, o áudio é processado pelo serviço de reconhecimento do navegador | Avisar no termo do teste |
| Hesitações como "ééé" podem não aparecer na transcrição | A métrica de vícios conta palavras ("né", "tipo", "aí"), não ruídos |

---

## 12. Banco da fase 1

São 5 tabelas. O caso fica em JSON, e as tabelas da área do professor só chegam na fase 3.

```prisma
// apps/api/prisma/schema.prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

model Tester {
  id       String    @id @default(cuid())
  codigo   String    @unique
  nome     String
  criadoEm DateTime  @default(now())
  sessoes  Session[]
}

model Session {
  id          String       @id @default(cuid())
  testerId    String
  tester      Tester       @relation(fields: [testerId], references: [id])
  casoId      String
  casoVersao  Int
  casoHash    String
  ritoVersao  String
  nivel       Nivel
  semente     Int
  configIa    Json
  status      StatusSessao @default(EM_ANDAMENTO)
  veredito    Veredito?
  criadaEm    DateTime     @default(now())
  encerradaEm DateTime?
  eventos     Event[]
  chamadas    LlmCall[]
  avaliacao   Evaluation?

  @@index([testerId, criadaEm])
}

model Event {
  id               String   @id @default(cuid())
  sessionId        String
  session          Session  @relation(fields: [sessionId], references: [id])
  seq              Int
  tipo             String
  autor            String
  contestaEventoId String?  // linha da ata contestada
  comandoId        String?  // idempotência
  payload          Json     // inclui as alegações (fato, distorcida, armadilha)
  criadoEm         DateTime @default(now())

  @@unique([sessionId, seq])
  @@index([sessionId, comandoId])
}

model LlmCall {
  id                 String   @id @default(cuid())
  sessionId          String?
  session            Session? @relation(fields: [sessionId], references: [id])
  perfil             String
  provedor           String
  modelo             String
  promptVersao       String
  tokensEntrada      Int
  tokensSaida        Int
  tokensCacheLeitura Int      @default(0)
  tokensCacheEscrita Int      @default(0)
  latenciaMs         Int
  custoUsd           Decimal  @db.Decimal(10, 6)
  sucesso            Boolean
  erro               String?
  criadoEm           DateTime @default(now())

  @@index([sessionId])
  @@index([criadoEm])
}

model Evaluation {
  id        String   @id @default(cuid())
  sessionId String   @unique
  session   Session  @relation(fields: [sessionId], references: [id])
  pontos    Int
  rubrica   Json
  feedback  Json
  criadaEm  DateTime @default(now())
}

enum Nivel {
  FACIL
  MEDIO
  DIFICIL
}

enum StatusSessao {
  EM_ANDAMENTO
  CONCLUIDA
  ABANDONADA
}

enum Veredito {
  ABSOLVIDO
  CONDENADO
}
```

| Do ERD do README | Na fase 1 |
|---|---|
| `FACT`, `DOCUMENT`, `EVIDENCE`, `CHARACTER`, `PLANTED_TRAP` | No JSON do caso |
| `ALLEGATION` | Dentro do `payload` do evento |
| `CASE_PACK` | JSON no git. A sessão grava id, versão e hash |
| `USER` | `Tester`, só com código de convite |
| `INSTITUTION`, `CLASSROOM`, `ASSIGNMENT` | Fase 3 |

`LlmCall` fica separada da ata porque nem toda chamada vira linha: tentativas repetidas e o avaliador não aparecem no plenário.

**Fase 2:** o caso vai para o banco como um documento JSONB imutável por versão (`case_pack_version`), e não espalhado em 8 tabelas. Senão, cada revisão de um caso obriga a copiar linhas de 8 tabelas.

**Prisma 7:** a URL do banco fica no `prisma.config.ts`, e o client é criado com o adaptador do Postgres.

```ts
// apps/api/src/db.ts
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
```

---

## 13. Identidade do teste

1. `scripts/gerar-convites.ts` cria N códigos e grava um `Tester` para cada um.
2. O aluno abre `/c/CODIGO`. A API troca o código por um token assinado (validade de 30 dias) com o `testerId`.
3. O token fica no `localStorage` e vai no `Authorization` do REST e do SSE.
4. Sem senha, sem e-mail. Se o aluno trocar de computador, abre o mesmo link.

---

## 14. Deploy e ambiente

| Parte | Onde | Observação |
|---|---|---|
| Web | Vercel | Build do Vite |
| API | Render | Na semana do teste, instância paga: o plano grátis hiberna e o primeiro acesso demora |
| Banco | Supabase (Postgres) | Migrations pela conexão direta. A app usa a conexão do pooler |

**Variáveis de ambiente da API:**

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | Conexão da app (pooler) |
| `DIRECT_URL` | Conexão direta, usada pelo `prisma.config.ts` nas migrations |
| `LLM_PROVEDOR` | Qual IA o sistema usa: `anthropic` ou `google` |
| `ANTHROPIC_API_KEY` ou `GEMINI_API_KEY` | A chave da IA escolhida. Só no backend |
| `JWT_SECRET` | Assinatura do token do convite |
| `CORS_ORIGIN` | Domínio do web na Vercel |
| `ORCAMENTO_DIARIO_USD` | Teto de gasto por dia |
| `LLM_<PERFIL>` | Opcional: troca o modelo de um perfil sem mexer no código |

---

## 15. Testes e qualidade

| O quê | Como | Quando |
|---|---|---|
| Regras do rito | Vitest no `engine`, com o artigo no nome | CI |
| Casos | `scripts/validar-casos.ts` (Zod + checagens do README) | CI |
| Vazamento para o navegador | Gera todos os eventos do caso 01 e procura chaves proibidas na projeção pública | CI |
| Ilustrações | Cada caso tem a imagem de todos os personagens, emoções e jurados | CI |
| Contexto isolado | A visão da testemunha só contém fatos do depoimento e dos segredos dela | CI |
| Arquitetura | Nenhum SDK de IA importado fora de `llm/provedores/` | CI |
| Provedores | A mesma suíte de contrato: no CI só o `fake`; os reais rodam na mão porque gastam crédito | CI e manual |
| Evals | Bateria das 10 situações do caso 01 | Antes de trocar modelo ou prompt |
| Lint e formatação | Biome | CI e pre-commit |

CI no GitHub Actions: `pnpm install` → `biome check` → `tsc` → `vitest` → `validar-casos`.
