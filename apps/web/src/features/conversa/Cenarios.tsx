import type { Cenario } from '@pela-ordem/contracts';
import type { ReactNode } from 'react';
import { classes } from '../../lib/ui.tsx';

/**
 * Os fundos da conversa, em silhueta. O que importa fica no meio e acima de y = 540: o advogado cobre a
 * esquerda, o cliente cobre a direita, a caixa de texto cobre embaixo, e tela estreita corta as laterais.
 * Nenhum mostra o crime nem o rosto de quem viu: o cliente não estava lá, e o caso ainda vai ser provado.
 */
const DESENHOS: Record<Cenario, () => ReactNode> = {
  PARLATORIO: Parlatorio,
  BAR: Bar,
  RUA: Rua,
  CASA: Casa,
  DELEGACIA: Delegacia,
  JANELA: Janela,
};

export function FundoDaConversa({ cenarios, atual }: { cenarios: readonly Cenario[]; atual: Cenario }) {
  return (
    <div aria-hidden="true" className="absolute inset-0 bg-[#0b0d11]">
      {cenarios.map((c) => {
        const Desenho = DESENHOS[c];
        return (
          <div
            key={c}
            className={classes(
              'absolute inset-0 motion-safe:transition-[opacity,visibility] motion-safe:duration-1000',
              // Escondido de verdade: as animações de quem não está em cena não gastam nada.
              c === atual ? 'opacity-100' : 'invisible opacity-0',
            )}
          >
            <svg
              viewBox="0 0 1600 900"
              preserveAspectRatio="xMidYMid slice"
              role="presentation"
              className={classes('size-full', c === atual && 'motion-safe:animate-aproximar')}
            >
              <Desenho />
            </svg>
          </div>
        );
      })}
      {/* Escurece as bordas, para o texto e as pessoas se destacarem de qualquer fundo. */}
      <div className="absolute inset-0 bg-[radial-gradient(70%_70%_at_50%_38%,transparent_0%,rgb(8_9_12/0.55)_70%,rgb(8_9_12/0.92)_100%)]" />
    </div>
  );
}

/** Cone de luz que sai de uma lâmpada. */
export function Luz({ id, cor, forca = 0.5 }: { id: string; cor: string; forca?: number }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={cor} stopOpacity={forca} />
      <stop offset="1" stopColor={cor} stopOpacity="0" />
    </linearGradient>
  );
}

/** Uma pessoa em silhueta, da cabeça à cintura. `x` e `y` são o centro da cabeça. */
export function Vulto({ x, y, escala = 1, cor }: { x: number; y: number; escala?: number; cor: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${escala})`}
      fill={cor}
      d="M0-46C24-46 35-28 34-4C33 16 26 30 17 38V54C22 66 74 68 86 100C96 128 98 200 98 260H-98C-98 200-96 128-86 100C-74 68-22 66-17 54V38C-26 30-33 16-34-4C-35-28-24-46 0-46Z"
    />
  );
}

function Parlatorio() {
  return (
    <>
      <defs>
        <Luz id="parlatorio-luz" cor="#e8c58a" forca={0.42} />
        <linearGradient id="parlatorio-lua" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9db4d6" stopOpacity="0.3" />
          <stop offset="1" stopColor="#9db4d6" stopOpacity="0" />
        </linearGradient>
        <pattern id="parlatorio-tijolo" width="120" height="60" patternUnits="userSpaceOnUse">
          <path d="M0 0H120M0 30H120M30 0V30M90 30V60" stroke="#20262f" strokeWidth="2.5" />
        </pattern>
      </defs>
      <rect width="1600" height="900" fill="#171b22" />
      <rect width="1600" height="640" fill="url(#parlatorio-tijolo)" />
      <rect y="640" width="1600" height="260" fill="#101318" />
      {/* Janela com grade, e o luar que entra por ela. */}
      <rect x="540" y="96" width="230" height="170" fill="#3a4a66" />
      <circle cx="712" cy="142" r="22" fill="#c9d6ec" opacity="0.85" />
      <path d="M598 96V266M655 96V266M712 96V266M540 181H770" stroke="#12161c" strokeWidth="13" />
      <rect x="532" y="88" width="246" height="186" fill="none" stroke="#0e1116" strokeWidth="16" />
      <path d="M540 274H770L1010 760H640Z" fill="url(#parlatorio-lua)" />
      {/* Lâmpada pendurada. */}
      <g className="origin-[900px_0px] motion-safe:animate-balancar">
        <path d="M900 0V118" stroke="#0b0d11" strokeWidth="6" />
        <path d="M900 140L1240 800H560Z" fill="url(#parlatorio-luz)" />
        <path d="M850 146C850 112 950 112 950 146Z" fill="#0b0d11" />
        <circle cx="900" cy="150" r="15" fill="#ffe6b3" />
      </g>
      <path d="M0 720H1600V900H0Z" fill="#0c0e12" />
    </>
  );
}

const GARRAFAS = ['#5b6f4a', '#8a5a2c', '#6d3a33', '#4b6470', '#8f7a3a', '#5a4a6b', '#7b4a2a', '#4f6b58'];

function Bar() {
  const sombra = '#0d0705';
  return (
    <>
      <defs>
        <Luz id="bar-luz" cor="#ffcf7d" forca={0.65} />
      </defs>
      <rect width="1600" height="900" fill="#2a1a12" />
      <rect y="520" width="1600" height="380" fill="#170e0a" />
      {/* Prateleiras. */}
      {[160, 262].map((y, fileira) => (
        <g key={y}>
          {GARRAFAS.map((cor, i) => (
            <path
              key={cor}
              transform={`translate(${470 + i * 44 + fileira * 10} ${y - 74})`}
              d="M9 0H17V20C24 26 26 32 26 40V74H0V40C0 32 2 26 9 20Z"
              fill={GARRAFAS[(i + fileira * 3) % GARRAFAS.length]}
              opacity="0.85"
            />
          ))}
          <rect x="450" y={y} width="400" height="10" fill={sombra} />
        </g>
      ))}
      {/* Letreiro. */}
      <g className="motion-safe:animate-tremular">
        <rect x="900" y="92" width="230" height="104" rx="18" fill="none" stroke="#e5735c" strokeWidth="7" />
        <text
          x="1015"
          y="168"
          textAnchor="middle"
          fontSize="72"
          fontWeight="700"
          fill="#ffb08f"
          letterSpacing="10"
        >
          BAR
        </text>
      </g>
      <path d="M622 312L440 520H1020L838 312Z" fill="url(#bar-luz)" />
      {/* Dois homens frente a frente, do outro lado da mesa, contra a luz. */}
      <Vulto x={596} y={352} escala={0.95} cor={sombra} />
      <Vulto x={866} y={346} escala={0.98} cor={sombra} />
      {/* A mão de um deles, apontada para o outro. */}
      <path d="M660 452L748 424L772 404L778 414L764 430L756 446L672 496Z" fill={sombra} />
      {/* Mesa de sinuca, com a luminária em cima. */}
      <path d="M730 0V276" stroke={sombra} strokeWidth="5" />
      <path d="M604 314L636 276H824L856 314Z" fill={sombra} />
      <path d="M470 484H990L1050 548H410Z" fill="#23684d" />
      <path d="M410 548H1050V600H410Z" fill="#3a2113" />
      <circle cx="640" cy="512" r="9" fill="#e9e2d0" />
      <circle cx="712" cy="526" r="9" fill="#b8442f" />
      <circle cx="780" cy="508" r="9" fill="#d9a441" />
    </>
  );
}

export function Rua() {
  return (
    <>
      <defs>
        {[
          { id: 'rua-azul', cor: '#4f7ae0', cx: 0.12 },
          { id: 'rua-vermelho', cor: '#d0443d', cx: 0.88 },
        ].map(({ id, cor, cx }) => (
          <radialGradient key={id} id={id} cx={cx} cy="0.75" r="0.8">
            <stop offset="0" stopColor={cor} stopOpacity="0.9" />
            <stop offset="1" stopColor={cor} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      <rect width="1600" height="900" fill="#0f1420" />
      <circle cx="560" cy="120" r="34" fill="#c5d0e6" opacity="0.75" />
      {/* Prédios do fundo. */}
      <path d="M0 260H250V180H430V620H0ZM1180 220H1420V150H1600V640H1180Z" fill="#161d2b" />
      <rect x="318" y="250" width="40" height="52" fill="#d9a65a" opacity="0.7" />
      {/* O bar, com o letreiro desligado. */}
      <path d="M640 250H1160V620H640Z" fill="#1c2434" />
      <path d="M620 236H1180V268H620Z" fill="#121826" />
      <text
        x="900"
        y="330"
        textAnchor="middle"
        fontSize="42"
        fontWeight="700"
        letterSpacing="6"
        fill="#46516a"
      >
        BAR DA ESQUINA
      </text>
      <rect x="850" y="380" width="104" height="240" fill="#0d121c" />
      <path d="M690 390H810V520H690ZM994 390H1114V520H994Z" fill="#111827" />
      {/* Calçada e rua. */}
      <path d="M0 620H1600V664H0Z" fill="#2a3245" />
      <path d="M0 664H1600V900H0Z" fill="#0b0f17" />
      {/* Poste apagado. */}
      <path d="M584 640V170C584 144 604 134 640 134" fill="none" stroke="#070a10" strokeWidth="13" />
      <path d="M628 124H700L688 146H632Z" fill="#070a10" />
      {/* A luz da viatura, que está fora do quadro. */}
      <rect
        width="1600"
        height="900"
        fill="url(#rua-azul)"
        opacity="0"
        className="motion-safe:animate-ronda"
      />
      <rect
        width="1600"
        height="900"
        fill="url(#rua-vermelho)"
        opacity="0"
        className="motion-safe:animate-ronda motion-safe:[animation-delay:2.5s]"
      />
      {/* Fita de isolamento. */}
      <path d="M430 486L1240 520" stroke="#e0b13f" strokeWidth="20" />
      <path d="M430 486L1240 520" stroke="#14181e" strokeWidth="20" strokeDasharray="26 40" />
    </>
  );
}

function Casa() {
  return (
    <>
      <defs>
        <radialGradient id="casa-brilho" cx="0.5" cy="0.38" r="0.5">
          <stop offset="0" stopColor="#7fc7a0" stopOpacity="0.55" />
          <stop offset="1" stopColor="#7fc7a0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="#141a20" />
      <rect y="470" width="1600" height="430" fill="#0c1014" />
      <rect x="1010" y="100" width="190" height="230" fill="#1d2a40" />
      <path d="M1105 100V330M1010 215H1200" stroke="#0c1014" strokeWidth="10" />
      {/* A televisão, com o jogo. */}
      <path d="M520 402H960V452H520ZM548 452H572V486H548ZM908 452H932V486H908Z" fill="#080b0e" />
      <g className="motion-safe:animate-tremular">
        <rect x="260" y="0" width="960" height="760" fill="url(#casa-brilho)" />
        <rect x="560" y="176" width="360" height="212" rx="10" fill="#2f7d52" />
        <path
          d="M740 176V388M560 238H602V326H560M920 238H878V326H920"
          fill="none"
          stroke="#cfe8d8"
          strokeWidth="5"
          opacity="0.75"
        />
        <circle cx="740" cy="282" r="38" fill="none" stroke="#cfe8d8" strokeWidth="5" opacity="0.75" />
        <circle cx="792" cy="264" r="7" fill="#fff" />
      </g>
      <rect x="552" y="168" width="376" height="228" rx="14" fill="none" stroke="#06080a" strokeWidth="16" />
      {/* O sofá, de costas, com um lugar ocupado. */}
      <Vulto x={664} y={432} escala={0.9} cor="#04060a" />
      <path
        d="M430 540C430 506 484 506 484 540V512C484 498 494 490 508 490H972C986 490 996 498 996 512V540C996 506 1050 506 1050 540V900H430Z"
        fill="#090d12"
      />
    </>
  );
}

function Delegacia() {
  const sombra = '#060909';
  return (
    <>
      <defs>
        <Luz id="delegacia-luz" cor="#f3e3b4" forca={0.75} />
      </defs>
      <rect width="1600" height="900" fill="#1f2725" />
      <rect y="500" width="1600" height="400" fill="#0d1110" />
      {/* Persiana. */}
      <rect x="470" y="70" width="400" height="280" fill="#7c939b" opacity="0.6" />
      {Array.from({ length: 11 }, (_, i) => 74 + i * 26).map((y) => (
        <rect key={y} x="462" y={y} width="416" height="15" fill="#151b1a" />
      ))}
      <rect x="456" y="58" width="428" height="14" fill="#0a0d0d" />
      {/* Arquivo. */}
      <path d="M1060 180H1210V520H1060Z" fill="#141a19" />
      <path
        d="M1070 192H1200V292H1070ZM1070 302H1200V402H1070ZM1070 412H1200V512H1070Z"
        fill="none"
        stroke="#2a3432"
        strokeWidth="5"
      />
      {/* O delegado, de pé, atrás da mesa. */}
      <Vulto x={650} y={236} escala={1.15} cor={sombra} />
      {/* Mesa e luminária. */}
      <path d="M838 352L700 500H1000L884 352Z" fill="url(#delegacia-luz)" />
      <path d="M500 494H1050V526H500ZM530 526H560V760H530ZM990 526H1020V760H990Z" fill={sombra} />
      <path d="M960 494V396L884 334" fill="none" stroke={sombra} strokeWidth="9" strokeLinejoin="round" />
      <path d="M826 356L852 316H884L898 356Z" fill={sombra} />
      <ellipse cx="862" cy="357" rx="30" ry="5" fill="#fff0c4" className="motion-safe:animate-tremular" />
      <path d="M742 488L832 476L842 488L756 498Z" fill="#cfc7ae" opacity="0.85" />
    </>
  );
}

/** Colunas e andares do prédio em frente. A janela acesa fica no 2º andar. */
const COLUNAS = [500, 640, 780, 920, 1060];
const ANDARES = [70, 210, 350, 490];
const ACESA = { x: 780, y: 350 };

function Janela() {
  return (
    <>
      <defs>
        <radialGradient id="janela-brilho">
          <stop offset="0" stopColor="#e0a458" stopOpacity="0.45" />
          <stop offset="1" stopColor="#e0a458" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="#0d121c" />
      <path d="M440 30H1200V900H440Z" fill="#1b2230" />
      <path d="M420 18H1220V44H420Z" fill="#10151f" />
      {ANDARES.flatMap((y) =>
        COLUNAS.map((x) =>
          x === ACESA.x && y === ACESA.y ? null : (
            <g key={`${x}-${y}`}>
              <rect x={x} y={y} width="84" height="104" fill="#0c111a" />
              <path d={`M${x + 42} ${y}V${y + 104}`} stroke="#1b2230" strokeWidth="5" />
              <rect x={x - 6} y={y + 104} width="96" height="9" fill="#10151f" />
            </g>
          ),
        ),
      )}
      {/* Alguém na janela, contra a luz. */}
      <circle
        cx={ACESA.x + 42}
        cy={ACESA.y + 52}
        r="190"
        fill="url(#janela-brilho)"
        className="motion-safe:animate-tremular"
      />
      <g transform={`translate(${ACESA.x} ${ACESA.y})`}>
        <rect width="84" height="104" fill="#e9b567" />
        <path d="M0 0H22C18 50 12 80 16 104H0Z" fill="#b67f38" />
        <Vulto x={50} y={48} escala={0.34} cor="#0c0f15" />
        <rect x="-6" y="104" width="96" height="40" fill="#1b2230" />
        <rect x="-6" y="104" width="96" height="9" fill="#10151f" />
      </g>
    </>
  );
}
