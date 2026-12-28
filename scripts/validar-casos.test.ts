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
