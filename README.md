<div align="center">

# ⚖️ Pela Ordem

**Simulador de Tribunal do Júri com IA para estudantes de Direito**

Você é o advogado de defesa. A acusação, as testemunhas, o juiz e os jurados são IA.<br/>
Tudo seguindo o rito brasileiro, com tempo, intervenções e veredito.

![Status](https://img.shields.io/badge/status-prot%C3%B3tipo-orange)
![Node](https://img.shields.io/badge/Node.js-TS-339933?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-Vite-61DAFB?logo=react&logoColor=black)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Licença](https://img.shields.io/badge/licen%C3%A7a-PolyForm%20Noncommercial-lightgrey)

</div>

> [!NOTE]
> Protótipo de estudo. Não é produto final e não dá orientação jurídica. Os casos são fictícios.

---

## 📑 Sumário

**Produto**

1. [Protótipo visual](#-protótipo-visual)
2. [O problema](#-o-problema)
3. [Quem usa e quem paga](#-quem-usa-e-quem-paga)
4. [Jornada do aluno](#-jornada-do-aluno)
5. [Tutorial inicial](#-tutorial-inicial)
6. [A tela de inquirição](#-a-tela-de-inquirição)
7. [A tela do plenário](#-a-tela-do-plenário)
8. [Plenário vivo](#-plenário-vivo)
9. [O rito simulado](#-o-rito-simulado)
10. [Níveis de dificuldade](#-níveis-de-dificuldade)
11. [Mercado e concorrentes](#-mercado-e-concorrentes)

**Técnico**

12. [Arquitetura geral](#-arquitetura-geral)
13. [Quem sabe o quê](#-quem-sabe-o-quê-contexto-isolado)
14. [Sequência do pela ordem](#-sequência-do-pela-ordem)
15. [Modelo de dados](#-modelo-de-dados)
16. [Custo de IA por sessão](#-custo-de-ia-por-sessão)
17. [Roadmap](#-roadmap)
18. [Rodando localmente](#-rodando-localmente)

---

## 🎬 Protótipo visual

As três telas do fluxo do aluno, do protótipo feito no Claude Design.

**1. Escolha do caso e da dificuldade**

![Tela de escolha do caso e do nível de dificuldade](docs/prints/01-escolha-do-caso.png)

**2. Plenário: o promotor afirma que a testemunha viu o réu às 22h**

![Plenário com juiz, promotor, réu, defesa, jurados e a ata da sessão](docs/prints/02-plenario.png)

**3. Você percebe a distorção e pede "pela ordem"**

![Plenário depois do pedido de pela ordem: o juiz concede a palavra e a ata registra a intervenção](docs/prints/03-plenario-pela-ordem.png)

**4. Veredito, nota e replay comentado**

![Tela de veredito com a votação dos jurados, nota, rubrica e replay comentado](docs/prints/04-veredito.png)

> [!NOTE]
> Telas de protótipo com dados de exemplo. Personagens ainda são silhuetas: no produto, cada emoção troca a figura do personagem. A tela de inquirição, o tutorial e o botão de contestar na ata estão descritos abaixo, mas ainda não têm tela no protótipo.

---

# Produto

## 🎯 O problema

| Dor | Por quê |
|---|---|
| 🗣️ **Oralidade se aprende falando** | Mas na faculdade o aluno faz júri simulado poucas vezes por semestre, quando faz |
| 👥 **Treinar sozinho é impossível** | Precisa de colega fazendo promotor, testemunha, juiz e jurados |
| 🧑‍🏫 **O professor não escala** | Um professor não consegue dar feedback individual pra uma turma inteira |
| 🤖 **ChatGPT não resolve** | Chat livre não tem rito, tempo, regra de quem fala nem nota objetiva |

**Solução:** um plenário onde o aluno treina quantas vezes quiser, com o rito de verdade e feedback no final.

---

## 💰 Quem usa e quem paga

Quem usa é sempre o aluno. Quem paga depende de como ele chega ao produto:

| Modelo | Quem paga | Como o aluno entra | Acesso |
|---|---|---|---|
| **Aluno direto** | O próprio aluno, que quer treinar por conta | Conta própria no Pela Ordem | Enquanto o plano estiver ativo |
| **Portal da faculdade** | A faculdade, que oferece o simulador aos alunos | Pelo portal do aluno, com a matrícula | Enquanto a matrícula estiver ativa |

```mermaid
flowchart LR
    A["Aluno com<br/>conta própria"] --> L["Camada de acesso"]
    B["Aluno pelo portal<br/>da faculdade"] --> L
    L --> P["Mesmo produto<br/>casos, plenário, feedback"]

    classDef acesso fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef produto fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class A,B,L acesso
    class P produto
```

> [!NOTE]
> Os dois caminhos levam ao mesmo produto. No código, a diferença fica só na camada de acesso: login próprio ou entrada pelo portal da faculdade, mais a regra de validade (plano ou matrícula).

---

## 🧭 Jornada do aluno

```mermaid
flowchart TB
    E["Entra: conta própria<br/>ou portal da faculdade"] --> Q{"Primeira vez?"}
    Q -->|sim| TU["Tutorial de 2 minutos"]
    Q -->|não| C
    TU --> C["Escolhe o caso e o nível"]
    C --> D["Lê o dossiê da defesa"]
    D --> I["Inquire a testemunha"]
    I --> X{"Alguém afirmou<br/>algo falso?"}
    X -->|sim| PO["Marca a linha na ata<br/>e pede pela ordem"]
    X -->|não| DB
    PO --> DB["Debate contra o promotor"]
    DB --> TR["Tréplica"]
    TR --> JV["Jurados votam"]
    JV --> N["Nota + replay comentado"]

    classDef aluno fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef ia fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class E,TU,C,D,I,PO,DB,TR aluno
    class Q,X,JV,N ia
```

| Cor | Quem age |
|---|---|
| 🟪 Roxo | Você, o aluno |
| 🟧 Laranja | O sistema e a IA |

---

## 🎓 Tutorial inicial

Na primeira sessão, antes de escolher o caso, o aluno passa por um tutorial de uns 2 minutos. Ele pode pular e pode abrir de novo depois.

| Etapa | O que ensina |
|---|---|
| Os papéis | Quem é quem no plenário: juiz, promotor, defesa, testemunha, réu e jurados |
| As fases | A ordem do júri e quanto tempo cada fase tem |
| As intervenções | Pela ordem, aparte e indeferimento de pergunta, cada um com um exemplo curto |
| O microfone | Segurar ESPAÇO pra falar e ver a própria fala aparecendo na tela |
| Mini-caso | Uma fala com uma contradição óbvia, pra o aluno marcar a linha na ata e pedir pela ordem pela primeira vez |

---

## 🔍 A tela de inquirição

É onde as contradições aparecem: o aluno faz perguntas à testemunha e compara as respostas com o que está no dossiê.

| Área | O que mostra |
|---|---|
| Testemunha | No centro, com expressão (`neutro`, `nervoso`…) que muda conforme é pressionada |
| Sua pergunta | Por voz ou texto, com a transcrição aparecendo enquanto você fala |
| Dossiê lado a lado | Depoimento anterior, laudo P3 e mapa do local, pra comparar com a resposta de agora |
| Ata | Cada pergunta e resposta vira uma linha, com o botão de contestar |

**Quando o promotor objeta:** se a sua pergunta induz a resposta (por exemplo, "O senhor viu o réu às 23h, não viu?"), o promotor pode pedir o **indeferimento**. O juiz decide, e o aluno aprende na hora o que não pode perguntar.

```mermaid
flowchart LR
    P["Você pergunta"] --> V{"Pergunta induz<br/>a resposta?"}
    V -->|sim| O["Promotor pede<br/>indeferimento"]
    O --> J["Juiz decide"]
    J -->|indeferida| P
    V -->|não| R["Testemunha responde"]
    J -->|mantida| R
    R --> A["Resposta vai pra ata<br/>e pode ser contestada"]

    classDef aluno fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef ia fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class P aluno
    class V,O,J,R,A ia
```

---

## 🖥️ A tela do plenário

![Tela do plenário durante o debate da defesa](docs/prints/02-plenario.png)

| Elemento | O que faz |
|---|---|
| Personagens com expressão | Cada fala da IA vem com uma emoção (`neutro`, `nervoso`, `irritado`, `confiante`) que troca o sprite |
| Balão de fala | Texto da fala, que também é lido em voz alta |
| Cronômetro | Tempo da fase atual, seguindo o rito |
| **Pela ordem** | Você marca a linha da ata que está errada e explica por voz o que foi distorcido |
| **Pedir aparte** | Interrompe o promotor durante a fala dele (o juiz decide se concede) |
| Ata | Tudo o que foi dito, em ordem. Cada linha tem um botão de **contestar**, que liga o pela ordem àquela fala. É a base do replay e da nota |

**Por que contestar uma linha, e não só falar:** o aluno vê exatamente o que vai contestar antes de falar, como um advogado faz com as próprias anotações. E o sistema recebe qual fala está sendo contestada, então a nota não depende de a IA adivinhar a intenção do aluno.

---

## 📢 Plenário vivo

A tela não fica parada esperando o aluno: ela mostra o tempo, de quem é a vez e o que pode ser feito naquele momento.

| Elemento | Comportamento |
|---|---|
| Barra de tempo | Esvazia durante a fase e fica vermelha no último minuto |
| Contador do aparte | 30 segundos separados, que aparecem só durante o aparte |
| Vez de quem | Faixa explícita, por exemplo: "Promotor está falando · você pode pedir aparte" |
| Transcrição ao vivo | Sua fala aparece na tela enquanto você fala, pra confirmar que o microfone está pegando |
| Botões contextuais | Só aparecem os botões que valem naquele momento (tabela abaixo) |

**O que o aluno pode fazer em cada momento** (regras do protótipo, simplificadas):

| Momento | Falar | Pela ordem | Pedir aparte | Pedir indeferimento |
|---|:---:|:---:|:---:|:---:|
| Inquirição: você pergunta | ✅ | ❌ | ❌ | ❌ |
| Inquirição: o promotor pergunta | ❌ | ✅ | ❌ | ✅ |
| Debate da acusação e réplica | ❌ | ✅ | ✅ | ❌ |
| Debate da defesa e tréplica | ✅ | ❌ | ❌ | ❌ |

Durante a sua fala, o promotor (IA) também pode pedir aparte, e o juiz decide se concede.

---

## ⚖️ O rito simulado

O MVP simula o **plenário do Tribunal do Júri**, a parte do julgamento que acontece ao vivo, na frente dos jurados.

```mermaid
stateDiagram-v2
    [*] --> Abertura
    Abertura --> Inquiricao
    Inquiricao --> Interrogatorio
    Interrogatorio --> Acusacao
    Acusacao --> Defesa
    Defesa --> Replica: promotor pede réplica
    Defesa --> Quesitos: sem réplica
    Replica --> Treplica
    Treplica --> Quesitos
    Quesitos --> Veredito
    Veredito --> Feedback
    Feedback --> [*]

    Abertura: Abertura da sessão
    Inquiricao: Inquirição da testemunha
    Interrogatorio: Interrogatório do réu
    Acusacao: Debate - acusação (IA)
    Defesa: Debate - defesa (você)
    Replica: Réplica (IA)
    Treplica: Tréplica (você)
    Quesitos: Votação dos jurados
    Veredito: Veredito
    Feedback: Nota e replay

    note right of Inquiricao
        Vale pedir indeferimento
        de pergunta indutiva
    end note

    note right of Defesa
        Nos debates valem
        aparte e pela ordem
    end note
```

**Tempo de cada fase** (o rito real vem do Código de Processo Penal, o protótipo usa uma versão comprimida):

| Fase | Tempo real (CPP) | Tempo no protótipo |
|---|:---:|:---:|
| Debate da acusação | 1h30 | 5 min |
| Debate da defesa | 1h30 | 5 min |
| Réplica | 1h | 3 min |
| Tréplica | 1h | 3 min |
| Aparte | até 3 min | 30 s |

**Intervenções que o jogo entende:**

| Intervenção | Em português simples | Quando o aluno ganha ponto |
|---|---|---|
| **Pela ordem** | "Excelência, um fato acabou de ser dito errado" | Quando a linha marcada na ata tem uma alegação falsa e o aluno explica o que está errado |
| **Aparte** | Pedir pra interromper a fala do outro lado | Quando a interrupção é pertinente e curta |
| **Indeferimento de pergunta** | Pedir ao juiz pra barrar uma pergunta que induz a resposta | Quando a pergunta era mesmo indutiva |

---

## 🎚️ Níveis de dificuldade

A dificuldade não é um prompt diferente. É um conjunto de parâmetros que o orquestrador aplica.

| Parâmetro | 🟢 Fácil | 🟡 Médio | 🔴 Difícil |
|---|---|---|---|
| Promotor | Modelo pequeno, passivo | Modelo médio | Modelo forte, agressivo, pede aparte |
| Testemunhas | Colaborativas | Evasivas | Mentem e só cedem diante da prova |
| Contradições plantadas | 1, óbvia | 2 | 3, sutis |
| Dicas | Sempre visíveis | Quando o aluno pede | Nenhuma |
| Destaque na ata | Linhas com contradição ficam destacadas | Sem destaque | Sem destaque |
| Juiz | Tolerante | Padrão | Rígido com tempo e pertinência |

---

## 📊 Mercado e concorrentes

| Indicador | Número | Fonte |
|---|:---:|---|
| Matrículas em Direito no Brasil | **652.996** | [Censo da Educação Superior 2024](https://www.cnnbrasil.com.br/educacao/pedagogia-direito-veja-ranking-dos-10-cursos-com-mais-alunos-matriculados/) |
| Cursos de Direito autorizados | **~1.900** | [Conjur, 2024](https://www.conjur.com.br/2026-mai-06/ensino-juridico-evolui-para-formar-profissionais-mais-preparados/) |
| Produto parecido no Brasil | **0 encontrados** | Pesquisa própria (dez/2026) |

```mermaid
quadrantChart
    title Posicionamento aproximado
    x-axis Rito americano --> Rito brasileiro
    y-axis Chat em texto --> Visual e voz
    quadrant-1 Nosso alvo
    quadrant-2 Visual mas gringo
    quadrant-3 Chat gringo
    quadrant-4 Chat brasileiro
    MockTrialOnline: [0.15, 0.4]
    UBC JIS: [0.2, 0.75]
    NUS Law: [0.25, 0.3]
    DepoSim: [0.1, 0.5]
    Prompt no ChatGPT: [0.6, 0.2]
    Pela Ordem: [0.9, 0.85]
```

| Solução | País | O que faz | Diferença pro Pela Ordem |
|---|---|---|---|
| [MockTrialOnline](https://dev.to/jesperdeng/i-built-an-ai-mock-trial-platform-because-practicing-law-shouldnt-require-a-full-cast-2cl5) | 🇺🇸 | Julgamento completo com juiz, advogado e testemunhas de IA | Rito americano, sem visual de plenário |
| [UBC JIS](https://eml.ubc.ca/projects/jis) | 🇨🇦 | Juiz de IA que faz perguntas em simulação de tribunal | Foco em recurso (moot court), não em júri |
| [NUS Law](https://law.nus.edu.sg/?p=42569) | 🇸🇬 | Testemunha de IA para treinar interrogatório em aula | Só a testemunha, sem rito completo |
| [AltaClaro DepoSim](https://abovethelaw.com/2026/09/vanderbilt-law-school-starts-students-practicing-depositions-on-ai-witnesses/) | 🇺🇸 | Simulador de depoimento vendido para faculdades | Outro ato processual, outro país |
| Prompt no ChatGPT | 🌎 | "Finja ser um juiz" | Sem rito, tempo, regras nem nota |

> [!TIP]
> **Diferencial:** rito brasileiro de verdade (pela ordem, aparte, quesitos), plenário visual com voz e casos curados com verdade dos fatos, que permitem dar nota objetiva.

---

# Técnico

## 🏗️ Arquitetura geral

> [!IMPORTANT]
> **Princípio central:** a IA não controla o fluxo, o código controla. O orquestrador decide quem fala e quando. A IA só produz a fala.

```mermaid
flowchart TB
    subgraph WEB["apps/web · React + Vite"]
        direction LR
        UI["Plenário 2D<br/>sprites, balões, cronômetro"]
        VOZ["Voz<br/>Web Speech API"]
    end

    subgraph API["apps/api · Node + TypeScript"]
        ORQ["Orquestrador<br/>máquina de estados, sem IA"]
        CTX["Montador de contexto<br/>uma visão por agente"]
        LLM["Cliente de IA<br/>cache de prompt"]
    end

    subgraph DB["PostgreSQL · Prisma"]
        CASE[("Case pack<br/>caso curado")]
        ATA[("Ata<br/>event log")]
    end

    subgraph AG["Agentes de IA"]
        direction LR
        J["Juiz presidente"]
        P["Promotor"]
        T["Testemunhas e réu"]
        JU["Jurados x7"]
        AV["Avaliador"]
    end

    VOZ --> UI
    UI <-->|WebSocket| ORQ
    ORQ --> CTX
    CASE --> CTX
    ATA --> CTX
    CTX --> LLM
    LLM --> AG
    AG -->|JSON| ORQ
    ORQ --> ATA

    classDef code fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef data fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    classDef ai fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class ORQ,CTX,LLM code
    class CASE,ATA data
    class J,P,T,JU,AV ai
```

| Cor | Significado |
|---|---|
| 🟪 Roxo | Código determinístico, sem IA |
| 🟩 Verde | Dados |
| 🟧 Laranja | Chamadas de IA |

**Estrutura de pastas:**

```text
pela-ordem-prototype/
├── apps/
│   ├── web/              # React + Vite: plenário, sprites, voz
│   └── api/              # Node + TS: sessões, WebSocket, chamadas de IA
│       └── prisma/       # schema e migrations
├── packages/
│   └── engine/           # TS puro: máquina de estados do rito (100% testável)
├── cases/
│   └── demo-01.json      # caso fictício de demonstração
└── README.md
```

---

## 🔒 Quem sabe o quê (contexto isolado)

Cada agente recebe só a parte do caso que o personagem saberia. É isso que deixa cada um coerente e permite mentir de forma consistente.

| Informação | Orquestrador | Juiz | Promotor | Testemunha | Jurados |
|---|:---:|:---:|:---:|:---:|:---:|
| Verdade completa dos fatos | ✅ | ❌ | ❌ | ❌ | ❌ |
| Ata pública (o que foi dito) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Regras do rito | ✅ | ✅ | ✅ | ❌ | ❌ |
| Dossiê da acusação | ✅ | ❌ | ✅ | ❌ | ❌ |
| O que a testemunha viu | ✅ | ❌ | ❌ | ✅ | ❌ |
| O que a testemunha esconde | ✅ | ❌ | ❌ | ✅ | ❌ |
| Jurisprudência permitida | ✅ | ✅ | ✅ | ❌ | ❌ |

Todo agente devolve JSON, nunca texto solto:

```ts
type FalaAgente = {
  fala: string;
  emocao: 'neutro' | 'nervoso' | 'irritado' | 'confiante';
  intencao?: 'PEDIR_APARTE' | 'PELA_ORDEM' | 'INDEFERIR_PERGUNTA';
  alegacoes: { fatoId: string; afirmaVerdade: boolean }[];
};
```

---

## 🔁 Sequência do pela ordem

O caso mais interessante: o promotor diz algo falso, o aluno percebe e contesta a linha certa da ata.

```mermaid
sequenceDiagram
    autonumber
    actor A as Aluno (defesa)
    participant W as Web
    participant O as Orquestrador
    participant P as Promotor (IA)
    participant J as Juiz (IA)
    participant DB as Ata

    O->>P: ata resumida + dossiê da acusação
    P-->>O: JSON com fala, emoção e alegações
    O->>O: compara alegações com a verdade do caso
    Note over O: alegação F7 é falsa, abre a janela de pela ordem
    O->>DB: grava evento FALA
    O-->>W: fala + emoção do sprite
    A->>W: marca a linha 22:03 da ata e fala
    W->>O: id da linha contestada + transcrição
    O->>O: busca as alegações daquela linha (F7 é falsa)
    O->>J: fato F7 + transcrição, a intervenção é pertinente?
    J-->>O: JSON com decisão e fala
    O->>DB: grava evento PELA_ORDEM com pontuação
    O-->>W: juiz concede a palavra
```

> [!NOTE]
> A pontuação não depende da opinião da IA: o orquestrador já sabe que a alegação F7 era falsa antes de o aluno reagir, e o aluno diz qual linha está contestando. A IA do juiz só avalia se a explicação faz sentido.

O que o front envia quando o aluno intervém:

```ts
type IntervencaoAluno = {
  tipo: 'PELA_ORDEM' | 'APARTE' | 'INDEFERIMENTO';
  eventoContestadoId?: string; // a linha da ata que o aluno marcou
  transcricao: string;         // o que ele falou
};
```

---

## 🗄️ Modelo de dados

```mermaid
erDiagram
    INSTITUTION |o--o{ USER : matricula
    USER ||--o{ SESSION : joga
    CASE_PACK ||--o{ SESSION : usado_em
    CASE_PACK ||--o{ CHARACTER : tem
    CASE_PACK ||--o{ FACT : tem
    CASE_PACK ||--o{ EVIDENCE : tem
    CHARACTER }o--o{ FACT : conhece
    SESSION ||--o{ EVENT : registra
    SESSION ||--o| EVALUATION : gera
    EVENT |o--o{ EVENT : contesta

    INSTITUTION {
        string id PK
        string nome
    }

    USER {
        string id PK
        string nome
        string email
        string origem_acesso "CONTA_PROPRIA, PORTAL"
        string institution_id FK "só pelo portal"
    }
    CASE_PACK {
        string id PK
        string titulo
        int dificuldade_base
        int versao
    }
    FACT {
        string id PK
        string case_pack_id FK
        string descricao
        boolean verdadeiro
    }
    EVIDENCE {
        string id PK
        string case_pack_id FK
        string tipo
        string descricao
    }
    CHARACTER {
        string id PK
        string case_pack_id FK
        string papel "JUIZ, PROMOTOR, TESTEMUNHA, REU"
        json personalidade
        json segredos
    }
    SESSION {
        string id PK
        string user_id FK
        string case_pack_id FK
        string fase_atual
        int nivel
        string veredito
    }
    EVENT {
        string id PK
        string session_id FK
        int seq
        string tipo "FALA, APARTE, PELA_ORDEM, INDEFERIMENTO"
        string autor
        string contesta_evento_id FK "linha da ata contestada"
        json payload
        datetime criado_em
    }
    EVALUATION {
        string id PK
        string session_id FK
        int nota
        json feedback
    }
```

A tabela `EVENT` é a ata: só recebe inserções, nunca é editada. Uma intervenção aponta pra linha que contesta (`contesta_evento_id`). O estado da sessão pode ser reconstruído do zero a partir dela, o que dá replay de graça.

---

## 💸 Custo de IA por sessão

```mermaid
pie showData title Onde vão os tokens numa sessão (estimativa, %)
    "Promotor (modelo forte)" : 40
    "Testemunhas e réu" : 25
    "Juiz presidente" : 15
    "Avaliador" : 15
    "Jurados (1 chamada)" : 5
```

| Métrica (sessão de ~25 min) | Estimativa |
|---|:---:|
| Falas geradas por IA | ~40 |
| Tokens de entrada por fala | ~6k (≈4k do caso, em cache) |
| Entrada total | ~250k tokens |
| Saída total | ~15k tokens |

**Como o custo cai:**

- ✅ Cache de prompt no case pack (a maior parte da entrada se repete)
- ✅ Modelo pequeno para testemunhas e jurados
- ✅ 7 jurados em **uma** chamada com 7 perfis
- ✅ Ata resumida por fase, em vez da transcrição inteira
- ✅ Avaliador roda depois da sessão, em lote
- ✅ A linha marcada na ata diz o que o aluno contesta, sem gastar uma chamada de IA pra descobrir

---

## 🗺️ Roadmap

```mermaid
gantt
    title Roadmap do protótipo
    dateFormat YYYY-MM-DD
    axisFormat %d/%m

    section Motor
    Máquina de estados do rito      :a1, 2026-12-14, 7d
    Ata (event log) + Prisma        :a2, after a1, 4d

    section IA
    Agentes com contexto isolado    :b1, after a2, 7d
    Detecção de alegações falsas    :b2, after b1, 4d
    Jurados + avaliador             :b3, after b2, 4d

    section Front
    Plenário 2D + sprites           :c1, after a1, 10d
    Ata com botão de contestar      :c2, after c1, 3d
    Plenário vivo                   :c3, after c2, 4d
    Tela de inquirição + dossiê     :c4, after c3, 5d
    Voz no navegador                :c5, after c4, 4d
    Tutorial inicial                :c6, after c5, 3d

    section Acesso
    Login com conta própria         :e1, after a2, 3d

    section Validação
    Teste com uma turma real        :milestone, d1, after b3, 0d
```

- [ ] Máquina de estados do plenário (debates, réplica, tréplica)
- [ ] Tela de inquirição de 1 testemunha, com dossiê lado a lado e indeferimento de pergunta
- [ ] Ata com botão de contestar ligado ao pela ordem
- [ ] Agentes com contexto isolado + cache de prompt
- [ ] Detecção de alegações falsas (pela ordem)
- [ ] Veredito dos jurados
- [ ] Avaliador pós-sessão
- [ ] Plenário vivo: barra de tempo, vez de quem, transcrição ao vivo e botões contextuais
- [ ] Voz (fala e leitura) pelo navegador
- [ ] Tutorial inicial de 2 minutos
- [ ] Login com conta própria

**Fora do protótipo (de propósito):** entrada pelo portal da faculdade, multiplayer, modo "você é o juiz", outros ritos, editor de casos.

---

## 🚀 Rodando localmente

<details>
<summary><b>Clique para ver o passo a passo</b></summary>

<br/>

**Pré-requisitos:** Node 20+, pnpm, PostgreSQL e uma chave de API de IA.

```bash
git clone https://github.com/<seu-usuario>/pela-ordem-prototype.git
cd pela-ordem-prototype
pnpm install

cp apps/api/.env.example apps/api/.env
# preencha DATABASE_URL e a chave da API de IA

pnpm --filter api prisma migrate dev
pnpm dev
```

| App | URL |
|---|---|
| Web | http://localhost:5173 |
| API | http://localhost:3333 |

</details>

---

## 📄 Licença

[PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0/): pode ler, estudar e rodar. Uso comercial não é permitido.

> [!WARNING]
> Casos fictícios. Qualquer semelhança com processos reais é usada só como inspiração e passa por anonimização. Este projeto não substitui orientação jurídica.