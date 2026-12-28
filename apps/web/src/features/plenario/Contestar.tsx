import { NOME_DO_INSTRUMENTO } from '../../lib/formato.ts';
import { Botao } from '../../lib/ui.tsx';
import type { Instrumento } from '../../sessao/acoes.ts';

const QUANDO_USAR: Record<Instrumento, string> = {
  PELA_ORDEM: 'Pela ordem: o promotor distorceu um fato',
  PROTESTO_EM_ATA: 'Protesto: o promotor usou um argumento que a lei proíbe',
};

/** Os dois botões de uma linha do promotor. Um clique já pede a palavra e para a fala. */
export function BotoesDeContestacao({
  instrumentos,
  texto,
  travado,
  aoContestar,
}: {
  /** O que `acoesPossiveis` liberou para esta linha. */
  instrumentos: readonly Instrumento[];
  texto: string;
  travado: boolean;
  aoContestar: (instrumento: Instrumento) => void;
}) {
  if (instrumentos.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {instrumentos.map((i) => (
        <Botao
          key={i}
          tamanho="pequeno"
          estilo={i === 'PELA_ORDEM' ? 'primario' : 'neutro'}
          title={QUANDO_USAR[i]}
          aria-label={`${NOME_DO_INSTRUMENTO[i]}, contra a linha: ${texto}`}
          disabled={travado}
          onClick={() => aoContestar(i)}
        >
          {NOME_DO_INSTRUMENTO[i]}
        </Botao>
      ))}
    </div>
  );
}
