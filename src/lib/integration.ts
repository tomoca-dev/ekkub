import { supabase } from './supabase';

export type IntegrationPermissions = {
  share_summary: boolean;
  allow_requests: boolean;
  share_hub: boolean;
  allow_hub_actions: boolean;
};

async function extractFunctionError(error: any) {
  try {
    const context = error?.context;
    if (context && typeof context.json === 'function') {
      const payload = await context.json();
      return payload?.error || error.message;
    }
  } catch {
    // Fall back to the SDK message.
  }
  return error?.message || 'Integration request failed.';
}

export async function invokeIntegration(action: string, payload: Record<string, unknown> = {}) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke('integration-bridge', {
    body: { action, ...payload },
  });
  if (error) throw new Error(await extractFunctionError(error));
  if (data?.error) throw new Error(data.error);
  return data;
}
