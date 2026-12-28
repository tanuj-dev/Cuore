import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { getApiCall } from '../../utilities/Services';

export const LABS_VITALS_URL = '/api/v1/vitals-labs';

export const responseError = res => res?.data?.error || (res ? 'Something went wrong. Please try again.' : 'No connection. Please try again.');

/** Whose readings the screens show: the family member picked in the app, or the account holder. */
export function useSubject() {
  const id = useSelector(s => s.dependants?.activeProfileId) || null;
  const items = useSelector(s => s.dependants?.items) || [];
  const member = id ? items.find(d => String(d.dependantId) === String(id)) : null;
  return { patientId: id, memberName: member?.name || '', query: id ? `?patientId=${id}` : '' };
}

export function useLabsVitals() {
  const { query } = useSubject();
  const [state, setState] = useState({ query: null, data: null, error: '' });

  const load = useCallback(async () => {
    const res = await getApiCall(`${LABS_VITALS_URL}${query}`);
    const ok = res?.status === 200;
    setState(s => ({
      query,
      // Keep what is on screen through a failed refresh, but never another person's readings.
      data: ok ? res.data : s.query === query ? s.data : null,
      error: ok ? '' : responseError(res),
    }));
  }, [query]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const current = state.query === query;
  return { data: current ? state.data : null, error: current ? state.error : '', load };
}
