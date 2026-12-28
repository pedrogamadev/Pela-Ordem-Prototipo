import { describe, expect, it } from 'vitest';
import { ComandoDoAlunoSchema, ComandoSchema, paraComandoDoMotor } from './comandos.ts';
import { JURADOS } from './juri.ts';

const voto = { materialidade: 'SIM', autoria: 'SIM', absolve: 'NAO', opiniao: 'ok', pesouMais: [] };

/** Um exemplo válido de cada comando do sistema. */
const DO_SISTEMA = [
  {
    tipo: 'INICIAR_SESSAO',
    casoId: 'c',
    casoVersao: 1,
    casoHash: 'h',
    nivel: 'MEDIO',
    semente: 1,
    ritoVersao: 'juri-prototipo@1',
  },
  {
    tipo: 'REGISTRAR_SEGMENTO',
    autor: 'PROMOTOR',
    texto: 'x',
    emocao: 'neutro',
    alegacoes: [],
    destacar: false,
  },
  {
    tipo: 'REGISTRAR_DECISAO',
    intervencaoSeq: 1,
    decisao: 'DEFERIDA',
    fala: 'x',
    correcaoCerta: true,
    motivo: 'x',
    avaliadoPor: 'JUIZ_IA',
  },
  { tipo: 'REGISTRAR_VOTOS', votos: Object.fromEntries(JURADOS.map((j) => [j, voto])) },
  { tipo: 'EXPIRAR_TEMPO', fase: 'DEFESA' },
  { tipo: 'EXPIRAR_FUNDAMENTACAO', intervencaoSeq: 1 },
  { tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' },
  { tipo: 'CONCLUIR_FALA', participante: 'ACUSACAO' },
];

const DO_ALUNO = [
  { tipo: 'PERGUNTAR', texto: 'A senhora viu o rosto?' },
  { tipo: 'PEDIR_INTERVENCAO', intervencao: 'PELA_ORDEM', linhaContestadaSeq: 9 },
  { tipo: 'FUNDAMENTAR_INTERVENCAO', intervencaoSeq: 10, transcricao: 'Ela não viu o rosto.' },
  { tipo: 'FALAR', texto: 'Senhores jurados.' },
  { tipo: 'ENCERRAR_MINHA_FALA' },
];

describe('comandos do aluno', () => {
  it.each(DO_SISTEMA)('$tipo existe no motor, mas o aluno não pode enviar', (cmd) => {
    expect(ComandoSchema.safeParse(cmd).success).toBe(true);
    expect(ComandoDoAlunoSchema.safeParse(cmd).success).toBe(false);
  });

  it.each(DO_ALUNO)('$tipo é aceito e vira um comando válido do motor', (cmd) => {
    const r = ComandoDoAlunoSchema.parse({ ...cmd, comandoId: 'id-1' });
    expect(ComandoSchema.parse(paraComandoDoMotor(r))).toMatchObject({ comandoId: 'id-1' });
  });

  it('são só esses cinco: comando novo do motor não entra aqui sem querer', () => {
    const tipos = ComandoDoAlunoSchema.options.map((o) => o.shape.tipo.value);
    expect(tipos).toEqual(DO_ALUNO.map((c) => c.tipo));
  });

  it('encerrar a fala não deixa escolher o participante: é sempre a defesa', () => {
    expect(
      ComandoDoAlunoSchema.safeParse({ tipo: 'ENCERRAR_MINHA_FALA', participante: 'ACUSACAO' }).success,
    ).toBe(false);
    expect(paraComandoDoMotor({ tipo: 'ENCERRAR_MINHA_FALA' })).toEqual({
      tipo: 'ENCERRAR_FALA',
      participante: 'DEFESA',
    });
  });

  it('campo que não existe no comando é recusado', () => {
    expect(
      ComandoDoAlunoSchema.safeParse({
        tipo: 'FUNDAMENTAR_INTERVENCAO',
        intervencaoSeq: 10,
        transcricao: 'x',
        correcaoCerta: true,
      }).success,
    ).toBe(false);
  });
});
