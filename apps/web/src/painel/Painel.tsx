import type { ChamadaDoPainel } from '@pela-ordem/contracts/painel';
import { estadoInicial, reconstruir } from '@pela-ordem/engine';
import { useMemo, useState } from 'react';
import { classes } from '../lib/ui.tsx';
import { AtaTecnica, Gabarito } from './AtaTecnica.tsx';
import { Chamadas, Problemas } from './Chamadas.tsx';
import { Custo } from './Custo.tsx';
import { DetalheDaChamada } from './DetalheDaChamada.tsx';
import { Papeis } from './Papeis.tsx';
import { ROLAGEM } from './pecas.tsx';
import { Topo } from './Topo.tsx';
import { usePainel } from './usar-painel.ts';

/** Três colunas à vista, para acompanhar de relance no segundo monitor. Em tela estreita, viram uma. */
export function Painel() {
  const { retrato, conexao, erro, executar } = usePainel();
  const [aberta, setAberta] = useState<ChamadaDoPainel | null>(null);
  const partida = retrato?.partida ?? null;
  const ata = partida?.ata;
  const estado = useMemo(() => reconstruir(ata ?? [], estadoInicial()), [ata]);
  return (
    <div className="flex min-h-dvh flex-col xl:h-dvh">
      <Topo
        retrato={retrato}
        estado={estado}
        conexao={conexao}
        erro={erro}
        executar={executar}
        endereco={location.host}
      />
      {retrato && (
        <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3 p-3 xl:grid-cols-[21rem_minmax(0,1fr)_25rem] 2xl:grid-cols-[24rem_minmax(0,1fr)_33rem]">
          <div className={classes('flex min-h-0 flex-col gap-3', ROLAGEM)}>
            <Custo retrato={retrato} />
            <fieldset disabled={conexao === 'CAIU'} className="min-w-0 shrink-0">
              <Papeis retrato={retrato} executar={executar} />
            </fieldset>
          </div>
          <div className="flex min-h-0 flex-col gap-3">
            <Chamadas partida={partida} retrato={retrato} aoAbrir={setAberta} />
            <Problemas problemas={partida?.problemas ?? []} />
          </div>
          <div className={classes('flex min-h-0 flex-col gap-3', ROLAGEM)}>
            {partida && <Gabarito partida={partida} estado={estado} />}
            <AtaTecnica partida={partida} />
          </div>
        </main>
      )}
      {aberta && <DetalheDaChamada key={aberta.id} chamada={aberta} aoFechar={() => setAberta(null)} />}
    </div>
  );
}
