/** postgrest-js result shapes of the failures the fake backends can inject (004 T007). */
export type Failure =
  'network' | 'server_error' | 'timeout' | 'rate_limited' | 'unauthorized' | 'unknown';

export interface Result {
  data: unknown;
  error: { code?: string; message: string } | null;
  status: number;
}

export function failureResult(failure: Failure): Result {
  switch (failure) {
    case 'network':
      return { data: null, error: { message: 'TypeError: Network request failed' }, status: 0 };
    case 'timeout':
      return {
        data: null,
        error: { message: 'AbortError: The operation was aborted.' },
        status: 0,
      };
    case 'server_error':
      return { data: null, error: { code: '500', message: 'internal error' }, status: 500 };
    case 'rate_limited':
      return { data: null, error: { message: 'Too Many Requests' }, status: 429 };
    case 'unauthorized':
      return { data: null, error: { code: 'PGRST301', message: 'JWT expired' }, status: 401 };
    case 'unknown':
      return { data: null, error: { code: 'XQ001', message: 'unexpected' }, status: 418 };
  }
}

/** RLS `with check (user_id = auth.uid())` rejecting an insert that names another owner. */
export const rlsViolation: Result = {
  data: null,
  error: { code: '42501', message: 'new row violates row-level security policy' },
  status: 403,
};

export const duplicateKey: Result = {
  data: null,
  error: { code: '23505', message: 'duplicate key value violates unique constraint' },
  status: 409,
};
