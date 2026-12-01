import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { Scale } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { milhar, numero } from '../../lib/format';
import type { SaldoDia } from '../../lib/types';
import { segmentosGasto } from './barras';

const CORES_ATIVIDADE = ['status.meta', 'status.sobrou'] as const;

const legenda = { fontWeight: 500, fontSize: 11.5, lineHeight: 1, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' } as const;

function Preenchimento({ pct, cor, atraso = 0 }: { pct: number; cor: string; atraso?: number }) {
  const reduzir = useReducedMotion() ?? false;
  return (
    <Box
      component={motion.div}
      initial={reduzir ? false : { width: 0 }}
      animate={{ width: `${pct}%` }}
      transition={reduzir ? { duration: 0 } : { duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: atraso }}
      sx={{ height: '100%', bgcolor: cor, flexShrink: 0 }}
    />
  );
}

function Trilho({ rotulo, valor, children }: { rotulo: string; valor: number; children: ReactNode }) {
  return (
    <Box
      role="progressbar"
      aria-label={rotulo}
      aria-valuenow={Math.round(valor)}
      aria-valuemin={0}
      aria-valuemax={100}
      sx={{ display: 'flex', height: 10, borderRadius: '5px', bgcolor: 'neutro.linha', overflow: 'hidden' }}
    >
      {children}
    </Box>
  );
}

/** Barra "gastou" (base + uma fatia por atividade) e barra "comeu" na mesma escala. Só para perfil completo. */
export default function BarrasSaldo({ saldo }: { saldo: SaldoDia }) {
  const navegar = useNavigate();
  if (saldo.base_kcal === null || saldo.gasto_total === null || saldo.saldo === null) return null;

  const seg = segmentosGasto(saldo.base_kcal, saldo.atividades, saldo.comeu);
  const frase =
    saldo.saldo < 0
      ? `déficit de ${milhar(-saldo.saldo)} se parar por aqui`
      : saldo.saldo > 0
        ? `${milhar(saldo.saldo)} kcal a mais`
        : 'no equilíbrio com o gasto';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Trilho rotulo="gasto do dia" valor={(saldo.gasto_total / seg.escala) * 100}>
          <Preenchimento pct={seg.base} cor="neutro.fraco" />
          {seg.atividades.map((a, i) => (
            <Preenchimento key={a.id} pct={a.pct} cor={CORES_ATIVIDADE[i % CORES_ATIVIDADE.length]} atraso={0.05 * (i + 1)} />
          ))}
        </Trilho>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <Typography sx={legenda}>
            base {milhar(saldo.base_kcal)}
            {saldo.gasto_atividades > 0 && ` + atividades ${milhar(saldo.gasto_atividades)}`}
          </Typography>
          {saldo.peso_kg_usado !== null && (
            <ButtonBase
              onClick={() => navegar('/perfil/peso')}
              aria-label={`peso usado no cálculo: ${numero(saldo.peso_kg_usado)} quilos, abrir histórico`}
              sx={{
                gap: '4px',
                px: '8px',
                minHeight: 44,
                my: '-14px',
                borderRadius: '999px',
                fontFamily: 'inherit',
                color: 'text.secondary',
                '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
              }}
            >
              <Scale size={12} strokeWidth={2} aria-hidden="true" />
              <Typography component="span" sx={legenda}>
                {numero(saldo.peso_kg_usado).replace('.', ',')} kg ›
              </Typography>
            </ButtonBase>
          )}
        </Box>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Trilho rotulo="comido do dia" valor={seg.comeuPct}>
          <Preenchimento pct={seg.comeuPct} cor="text.primary" />
        </Trilho>
        <Typography sx={legenda}>
          {milhar(saldo.comeu)} / {milhar(saldo.gasto_total)} kcal · {frase}
        </Typography>
      </Box>
    </Box>
  );
}
