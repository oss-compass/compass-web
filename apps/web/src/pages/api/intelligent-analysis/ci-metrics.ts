import type { NextApiRequest, NextApiResponse } from 'next';
import { weeklySnapshot } from '@modules/intelligent-analysis/DeveloperExperience/CiExperience/server/weeklySnapshot';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  res.setHeader('Cache-Control', 'private, max-age=300');
  return res.status(200).json(weeklySnapshot);
}
