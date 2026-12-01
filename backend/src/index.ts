import { criarApp } from './app.js';
import { env } from './env.js';
import { pool } from './db/index.js';
import { expirarMidias, limparMidiasOrfas } from './repos/midias.js';

const UM_DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Fotos e áudios só servem para o usuário conferir o que a IA leu. Passada a janela
 * de retenção eles viram peso morto no disco da VPS — o registro nutricional fica.
 */
async function limparMidias(): Promise<void> {
  try {
    const limite = new Date(Date.now() - env.retencaoMidiaDias * UM_DIA_MS);
    // Zera as referências vencidas e apaga os arquivos sem referência, uma URL por transação sob trava.
    const apagados = await expirarMidias(limite);
    if (apagados > 0) console.log(`[limpeza] ${apagados} mídia(s) removida(s)`);

    // Uploads de interpretações descartadas nunca foram referenciados: varre a pasta.
    const orfas = await limparMidiasOrfas();
    if (orfas > 0) console.log(`[limpeza] ${orfas} mídia(s) órfã(s) removida(s)`);
  } catch (e) {
    console.error('[limpeza]', e);
  }
}

const servidor = criarApp().listen(env.porta, () => {
  console.log(`[api] ouvindo na porta ${env.porta}`);
});

void limparMidias();
const timerLimpeza = setInterval(() => void limparMidias(), UM_DIA_MS);
timerLimpeza.unref();

async function encerrar(sinal: string): Promise<void> {
  console.log(`[api] ${sinal} recebido, encerrando`);
  servidor.close();
  await pool.end().catch(() => undefined);
  process.exit(0);
}

process.on('SIGTERM', () => void encerrar('SIGTERM'));
process.on('SIGINT', () => void encerrar('SIGINT'));
