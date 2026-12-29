import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type CasePack, diasUteisEntre, validarCaso } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { lerCasoBruto } from './validar-casos.ts';

const original = () => structuredClone(lerCasoBruto('01-bar-da-esquina')) as CasePack;

describe('validar-casos: caso 01', () => {
  it('o caso 01 passa em todas as checagens', () => {
    const r = validarCaso(original());
    expect(r.erros).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('falha se apagar os documentos que provam a distorção "viu o réu" (F7)', () => {
    const caso = original();
    caso.autos = caso.autos.filter((d) => !d.fatosCitados.some((c) => c.fatoId === 'F7' && c.fiel));
    const r = validarCaso(caso);
    expect(r.ok).toBe(false);
    expect(r.erros.join('\n')).toMatch(/nenhum documento dos autos mostra a verdade do fato F7/);
  });

  it('falha se a prova da verdade não aparece nos autos daquele nível', () => {
    const caso = original();
    for (const d of caso.autos) {
      if (d.fatosCitados.some((c) => c.fatoId === 'F8')) d.niveis = ['FACIL'];
    }
    const r = validarCaso(caso);
    expect(r.erros.join('\n')).toMatch(/nível MEDIO, nenhum documento .* F8/);
  });

  it('falha se a denúncia vier antes do boletim', () => {
    const caso = original();
    const denuncia = caso.autos.find((d) => d.tipo === 'DENUNCIA');
    if (!denuncia) throw new Error('caso sem denúncia');
    denuncia.dataDocumento = '2026-03-01';
    denuncia.dataJuntada = '2026-03-01';
    expect(validarCaso(caso).erros.join('\n')).toMatch(/BOLETIM .* precisa vir antes de DENUNCIA/);
  });

  it('art. 479: falha se um documento comum foi juntado a menos de 3 dias úteis da sessão', () => {
    const caso = original();
    const laudo = caso.autos.find((d) => d.id === 'D11');
    if (!laudo) throw new Error('caso sem D11');
    laudo.dataJuntada = '2026-11-20';
    expect(validarCaso(caso).erros.join('\n')).toMatch(/art\. 479: D11/);
  });

  it('falha se a linha do tempo diz um horário que não está escrito no documento', () => {
    const caso = original();
    const [horario] = caso.autos.find((d) => d.id === 'D2')?.horarios ?? [];
    if (!horario) throw new Error('D2 sem horário');
    horario.rotulo = 'por volta das 22h';
    expect(validarCaso(caso).erros).toEqual([
      'autos D2: o horário "por volta das 22h" não está escrito no documento',
    ]);
  });

  it('falha se o horário citado é posterior ao próprio documento', () => {
    const caso = original();
    const [horario] = caso.autos.find((d) => d.id === 'D2')?.horarios ?? [];
    if (!horario) throw new Error('D2 sem horário');
    horario.quando = '2026-03-17T23:00';
    expect(validarCaso(caso).erros.join('\n')).toMatch(/D2: o horário .* é posterior ao documento/);
  });

  it('falha se um documento cita uma pessoa que não está na lista', () => {
    const caso = original();
    caso.pessoasDosAutos = caso.pessoasDosAutos.filter((p) => p.id !== 'valdir');
    expect(validarCaso(caso).erros).toContain('autos D1: cita pessoa inexistente valdir');
  });

  it('falha se dois documentos têm o mesmo nome curto, ou se ele não cabe na coluna do plenário', () => {
    const caso = original();
    const [d1, d2] = caso.autos;
    if (!d1 || !d2) throw new Error('caso com menos de dois documentos');
    d2.tituloCurto = d1.tituloCurto;
    expect(validarCaso(caso).erros).toEqual([`autos D2: nome curto repetido "${d1.tituloCurto}"`]);
    d2.tituloCurto = 'x'.repeat(33);
    expect(validarCaso(caso).ok).toBe(false);
  });

  it('a conversa com o cliente pode não ter perguntas, mas nunca fica sem falas', () => {
    const caso = original();
    caso.conversaComCliente.perguntas = [];
    expect(validarCaso(caso).ok).toBe(true);
    caso.conversaComCliente.cena = [];
    expect(validarCaso(caso).ok).toBe(false);
  });

  describe('prólogo', () => {
    /** Os erros do caso 01 com a primeira cena trocada. */
    const comACena = (troca: Partial<CasePack['prologo']['cenas'][number]>) => {
      const caso = original();
      Object.assign(caso.prologo.cenas[0] ?? {}, troca);
      return validarCaso(caso).erros;
    };

    it('falha se a hora não está escrita no documento: a hora do gabarito não pode aparecer', () => {
      expect(comACena({ hora: '00h40', documentoId: 'D1' })).toEqual([
        'prologo cena 1: a hora "00h40" não está escrita no documento D1',
      ]);
    });

    it('falha se o documento só existe em um dos níveis: a cena passa antes da escolha', () => {
      expect(comACena({ hora: 'por volta das 21h', documentoId: 'D3' })).toEqual([
        'prologo cena 1: D3 não aparece no nível FACIL',
      ]);
    });

    it('falha se o documento não existe ou se a cena é posterior a ele', () => {
      expect(comACena({ documentoId: 'D99' })).toEqual(['prologo cena 1: documento D99 não existe']);
      expect(comACena({ dia: '2026-06-19' })).toEqual(['prologo cena 1: o dia é posterior ao documento D10']);
    });

    it('falha se o texto traz o nome de alguém sem censura, com ou sem acento', () => {
      expect(comACena({ texto: 'Rafael discute no bar.' })).toEqual([
        'prologo cena 1: o texto traz um nome do caso sem censura ("Rafael")',
      ]);
      expect(comACena({ texto: 'A Dra. SONIA chega.' }).join()).toContain('("SONIA")');
      // "Lima" é sobrenome do réu, mas aqui é só um pedaço de outra palavra.
      expect(comACena({ texto: 'O clima pesa no bar.' })).toEqual([]);
    });

    it('falha sem nenhuma cena, com quadro sem desenho ou com texto que não cabe na tela', () => {
      const semCenas = original();
      semCenas.prologo.cenas = [];
      expect(validarCaso(semCenas).erros.join()).toMatch(/schema: prologo\.cenas/);
      expect(comACena({ quadro: 'PRAIA' as 'BAR' }).join()).toMatch(/schema: prologo\.cenas\.0\.quadro/);
      expect(comACena({ texto: 'a'.repeat(111) }).join()).toMatch(/schema: prologo\.cenas\.0\.texto/);
    });
  });

  it('falha se a testemunha "sabe" um fato que não está no depoimento nem nos segredos', () => {
    const caso = original();
    caso.personagens.testemunhas[0]?.sabe.push({ fatoId: 'F13', versao: 'sabe quem matou' });
    expect(validarCaso(caso).erros.join('\n')).toMatch(/sabe o fato F13/);
  });

  it.each(['juiz', 'promotor'] as const)('falha se o %s vier sem id, ou com um id que não serve', (papel) => {
    for (const id of [undefined, '', 'Helena', 'josé', 'dois nomes', '../outro']) {
      const caso = original();
      Object.assign(caso.personagens[papel], { id });
      expect(validarCaso(caso).ok, `id: ${id}`).toBe(false);
    }
  });

  it.each([
    ['juiz', 'Juíza', 'Juiz'],
    ['promotor', 'Promotor', 'Promotora'],
  ] as const)('falha se o cargo de %s não for o que está nos autos', (papel, certo, trocado) => {
    const caso = original();
    expect(caso.personagens[papel].cargo).toBe(certo);
    Object.assign(caso.personagens[papel], { cargo: trocado });
    const quem = papel === 'juiz' ? 'helena' : 'henrique';
    expect(validarCaso(caso).erros).toEqual([
      `personagens.${papel}: o cargo "${trocado}" não bate com "${certo}", de ${quem}, nos autos`,
    ]);
  });

  it('falha se quem preside o júri ou quem acusa não está entre as pessoas dos autos', () => {
    const caso = original();
    for (const p of caso.pessoasDosAutos) if (p.figura === 'JUIZ' || p.figura === 'PROMOTOR') delete p.figura;
    expect(validarCaso(caso).erros).toEqual([
      'pessoasDosAutos: falta a pessoa com a figura JUIZ',
      'pessoasDosAutos: falta a pessoa com a figura PROMOTOR',
    ]);
  });

  it.each(['juiz', 'promotor'] as const)('falha se o cargo de %s faltar ou não for um dos dois', (papel) => {
    for (const cargo of [
      undefined,
      '',
      'juiza',
      'Presidente do júri',
      papel === 'juiz' ? 'Promotora' : 'Juiz',
    ]) {
      const caso = original();
      Object.assign(caso.personagens[papel], { cargo });
      expect(validarCaso(caso).erros.join('\n'), `cargo: ${cargo}`).toMatch(
        new RegExp(`schema: personagens\\.${papel}\\.cargo`),
      );
    }
  });

  it('falha se a fala da acusação vier sem motivo, sem pedido ou sem tema reservado', () => {
    for (const falta of [{ motivo: '' }, { pedido: undefined }, { temasReservados: [] }]) {
      const caso = original();
      Object.assign(caso.personagens.promotor.roteiroDaFala, falta);
      expect(validarCaso(caso).ok, JSON.stringify(falta)).toBe(false);
    }
    const semRoteiro = original();
    Object.assign(semRoteiro.personagens.promotor, { roteiroDaFala: undefined });
    expect(validarCaso(semRoteiro).erros.join('\n')).toMatch(/personagens\.promotor\.roteiroDaFala/);
  });

  it('falha se um nível fica sem distorção', () => {
    const caso = original();
    caso.roteiro = caso.roteiro.filter((r) => !(r.tipo === 'DISTORCAO' && r.niveis.includes('FACIL')));
    expect(validarCaso(caso).erros.join('\n')).toMatch(/nível FACIL não tem nenhuma distorção/);
  });

  it('falha se o marcador se repete no mesmo nível', () => {
    const caso = original();
    const r2 = caso.roteiro.find((r) => r.id === 'R2');
    if (!r2) throw new Error('caso sem R2');
    r2.marcador = 'T1';
    expect(validarCaso(caso).erros.join('\n')).toMatch(/marcador T1 repetido/);
  });

  it('falha se a deixa do marcador passa de 8 palavras', () => {
    const caso = original();
    const r2 = caso.roteiro.find((r) => r.id === 'R2');
    if (!r2) throw new Error('caso sem R2');
    r2.deixa = 'o réu ficou calado na delegacia e isso é suspeito';
    expect(validarCaso(caso).erros.join('\n')).toMatch(/deixa tem no máximo 8 palavras/);
  });

  it('conta dias úteis estritamente entre as datas', () => {
    // 2026-11-24 é terça: entre a quarta anterior (18) e a terça ficam qui, sex, seg.
    expect(diasUteisEntre('2026-11-18', '2026-11-24')).toBe(3);
    expect(diasUteisEntre('2026-11-20', '2026-11-24')).toBe(1);
  });
});

describe('caso 02: promotora e juiz próprios', () => {
  const DO_CASO_01 = /henrique|helena|juíza/i;
  const partidas = join(import.meta.dirname, 'partidas');

  it('nenhum texto do caso traz o promotor ou a juíza do caso 01', () => {
    expect(JSON.stringify(lerCasoBruto('02-vigia-da-fabrica'))).not.toMatch(DO_CASO_01);
    // Autoteste: a mesma busca acha os dois no caso 01.
    expect(JSON.stringify(lerCasoBruto('01-bar-da-esquina'))).toMatch(DO_CASO_01);
  });

  it('nem as partidas roteirizadas dele', () => {
    const doVigia = readdirSync(partidas).filter((nome) => nome.startsWith('vigia-'));
    expect(doVigia).toHaveLength(3);
    for (const nome of doVigia)
      expect(readFileSync(join(partidas, nome), 'utf8'), nome).not.toMatch(DO_CASO_01);
  });
});
