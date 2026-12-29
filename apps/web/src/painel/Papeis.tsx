import {
  falhasDoPapel,
  type PapelDaIa,
  type PapelNoPainel,
  type RetratoDoPainel,
  type TipoDeFalha,
} from '@pela-ordem/contracts/painel';
import { useState } from 'react';
import { painelHttp } from '../lib/painel-http.ts';
import { Botao, Etiqueta } from '../lib/ui.tsx';
import {
  type ContaDoPapel,
  contaDoPapel,
  milhar,
  NOME_DA_FALHA,
  NOME_DO_PAPEL,
  segundos,
  usd,
} from './derivar.ts';
import { Bloco, SeletorDeIa } from './pecas.tsx';
import type { Executar } from './usar-painel.ts';

export function Papeis({ retrato, executar }: { retrato: RetratoDoPainel; executar: Executar }) {
  const { ia, partida } = retrato;
  const impedido = ia.impedimentos.length > 0 ? ia.impedimentos.join('\n') : null;
  return (
    <Bloco titulo="Por papel" className="shrink-0">
      <ul className="divide-y divide-borda border-y border-borda">
        {ia.papeis.map((p) => (
          <Papel
            key={p.papel}
            papel={p}
            conta={contaDoPapel(partida?.chamadas ?? [], p.papel)}
            impedido={impedido}
            executar={executar}
          />
        ))}
      </ul>
      <SimularFalha papeis={ia.papeis} executar={executar} />
    </Bloco>
  );
}

function Papel({
  papel: p,
  conta,
  impedido,
  executar,
}: {
  papel: PapelNoPainel;
  conta: ContaDoPapel;
  impedido: string | null;
  executar: Executar;
}) {
  const nome = NOME_DO_PAPEL[p.papel];
  const [armada] = p.falhas;
  return (
    <li className="flex flex-col gap-0.5 px-4 py-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-sans text-sm font-semibold">{nome}</h3>
        <SeletorDeIa
          rotulo={`IA do papel ${nome}`}
          modo={p.modo}
          impedido={impedido}
          aoTrocar={(modo) => void executar(() => painelHttp.trocarIa({ modo, papel: p.papel }))}
        />
      </div>
      {p.modo === 'real' && <p className="truncate text-xs text-suave">{p.modelo}</p>}
      <p className="text-xs text-suave tabular-nums">
        {conta.chamadas === 0 ? (
          'sem chamadas nesta partida'
        ) : (
          <>
            <span className="font-medium text-texto">{usd(conta.custoUsd)}</span> · {conta.chamadas}{' '}
            {conta.chamadas === 1 ? 'chamada' : 'chamadas'}
            {conta.falhas > 0 && `, ${conta.falhas} com falha`}
            {conta.mediaMs !== null && ` · média ${segundos(conta.mediaMs)}`}
            <br />
            tokens: {milhar(conta.entrada)} de entrada
            {conta.cacheLeitura > 0 && ` (${milhar(conta.cacheLeitura)} do cache)`}, {milhar(conta.saida)} de
            saída
          </>
        )}
      </p>
      {armada && (
        <div className="flex items-center gap-2 pt-0.5">
          <Etiqueta tom="vermelho" className="min-w-0 truncate">
            {armada.fixa ? 'falhando sempre' : 'vai falhar 1 vez'}: {NOME_DA_FALHA[armada.tipo]}
          </Etiqueta>
          <Botao
            tamanho="pequeno"
            className="ml-auto px-2 py-0.5 text-xs"
            onClick={() => void executar(() => painelHttp.simularFalha({ papel: p.papel, falha: null }))}
          >
            Desligar
          </Botao>
        </div>
      )}
    </li>
  );
}

const CAMPO = 'min-w-0 flex-1 rounded-md border border-borda bg-linha px-1.5 py-1 text-xs text-texto';

/** Só a IA gravada sabe falhar de propósito: o papel que está na real não aparece na lista. */
function SimularFalha({ papeis, executar }: { papeis: readonly PapelNoPainel[]; executar: Executar }) {
  const gravados = papeis.filter((p) => p.modo === 'fake').map((p) => p.papel);
  const [escolhido, setEscolhido] = useState<PapelDaIa>('testemunha');
  const [desejado, setDesejado] = useState<TipoDeFalha>('limite');
  const papel = gravados.includes(escolhido) ? escolhido : gravados[0];
  if (!papel)
    return (
      <p className="px-4 py-2.5 text-xs text-suave">Para simular falhas, deixe algum papel na IA gravada.</p>
    );
  const tipos = falhasDoPapel(papel);
  const tipo = tipos.includes(desejado) ? desejado : 'limite';
  const simular = (fixa: boolean) =>
    void executar(() => painelHttp.simularFalha({ papel, falha: { tipo, fixa } }));
  return (
    <fieldset className="flex flex-col gap-1.5 px-4 pt-2 pb-3">
      <legend className="float-left text-xs text-suave">Simular falha da IA gravada</legend>
      <div className="flex gap-1.5">
        <select
          aria-label="Papel que vai falhar"
          value={papel}
          onChange={(e) => setEscolhido(e.target.value as PapelDaIa)}
          className={CAMPO}
        >
          {gravados.map((p) => (
            <option key={p} value={p}>
              {NOME_DO_PAPEL[p]}
            </option>
          ))}
        </select>
        <select
          aria-label="Tipo de falha"
          value={tipo}
          onChange={(e) => setDesejado(e.target.value as TipoDeFalha)}
          className={CAMPO}
        >
          {tipos.map((t) => (
            <option key={t} value={t}>
              {NOME_DA_FALHA[t]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-1.5">
        <Botao
          tamanho="pequeno"
          className="flex-1 text-xs"
          title="A próxima chamada deste papel falha, e o jogo tenta de novo"
          onClick={() => simular(false)}
        >
          Falhar 1 vez
        </Botao>
        <Botao
          tamanho="pequeno"
          className="flex-1 text-xs"
          title="Toda chamada deste papel falha até você desligar"
          onClick={() => simular(true)}
        >
          Falhar sempre
        </Botao>
      </div>
    </fieldset>
  );
}
