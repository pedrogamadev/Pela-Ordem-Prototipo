import { type CasePack, CasePackSchema, type Documento } from './caso.ts';
import type { Nivel } from './comum.ts';

export type ResultadoValidacao = { ok: true; caso: CasePack; erros: [] } | { ok: false; erros: string[] };

const ORDEM_DO_PROCESSO: Documento['tipo'][] = ['BOLETIM', 'DENUNCIA', 'PRONUNCIA'];

/** Dias úteis (segunda a sexta) estritamente entre duas datas ISO. Feriados não entram. */
export function diasUteisEntre(de: string, ate: string): number {
  const inicio = Date.parse(`${de}T00:00:00Z`);
  const fim = Date.parse(`${ate}T00:00:00Z`);
  const DIA = 86_400_000;
  let dias = 0;
  for (let t = inicio + DIA; t < fim; t += DIA) {
    const semana = new Date(t).getUTCDay();
    if (semana !== 0 && semana !== 6) dias++;
  }
  return dias;
}

function palavras(texto: string): number {
  return texto.trim().split(/\s+/).filter(Boolean).length;
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Cada parte dos nomes de quem aparece no caso, sem acento. "Dra." e "de" não contam. */
function nomesDoCaso({ ficha, pessoasDosAutos, personagens }: CasePack): Set<string> {
  const inteiros = [
    ficha.reu,
    ficha.vitima,
    ...pessoasDosAutos.map((p) => p.nome),
    ...personagens.testemunhas.map((t) => t.nome),
  ];
  const partes = inteiros
    .flatMap((nome) => nome.split(/\s+/))
    .filter((p) => p.length > 3 && !p.endsWith('.'));
  return new Set(partes.map(semAcento));
}

/**
 * Zod + as checagens do cadastro (README, "Checagem automática antes de publicar").
 * Devolve todos os erros de uma vez, para o autor do caso corrigir numa passada.
 */
export function validarCaso(bruto: unknown): ResultadoValidacao {
  const parse = CasePackSchema.safeParse(bruto);
  if (!parse.success) {
    return {
      ok: false,
      erros: parse.error.issues.map((i) => `schema: ${i.path.join('.') || '(raiz)'}: ${i.message}`),
    };
  }
  const caso = parse.data;
  const erros: string[] = [];
  const fatos = new Set(caso.verdade.fatos.map((f) => f.id));
  const docs = new Map(caso.autos.map((d) => [d.id, d]));

  const idsRepetidos = (ids: string[], onde: string) => {
    const vistos = new Set<string>();
    for (const id of ids) {
      if (vistos.has(id)) erros.push(`${onde}: id repetido ${id}`);
      vistos.add(id);
    }
  };
  idsRepetidos(
    caso.verdade.fatos.map((f) => f.id),
    'fatos',
  );
  idsRepetidos(
    caso.autos.map((d) => d.id),
    'autos',
  );
  idsRepetidos(
    caso.roteiro.map((r) => r.id),
    'roteiro',
  );
  idsRepetidos(
    caso.pessoasDosAutos.map((p) => p.id),
    'pessoasDosAutos',
  );

  // Dois documentos com o mesmo nome curto seriam iguais na lista da tela.
  const nomesCurtos = new Set<string>();
  for (const { id, tituloCurto } of caso.autos) {
    if (nomesCurtos.has(tituloCurto)) erros.push(`autos ${id}: nome curto repetido "${tituloCurto}"`);
    nomesCurtos.add(tituloCurto);
  }

  // Referências
  const pessoas = new Set(caso.pessoasDosAutos.map((p) => p.id));
  for (const d of caso.autos) {
    for (const c of d.fatosCitados) {
      if (!fatos.has(c.fatoId)) erros.push(`autos ${d.id}: cita fato inexistente ${c.fatoId}`);
    }
    for (const id of d.pessoas) {
      if (!pessoas.has(id)) erros.push(`autos ${d.id}: cita pessoa inexistente ${id}`);
    }
    // A linha do tempo da tela sai daqui: ela não pode dizer nada que o documento não diga.
    for (const h of d.horarios) {
      if (!d.conteudo.includes(h.rotulo))
        erros.push(`autos ${d.id}: o horário "${h.rotulo}" não está escrito no documento`);
      if (h.quando.slice(0, 10) > d.dataDocumento)
        erros.push(`autos ${d.id}: o horário "${h.rotulo}" é posterior ao documento`);
    }
    if (d.dataJuntada < d.dataDocumento) erros.push(`autos ${d.id}: juntado antes de existir`);
    for (const n of d.niveis) {
      if (!caso.ficha.niveis.includes(n)) erros.push(`autos ${d.id}: nível ${n} não existe no caso`);
    }
  }
  // O prólogo passa antes de o aluno escolher o nível: só mostra o que os autos de todos os níveis dizem.
  const nomes = nomesDoCaso(caso);
  caso.prologo.cenas.forEach(({ documentoId, dia, hora, texto }, i) => {
    const cena = `prologo cena ${i + 1}`;
    for (const palavra of `${hora ?? ''} ${texto}`.match(/\p{L}+/gu) ?? []) {
      if (nomes.has(semAcento(palavra)))
        erros.push(`${cena}: o texto traz um nome do caso sem censura ("${palavra}")`);
    }
    const d = docs.get(documentoId);
    if (!d) {
      erros.push(`${cena}: documento ${documentoId} não existe`);
      return;
    }
    if (hora && !d.conteudo.includes(hora))
      erros.push(`${cena}: a hora "${hora}" não está escrita no documento ${documentoId}`);
    if (dia > d.dataDocumento) erros.push(`${cena}: o dia é posterior ao documento ${documentoId}`);
    for (const n of caso.ficha.niveis) {
      if (!d.niveis.includes(n)) erros.push(`${cena}: ${documentoId} não aparece no nível ${n}`);
    }
  });
  for (const p of caso.provas) {
    if (!docs.has(p.documentoId)) erros.push(`prova ${p.id}: documento ${p.documentoId} não existe`);
  }

  // O cargo aparece na cena e nos autos: a mesma pessoa não pode ser "Juiz" num lugar e "Juíza" no outro.
  for (const [papel, figura] of [
    ['juiz', 'JUIZ'],
    ['promotor', 'PROMOTOR'],
  ] as const) {
    const { cargo } = caso.personagens[papel];
    const nosAutos = caso.pessoasDosAutos.filter((p) => p.figura === figura);
    if (nosAutos.length === 0) erros.push(`pessoasDosAutos: falta a pessoa com a figura ${figura}`);
    for (const p of nosAutos) {
      if (p.quem !== cargo)
        erros.push(
          `personagens.${papel}: o cargo "${cargo}" não bate com "${p.quem}", de ${p.id}, nos autos`,
        );
    }
  }

  // Datas coerentes: boletim antes da denúncia, denúncia antes da pronúncia, tudo antes da sessão.
  const primeiraData = (tipo: Documento['tipo']) =>
    caso.autos
      .filter((d) => d.tipo === tipo)
      .map((d) => d.dataDocumento)
      .sort()[0];
  for (let i = 1; i < ORDEM_DO_PROCESSO.length; i++) {
    const antes = ORDEM_DO_PROCESSO[i - 1] as Documento['tipo'];
    const depois = ORDEM_DO_PROCESSO[i] as Documento['tipo'];
    const a = primeiraData(antes);
    const b = primeiraData(depois);
    if (!a) erros.push(`datas: falta documento do tipo ${antes}`);
    if (!b) erros.push(`datas: falta documento do tipo ${depois}`);
    if (a && b && a >= b) erros.push(`datas: ${antes} (${a}) precisa vir antes de ${depois} (${b})`);
  }
  const surpresas = new Set(
    caso.roteiro.filter((r) => r.tipo === 'DOCUMENTO_SURPRESA').map((r) => r.documentoId),
  );
  for (const r of caso.roteiro) {
    if (r.tipo === 'DOCUMENTO_SURPRESA' && (!r.documentoId || !docs.has(r.documentoId))) {
      erros.push(`roteiro ${r.id}: documento surpresa precisa apontar para um documento dos autos`);
    }
  }
  for (const d of caso.autos) {
    if (d.dataDocumento > caso.ficha.dataSessao) erros.push(`datas: ${d.id} é posterior à sessão`);
    const antecedencia = diasUteisEntre(d.dataJuntada, caso.ficha.dataSessao);
    const ehSurpresa = surpresas.has(d.id);
    if (ehSurpresa && antecedencia >= 3) {
      erros.push(
        `art. 479: ${d.id} foi juntado com ${antecedencia} dias úteis; documento surpresa precisa de menos de 3`,
      );
    }
    if (!ehSurpresa && antecedencia < 3) {
      erros.push(`art. 479: ${d.id} foi juntado com só ${antecedencia} dia(s) útil(eis) de antecedência`);
    }
  }

  // Roteiro: toda distorção aponta para um fato e para um documento visível no nível com a verdade.
  for (const r of caso.roteiro) {
    for (const f of r.fatoIds) {
      if (!fatos.has(f)) erros.push(`roteiro ${r.id}: fato inexistente ${f}`);
    }
    if (r.tipo === 'DISTORCAO') {
      if (r.fatoIds.length === 0) erros.push(`roteiro ${r.id}: distorção sem fato`);
      for (const f of r.fatoIds) {
        for (const n of r.niveis) {
          const prova = caso.autos.find(
            (d) => d.niveis.includes(n) && d.fatosCitados.some((c) => c.fatoId === f && c.fiel),
          );
          if (!prova) {
            erros.push(
              `roteiro ${r.id}: no nível ${n}, nenhum documento dos autos mostra a verdade do fato ${f}`,
            );
          }
        }
      }
    }
    for (const n of r.niveis) {
      if (!caso.ficha.niveis.includes(n)) erros.push(`roteiro ${r.id}: nível ${n} não existe no caso`);
    }
  }
  // Marcador único por nível e fase.
  for (const n of caso.ficha.niveis) {
    const vistos = new Set<string>();
    for (const r of caso.roteiro.filter((x) => x.niveis.includes(n))) {
      const chave = `${r.fase}:${r.marcador}`;
      if (vistos.has(chave))
        erros.push(`roteiro: marcador ${r.marcador} repetido no nível ${n}, fase ${r.fase}`);
      vistos.add(chave);
    }
  }

  // Cada nível do caso tem pelo menos uma distorção.
  for (const n of caso.ficha.niveis) {
    if (!caso.roteiro.some((r) => r.tipo === 'DISTORCAO' && r.niveis.includes(n as Nivel))) {
      erros.push(`roteiro: o nível ${n} não tem nenhuma distorção`);
    }
  }

  // Cada testemunha só "sabe" fatos do depoimento ou dos segredos dela.
  for (const t of caso.personagens.testemunhas) {
    const conhecidos = new Set<string>();
    for (const id of t.depoimentoIds) {
      const d = docs.get(id);
      if (!d) {
        erros.push(`testemunha ${t.id}: depoimento ${id} não existe`);
        continue;
      }
      if (d.tipo !== 'DEPOIMENTO_DELEGACIA' && d.tipo !== 'DEPOIMENTO_JUIZO') {
        erros.push(`testemunha ${t.id}: ${id} não é depoimento`);
      }
      for (const c of d.fatosCitados) conhecidos.add(c.fatoId);
    }
    for (const s of t.segredos) for (const f of s.fatoIds) conhecidos.add(f);
    for (const s of t.sabe) {
      if (!conhecidos.has(s.fatoId)) {
        erros.push(
          `testemunha ${t.id}: sabe o fato ${s.fatoId}, que não está nos depoimentos nem nos segredos dela`,
        );
      }
    }
  }

  // 7 jurados, J1 a J7, sem repetição.
  const jurados = new Set(caso.jurados.map((j) => j.id));
  if (jurados.size !== 7) erros.push('jurados: precisa de J1 a J7 sem repetição');

  // Abertura e textos do roteiro não podem ser vazios demais.
  for (const r of caso.roteiro) {
    if (palavras(r.falaRoteirizada) < 4) erros.push(`roteiro ${r.id}: fala roteirizada curta demais`);
  }

  return erros.length === 0 ? { ok: true, caso, erros: [] } : { ok: false, erros };
}
