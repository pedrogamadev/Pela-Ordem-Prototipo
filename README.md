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
6. [Os autos do processo](#-os-autos-do-processo)
7. [Tutorial inicial](#-tutorial-inicial)
8. [A tela de inquirição](#-a-tela-de-inquirição)
9. [A tela do plenário](#-a-tela-do-plenário)
10. [Plenário vivo](#-plenário-vivo)
11. [O rito simulado](#-o-rito-simulado)
12. [Armadilhas jurídicas](#-armadilhas-jurídicas)
13. [Níveis de dificuldade](#-níveis-de-dificuldade)
14. [Mercado e concorrentes](#-mercado-e-concorrentes)

**Técnico**

15. [Arquitetura geral](#-arquitetura-geral)
16. [Regras do jogo](#-regras-do-jogo)
17. [Quem sabe o quê](#-quem-sabe-o-quê-contexto-isolado)
18. [Cadastro de casos](#-cadastro-de-casos)
19. [Sequência do pela ordem](#-sequência-do-pela-ordem)
20. [Modelo de dados](#-modelo-de-dados)
21. [Custo de IA por sessão](#-custo-de-ia-por-sessão)
22. [Roadmap](#-roadmap)
23. [Rodando localmente](#-rodando-localmente)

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
    TU --> C["Escolhe o caso, vê a história<br/>e escolhe o nível"]
    C --> D["Conversa com o cliente<br/>e estuda os autos"]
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

## 📂 Os autos do processo

No júri de verdade, as provas **fazem parte do processo**: laudos, fotos, depoimentos e documentos ficam juntados nos autos, e a defesa tem direito de ler tudo antes do julgamento. A lei ainda proíbe mostrar no plenário um documento que não foi juntado com pelo menos 3 dias úteis de antecedência. Ou seja: a regra é que nada chegue de surpresa.

Por isso, cada caso do Pela Ordem é cadastrado como um **processo completo**, e o aluno estuda os autos antes de entrar no plenário, como um advogado faz.

**O caminho do processo de júri, e o que cada etapa vira no caso:**

```mermaid
flowchart TB
    subgraph F1["1ª fase · o juiz decide se o caso vai a júri"]
        A1["Crime e inquérito policial<br/><i>vira: boletim, laudos, depoimentos na delegacia</i>"] --> A2["Denúncia do Ministério Público<br/><i>vira: peça da denúncia</i>"]
        A2 --> A3["Resposta da defesa<br/><i>vira: resposta à acusação</i>"]
        A3 --> A4["Audiência de instrução<br/><i>vira: depoimentos em juízo e interrogatório</i>"]
        A4 --> A5["Pronúncia: o juiz manda a júri<br/><i>vira: decisão de pronúncia</i>"]
    end
    subgraph F2["2ª fase · o júri"]
        B1["Preparação do plenário<br/><i>vira: rol de testemunhas, documentos com data de juntada</i>"] --> B2["Sessão do júri<br/><b>o simulador começa aqui</b>"]
    end
    A5 --> B1

    classDef etapa fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    classDef jogo fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class A1,A2,A3,A4,A5,B1 etapa
    class B2 jogo
```

| Cor | Significado |
|---|---|
| 🟩 Verde | Etapa que gera documentos dos autos, cadastrados no caso |
| 🟧 Laranja | Acontece no jogo |

**O que o aluno vê, e quando:**

| Momento | O que vê | O que não vê |
|---|---|---|
| **Antes do plenário** | Todos os autos, numa linha do tempo do processo: boletim, laudos, depoimentos, denúncia, pronúncia, fotos e a lista de provas | A verdade (o gabarito), os segredos das testemunhas e o roteiro de armadilhas |
| **Durante o plenário** | Os autos numa aba ao lado da ata, pra consultar como um advogado consulta a pasta dele, sem perder a cena de vista | O que a testemunha vai dizer agora: ela pode mudar a versão na hora |
| **Depois** | No replay e nos bastidores: onde estavam as distorções e o que ficou pra trás | — |

**Os autos são os mesmos pros dois lados.** O promotor não tem provas secretas: tem só a estratégia dele e o roteiro de armadilhas, que o orquestrador entrega. A defesa tem uma coisa a mais: a **conversa com o cliente**. Antes do plenário, o réu conta a versão dele em reserva, com detalhes que não estão nos autos e que ele talvez não queira que você use.

**A história do caso** passa logo que o aluno escolhe o caso, antes da dificuldade: cenas curtas, com data, hora e som, e tudo censurado. O autor é uma silhueta, a testemunha tem o rosto borrado e os nomes têm tarja. Ela dá o clima e só mostra o que já está nos autos.

**O aviso de ficção** é a capa da pasta dos autos. Vem depois da conversa e antes deles, igual em todos os casos: os personagens são fictícios, a IA pode errar e o simulador não substitui orientação jurídica.

A conversa é uma cena curta, antes dos autos: o réu resume o caso em poucas falas e, quando o caso tem, o aluno escolhe o que mais perguntar. Dá para pular, e o texto inteiro fica guardado junto dos autos.

**As ajudas de leitura**, iguais em todos os níveis, explicam o que cada coisa é, sem dizer onde está a contradição:

| Ajuda | O que faz |
|---|---|
| Etapa e explicação | Agrupa os documentos em polícia, perícia e justiça, e diz numa frase o que é cada um |
| Quem é quem | Retrato, nome e papel de quem aparece no documento |
| Linha do tempo | Recebe os horários que o documento cita, só depois que o aluno abre o documento |
| Progresso | Marca o que já foi lido |
| Grifos | Guarda as frases que o aluno marcou e leva todas para o plenário |
| Citação | Põe a frase escolhida na fala do aluno, com o nome e a data do documento. Quem escolhe a frase é ele |
| Pessoa da cena | No plenário, clicar em alguém mostra os documentos em que a pessoa aparece |

| Nível | Como os autos aparecem |
|---|---|
| 🟢 Fácil | Poucos documentos, e os importantes vêm marcados |
| 🟡 Médio | Todos os documentos, sem marca |
| 🔴 Difícil | Documentos irrelevantes no meio, como num processo real de centenas de páginas: o aluno precisa achar o que importa |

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

É onde as contradições aparecem: o aluno faz perguntas à testemunha e compara as respostas com o que está nos autos.

| Área | O que mostra |
|---|---|
| Testemunha | No centro, com expressão (`neutro`, `nervoso`…) que muda conforme é pressionada |
| Sua pergunta | Por voz ou texto, com a transcrição aparecendo enquanto você fala |
| Autos lado a lado | Depoimento anterior, laudo P3 e mapa do local, pra comparar com a resposta de agora |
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
    Q1{"1. A vítima morreu por causa<br/>do ferimento descrito?<br/>(materialidade)"} -->|4 votos não| ABS["Absolvido<br/>votação encerrada"]
    Q1 -->|4 votos sim| Q2{"2. Foi o réu quem causou<br/>esse ferimento?<br/>(autoria)"}
    Q2 -->|4 votos não| ABS
    Q2 -->|4 votos sim| Q3{"3. O jurado absolve<br/>o acusado?"}
    Q3 -->|4 votos sim| ABS
    Q3 -->|4 votos não| CON["Condenado<br/>seguem os quesitos sobre a pena"]

    classDef fim fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    classDef con fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class ABS fim
    class CON con
```

Na legítima defesa, o fato aconteceu e foi o réu, mas não há crime. Quem aceita essa tese vota **sim** nos dois primeiros quesitos e **sim** no terceiro.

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
| Autos | Poucos documentos, os importantes marcados | Todos, sem marca | Com documentos irrelevantes no meio |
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

> [!TIP]
> Detalhes de implementação da fase 1 em [docs/ARQUITETURA.md](docs/ARQUITETURA.md). Ordem de construção, escopo e o que ficou para depois em [docs/EXECUCAO.md](docs/EXECUCAO.md).

## 🏗️ Arquitetura geral

> [!IMPORTANT]
> **Princípio central:** a IA não controla o fluxo, o código controla. O orquestrador decide quem fala e quando. A IA só produz a fala.

```mermaid
flowchart TB
    subgraph WEB["apps/web · React + Vite"]
        direction LR
        UI["Plenário 2D<br/>sprites, balões, cronômetro"]
        VOZ["Voz de entrada<br/>Web Speech API"]
    end

    subgraph API["apps/api · Node + TypeScript"]
        ORQ["Orquestrador<br/>máquina de estados, sem IA"]
        CTX["Montador de contexto<br/>uma visão por agente"]
        LLM["Porta de IA<br/>troca modelo e provedor<br/>por configuração"]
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
    UI -->|REST: comandos| ORQ
    ORQ -->|SSE: eventos públicos| UI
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
│   ├── web/              # React + Vite: plenário, voz de entrada
│   └── api/              # Node + TS (Fastify): sessões, REST + SSE, chamadas de IA
│       └── prisma/       # schema e migrations
├── packages/
│   ├── contracts/        # schemas Zod compartilhados: caso, comandos, eventos
│   └── engine/           # TS puro: máquina de estados do rito (100% testável)
├── cases/
│   ├── 01-bar-da-esquina/caso.json
│   └── 02-vigia-da-fabrica/caso.json
├── scripts/              # validar casos, gerar convites, jogar no terminal, evals
├── docs/                 # ARQUITETURA.md, EXECUCAO.md, prints
└── README.md
```

---

## 📐 Regras do jogo

As regras ficam em **quatro camadas**, cada uma num lugar e com um dono diferente. A IA não define nenhuma delas: só gera falas dentro do que as regras permitem.

| Camada | O que define | Onde fica | Quem muda | Com que frequência |
|---|---|---|---|---|
| **Rito** | Fases, ordem, tempos, quem tem a palavra, quais intervenções valem em cada momento, votação por quesitos | Código, em `packages/engine` | Dev, com base na lei | Rara |
| **Nível** | Modelo de cada agente, destaque na ata, nº de armadilhas, documentos irrelevantes, dicas | Configuração (JSON) | Dev ou produto | Às vezes |
| **Caso** | Autos, provas, personagens, verdade, roteiro de armadilhas, teses válidas | Cadastro do caso (admin) | Autor do caso + revisão jurídica | A cada caso |
| **Pontuação** | Quanto vale cada acerto, a rubrica do avaliador | Configuração (JSON) | Produto | Às vezes |

A ordem de força é: **o rito manda sobre tudo.** Um caso não consegue criar uma intervenção que o rito não permite, e um nível não consegue mudar o tempo de uma fase.

**Camada do rito, como dado e não como if espalhado:**

```ts
// packages/engine/src/rito-juri.ts: iguais pra todo caso
export const RITO_JURI = {
  versao: 1,
  aparteSegundos: 30,
  votosParaEncerrarQuesito: 4,
  fases: [
    { id: 'INQUIRICAO', quemFala: ['DEFESA', 'ACUSACAO'], intervencoesContraOOutroLado: ['INDEFERIMENTO', 'PELA_ORDEM'] },
    { id: 'ACUSACAO', minutos: 5, quemFala: ['ACUSACAO'], intervencoesContraOOutroLado: ['PELA_ORDEM', 'APARTE', 'PROTESTO_EM_ATA'] },
    { id: 'DEFESA', minutos: 5, quemFala: ['DEFESA'], intervencoesContraOOutroLado: [] },
    { id: 'REPLICA', minutos: 3, opcional: true, quemFala: ['ACUSACAO'], intervencoesContraOOutroLado: ['PELA_ORDEM', 'APARTE', 'PROTESTO_EM_ATA'] },
    { id: 'TREPLICA', minutos: 3, somenteSeHouve: 'REPLICA', quemFala: ['DEFESA'], intervencoesContraOOutroLado: [] },
    { id: 'QUESITOS', quemFala: [], intervencoesContraOOutroLado: [] },
  ],
} as const;

// Intervenção só vale quando a palavra é do outro lado e a fase permite
export function podeIntervir(estado: Estado, lado: Lado, tipo: Intervencao): boolean {
  const fase = RITO_JURI.fases.find((f) => f.id === estado.fase);
  if (!fase || estado.comAPalavra === lado) return false;
  return (fase.intervencoesContraOOutroLado as readonly string[]).includes(tipo);
}
```

Cada regra do rito tem um teste com o artigo da lei no nome (por exemplo, `art-483 encerra o quesito no 4º voto`). Assim, quando alguém de Direito revisar, dá pra conferir regra por regra.

**Camada de pontuação: só o que dá pra verificar pelo roteiro.**

```ts
export const PONTOS = {
  PELA_ORDEM_EM_DISTORCAO_PLANTADA: 10,
  PROTESTO_EM_ARMADILHA_PLANTADA: 10,
  CONTRADICAO_CONFRONTADA_NA_INQUIRICAO: 8,
  DISTORCAO_FORA_DO_ROTEIRO_DETECTADA: 3, // bônus do verificador, nunca negativo
} as const;
```

> [!IMPORTANT]
> Nenhuma regra de pontuação tira ponto com base na opinião da IA. Intervenção sem fundamento não perde ponto: aparece no feedback como "intervenção sem base nos autos".

O rito, o nível e o caso usados ficam gravados na partida (`rito_versao`, `nivel`, `case_pack_versao`). Se uma regra mudar depois, o replay antigo continua mostrando a partida como ela foi.

---

## 🔒 Quem sabe o quê (contexto isolado)

Cada agente recebe só a parte do caso que o personagem saberia. É isso que deixa cada um coerente e permite mentir de forma consistente.

| Informação | Orquestrador | Aluno (defesa) | Juiz | Promotor | Testemunha | Jurados |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Verdade completa dos fatos | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Autos do processo | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Ata pública (o que foi dito no plenário) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Regras do rito | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Estratégia da acusação | ✅ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Conversa reservada com o réu | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| O próprio depoimento anterior | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| O que a testemunha viu e esconde | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Jurisprudência permitida | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Roteiro de distorções e armadilhas | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

Os autos são os mesmos pros dois lados. Os jurados não leem os autos: no júri real, eles conhecem o caso pelo que é dito e mostrado no plenário.

O promotor não conhece a verdade nem o roteiro. Quando o roteiro manda distorcer um fato ou usar um argumento proibido, o promotor escreve só um marcador (`{{T1}}`) no discurso, e o orquestrador troca o marcador pela frase cadastrada. Assim a frase falsa sai exatamente como foi escrita no caso, e a linha da ata já nasce ligada aos fatos que ela distorce.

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

## 🏭 Cadastro de casos

Cada caso é cadastrado como um **processo completo**: autos, provas, personagens e o que realmente aconteceu. O autor não escreve tudo à mão:

```mermaid
flowchart LR
    A["Autor escreve a verdade<br/>e as armadilhas"] --> B["IA rascunha os autos<br/>em JSON validado"]
    B --> C{"Checagem<br/>automática"}
    C -->|erros| A
    C -->|ok| D["Revisão jurídica"]
    D -->|ajustes| A
    D -->|aprovado| E["Publicado<br/>versão congelada"]

    classDef humano fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef sistema fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    classDef ia fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    class A,D humano
    class C,E sistema
    class B ia
```

**Os blocos do cadastro:**

| # | Bloco | O que tem | Quem vê no jogo |
|:-:|---|---|---|
| 1 | Ficha | Título, crime, resumo, nível, duração, o que o caso ensina, status e versão | Todos |
| 2 | A verdade | Linha do tempo real e os fatos numerados (F1, F2…) | Só o sistema |
| 3 | Autos | Os documentos do processo, em ordem: tipo, data, quem assina, etapa, texto, quem aparece, horários e fatos citados e **data de juntada** | Aluno e agentes, conforme o papel |
| 4 | Provas | Laudos, fotos e objetos: o que provam, quem juntou e quando | Autos |
| 5 | Personagens | Réu, testemunhas, promotor e juiz: perfil, o que sabem, o que escondem, quando cedem, o que disseram antes | Cada agente vê só o seu |
| 6 | Prólogo | As cenas censuradas que contam a história antes da dificuldade: desenho, dia, hora, texto e o documento de onde cada uma sai | Só o aluno |
| 7 | Conversa com o cliente | O que o réu conta em reserva ao advogado: as falas, em ordem, e as perguntas opcionais | Só o aluno |
| 8 | Roteiro | Distorções e armadilhas por fase e nível, com a fala pronta e a reação esperada | Só o sistema |
| 9 | Teses | Teses válidas da defesa e da acusação, jurisprudência permitida | Agentes e avaliador |
| 10 | Jurados e avaliação | 7 perfis de jurado, a rubrica e a regra do veredito | Jurados, avaliador e bastidores |

**Checagem automática antes de publicar:**

| Checagem | Por quê |
|---|---|
| Toda distorção aponta pra um fato **e** pra um documento dos autos que mostra a verdade | Se o aluno não tem como saber que é mentira, a armadilha é injusta |
| Todo horário da linha do tempo está escrito no documento que o cita | A ajuda não pode dizer mais do que os autos dizem |
| Toda cena do prólogo sai de um documento que existe em todos os níveis, com a hora escrita nele e sem o nome de ninguém | A história passa antes da escolha do nível e não pode entregar o caso |
| Cada documento tem um nome curto, sem repetir | É por ele que o aluno acha o documento no meio da partida |
| As datas fazem sentido (boletim antes da denúncia, denúncia antes da pronúncia…) | Processo com data trocada perde credibilidade |
| O documento da armadilha do art. 479 foi juntado a menos de 3 dias úteis da sessão | Senão não é armadilha |
| Cada testemunha só "sabe" fatos que estão no depoimento ou nos segredos dela | Evita a IA vazar o gabarito |
| Cada nível tem pelo menos uma distorção | Senão o nível não tem o que pontuar |
| Nomes, endereços e datas são fictícios | Anonimização, se o caso foi inspirado em um real |

O formato é um schema em TypeScript (com Zod), o mesmo usado pra validar o rascunho da IA e o cadastro manual:

```ts
const DocumentoSchema = z.object({
  id: z.string(),
  tipo: z.enum(['BOLETIM', 'LAUDO', 'DEPOIMENTO_DELEGACIA', 'DENUNCIA', 'RESPOSTA_ACUSACAO',
                'DEPOIMENTO_JUIZO', 'INTERROGATORIO', 'PRONUNCIA', 'FOTO', 'OUTRO']),
  titulo: z.string(),
  dataDocumento: z.string().date(),
  dataJuntada: z.string().date(),
  assinadoPor: z.string(),
  conteudo: z.string(),
  etapa: z.enum(['POLICIA', 'PERICIA', 'JUSTICA']),
  pessoas: z.array(z.string()), // quem aparece no documento
  horarios: z.array(z.object({ quando: z.string(), rotulo: z.string(), texto: z.string() })),
  fatosCitados: z.array(z.object({ fatoId: z.string(), fiel: z.boolean() })),
  relevante: z.boolean(), // false = documento de enchimento do nível Difícil
});
```

Antes de publicar, o autor usa **"jogar como aluno"** pra testar o caso do começo ao fim.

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
    O->>P: ata resumida + estratégia + marcador T1
    P-->>O: segmentos com fala e emoção, em stream
    O->>O: troca o marcador T1 pela frase do roteiro
    loop no ritmo da fala
        O->>DB: grava cada segmento como linha da ata (T1 ligada a F7 e F8)
        O-->>W: linha + emoção do sprite, por SSE
    end
    A->>W: contesta a linha 22:03 e fala
    W->>O: id da linha + transcrição
    O->>O: pausa a fala do promotor
    O->>O: a linha tem alegação distorcida? (sim: F7 e F8)
    O->>J: fatos F7 e F8 + transcrição, a correção está certa?
    J-->>O: JSON com decisão e fala
    O->>DB: grava PELA_ORDEM com pontuação
    O-->>W: juiz concede a palavra
    O->>O: retoma a fala do promotor
```

A fala do promotor sai em pedaços, no ritmo de quem fala, e cada pedaço vira uma linha da ata. Se a IA devolvesse o discurso inteiro de uma vez, não existiria o "durante a fala do promotor".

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
    CASE_PACK ||--o{ DOCUMENT : autos
    DOCUMENT }o--o{ FACT : cita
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
        string status "RASCUNHO, REVISAO_JURIDICA, PUBLICADO"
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
        date data_juntada
    }
    DOCUMENT {
        string id PK
        string case_pack_id FK
        string tipo "BOLETIM, LAUDO, DENUNCIA, ..."
        string titulo
        date data_documento
        date data_juntada
        string assinado_por
        text conteudo
        boolean relevante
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
        int rito_versao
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
- `DOCUMENT` são os autos: cada documento diz quais fatos cita e se cita fielmente. É daí que a checagem automática descobre se toda distorção tem a verdade em algum lugar dos autos.
- `SESSION.case_pack_versao` congela a versão do caso usada na partida, pra que um replay antigo não quebre quando o caso for editado.
- `CLASSROOM` e `ASSIGNMENT` existem só no caminho do portal, pra área do professor. O estado da sessão pode ser reconstruído do zero a partir dela, o que dá replay de graça.

> [!NOTE]
> Este é o modelo do produto. Na fase 1 o banco tem só 5 tabelas (`Tester`, `Session`, `Event`, `LlmCall`, `Evaluation`): o caso fica em JSON no repositório e as alegações ficam dentro do evento. Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md#12-banco-da-fase-1).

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
- ✅ Avaliador roda uma vez só, no fim da partida (em lote quando o volume justificar)
- ✅ A linha marcada na ata diz o que o aluno contesta, sem gastar uma chamada de IA pra descobrir

---

## 🗺️ Roadmap

A pergunta que importa vem primeiro: **o aluno termina a partida e joga de novo sem ninguém pedir?** Por isso a fase 1 é em texto, sem sprite e sem voz da IA. Só o aluno fala, com a voz de entrada do navegador.

```mermaid
gantt
    title Roadmap: texto primeiro
    dateFormat YYYY-MM-DD
    axisFormat %d/%m

    section Fase 1 · texto + voz de entrada
    Motor do rito + ata (event log)          :a1, 2026-12-14, 5d
    Caso 01 com distorções e 1 armadilha     :a2, after a1, 3d
    Promotor, testemunha e juiz              :a3, after a1, 4d
    Pela ordem, quesitos e avaliador         :a4, after a3, 3d

    section Validação
    Teste com 5 a 10 alunos e 1 professor    :milestone, m1, after a4, 0d

    section Fase 2 · só se o teste passar
    Voz da IA                                :b1, after m1, 5d
    Plenário 2D e plenário vivo              :b2, after m1, 8d
    Tutorial e mais armadilhas               :b3, after b2, 5d

    section Fase 3
    Área do professor + portal               :c1, after b3, 10d
```

**Fase 1 · texto + voz de entrada** (plano detalhado em [docs/EXECUCAO.md](docs/EXECUCAO.md))

- [ ] Motor do rito (máquina de estados) e ata como event log
- [ ] Caso 01 cadastrado como processo completo (autos, provas, verdade e roteiro), em JSON validado pelo schema
- [ ] Tela dos autos em texto, antes do plenário
- [ ] Promotor, testemunha e juiz com contexto isolado e cache de prompt
- [ ] Camada de IA trocável: modelo e provedor de cada agente definidos por configuração
- [ ] Pela ordem contestando a linha da ata, com pontuação pelo roteiro plantado
- [ ] Voz de entrada do aluno (Web Speech API, Chrome e Edge), com texto como alternativa
- [ ] Votação por quesitos (7 jurados num JSON, apuração no motor) e painel de bastidores
- [ ] Avaliador pós-partida
- [ ] Convite por código para cada aluno do teste

**Fica para quando possível:** interrogatório do réu, réplica e tréplica. Já estão previstos no motor, só desligados no rito do protótipo.

**Teste com 5 a 10 alunos de Direito e 1 professor de prática penal.** Métricas:

| Pergunta | Como medir |
|---|---|
| Terminam a partida? | % de partidas que chegam ao veredito |
| Jogam de novo sem você pedir? | Quantos começam uma 2ª partida em até 7 dias |
| O professor usaria em aula? | Pergunta direta no fim do teste |

**Fase 2 · só se o teste passar:** voz da IA, plenário 2D com sprites, plenário vivo, tela de inquirição, conversa livre com o cliente, tutorial, mais armadilhas e o admin de cadastro com rascunho por IA.

**Fase 3:** área do professor e entrada pelo portal da faculdade.

**Fora do protótipo (de propósito):** promotor pedindo aparte durante a sua fala, multiplayer, modo "você é o juiz", outros ritos, editor de casos.

---

## 🚀 Rodando localmente

<details>
<summary><b>Clique para ver o passo a passo</b></summary>

<br/>

**Pré-requisitos:** Node 24+, pnpm, PostgreSQL e uma chave de API de IA.

```bash
git clone https://github.com/<seu-usuario>/pela-ordem-prototype.git
cd pela-ordem-prototype
pnpm install

cp apps/api/.env.example apps/api/.env
# preencha DATABASE_URL, DIRECT_URL e a chave da API de IA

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