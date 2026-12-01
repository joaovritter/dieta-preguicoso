import { criarApp } from './app.js';
import { env } from './env.js';
import { pool } from './db/index.js';
import { expirarMidiasAntigasAtividades } from './repos/atividades.js';
import { apagarMidiaSeOrfa, limparMidiasOrfas } from './repos/midias.js';
import { expirarMidiasAntigas } from './repos/registros.js';

const UM_DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Fotos e áudios só servem para o usuário conferir o que a IA leu. Passada a janela
 * de retenção eles viram peso morto no disco da VPS — o registro nutricional fica.
 */
async function limparMidias(): Promise<void> {
  try {
    const limite = new Date(Date.now() - env.retencaoMidiaDias * UM_DIA_MS);
    // Zera as colunas e devolve as URLs num só statement por tabela; só então apaga os arquivos.
    const urls = [...(await expirarMidiasAntigas(limite)), ...(await expirarMidiasAntigasAtividades(limite))];
    let apagados = 0;
    for (const url of urls) {
      try {
        // Se sobrou outra referência, o arquivo ainda é de alguém (conferido sob a trava da URL).
        if (await apagarMidiaSeOrfa(url)) apagados++;
      } catch (e) {
        console.error('[limpeza]', url, e);
      }
    }
    if (urls.length > 0) console.log(`[limpeza] ${apagados} mídia(s) removida(s)`);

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
