import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { judgeOrchestrator } from '../services/judgeQueue.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/', (req, res) => {
  const wantsPrometheus =
    req.query.format === 'prometheus' ||
    (req.headers.accept && req.headers.accept.includes('text/plain'));

  if (wantsPrometheus) {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    return res.status(200).send(judgeOrchestrator.toPrometheusText());
  }

  return res.status(200).json({
    uptimeSec: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    ...judgeOrchestrator.getSnapshot(),
  });
});

export default router;
