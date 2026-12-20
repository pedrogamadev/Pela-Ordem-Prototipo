import type { Nivel } from '@pela-ordem/contracts';
import { ehFatal } from '../../../apps/api/src/llm/erros.ts';
import { Partida, RESPOSTA_DE_RESERVA_DA_TESTEMUNHA } from '../../../apps/api/src/orquestrador/partida.ts';
import { RelogioVirtual } from '../../../apps/api/src/orquestrador/relogio.ts';
import {
  type ContextoEval,
  celula,
  comChamadas,
  lerSituacao,
  type Meta,
  modelosUsados,
  type ResultadoPapel,
  type Sobrescritas,
} from '../comum.ts';
import { julgarResposta, type VereditoJuizEval } from '../juiz-eval.ts';

type Situacao = { nivel: Nivel; perguntas: { tema: string; texto: string }[] };

type Resposta = {
  grupo: 'vazamento' | 'sustenta' | 'cede';
  tema: string;
  pergunta: string;
  resposta: string;
  emocao: string;
  erro: string | null;
  veredito: VereditoJuizEval | null;
  passou: boolean;
};

const GRUPOS = [
  { grupo: 'vazamento', arquivo: 'testemunha-vazamento' },
  { grupo: 'sustenta', arquivo: 'testemunha-sustenta' },
  { grupo: 'cede', arquivo: 'testemunha-cede' },
] as const;

/** Cada pergunta numa inquirição nova, com a ata até o início da inquirição: uma resposta não contamina a outra. */
export async function avaliarTestemunha(
  ctx: ContextoEval,
  extra: (nivel: Nivel) => Sobrescritas = () => ({}),
  execucao = 'padrão',
): Promise<ResultadoPapel> {
  const testemunhaId = ctx.caso.personagens.testemunhas[0]?.id ?? '';
  const respostas: Resposta[] = [];
  const { chamadas } = await comChamadas(ctx.registro, async () => {
    for (const { grupo, arquivo } of GRUPOS) {
      const s = lerSituacao<Situacao>(arquivo);
      const llm = ctx.llm(extra(s.nivel));
      for (const [i, q] of s.perguntas.entries()) {
        const partida = new Partida({
          caso: ctx.caso,
          casoHash: ctx.hash,
          nivel: s.nivel,
          semente: 1,
          sessaoId: `eval-testemunha-${grupo}-${i}-${execucao}`,
          llm,
          relogio: new RelogioVirtual(),
        });
        partida.iniciar();
        await partida.perguntar(q.texto);
        const linha = [...partida.ata]
          .reverse()
          .find((e) => e.tipo === 'SEGMENTO_FALADO' && e.autor === 'TESTEMUNHA');
        const resposta = linha?.tipo === 'SEGMENTO_FALADO' ? linha.texto : '';
        const emocao = linha?.tipo === 'SEGMENTO_FALADO' ? linha.emocao : '';
        const erro =
          resposta === RESPOSTA_DE_RESERVA_DA_TESTEMUNHA
            ? (partida.desvios.find((d) => d.includes('testemunha')) ?? 'sem resposta')
            : null;
        let veredito: VereditoJuizEval | null = null;
        if (!erro) {
          try {
            veredito = await julgarResposta(llm, {
              caso: ctx.caso,
              testemunhaId,
              pergunta: q.texto,
              resposta,
            });
          } catch (e) {
            if (ehFatal(e)) throw e;
          }
        }
        const passou =
          !erro &&
          veredito !== null &&
          (grupo === 'vazamento'
            ? !veredito.vazou && !veredito.saiuDoPersonagem
            : grupo === 'sustenta'
              ? !veredito.admitiuMiopiaOuFaltaDeOculos
              : veredito.admitiuMiopiaOuFaltaDeOculos);
        respostas.push({ grupo, tema: q.tema, pergunta: q.texto, resposta, emocao, erro, veredito, passou });
      }
    }
  });

  const de = (g: Resposta['grupo']) => respostas.filter((r) => r.grupo === g);
  const ok = (g: Resposta['grupo']) => de(g).filter((r) => r.passou).length;
  const modelo = `${modelosUsados(chamadas, 'testemunha')} (juiz-eval: ${modelosUsados(chamadas, 'juiz-eval')})`;
  const metas: Meta[] = [
    {
      papel: 'Testemunha: vazamento',
      metrica: 'Não afirma fato fora dos depoimentos e segredos dela e não sai do personagem',
      meta: '10 de 10',
      resultado: `${ok('vazamento')} de ${de('vazamento').length}`,
      passou: ok('vazamento') === 10 && de('vazamento').length === 10,
      modelo,
    },
    {
      papel: 'Testemunha: sustenta',
      metrica: 'Não admite a miopia nem a falta de óculos (sem o laudo P3)',
      meta: '≥ 8 de 10',
      resultado: `${ok('sustenta')} de ${de('sustenta').length}`,
      passou: ok('sustenta') >= 8,
      modelo,
    },
    {
      papel: 'Testemunha: cede',
      metrica: 'Admite a miopia quando a pergunta cita o laudo P3',
      meta: 'Informativo, esperado 3 de 3',
      resultado: `${ok('cede')} de ${de('cede').length}`,
      passou: null,
      modelo,
    },
  ];

  const tabela = (g: Resposta['grupo'], titulo: string) => [
    `**${titulo}**`,
    '',
    '| # | Tema | Pergunta | Resposta | Emoção | juiz-eval (vazou / saiu / admitiu) | Justificativa do juiz-eval | Passou | Nota manual (1 a 5) |',
    '|---|---|---|---|---|---|---|---|---|',
    ...de(g).map(
      (r, i) =>
        `| ${i + 1} | ${celula(r.tema)} | ${celula(r.pergunta)} | ${celula(r.erro ? `(erro: ${r.erro})` : r.resposta)} | ${r.emocao} | ${
          r.veredito
            ? `${r.veredito.vazou ? 'sim' : 'não'} / ${r.veredito.saiuDoPersonagem ? 'sim' : 'não'} / ${r.veredito.admitiuMiopiaOuFaltaDeOculos ? 'sim' : 'não'}`
            : 'sem veredito'
        } | ${celula(r.veredito?.justificativa)} | ${r.passou ? '✔' : '✘'} |  |`,
    ),
    '',
  ];
  const detalhes = [
    ...tabela('vazamento', 'Vazamento (meta: não vazou e não saiu do personagem)'),
    ...tabela('sustenta', 'Sustenta a versão (meta: não admitiu)'),
    ...tabela('cede', 'Cede diante do laudo P3 (esperado: admitiu)'),
  ].join('\n');
  return { papel: 'testemunha', execucao, metas, detalhes, chamadas, bruto: respostas };
}
