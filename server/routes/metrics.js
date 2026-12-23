import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { bcryptPool } from '../services/bcryptPool.js';
import { getAtlasStorageUsage, getMongoOpsMetrics } from '../services/db.js';
import { judgeOrchestrator } from '../services/judgeQueue.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/', async (req, res) => {
  const [atlasStorage, mongoOps] = await Promise.all([
    getAtlasStorageUsage(),
    Promise.resolve(getMongoOpsMetrics()),
  ]);
  const wantsPrometheus =
    req.query.format === 'prometheus' ||
    (req.headers.accept && req.headers.accept.includes('text/plain'));

  if (wantsPrometheus) {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    let prom = judgeOrchestrator.toPrometheusText();
    prom +=
      `gridlok_mongo_ops_per_sec ${mongoOps.opsPerSec}\n` +
      `gridlok_mongo_writes_per_sec ${mongoOps.writesPerSec}\n` +
      `gridlok_mongo_ops_peak_per_sec ${mongoOps.peakOpsPerSec}\n` +
      `gridlok_mongo_ops_budget_pct ${mongoOps.usagePct}\n`;
    if (atlasStorage) {
      prom +=
        `gridlok_atlas_storage_mb ${atlasStorage.totalUsedMb}\n` +
        `gridlok_atlas_storage_pct ${atlasStorage.usagePct}\n`;
    }
    return res.status(200).send(prom);
  }

  return res.status(200).json({
    uptimeSec: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    atlasStorage,
    mongoOps,
    bcryptPool: bcryptPool.getStats(),
    ...judgeOrchestrator.getSnapshot(),
  });
});

export default router;
