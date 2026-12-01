import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import { useReducedMotion } from 'motion/react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { useAuth } from '../../auth/useAuth';
import { api, mensagemDoErro } from '../../lib/api';
import { dominioDoPeso, lerPeso } from '../../lib/peso';
import type { PontoPeso } from '../../lib/types';
import { paleta } from '../../theme/tema';
import SubTela from '../../components/perfil/SubTela';
import BotaoCta from '../../components/ui/BotaoCta';
import Erro from '../../components/Erro';

const ID_FORM = 'form-registrar-peso';

function diaMes(instante: number): string {
  return new Date(instante).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export default function PesoPage() {
  const theme = useTheme();
  const cores = paleta(theme);
  const reduzir = useReducedMotion();
  const { definirPerfil } = useAuth();
  const [texto, setTexto] = useState('');
  const [pontos, setPontos] = useState<PontoPeso[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setPontos((await api.pesagens()).pontos);
    } catch (falha: unknown) {
      setErro(mensagemDoErro(falha));
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const dados = useMemo(
    () => (pontos ?? []).map((p) => ({ t: new Date(p.registrado_em).getTime(), peso: p.peso_kg })),
    [pontos],
  );

  const valor = lerPeso(texto);

  async function gravar(evento: FormEvent) {
    evento.preventDefault();
    if (valor === null) return;
    setSalvando(true);
    setErro(null);
    try {
      definirPerfil(await api.registrarPeso(valor));
      setTexto('');
      await carregar();
    } catch (falha: unknown) {
      setErro(mensagemDoErro(falha));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <SubTela titulo="peso" voltarPara="/configuracoes">
      {erro !== null && <Erro mensagem={erro} aoFechar={() => setErro(null)} />}
      <Box
        component="form"
        id={ID_FORM}
        onSubmit={(evento: FormEvent) => void gravar(evento)}
        sx={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}
      >
        <TextField
          label="registrar peso de hoje"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          slotProps={{ htmlInput: { inputMode: 'decimal', maxLength: 6 }, input: { endAdornment: <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>kg</Typography> } }}
          sx={{ flex: 1 }}
        />
        <BotaoCta type="submit" form={ID_FORM} disabled={valor === null || salvando} altura={56} sx={{ px: '22px' }}>
          {salvando ? 'gravando...' : 'gravar'}
        </BotaoCta>
      </Box>

      {pontos !== null && dados.length === 0 && (
        <Typography sx={{ color: 'text.secondary', fontSize: 14 }}>nenhum peso registrado ainda</Typography>
      )}
      {dados.length > 0 && (
        <Box role="img" aria-label="gráfico do peso ao longo do tempo" sx={{ width: '100%', height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dados} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={cores.neutro.linha} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={diaMes}
                tick={{ fill: cores.text.secondary, fontSize: 11 }}
                stroke={cores.neutro.borda}
              />
              <YAxis
                domain={dominioDoPeso(dados.map((d) => d.peso))}
                allowDecimals={false}
                tickFormatter={(v: number) => String(v)}
                tick={{ fill: cores.text.secondary, fontSize: 11 }}
                stroke={cores.neutro.borda}
                width={44}
              />
              <Line
                type="monotone"
                dataKey="peso"
                stroke={cores.primary.main}
                strokeWidth={2.5}
                dot={{ r: 3, fill: cores.primary.main, stroke: cores.primary.main }}
                isAnimationActive={!reduzir}
              />
            </LineChart>
          </ResponsiveContainer>
        </Box>
      )}
    </SubTela>
  );
}
