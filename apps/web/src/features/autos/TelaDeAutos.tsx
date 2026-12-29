import type { CasoDoAluno } from '@pela-ordem/contracts';
import { Cabecalho } from '../../Cabecalho.tsx';
import { NOME_DO_NIVEL, numeroDoCaso } from '../../lib/formato.ts';
import { Botao, Recusa } from '../../lib/ui.tsx';
import { useLoja } from '../../sessao/usar-loja.ts';
import { LeitorDeAutos } from './LeitorDeAutos.tsx';

export function TelaDeAutos({ caso }: { caso: CasoDoAluno }) {
  const {
    voltarAoCaso,
    entrarNoPlenario,
    reverConversa,
    lidos,
    marcarLido,
    grifos,
    alternarGrifo,
    carregando,
    falha,
  } = useLoja((s) => s);
  return (
    <div className="flex min-h-dvh flex-col sm:h-dvh">
      <Cabecalho
        titulo={
          <p className="text-sm text-suave">
            {numeroDoCaso(caso.id)} · {caso.titulo} · nível {NOME_DO_NIVEL[caso.nivel].toLowerCase()}
          </p>
        }
      />
      <main className="mx-auto flex min-h-0 w-full max-w-[1240px] flex-1 flex-col px-6 py-5 baixa:py-3">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4 baixa:mb-3">
          <div>
            <h1 className="text-3xl">Autos do processo</h1>
            <p className="mt-1 text-suave">
              Leia antes de entrar. No plenário, os autos continuam à mão, mas o relógio não espera.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {falha ? (
              <Recusa>{falha}</Recusa>
            ) : (
              // Só avisa. Quem já conhece o caso entra direto.
              lidos.length === 0 && (
                <p className="text-sm leading-tight text-[#f0bd7c] sm:max-w-40 sm:text-right">
                  Você ainda não abriu nenhum documento.
                </p>
              )
            )}
            <Botao onClick={voltarAoCaso}>Voltar</Botao>
            <Botao estilo="primario" onClick={() => void entrarNoPlenario()} disabled={carregando}>
              Entrar no plenário <span aria-hidden>→</span>
            </Botao>
          </div>
        </div>
        <LeitorDeAutos
          caso={caso}
          lidos={lidos}
          grifos={grifos}
          aoLer={marcarLido}
          aoGrifar={alternarGrifo}
          aoReverConversa={reverConversa}
        />
      </main>
    </div>
  );
}
