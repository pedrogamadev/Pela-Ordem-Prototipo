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
1. [O problema](#-o-problema)
2. [Jornada do aluno](#-jornada-do-aluno)
3. [A tela do plenário](#-a-tela-do-plenário)
4. [O rito simulado](#-o-rito-simulado)
5. [Níveis de dificuldade](#-níveis-de-dificuldade)
6. [Mercado e concorrentes](#-mercado-e-concorrentes)

**Técnico**

7. [Arquitetura geral](#-arquitetura-geral)
8. [Quem sabe o quê](#-quem-sabe-o-quê-contexto-isolado)
9. [Sequência de uma fala](#-sequência-de-uma-fala-o-pela-ordem)
10. [Modelo de dados](#-modelo-de-dados)
11. [Custo de IA por sessão](#-custo-de-ia-por-sessão)
12. [Roadmap](#-roadmap)
13. [Rodando localmente](#-rodando-localmente)

---

# Produto

## 🎯 O problema

| | |
|---|---|
| 🗣️ **Oralidade se aprende falando** | Mas na faculdade o aluno faz júri simulado poucas vezes por semestre, quando faz |
| 👥 **Treinar sozinho é impossível** | Precisa de colega fazendo promotor, testemunha, juiz e jurados |
| 🧑‍🏫 **O professor não escala** | Um professor não consegue dar feedback individual pra uma turma inteira |
| 🤖 **ChatGPT não resolve** | Chat livre não tem rito, tempo, regra de quem fala nem nota objetiva |

**Solução:** um plenário onde o aluno treina quantas vezes quiser, com o rito de verdade e feedback no final.

---

## 🧭 Jornada do aluno

```mermaid
journey
    title Uma sessão no Pela Ordem
    section Preparação
      Escolhe o caso e o nível: 4: Aluno
      Lê o dossiê da defesa: 3: Aluno
    section Plenário
      Inquire a testemunha: 4: Aluno, Testemunha IA
      Pede pela ordem diante de uma mentira: 5: Aluno, Juiz IA
      Sustenta a defesa contra o promotor: 3: Aluno, Promotor IA
      Rebate na tréplica: 4: Aluno, Promotor IA
    section Resultado
      Jurados votam: 5: Jurados IA
      Recebe nota e replay comentado: 4: Aluno
```

> Os números (1 a 5) mostram o nível de tensão e envolvimento esperado em cada etapa.

---

## 🖥️ A tela do plenário

```text
┌──────────────────────────────────────────────────────────────────────┐
│ CASO 01 · O bar da esquina         DEBATES · DEFESA        12:41 min  │
├──────────────────────────────────────────────────────────────────────┤
│                        [ JUIZ PRESIDENTE ]                           │
│                             (neutro)                                 │
│                                                                      │
│  [ PROMOTOR ] (confiante)                       [ VOCÊ · DEFESA ]    │
│  ╭────────────────────────────────╮                                  │
│  │ "A testemunha viu o réu às 22h │             [ RÉU ] (nervoso)    │
│  │  na porta do bar..."           │                                  │
│  ╰────────────────────────────────╯                                  │
│                                                                      │
│  [ JURADOS ]  ○ ○ ○ ○ ○ ○ ○                                          │
├──────────────────────────────────────────────────────────────────────┤
│ Segure ESPAÇO para falar   [ Pela ordem ] [ Pedir aparte ] [ Dica ]  │
│ Ata › 22:03 Promotor: réu visto às 22h  · 22:05 Você: pela ordem...  │
└──────────────────────────────────────────────────────────────────────┘
```

| Elemento | O que faz |
|---|---|
| Personagens com expressão | Cada fala da IA vem com uma emoção (`neutro`, `nervoso`, `irritado`, `confiante`) que troca o sprite |
| Balão de fala | Texto da fala, que também é lido em voz alta |
| Cronômetro | Tempo da fase atual, seguindo o rito |
| **Pela ordem** | Pede a palavra pra corrigir um fato falso ou distorcido |
| **Pedir aparte** | Interrompe o promotor durante a fala dele (o juiz decide se concede) |
| Ata | Tudo o que foi dito, em ordem. É a base do replay e da nota |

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
| **Pela ordem** | "Excelência, um fato acabou de ser dito errado" | Quando o promotor afirmou algo falso e o aluno percebeu |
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

## 🔁 Sequência de uma fala (o "pela ordem")

O caso mais interessante: o promotor diz algo falso e o aluno precisa perceber.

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
    A->>W: aperta "Pela ordem" e fala
    W->>O: transcrição da intervenção
    O->>J: a intervenção é pertinente?
    J-->>O: JSON com decisão e fala
    O->>DB: grava evento PELA_ORDEM com pontuação
    O-->>W: juiz concede a palavra
```

> [!NOTE]
> A pontuação não depende da opinião da IA: o orquestrador já sabe que a alegação F7 era falsa antes de o aluno reagir.

---

## 🗄️ Modelo de dados

```mermaid
erDiagram
    USER ||--o{ SESSION : joga
    CASE_PACK ||--o{ SESSION : usado_em
    CASE_PACK ||--o{ CHARACTER : tem
    CASE_PACK ||--o{ FACT : tem
    CASE_PACK ||--o{ EVIDENCE : tem
    CHARACTER }o--o{ FACT : conhece
    SESSION ||--o{ EVENT : registra
    SESSION ||--o| EVALUATION : gera

    USER {
        string id PK
        string nome
        string email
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

A tabela `EVENT` é a ata: só recebe inserções, nunca é editada. O estado da sessão pode ser reconstruído do zero a partir dela, o que dá replay de graça.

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
    Voz no navegador                :c2, after c1, 4d

    section Validação
    Teste com uma turma real        :milestone, d1, after b3, 0d
```

- [ ] Máquina de estados do plenário (debates, réplica, tréplica)
- [ ] Inquirição de 1 testemunha
- [ ] Agentes com contexto isolado + cache de prompt
- [ ] Detecção de alegações falsas (pela ordem)
- [ ] Veredito dos jurados
- [ ] Avaliador pós-sessão
- [ ] Voz (fala e leitura) pelo navegador

**Fora do protótipo (de propósito):** multiplayer, modo "você é o juiz", outros ritos, editor de casos.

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