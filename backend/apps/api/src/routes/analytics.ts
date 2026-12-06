import Router from '@koa/router';
import {
  getBandMatrix,
  getDrilldown,
  getFunnel,
  getJudgeScores,
  getLengthBias,
  getTopicBand,
} from '../controllers/analytics.controller';

const analyticsRouter = new Router({ prefix: '/api/analytics' });

analyticsRouter.get('/band-matrix', getBandMatrix);
analyticsRouter.get('/funnel', getFunnel);
analyticsRouter.get('/topic-band', getTopicBand);
analyticsRouter.get('/judge-scores', getJudgeScores);
analyticsRouter.get('/length-bias', getLengthBias);
analyticsRouter.get('/questions', getDrilldown);

export { analyticsRouter };
