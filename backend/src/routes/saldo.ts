import { Router } from 'express';
import { z } from 'zod';
import { baseDoDia, montarSaldo, perfilUsadoDe } from '../domain/gasto.js';
import { arredondar } from '../domain/nutricao.js';
import { pesoDoDia } from '../domain/peso.js';
import { dataLocal, intervaloDoDia } from '../domain/tempo.js';
import { perfilDe } from '../middleware/autenticar.js';
import { listarAtividadesNoIntervalo } from '../repos/atividades.js';
import { listarPesagens } from '../repos/peso.js';
import { listarNoIntervalo } from '../repos/registros.js';

export const rotasSaldo: Router = Router();

const diaSchema = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'data deve estar no formato YYYY-MM-DD').optional(),
});

rotasSaldo.get('/dia', async (req, res, next) => {
  try {
    const perfil = perfilDe(req);
    const { data } = diaSchema.parse(req.query);
    const dia = data ?? dataLocal(new Date(), perfil.timezone);
    const { inicio, fim } = intervaloDoDia(dia, perfil.timezone);

    const [registros, atividades, pesagens] = await Promise.all([
      listarNoIntervalo(perfil.id, inicio, fim),
      listarAtividadesNoIntervalo(perfil.id, inicio, fim),
      listarPesagens(perfil.id),
    ]);

    const comeu = arredondar(registros.reduce((s, r) => s + r.calorias_total, 0));
    const peso = pesoDoDia(pesagens, fim, perfil.peso_kg);
    const corpo = perfilUsadoDe(perfil, peso);
    const base = corpo ? baseDoDia(corpo.tmb) : null;

    res.json({
      data: dia,
      perfil_completo: corpo !== null,
      peso_kg_usado: peso === null ? null : arredondar(peso),
      tmb: corpo ? arredondar(corpo.tmb) : null,
      base_kcal: base,
      comeu,
      atividades,
      ...montarSaldo(comeu, base, atividades.map((a) => a.kcal)),
    });
  } catch (e) {
    next(e);
  }
});
