import type { Quadro } from '@pela-ordem/contracts';
import type { ReactNode } from 'react';
import { enderecoDaImagem } from '../../lib/personagens.ts';
import type { Efeito } from '../../lib/som.ts';
import { Bar, Janela, Luz, Patio, Rua, RuaVazia, Vulto } from '../conversa/Cenarios.tsx';

export type DadosDoQuadro = { casoId: string; testemunhaId: string; temFotoDaVitima: boolean };

/**
 * As cenas do prólogo, em 1600 x 900. O que importa fica no meio, entre x = 600 e 1000, e acima de y = 640: tela
 * estreita corta as laterais, e o texto cobre embaixo.
 * Tudo é censurado: autor em silhueta, testemunha com o rosto borrado, vítima com tarja nos olhos. Nada aqui
 * mostra o corpo, nem o que ainda vai ser provado.
 */
export const QUADROS: Record<
  Quadro,
  { Desenho: (d: DadosDoQuadro) => ReactNode; efeitos: readonly Efeito[]; ambiente: number }
> = {
  BAR: { Desenho: NoBar, efeitos: ['BAR'], ambiente: 0.5 },
  FUGA: { Desenho: Fuga, efeitos: ['PASSOS', 'CORACAO'], ambiente: 0.8 },
  JANELA: { Desenho: NaJanela, efeitos: ['VENTO', 'CORACAO'], ambiente: 0.8 },
  ISOLAMENTO: { Desenho: Isolamento, efeitos: ['SIRENE'], ambiente: 0.6 },
  MURO: { Desenho: Muro, efeitos: ['VENTO', 'METAL'], ambiente: 0.7 },
  DISPARO: { Desenho: Disparo, efeitos: ['TIRO'], ambiente: 0.15 },
  LIGACAO: { Desenho: Ligacao, efeitos: ['TELEFONE'], ambiente: 0.5 },
  BOLETIM: { Desenho: Boletim, efeitos: ['MAQUINA'], ambiente: 0.45 },
  DEPOIMENTO: { Desenho: Depoimento, efeitos: ['CANETA'], ambiente: 0.6 },
  REU: { Desenho: Reu, efeitos: [], ambiente: 0.12 },
};

export function QuadroDaCena({ quadro, ...dados }: { quadro: Quadro } & DadosDoQuadro) {
  const { Desenho } = QUADROS[quadro];
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMin slice"
      role="presentation"
      className="absolute inset-0 size-full"
    >
      <Desenho {...dados} />
    </svg>
  );
}

const APROXIMA = 'origin-center motion-safe:animate-aproximar';

function NoBar() {
  return (
    <g className={APROXIMA}>
      <Bar />
    </g>
  );
}

const PERNA = 'M-22-6H24L20 78L16 160L36 172V182H-10L-14 80Z';
const BRACO = 'M-13-4C-6-12 10-12 14-2L15 58L30 108L18 120L-6 68Z';

/** Gira pela ponta de cima, como um quadril ou um ombro. */
const PENDULO = '[transform-box:fill-box] origin-top motion-safe:animate-passada';

/** Alguém andando depressa, de perfil e sem nada que o identifique. O centro da cabeça é o ponto 0,0. */
function Andante({ cor }: { cor: string }) {
  return (
    <g fill={cor}>
      <g transform="translate(-14 62)">
        <path d={BRACO} className={PENDULO} />
      </g>
      <g transform="translate(-14 158)">
        <path d={PERNA} className={`${PENDULO} motion-safe:[animation-delay:-.45s]`} />
      </g>
      <g transform="translate(-10 158)">
        <path d={PERNA} className={PENDULO} />
      </g>
      {/* A cabeça baixa e o tronco inclinado para a frente. */}
      <path d="M-8-32C12-38 30-27 30-9L36 4L30 8L28 20C26 28 19 29 11 27L14 40C34 46 42 60 42 84C42 112 30 138 20 172H-40C-46 138-46 108-40 80C-36 60-28 46-14 40L-16 24C-28 14-32 0-29-12C-26-24-17-30-6-32Z" />
      <g transform="translate(4 62)">
        <path d={BRACO} className={`${PENDULO} motion-safe:[animation-delay:-.45s]`} />
      </g>
    </g>
  );
}

function Fuga() {
  return (
    <>
      <defs>
        <linearGradient id="fuga-nevoa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7f93b8" stopOpacity="0" />
          <stop offset="0.75" stopColor="#7f93b8" stopOpacity="0.34" />
          <stop offset="1" stopColor="#7f93b8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <RuaVazia />
      <rect y="330" width="1600" height="380" fill="url(#fuga-nevoa)" />
      <g className="motion-safe:animate-atravessar">
        <g transform="translate(690 306) scale(1.04)">
          {/* A sombra comprida no chão. */}
          <ellipse cx="10" cy="334" rx="96" ry="9" fill="#04060a" opacity="0.6" />
          <Andante cor="#04060a" />
        </g>
      </g>
      <rect width="1600" height="900" fill="#05070c" opacity="0.25" />
    </>
  );
}

/** A câmera chega perto da janela acesa. Quem está nela é só um vulto contra a luz. */
function NaJanela() {
  return (
    <g className="origin-[822px_402px] motion-safe:animate-espiar">
      <Janela />
    </g>
  );
}

/** Um policial de costas. O centro da cabeça é o ponto 0,0, como no `Vulto`. */
function Policial({ x, y, escala, cor }: { x: number; y: number; escala: number; cor: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${escala})`}>
      <Vulto x={0} y={0} cor={cor} />
      <path fill={cor} d="M-38-12L-41-30C-60-36-62-56-36-64C-14-71 14-71 36-64C62-56 60-36 41-30L38-12Z" />
      {/* A faixa do quepe, para a farda não virar um borrão. */}
      <path d="M-40-29C-16-22 16-22 40-29" fill="none" stroke="#39445a" strokeWidth="3.5" />
    </g>
  );
}

function Isolamento() {
  return (
    <g className={APROXIMA}>
      <Rua />
      <Policial x={1030} y={350} escala={1.65} cor="#05070c" />
      {/* As placas da perícia, na calçada. */}
      {[690, 806].map((x, i) => (
        <g key={x} transform={`translate(${x} 598)`}>
          <path d="M0 0H42L52 46H-10Z" fill="#e0b13f" />
          <text x="21" y="36" textAnchor="middle" fontSize="32" fontWeight="700" fill="#14181e">
            {i + 1}
          </text>
        </g>
      ))}
    </g>
  );
}

function Muro() {
  return (
    <g className={APROXIMA}>
      <defs>
        <clipPath id="muro-topo">
          <path d="M0 0H1600V294H794V380H726V294H0Z" />
        </clipPath>
      </defs>
      <Patio />
      {/* Quem pula sobe por trás e monta no muro. Só a perna da frente passa para o lado de cá. */}
      <g clipPath="url(#muro-topo)">
        <g
          className="motion-safe:animate-escalar"
          fill="none"
          stroke="#04060b"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="752" cy="130" r="25" fill="#04060b" stroke="none" />
          <path d="M744 154L738 172" strokeWidth="24" />
          <path d="M730 192L704 246" strokeWidth="62" />
          <path d="M748 184L790 226L786 284" strokeWidth="20" />
          <path d="M704 258L752 272L746 346L766 350" strokeWidth="27" />
          <path d="M700 256L660 228L648 288" strokeWidth="27" />
        </g>
      </g>
    </g>
  );
}

/** O tiro só se ouve. O clarão acende o pátio uma vez, e não há ninguém nele. */
function Disparo() {
  return (
    <>
      <defs>
        <radialGradient id="disparo-clarao" cx="0.5" cy="0.45" r="0.7">
          <stop offset="0" stopColor="#fff3d0" />
          <stop offset="0.35" stopColor="#ffcf7d" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffcf7d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <Patio />
      <rect width="1600" height="900" fill="#020305" opacity="0.86" />
      <rect
        width="1600"
        height="900"
        fill="url(#disparo-clarao)"
        opacity="0"
        className="motion-safe:animate-clarao"
      />
    </>
  );
}

const ONDAS = [18, 34, 58, 26, 70, 92, 44, 66, 110, 52, 84, 36, 62, 98, 40, 72, 28, 50, 20];

function Ligacao() {
  const sombra = '#07080c';
  return (
    <>
      <defs>
        <linearGradient id="ligacao-luz" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e6b76a" />
          <stop offset="1" stopColor="#7d5226" />
        </linearGradient>
        <radialGradient id="ligacao-brilho">
          <stop offset="0" stopColor="#e0a458" stopOpacity="0.35" />
          <stop offset="1" stopColor="#e0a458" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="#0b101a" />
      <circle
        cx="800"
        cy="340"
        r="640"
        fill="url(#ligacao-brilho)"
        className="motion-safe:animate-tremular"
      />
      <g className={APROXIMA}>
        {/* A janela da guarita, vista de fora. */}
        <rect x="540" y="90" width="520" height="500" fill="url(#ligacao-luz)" />
        <Vulto x={786} y={286} escala={1.3} cor={sombra} />
        <path
          d="M900 452L968 470L862 322"
          fill="none"
          stroke={sombra}
          strokeWidth="46"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M826 226C826 212 858 212 862 224L864 250L852 262V326L866 338L862 364C858 376 828 374 828 362Z"
          fill="#2b1a12"
          transform="rotate(7 843 295)"
        />
        <path
          d="M850 364C884 392 826 414 866 440C900 464 842 484 878 512C900 530 880 560 900 590"
          fill="none"
          stroke="#2b1a12"
          strokeWidth="7"
        />
        <path d="M612 90H630V590H612ZM970 90H988V590H970Z" fill="#141b29" />
        <rect x="528" y="78" width="544" height="524" fill="none" stroke="#141b29" strokeWidth="24" />
      </g>
      {/* A voz na linha. */}
      <g transform="translate(622 636)" fill="#e5735c">
        {ONDAS.map((altura, i) => (
          <rect
            key={altura}
            x={i * 19}
            y={-altura / 4}
            width="8"
            height={altura / 2}
            rx="4"
            className="motion-safe:animate-tremular"
            style={{ animationDelay: `${-((i * 7) % 11) * 0.5}s` }}
          />
        ))}
      </g>
    </>
  );
}

const CAMPOS = [
  { nome: 'VÍTIMA', larguras: [96, 74] },
  { nome: 'LOCAL', larguras: [132, 58] },
  { nome: 'TESTEMUNHA', larguras: [88, 64] },
  { nome: 'AUTORIA', larguras: [176] },
];
const PAPEL = '#d9d0b8';
const TINTA = '#1c1a17';

/** O boletim sendo batido à máquina, com os dados já riscados. */
function Boletim({ casoId, temFotoDaVitima }: DadosDoQuadro) {
  return (
    <>
      <defs>
        <Luz id="boletim-luz" cor="#ffe0a0" forca={0.5} />
        <clipPath id="boletim-foto">
          <rect x="900" y="206" width="150" height="180" />
        </clipPath>
      </defs>
      <rect width="1600" height="900" fill="#17110d" />
      <path d="M0 610H1600V900H0Z" fill="#0d0907" />
      <path d="M740 0L330 900H1330L900 0Z" fill="url(#boletim-luz)" />
      {/* No celular, o papel encolhe para caber inteiro. */}
      <g className="origin-[800px_40px] max-sm:scale-[.76]">
        <g transform="rotate(-2.5 800 400)">
          <rect x="522" y="64" width="580" height="800" fill="#000" opacity="0.45" />
          <rect x="510" y="52" width="580" height="800" fill={PAPEL} />
          <g fontFamily="'Courier New', Courier, monospace" fill={TINTA}>
            <text x="800" y="112" textAnchor="middle" fontSize="33" fontWeight="700" letterSpacing="1.5">
              BOLETIM DE OCORRÊNCIA
            </text>
            <path d="M550 134H1050" stroke={TINTA} strokeWidth="3" />
            {CAMPOS.map(({ nome, larguras }, i) => {
              const y = 222 + i * 78;
              return (
                <g key={nome}>
                  <text x="550" y={y} fontSize="21" fontWeight="700">
                    {nome}
                  </text>
                  <rect x="550" y={y + 12} width={larguras[0]} height="27" />
                  {larguras[1] && (
                    <rect x={560 + (larguras[0] ?? 0)} y={y + 12} width={larguras[1]} height="27" />
                  )}
                  {/* Um pedaço de papel em branco, que se abre como se a linha estivesse sendo batida. */}
                  <rect
                    x="546"
                    y={y - 20}
                    width="300"
                    height="64"
                    fill={PAPEL}
                    style={{ animationDelay: `${0.5 + i * 0.8}s` }}
                    className="origin-right [transform:scaleX(0)] [transform-box:fill-box] motion-safe:animate-datilografar"
                  />
                </g>
              );
            })}
            {[552, 582, 612].map((y, i) => (
              <path key={y} d={`M550 ${y}H${1050 - i * 70}`} stroke={TINTA} strokeWidth="9" opacity="0.32" />
            ))}
          </g>
          {/* A foto da vítima, com tarja nos olhos. */}
          <rect x="890" y="196" width="170" height="200" fill="#f1ead8" />
          <rect x="900" y="206" width="150" height="180" fill="#75808f" />
          <g clipPath="url(#boletim-foto)">
            {temFotoDaVitima ? (
              <image
                href={enderecoDaImagem(casoId, 'vitima')}
                x="815"
                y="190"
                width="320"
                height="320"
                className="grayscale"
              />
            ) : (
              <Vulto x={975} y={288} escala={0.95} cor="#2a303a" />
            )}
          </g>
          <rect
            x="906"
            y="274"
            width="138"
            height="32"
            fill="#0a0a0a"
            className="[transform-box:fill-box] origin-left motion-safe:animate-censurar motion-safe:[animation-delay:.7s]"
          />
          <g transform="rotate(-13 900 480)">
            <g className="[transform-box:fill-box] origin-center motion-safe:animate-carimbar motion-safe:[animation-delay:3.2s]">
              <rect x="800" y="452" width="250" height="62" fill="none" stroke="#a5302a" strokeWidth="6" />
              <text
                x="925"
                y="497"
                textAnchor="middle"
                fontSize="38"
                fontWeight="800"
                letterSpacing="5"
                fill="#a5302a"
              >
                SIGILOSO
              </text>
            </g>
          </g>
        </g>
      </g>
    </>
  );
}

/** O policial de costas, anotando. Do outro lado da mesa, a testemunha, com o rosto borrado. */
function Depoimento({ casoId, testemunhaId }: DadosDoQuadro) {
  const sombra = '#040606';
  const retrato = {
    href: enderecoDaImagem(casoId, { testemunha: testemunhaId }, 'nervoso'),
    x: 620,
    y: 112,
    width: 560,
    height: 560,
  };
  return (
    <>
      <defs>
        <Luz id="depoimento-luz" cor="#f3e3b4" forca={0.55} />
        <filter id="depoimento-borrao" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
        <clipPath id="depoimento-rosto">
          <ellipse cx="900" cy="322" rx="104" ry="136" />
        </clipPath>
        <radialGradient id="depoimento-sombra" cx="0.56" cy="0.36" r="0.55">
          <stop offset="0" stopColor="#040606" stopOpacity="0" />
          <stop offset="1" stopColor="#040606" stopOpacity="0.88" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="#26302d" />
      {/* Persiana, com a luz da rua. */}
      <rect x="1090" y="60" width="330" height="300" fill="#7c939b" opacity="0.5" />
      {Array.from({ length: 12 }, (_, i) => 62 + i * 25).map((y) => (
        <rect key={y} x="1082" y={y} width="346" height="15" fill="#161c1b" />
      ))}
      <g className={APROXIMA}>
        <g className="grayscale-[35%]">
          <image {...retrato} />
          <g clipPath="url(#depoimento-rosto)">
            <image {...retrato} filter="url(#depoimento-borrao)" />
          </g>
        </g>
        {/* A lâmpada em cima da mesa. */}
        <path d="M900 0V44" stroke={sombra} strokeWidth="6" />
        <path d="M850 68L560 760H1240L950 68Z" fill="url(#depoimento-luz)" />
        <path d="M838 72C838 32 962 32 962 72Z" fill={sombra} />
        <ellipse cx="900" cy="73" rx="40" ry="7" fill="#fff0c4" />
      </g>
      <rect width="1600" height="900" fill="url(#depoimento-sombra)" />
      {/* A mesa e o bloco. */}
      <path d="M0 640H1600V900H0Z" fill="#0c0f0e" />
      <path d="M0 640H1600V648H0Z" fill="#33403c" />
      <g transform="translate(772 556) rotate(-9)">
        <path d="M0 0H168L186 92H-18Z" fill="#e6dec6" />
        <path d="M0 0H168L170 12H-2Z" fill="#8a7a54" />
        <path
          d="M14 32H140M12 48H150M9 64H104"
          stroke="#4d483c"
          strokeWidth="4"
          strokeDasharray="22 6 34 7 12 6"
        />
      </g>
      <Policial x={560} y={330} escala={1.85} cor={sombra} />
      {/* O braço e a caneta. */}
      <g className="motion-safe:animate-anotar">
        <path d="M690 556L812 602L840 626L822 650L690 690Z" fill={sombra} />
        <path d="M824 632L858 566" stroke="#c9a24f" strokeWidth="7" strokeLinecap="round" />
      </g>
    </>
  );
}

/** Quem vai ser julgado: a silhueta do réu, contra a luz. */
function Reu({ casoId }: DadosDoQuadro) {
  return (
    <>
      <defs>
        <radialGradient id="reu-luz" cx="0.5" cy="0.38" r="0.42">
          <stop offset="0" stopColor="#d99a4c" stopOpacity="0.85" />
          <stop offset="0.5" stopColor="#6b4521" stopOpacity="0.55" />
          <stop offset="1" stopColor="#6b4521" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="#050404" />
      <rect width="1600" height="900" fill="url(#reu-luz)" className="motion-safe:animate-tremular" />
      <g className={APROXIMA}>
        <image
          href={enderecoDaImagem(casoId, 'reu')}
          x="460"
          y="110"
          width="680"
          height="680"
          className="brightness-0"
        />
      </g>
    </>
  );
}
