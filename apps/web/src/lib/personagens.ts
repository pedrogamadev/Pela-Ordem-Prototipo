import { type Emocao, EmocaoSchema } from '@pela-ordem/contracts';

/** Quem tem ilustração. A testemunha e o jurado precisam do id: pode haver mais de um. */
export type Papel = 'promotor' | 'juiz' | 'reu' | 'defesa' | { testemunha: string } | { jurado: string };

/**
 * O endereço da ilustração. Só este arquivo conhece a estrutura das pastas, descrita em
 * arte/personagens/README.md. O jurado tem uma imagem só, e a defesa é a mesma em todos os casos.
 */
export function enderecoDaImagem(casoId: string, papel: Papel, emocao: Emocao = 'neutro'): string {
  if (papel === 'defesa') return `/personagens/comum/defesa/${emocao}.webp`;
  const doCaso = `/personagens/${casoId}`;
  if (typeof papel === 'string') return `${doCaso}/${papel}/${emocao}.webp`;
  if ('jurado' in papel) return `${doCaso}/jurados/${papel.jurado}.webp`;
  return `${doCaso}/testemunhas/${papel.testemunha}/${emocao}.webp`;
}

/** As expressões que existem para o papel. Só o promotor e a testemunha mudam de rosto. */
export function expressoesDe(papel: Papel): readonly Emocao[] {
  const muda = papel === 'promotor' || (typeof papel === 'object' && 'testemunha' in papel);
  return muda ? EmocaoSchema.options : ['neutro'];
}
