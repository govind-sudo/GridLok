import { Router } from 'express';
import { RANK_TIERS } from '../../config/ranks.js';
import { getOrSetCache } from '../services/cache.js';
import { getPublicSystemState } from '../services/systemState.js';

const router = Router();

router.get('/status', async (_req, res) => {
  try {
    const state = await getPublicSystemState();
    return res.status(200).json(state);
  } catch {
    return res.status(200).json({
      maintenanceMode: false,
      maintenanceMessage: '',
      announcement: { enabled: false, message: '', variant: 'info' },
      judgeCircuitOpen: false,
    });
  }
});

router.get('/ranks', async (_req, res) => {
  const tiers = await getOrSetCache('ranks:config', 30, async () => RANK_TIERS);
  return res.status(200).json({ tiers });
});

export default router;
