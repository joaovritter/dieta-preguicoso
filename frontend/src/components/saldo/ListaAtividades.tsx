import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useNavigate } from 'react-router-dom';
import LinhaLista from '../ui/LinhaLista';
import RotuloSecao from '../ui/RotuloSecao';
import { milhar } from '../../lib/format';
import type { Atividade } from '../../lib/types';

function detalhes(a: Atividade): string {
  const partes = [`${a.duracao_min} min`];
  if (a.esforco !== null) partes.push(`esforço ${a.esforco}`);
  if (a.fc_media !== null) partes.push(`FC ${a.fc_media}`);
  return partes.join(' · ');
}

export default function ListaAtividades({ atividades }: { atividades: Atividade[] }) {
  const navegar = useNavigate();
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column' }}>
      <RotuloSecao sx={{ mb: '8px' }}>atividades</RotuloSecao>
      {atividades.length === 0 ? (
        <Typography sx={{ py: '12px', fontSize: 13, color: 'text.secondary' }}>nenhuma atividade neste dia</Typography>
      ) : (
        atividades.map((a, i) => (
          <LinhaLista
            key={a.id}
            chevron
            ultima={i === atividades.length - 1}
            onClick={() => navegar(`/atividades/${a.id}`)}
            rotulo={
              <Box component="span" sx={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span>{a.nome}</span>
                <Box component="span" sx={{ fontWeight: 400, fontSize: 12, color: 'text.secondary' }}>
                  {detalhes(a)}
                </Box>
              </Box>
            }
            valor={
              <Typography component="span" sx={{ fontWeight: 600, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>
                {milhar(a.kcal)} kcal
              </Typography>
            }
          />
        ))
      )}
    </Box>
  );
}
