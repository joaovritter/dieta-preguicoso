import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import RotuloSecao from '../ui/RotuloSecao';
import { milhar } from '../../lib/format';
import type { Objetivo } from '../../lib/types';
import { saldoNaDirecao } from './barras';

interface Props {
  comeu: number;
  gastou: number | null;
  saldo: number | null;
  objetivo: Objetivo;
}

function Numero({ rotulo, valor, grande = false, cor = 'text.primary' }: { rotulo: string; valor: string; grande?: boolean; cor?: string }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
      <RotuloSecao>{rotulo}</RotuloSecao>
      <Typography
        sx={{
          fontWeight: grande ? 800 : 700,
          fontSize: grande ? 34 : 22,
          lineHeight: 1,
          letterSpacing: '-.03em',
          fontVariantNumeric: 'tabular-nums',
          color: cor,
        }}
      >
        {valor}
      </Typography>
    </Box>
  );
}

/** comeu · gastou · saldo. O saldo fica verde quando vai na direção do objetivo; nunca vermelho. */
export default function ResumoSaldo({ comeu, gastou, saldo, objetivo }: Props) {
  const corSaldo = saldo !== null && saldoNaDirecao(saldo, objetivo) ? 'status.meta' : 'text.primary';
  const textoSaldo = saldo === null ? '—' : `${saldo < 0 ? '−' : saldo > 0 ? '+' : ''}${milhar(Math.abs(saldo))}`;
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: '12px',
        p: '16px',
        borderRadius: '14px',
        bgcolor: 'neutro.cartao',
      }}
    >
      <Numero rotulo="comeu" valor={milhar(comeu)} />
      <Numero rotulo="gastou" valor={gastou === null ? '—' : milhar(gastou)} />
      <Numero rotulo="saldo" valor={textoSaldo} grande cor={corSaldo} />
    </Box>
  );
}
