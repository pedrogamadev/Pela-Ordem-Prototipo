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
4. [Para o professor](#-para-o-professor)
5. [Jornada do aluno](#-jornada-do-aluno)
6. [Tutorial inicial](#-tutorial-inicial)
7. [A tela de inquirição](#-a-tela-de-inquirição)
8. [A tela do plenário](#-a-tela-do-plenário)
9. [Plenário vivo](#-plenário-vivo)
10. [O rito simulado](#-o-rito-simulado)
11. [Armadilhas jurídicas](#-armadilhas-jurídicas)
12. [Níveis de dificuldade](#-níveis-de-dificuldade)
13. [Mercado e concorrentes](#-mercado-e-concorrentes)

**Técnico**

14. [Arquitetura geral](#-arquitetura-geral)
15. [Quem sabe o quê](#-quem-sabe-o-quê-contexto-isolado)
16. [Sequência do pela ordem](#-sequência-do-pela-ordem)
17. [Modelo de dados](#-modelo-de-dados)
18. [Custo de IA por sessão](#-custo-de-ia-por-sessão)
19. [Roadmap](#-roadmap)
20. [Rodando localmente](#-rodando-localmente)

---

## 🎬 Protótipo visual

As três telas do fluxo do aluno, do protótipo feito no Claude Design.

**1. Escolha do caso e da dificuldade**

![Tela de escolha do caso e do nível de dificuldade](docs/prints/01-escolha-do-caso.png)

**2. Plenário, na fala da acusação: o promotor distorce o depoimento**

A testemunha falou em "um homem de camisa escura", depois das 23h. O promotor diz que ela viu **o réu**, às **22h**: são duas distorções na mesma frase.

![Plenário durante a fala da acusação, com juiz, promotor, réu, defesa, jurados e a ata da sessão](docs/prints/02-plenario.png)

**3. Você contesta a fala na ata e pede "pela ordem", ainda durante a fala do promotor**

![Plenário depois do pedido de pela ordem: o juiz concede a palavra e a ata registra a intervenção](docs/prints/03-plenario-pela-ordem.png)

**4. Veredito por quesitos, nota, replay comentado e bastidores**

![Tela de veredito com a votação por quesitos, nota, rubrica, replay comentado e o painel de bastidores](docs/prints/04-veredito.png)

> [!NOTE]
> Telas de protótipo com dados de exemplo. Personagens ainda são silhuetas: no produto, cada emoção troca a figura do personagem. A tela de inquirição e o tutorial estão descritos abaixo, mas ainda não têm tela no protótipo.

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

## 📋 Para o professor

No caminho do portal, quem decide a compra é o coordenador do núcleo de prática jurídica ou o professor de prática penal. Pra cumprir a dor "o professor não escala", ele precisa de uma área própria:

| Função | O que faz |
|---|---|
| Turma | O professor cria a turma, e os alunos entram pelo portal da faculdade |
| Atribuir caso | Escolhe o caso, o nível e o prazo, por exemplo "treinar o caso 01 até sexta" |
| Notas | Nota de cada aluno e os erros mais comuns da turma, por exemplo quantos não protestaram contra o uso do silêncio do réu |
| Replays | Assiste à partida de qualquer aluno, com a ata e os comentários do avaliador |

No caminho do aluno direto, nada disso aparece. No roadmap, a área do professor entra depois do primeiro teste com alunos.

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
    I --> PR["Promotor faz a acusação"]
    PR --> X{"Ele distorceu um fato<br/>ou usou argumento proibido?"}
    X -->|sim| PO["Contesta a linha da ata<br/>na hora: pela ordem"]
    X -->|não| DB
    PO --> DB["Sua defesa"]
    DB --> TR["Tréplica"]
    TR --> JV["Votação por quesitos"]
    JV --> N["Nota, replay e bastidores"]

    classDef aluno fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef ia fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class E,TU,C,D,I,PO,DB,TR aluno
    class Q,PR,X,JV,N ia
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
| As intervenções | Pela ordem, aparte, indeferimento de pergunta e protesto com registro em ata, cada um com um exemplo curto |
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

![Tela do plenário durante a fala da acusação](docs/prints/02-plenario.png)

| Elemento | O que faz |
|---|---|
| Personagens com expressão | Cada fala da IA vem com uma emoção (`neutro`, `nervoso`, `irritado`, `confiante`) que troca o sprite |
| Balão de fala | Texto da fala, que também é lido em voz alta |
| Cronômetro | Tempo da fase atual, seguindo o rito |
| **Pela ordem** | Durante a fala do outro lado, você marca a linha da ata que está errada e explica por voz o que foi distorcido |
| **Pedir aparte** | Interrompe o promotor durante a fala dele (o juiz decide se concede) |
| Ata | Tudo o que foi dito, em ordem. Cada linha tem um botão de **contestar**, que liga o pela ordem àquela fala. É a base do replay e da nota |

**Na sua própria fala não existe pela ordem:** se a palavra já é sua, você corrige o fato no próprio discurso. Por isso o botão só aparece quando o outro lado está falando.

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

**Fora do protótipo:** o promotor pedir aparte durante a sua fala. Isso exigiria a IA analisando a sua transcrição em tempo real, o que encarece e atrasa a conversa. Se entrar um dia, será só em pontos roteirizados do caso.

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
    Quesitos: Votação por quesitos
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

**Como os jurados votam (quesitos):** o juiz faz perguntas em ordem fixa, e cada uma é apurada só até um lado chegar a 4 votos. Os outros votos não são abertos, pra proteger o sigilo.

```mermaid
flowchart TB
    Q1{"1. O crime aconteceu?<br/>(materialidade)"} -->|4 votos não| ABS["Absolvido<br/>votação encerrada"]
    Q1 -->|4 votos sim| Q2{"2. O réu foi o autor?<br/>(autoria)"}
    Q2 -->|4 votos não| ABS
    Q2 -->|4 votos sim| Q3{"3. O jurado absolve<br/>o acusado?"}
    Q3 -->|4 votos sim| ABS
    Q3 -->|4 votos não| CON["Condenado<br/>seguem os quesitos sobre a pena"]

    classDef fim fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    classDef con fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class ABS fim
    class CON con
```

> [!IMPORTANT]
> No júri real, o jurado não explica o voto. No jogo, a explicação dos jurados simulados aparece num painel separado, **"Bastidores (não existe no júri real)"**, pra ensinar o que pesou sem passar a ideia errada de que jurado fundamenta a decisão.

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
| **Pela ordem** | "Excelência, um fato acabou de ser dito errado" | Durante a fala do outro lado, quando a linha marcada tem uma distorção plantada e o aluno explica o que está errado |
| **Aparte** | Pedir pra interromper a fala do outro lado | Quando a interrupção é pertinente e curta |
| **Indeferimento de pergunta** | Pedir ao juiz pra barrar uma pergunta que induz a resposta | Quando a pergunta era mesmo indutiva |
| **Protesto com registro em ata** | "Excelência, peço que conste em ata" | Quando o promotor usa um argumento proibido (as armadilhas abaixo) e o aluno protesta na hora |

---

## 🪤 Armadilhas jurídicas

Pegar uma contradição entre o que a testemunha disse e o que o promotor repetiu treina atenção. As armadilhas treinam **Direito**: o promotor, seguindo o roteiro do caso, faz algo que a lei proíbe, e o aluno precisa reagir na hora.

| Armadilha | Exemplo de fala do promotor | Base legal | O que o aluno deve fazer | Custo de IA |
|---|---|---|---|---|
| Silêncio do réu usado contra ele | "Se fosse inocente, não teria ficado calado" | CPP, art. 478, II | Pela ordem + pedir que conste em ata | Fala roteirizada |
| Pronúncia ou algemas como argumento de autoridade | "Até o juiz já reconheceu que há indícios contra ele" | CPP, art. 478, I | Pela ordem + pedir que conste em ata | Fala roteirizada |
| Documento surpresa | Mostra aos jurados uma foto que não foi juntada aos autos com 3 dias úteis de antecedência | CPP, art. 479 | Protestar antes que os jurados vejam | Zero: evento do roteiro |

> [!NOTE]
> Nos tribunais, a simples menção à pronúncia ou ao silêncio nem sempre anula o julgamento. Por isso cada armadilha usa o argumento de forma **claramente prejudicial ao réu**, pra que a nota não vire discussão.

**Próxima armadilha, fora do protótipo:** a escolha dos jurados, em que cada parte pode recusar até 3 sem dar motivo (CPP, art. 468). Os perfis dos jurados ficam num JSON e não custam IA.

O banco de armadilhas, curado por quem entende de penal, é o que separa o Pela Ordem de um "finja ser um juiz" no ChatGPT.

---

## 🎚️ Níveis de dificuldade

A dificuldade não é um prompt diferente. É um conjunto de parâmetros que o orquestrador aplica.

| Parâmetro | 🟢 Fácil | 🟡 Médio | 🔴 Difícil |
|---|---|---|---|
| Promotor | Modelo pequeno, passivo | Modelo médio | Modelo forte, agressivo |
| Testemunhas | Colaborativas | Evasivas | Mentem e só cedem diante da prova |
| Distorções plantadas | 1, óbvia | 2 | 3, sutis |
| Armadilhas jurídicas | 1, com dica | 1 | 2 |
| Dicas | Sempre visíveis | Quando o aluno pede | Nenhuma |
| Destaque na ata | Linhas com distorção ou armadilha ficam destacadas | Sem destaque | Sem destaque |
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
> **Diferencial:** um banco curado de armadilhas jurídicas do rito brasileiro (silêncio do réu, argumento de autoridade, documento surpresa) e casos com a verdade dos fatos, que permitem nota objetiva. Visual e voz ajudam, mas qualquer um copia.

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
| Roteiro de distorções e armadilhas | ✅ | ❌ | ❌ | ❌ | ❌ |

O promotor não conhece a verdade nem o roteiro. Quando o roteiro manda distorcer um fato ou usar um argumento proibido, o orquestrador entrega a frase pronta, e o promotor só a encaixa no discurso.

Todo agente devolve JSON, nunca texto solto:

```ts
type FalaAgente = {
  fala: string;
  emocao: 'neutro' | 'nervoso' | 'irritado' | 'confiante';
  intencao?: 'PEDIR_APARTE' | 'PELA_ORDEM' | 'INDEFERIR_PERGUNTA';
};
```

O que é falso não vem da IA: vem do roteiro do caso, plantado pelo orquestrador.

```ts
type ArmadilhaPlantada = {
  id: string;
  tipo: 'DISTORCAO' | 'SILENCIO_DO_REU' | 'ARGUMENTO_DE_AUTORIDADE' | 'DOCUMENTO_SURPRESA';
  fase: 'INQUIRICAO' | 'ACUSACAO' | 'REPLICA';
  fatoIds?: string[];       // na distorção: quais fatos são distorcidos
  falaRoteirizada: string;  // o promotor recebe a frase pronta
  niveis: ('FACIL' | 'MEDIO' | 'DIFICIL')[];
};
```

---

## 🔁 Sequência do pela ordem

O caso mais interessante: o roteiro manda o promotor distorcer o depoimento, o aluno percebe e contesta a linha certa da ata enquanto o promotor ainda está com a palavra.

```mermaid
sequenceDiagram
    autonumber
    actor A as Aluno (defesa)
    participant W as Web
    participant O as Orquestrador
    participant P as Promotor (IA)
    participant J as Juiz (IA)
    participant DB as Ata

    O->>O: roteiro: na acusação, plantar T1 (distorcer F7 e F8)
    O->>P: ata resumida + dossiê + frase distorcida pronta
    P-->>O: JSON com fala e emoção
    O->>DB: grava FALA + alegações distorcidas ligadas a F7 e F8
    O-->>W: fala + emoção do sprite
    A->>W: contesta a linha 22:03 e fala
    W->>O: id da linha + transcrição
    O->>O: a linha tem alegação distorcida? (sim: F7 e F8)
    O->>J: fatos F7 e F8 + transcrição, a correção está certa?
    J-->>O: JSON com decisão e fala
    O->>DB: grava PELA_ORDEM com pontuação
    O-->>W: juiz concede a palavra
```

> [!NOTE]
> A IA não decide o que é falso: a distorção foi plantada pelo roteiro, então o orquestrador já sabe a resposta antes de o aluno reagir. O juiz (IA) só avalia se a explicação do aluno corrige os fatos. Se o promotor inventar uma distorção fora do roteiro, um verificador com modelo pequeno pode dar **bônus** a quem pegar, mas **nunca tira ponto**.

O que o front envia quando o aluno intervém:

```ts
type IntervencaoAluno = {
  tipo: 'PELA_ORDEM' | 'APARTE' | 'INDEFERIMENTO' | 'PROTESTO_EM_ATA';
  eventoContestadoId?: string; // a linha da ata que o aluno marcou
  transcricao: string;         // o que ele falou
};
```

---

## 🗄️ Modelo de dados

```mermaid
erDiagram
    INSTITUTION |o--o{ USER : matricula
    INSTITUTION ||--o{ CLASSROOM : tem
    CLASSROOM }o--o{ USER : alunos
    CLASSROOM ||--o{ ASSIGNMENT : atribui
    CASE_PACK ||--o{ ASSIGNMENT : caso
    USER ||--o{ SESSION : joga
    ASSIGNMENT |o--o{ SESSION : gera
    CASE_PACK ||--o{ SESSION : usado_em
    CASE_PACK ||--o{ CHARACTER : tem
    CASE_PACK ||--o{ FACT : tem
    CASE_PACK ||--o{ EVIDENCE : tem
    CASE_PACK ||--o{ PLANTED_TRAP : tem
    CHARACTER }o--o{ FACT : conhece
    SESSION ||--o{ EVENT : registra
    SESSION ||--o| EVALUATION : gera
    EVENT |o--o{ EVENT : contesta
    EVENT ||--o{ ALLEGATION : contem
    FACT ||--o{ ALLEGATION : sobre
    PLANTED_TRAP |o--o{ ALLEGATION : planta

    INSTITUTION {
        string id PK
        string nome
    }
    USER {
        string id PK
        string nome
        string email
        string papel "ALUNO, PROFESSOR"
        string origem_acesso "CONTA_PROPRIA, PORTAL"
        string institution_id FK "só pelo portal"
    }
    CLASSROOM {
        string id PK
        string institution_id FK
        string professor_id FK
        string nome
    }
    ASSIGNMENT {
        string id PK
        string classroom_id FK
        string case_pack_id FK
        int nivel
        datetime prazo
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
        string descricao "a verdade do caso"
    }
    EVIDENCE {
        string id PK
        string case_pack_id FK
        string tipo
        string descricao
    }
    PLANTED_TRAP {
        string id PK
        string case_pack_id FK
        string tipo "DISTORCAO, SILENCIO_DO_REU, ..."
        string fase
        int nivel_minimo
        string fala_roteirizada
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
        int case_pack_versao
        string assignment_id FK "se veio de uma turma"
        string fase_atual
        int nivel
        string veredito
    }
    EVENT {
        string id PK
        string session_id FK
        int seq
        string tipo "FALA, APARTE, PELA_ORDEM, INDEFERIMENTO, PROTESTO_EM_ATA"
        string autor
        string contesta_evento_id FK "linha da ata contestada"
        json payload
        datetime criado_em
    }
    ALLEGATION {
        string id PK
        string event_id FK
        string fact_id FK
        boolean distorcida
        string planted_trap_id FK "vazio se não foi plantada"
    }
    EVALUATION {
        string id PK
        string session_id FK
        int nota
        json feedback
    }
```

A tabela `EVENT` é a ata: só recebe inserções, nunca é editada. Uma intervenção aponta pra linha que contesta (`contesta_evento_id`).

- `FACT` é sempre a verdade do caso. O que pode ser verdadeiro ou distorcido é a **alegação** (`ALLEGATION`): uma fala que afirma algo sobre um fato.
- `PLANTED_TRAP` guarda o roteiro de distorções e armadilhas de cada caso, por fase e nível.
- `SESSION.case_pack_versao` congela a versão do caso usada na partida, pra que um replay antigo não quebre quando o caso for editado.
- `CLASSROOM` e `ASSIGNMENT` existem só no caminho do portal, pra área do professor. O estado da sessão pode ser reconstruído do zero a partir dela, o que dá replay de graça.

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

A pergunta que importa vem primeiro: **o aluno termina a partida e joga de novo sem ninguém pedir?** Por isso a fase 1 é só texto, sem sprite e sem voz.

```mermaid
gantt
    title Roadmap: texto primeiro
    dateFormat YYYY-MM-DD
    axisFormat %d/%m

    section Fase 1 · só texto
    Motor do rito + ata (event log)          :a1, 2026-12-14, 5d
    Caso 01 com distorções e 1 armadilha     :a2, after a1, 3d
    Promotor, testemunha e juiz              :a3, after a1, 4d
    Pela ordem, quesitos e avaliador         :a4, after a3, 3d

    section Validação
    Teste com 5 a 10 alunos e 1 professor    :milestone, m1, after a4, 0d

    section Fase 2 · só se o teste passar
    Voz                                      :b1, after m1, 5d
    Plenário 2D e plenário vivo              :b2, after m1, 8d
    Tutorial e mais armadilhas               :b3, after b2, 5d

    section Fase 3
    Área do professor + portal               :c1, after b3, 10d
```

**Fase 1 · só texto (2 semanas)**

- [ ] Motor do rito (máquina de estados) e ata como event log
- [ ] Caso 01 com as duas distorções e 1 armadilha do art. 478
- [ ] Promotor, testemunha e juiz com contexto isolado e cache de prompt
- [ ] Pela ordem contestando a linha da ata, com pontuação pelo roteiro plantado
- [ ] Votação por quesitos e painel de bastidores
- [ ] Avaliador pós-partida

**Teste com 5 a 10 alunos de Direito e 1 professor de prática penal.** Métricas:

| Pergunta | Como medir |
|---|---|
| Terminam a partida? | % de partidas que chegam ao veredito |
| Jogam de novo sem você pedir? | Quantos começam uma 2ª partida em até 7 dias |
| O professor usaria em aula? | Pergunta direta no fim do teste |

**Fase 2 · só se o teste passar:** voz, plenário 2D com sprites, plenário vivo, tela de inquirição, tutorial e mais armadilhas.

**Fase 3:** área do professor e entrada pelo portal da faculdade.

**Fora do protótipo (de propósito):** promotor pedindo aparte durante a sua fala, multiplayer, modo "você é o juiz", outros ritos, editor de casos.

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