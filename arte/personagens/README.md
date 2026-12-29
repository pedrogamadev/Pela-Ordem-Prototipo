# Personagens

Ilustrações dos personagens do plenário, do cartaz do caso e da conversa com o cliente, geradas com IA (Gemini). São pessoas fictícias.

## Onde fica cada coisa

| Pasta | O que tem | Vai para o navegador? |
|---|---|---|
| `apps/web/public/personagens/` | Versão final: WebP 640 x 640, fundo transparente, cerca de 35 KB. Jurados: 190 x 277, cerca de 15 KB | Sim |
| `arte/personagens/` | Original: WebP 1024 x 1024, fundo verde. Serve de referência para gerar novas emoções. Os jurados vêm numa imagem só, `J1-a-J7.webp` | Não |

As duas pastas têm a mesma estrutura. **Personagem que pode voltar em outro caso fica em `comum/`: promotor, juiz e a defesa. Réu, vítima, testemunha e jurado ficam na pasta do caso.**

```
personagens/
├── comum/
│   ├── promotores/             personagens.promotor.id
│   │   ├── henrique-sales/     caso 01
│   │   │   ├── neutro.webp
│   │   │   ├── nervoso.webp
│   │   │   ├── irritado.webp
│   │   │   └── confiante.webp
│   │   └── celina-rocha/       caso 02, com as mesmas 4 emoções
│   ├── juizes/                 personagens.juiz.id, só com neutro.webp
│   │   ├── helena-prado/       caso 01
│   │   └── anselmo-queiroz/    caso 02
│   └── defesa/neutro.webp      o aluno, igual em todos os casos
└── 01-bar-da-esquina/          id do caso (ficha.id)
    ├── reu/neutro.webp
    ├── vitima/neutro.webp      pede `"figura": "VITIMA"` na pessoa dela, em pessoasDosAutos
    ├── testemunhas/
    │   └── marlene/            personagens.testemunhas[].id, com as mesmas 4 emoções
    └── jurados/J1.webp         jurados[].id, de J1 a J7
```

O `caso.json` diz por id qual promotor e qual juiz o caso usa. Nome, cargo, estilo e estratégia continuam no caso: só as imagens são compartilhadas. Um teste (`scripts/imagens-dos-personagens.test.ts`) falha se um caso apontar para uma imagem que não existe.

O nome do arquivo é o valor de `Emocao` em `packages/contracts/src/comum.ts`. O endereço sai dos dados que o jogo já tem, sem tabela de tradução:

```
/personagens/01-bar-da-esquina/testemunhas/marlene/nervoso.webp
/personagens/comum/promotores/henrique-sales/nervoso.webp
```

`neutro.webp` é obrigatório para todo personagem, menos os jurados. Se faltar outra emoção, use o neutro.

## Situação

Cada caso tem quem acusa e quem preside o júri. O promotor e a juíza do caso 01 não aparecem no caso 02. A defesa é a mesma nos dois.

### Caso 01

| Personagem | Imagens | Pronto |
|---|---|---|
| Marlene, testemunha | 4 emoções | Sim |
| Dr. Henrique, promotor | 4 emoções | Sim |
| Dra. Helena, juíza | neutro | Sim |
| Rafael, réu | neutro | Sim |
| Valdir, vítima | neutro | Sim |
| Defesa (aluno) | neutro, de costas | Sim |
| Jurados J1 a J7 | 1 cada | Sim |

### Caso 02

| Personagem | Imagens | Pronto |
|---|---|---|
| Nivaldo, testemunha | 4 emoções | Sim |
| Dra. Celina, promotora | 4 emoções | Sim |
| Dr. Anselmo, juiz | neutro | Sim |
| Damião, réu | neutro | Sim |
| Tiago, vítima | neutro | Sim |
| Jurados J1 a J7 | 1 cada | Sim |

## Cuidados do caso 01

- Marlene aparece sem óculos: a miopia é o segredo dela.
- Valdir tem folhas verdes na camisa e olhos verdes. Ao tirar o fundo verde, eles não podem ser afetados.
- Rafael usa camisa social azul-clara, de botões, sem algemas: a testemunha viu um homem de camisa escura.
- A juíza não pode ter o mesmo rosto da Marlene: as duas aparecem juntas na inquirição.
- A defesa aparece de costas, para servir a qualquer aluno.

## Cuidados do caso 02

- Damião aparece sem uniforme, sem quepe e sem arma: é o réu no plenário, e não o vigia em serviço.
- Nivaldo usa camisa polo de encarregado, sem logotipo.
- Tiago também tem bigode e camisa polo. O que o separa do Nivaldo são o cabelo comprido e despenteado, a cicatriz no nariz e a cor da camisa: bege no Tiago, azul-marinho no Nivaldo.
- Celina tem cabelo ruivo na altura do queixo, olhos verdes e a beca com faixas vermelhas da acusação. Ao tirar o fundo verde, os olhos dela não podem ser afetados.
- Anselmo tem cabelo grisalho penteado para trás, sem barba, e a toga preta com faixas cinza.
- Anselmo não pode ter o mesmo rosto do Damião nem do Nivaldo: os três aparecem na mesma sessão.
- Nivaldo não pode ter o mesmo rosto de um jurado: todos aparecem na mesma sessão. O J2 também tem bigode, e o que os separa são os óculos e a camisa verde.

## Como criar um personagem

1. Gere o **neutro** primeiro, com o prompt abaixo e uma imagem aprovada anexada como referência de estilo.
2. Aprove o neutro ao lado dos personagens prontos, em fundo escuro (`#1a1612`).
3. Gere cada emoção como edição do **neutro**, nunca de outra emoção: o rosto muda um pouco a cada passo.
4. Guarde o original aqui. Remova o fundo, reduza para 640 x 640 e guarde a versão final em `apps/web/public/personagens/`.
5. Em roupa escura, clareie de leve a borda, senão ela some no fundo do plenário.

Prompt do neutro:

```text
Crie uma ilustração digital pintada, com contorno escuro visível e pinceladas aparentes. Não pode parecer uma fotografia.
Use a imagem anexada somente como referência de estilo do desenho, luz e enquadramento. Não copie o rosto, a idade nem a roupa.
Personagem: [nome, idade, profissão, cabelo, roupa].
Expressão: neutra, boca fechada, olhando para a frente.
Enquadramento: busto, de frente, centralizado, com margem em volta.
Fundo: verde liso #00FF00, sem sombra, cenário ou texto. Formato quadrado.
```

Prompt de cada emoção, na mesma conversa:

```text
Use como referência o desenho com expressão neutra que você gerou nesta conversa. Mude somente a expressão: [descrição]. Exagere um pouco, para ser reconhecida em tamanho pequeno.
Mantenha o estilo de ilustração com contorno escuro e pinceladas. Não pode parecer uma fotografia.
Mantenha rosto, idade, cabelo, roupa, luz, enquadramento, tamanho e fundo verde liso #00FF00.
```
