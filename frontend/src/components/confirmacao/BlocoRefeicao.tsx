import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { numero, somarAlimentos } from '../../lib/format';
import type { Refeicao } from '../../lib/types';
import { LIMITE_ALIMENTOS, rotuloDaRefeicao, type BlocoEdicao } from './grupos';

interface Props {
  bloco: BlocoEdicao;
  refeicoes: Refeicao[];
  /** Mostra o total do bloco; com um bloco só, o total geral já cumpre esse papel. */
  mostrarTotal: boolean;
  /** Posição do bloco (começa em 0) e quantos existem; com mais de um, separa e rotula. */
  indice: number;
  totalBlocos: number;
  aoTrocarRefeicao: (refeicaoId: string) => void;
  aoEditar: (indice: number) => void;
  aoAdicionar: () => void;
  /** False quando o total de alimentos na tela já chegou ao limite. */
  podeAdicionar: boolean;
}

/** Uma refeição da confirmação: chips para trocar, alimentos editáveis e total do bloco. */
export default function BlocoRefeicao({ bloco, refeicoes, mostrarTotal, indice, totalBlocos, aoTrocarRefeicao, aoEditar, aoAdicionar, podeAdicionar }: Props) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
        ...(indice > 0 && { borderTop: '1.6px solid', borderColor: 'neutro.borda', pt: '18px' }),
      }}
    >
      <Box role="radiogroup" aria-label={rotuloDaRefeicao(bloco.alimentos, totalBlocos)} sx={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
        {refeicoes.map((r) => {
          const ativa = r.id === bloco.refeicao_id;
          return (
            <ButtonBase
              key={r.id}
              role="radio"
              aria-checked={ativa}
              onClick={() => aoTrocarRefeicao(r.id)}
              sx={{
                minHeight: 34,
                px: '13px',
                borderRadius: '9px',
                fontFamily: 'inherit',
                fontSize: 11.5,
                fontWeight: ativa ? 600 : 500,
                border: ativa ? 'none' : '1.4px solid',
                borderColor: 'neutro.borda',
                bgcolor: ativa ? 'pilula.sobrou.fg' : 'transparent',
                color: ativa ? 'primary.contrastText' : 'text.secondary',
              }}
            >
              {r.nome.toLowerCase()}
            </ButtonBase>
          );
        })}
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column' }}>
        {bloco.alimentos.map((alimento, indice) => (
          <ButtonBase
            key={indice}
            onClick={() => aoEditar(indice)}
            sx={{ display: 'flex', alignItems: 'center', gap: '10px', py: '12px', borderTop: '1px solid', borderColor: 'neutro.linha', fontFamily: 'inherit', textAlign: 'left' }}
          >
            <Box component="span" sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1px' }}>
              <Box component="span" sx={{ fontWeight: 600, fontSize: 14, lineHeight: 1.2 }}>{alimento.nome}</Box>
              <Box component="span" sx={{ fontSize: 11.5, lineHeight: 1, color: 'text.secondary' }}>{alimento.quantidade_estimada}</Box>
            </Box>
            <Box component="span" sx={{ fontWeight: 700, fontSize: 15, lineHeight: 1, fontVariantNumeric: 'tabular-nums', borderBottom: '1.6px solid', borderColor: 'text.primary', pb: '2px' }}>
              {numero(alimento.calorias)}
            </Box>
            <Box component="span" sx={{ fontWeight: 500, fontSize: 11, color: 'text.secondary' }}>kcal</Box>
          </ButtonBase>
        ))}
        <ButtonBase
          onClick={aoAdicionar}
          disabled={!podeAdicionar}
          sx={{ minHeight: 44, mt: '8px', border: '1.4px dashed', borderColor: 'neutro.borda', borderRadius: '11px', fontFamily: 'inherit', fontWeight: 500, fontSize: 12.5, color: 'text.secondary', '&:hover': { borderColor: 'text.primary', color: 'text.primary' }, '&.Mui-disabled': { opacity: 0.5 } }}
        >
          + adicionar alimento
        </ButtonBase>
        {!podeAdicionar && (
          <Typography sx={{ mt: '6px', fontSize: 11.5, color: 'text.secondary', textAlign: 'center' }}>
            limite de {LIMITE_ALIMENTOS} alimentos
          </Typography>
        )}
        {mostrarTotal && (
          <Typography sx={{ mt: '8px', fontWeight: 600, fontSize: 12.5, color: 'text.secondary', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
            {numero(somarAlimentos(bloco.alimentos).calorias)} kcal
          </Typography>
        )}
      </Box>
    </Box>
  );
}
