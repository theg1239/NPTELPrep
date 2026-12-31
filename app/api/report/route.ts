import { reportQuestion } from '@/lib/actions/reports';
import { record } from '@/lib/validate';

export async function POST(request: Request) {
  // Another site cannot send JSON without asking first, so it cannot report in a reader's name.
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    return Response.json({ success: false, message: 'Send the report as JSON.' }, { status: 415 });
  const body: unknown = await request.json().catch(() => null);
  const { code, week, number, reason, version } = record(body) ? body : {};
  return Response.json(await reportQuestion(code, week, number, reason, version));
}
