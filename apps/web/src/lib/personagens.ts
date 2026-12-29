import { type Emocao, EmocaoSchema } from '@pela-ordem/contracts';

/** Quem tem ilustração. O id é o do caso: `personagens.promotor.id`, `jurados[].id`... */
export type Papel =
  | 'reu'
  | 'vitima'
  | 'defesa'
  | { promotor: string }
  | { juiz: string }
  | { testemunha: string }
  | { jurado: string };

/** As expressões que existem para o papel. Só o promotor e a testemunha mudam de rosto. */
export function expressoesDe(papel: Papel): readonly Emocao[] {
  const muda = typeof papel === 'object' && ('promotor' in papel || 'testemunha' in papel);
  return muda ? EmocaoSchema.options : ['neutro'];
}

/**
 * O endereço da ilustração. Só este arquivo conhece a estrutura das pastas, descrita em
 * arte/personagens/README.md: quem pode voltar em outro caso fica em `comum`, e o resto, na pasta do caso.
 * Emoção que o papel não tem vira o neutro.
 */
export function enderecoDaImagem(casoId: string, papel: Papel, emocao: Emocao = 'neutro'): string {
  const arquivo = `${expressoesDe(papel).includes(emocao) ? emocao : 'neutro'}.webp`;
  const comum = '/personagens/comum';
  const doCaso = `/personagens/${casoId}`;
  if (papel === 'defesa') return `${comum}/defesa/${arquivo}`;
  if (papel === 'reu' || papel === 'vitima') return `${doCaso}/${papel}/${arquivo}`;
  if ('promotor' in papel) return `${comum}/promotores/${papel.promotor}/${arquivo}`;
  if ('juiz' in papel) return `${comum}/juizes/${papel.juiz}/${arquivo}`;
  if ('testemunha' in papel) return `${doCaso}/testemunhas/${papel.testemunha}/${arquivo}`;
  return `${doCaso}/jurados/${papel.jurado}.webp`;
}
