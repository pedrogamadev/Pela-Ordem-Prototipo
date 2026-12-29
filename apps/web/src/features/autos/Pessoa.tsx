import type { CasoDoAluno, PessoaDosAutos } from '@pela-ordem/contracts';
import type { Papel } from '../../lib/personagens.ts';
import { classes } from '../../lib/ui.tsx';
import { Ilustracao } from '../plenario/Figura.tsx';

type Caso = Pick<CasoDoAluno, 'id' | 'personagens'>;

function papelDa(figura: NonNullable<PessoaDosAutos['figura']>, { personagens }: Caso): Papel {
  switch (figura) {
    case 'REU':
      return 'reu';
    case 'VITIMA':
      return 'vitima';
    case 'TESTEMUNHA':
      return { testemunha: personagens.testemunha.id };
    case 'PROMOTOR':
      return { promotor: personagens.promotor.id };
    case 'JUIZ':
      return { juiz: personagens.juiz.id };
  }
}

/** "Dra. Sônia Matos" vira "SM". */
const iniciais = (nome: string) => {
  const partes = nome.split(' ').filter((p) => !p.endsWith('.'));
  return `${partes[0]?.[0] ?? ''}${partes.length > 1 ? (partes.at(-1)?.[0] ?? '') : ''}`;
};

/** Retrato, nome e papel. Quem só existe no papel, sem ilustração, aparece com as iniciais. */
export function Pessoa({
  pessoa,
  caso,
  grande = false,
}: {
  pessoa: PessoaDosAutos;
  caso: Caso;
  grande?: boolean;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className={classes(
          'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#5a4526] bg-[#2a221a] font-serif font-bold text-destaque',
          grande ? 'size-14 text-lg' : 'size-9 text-sm',
        )}
      >
        {pessoa.figura ? (
          // Aproxima no rosto: a ilustração é um busto.
          <Ilustracao
            casoId={caso.id}
            papel={papelDa(pessoa.figura, caso)}
            className="size-full origin-[50%_22%] scale-[1.75]"
          />
        ) : (
          iniciais(pessoa.nome)
        )}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block text-sm font-medium">{pessoa.nome}</span>
        <span className="block text-xs text-suave">{pessoa.quem}</span>
      </span>
    </span>
  );
}
