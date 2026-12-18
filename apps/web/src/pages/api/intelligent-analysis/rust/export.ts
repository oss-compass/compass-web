import { createReadStream } from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import type { NextApiRequest, NextApiResponse } from 'next';
import { GraphQLClient } from 'graphql-request';
import { resolveRustDataDir } from '@modules/intelligent-analysis/Rust/server/rustDataset';

export const config = { api: { responseLimit: false } };

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  if (!req.headers.cookie) return res.status(401).end();

  try {
    const client = new GraphQLClient(
      new URL('/api/graphql', process.env.API_URL).href,
      { headers: { cookie: req.headers.cookie } }
    );
    const { currentUser } = await client.request<{
      currentUser: { roleLevel: number } | null;
    }>('query RustExportAccess { currentUser { roleLevel } }');
    if (!currentUser || !(currentUser.roleLevel >= 2)) {
      return res.status(403).end();
    }

    const file = path.join(await resolveRustDataDir(), 'rust_export.xlsx');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="rust_export_2026.xlsx"'
    );
    await pipeline(createReadStream(file), res);
  } catch {
    if (!res.headersSent && !res.destroyed) res.status(500).end();
  }
}
