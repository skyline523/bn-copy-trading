export function readPublicOrderHistory(input: {
  portfolioId?: string;
  pageNumber?: number;
  pageSize?: number;
}): Promise<{
  ok: boolean;
  statusCode: number;
  durationMs: number;
  error: string | null;
  bodyText: string | null;
  portfolioId?: string;
  pageNumber?: number;
  pageSize?: number;
}>;

export default function handler(
  request: { method?: string; body?: unknown },
  response: {
    status: (code: number) => { json: (body: unknown) => void };
  },
): Promise<void>;
