// CuoreMD spec — a doctor-issued medicine/follow-up/vaccine reminder is a normal Reminder/
// TimelineCard everywhere else in the app (see backend controllers/timelineController.js
// generateTimelineCardsForDay), except it also needs an accept/decline response from the
// patient. These two calls are the only thing that's actually new; the reminder itself
// already shows up on Today via the existing getHomeData pipeline.
import { createAsyncThunk } from '@reduxjs/toolkit';
import { getApiCall, putApiCall } from '../../utilities/Services';

// Every doctor-issued reminder still awaiting this patient's response, so the Today screen
// can mark which of today's cards should show Accept/Decline (matched locally by `sourceId`,
// which every dailySchedule item already carries).
export const getPendingDoctorReminders = createAsyncThunk(
  'reminders/getPendingDoctor',
  async (userId, { rejectWithValue }) => {
    try {
      const response = await getApiCall(
        `/api/v1/timeline/${userId}/reminders/pending-doctor`,
      );
      return {
        reminders: response.data?.reminders || [],
        // Visits with no next date from the doctor, old enough to suggest a check-up.
        checkups: response.data?.checkups || [],
        // Vaccines due soon or missed, for the whole family.
        vaccines: response.data?.vaccines || [],
        // Doctors asking to add this patient to their list.
        doctorRequests: response.data?.doctorRequests || [],
      };
    } catch (error) {
      return rejectWithValue(
        error.response?.data || 'Failed to load doctor reminders',
      );
    }
  },
);

export const respondToDoctorReminder = createAsyncThunk(
  'reminders/respond',
  async ({ userId, reminderId, status }, { rejectWithValue }) => {
    try {
      const endpoint = `/api/v1/timeline/${userId}/reminders/${reminderId}/respond`;
      const response = await putApiCall(endpoint, { status });
      return { reminderId, status, data: response.data };
    } catch (error) {
      return rejectWithValue(
        error.response?.data || 'Failed to respond to reminder',
      );
    }
  },
);

// "Not now" on a check-up card. The server remembers it, so the card does not come back.
export const dismissCheckup = createAsyncThunk(
  'reminders/dismissCheckup',
  async ({ userId, prescriptionId }, { rejectWithValue }) => {
    const res = await putApiCall(
      `/api/v1/timeline/${userId}/checkups/${prescriptionId}/dismiss`,
      {},
    );
    if (res?.status === 200) return { prescriptionId };
    return rejectWithValue(res?.data || 'Failed to dismiss this check-up');
  },
);

// "Not now" on a vaccine card, which may be a family member's.
export const dismissVaccine = createAsyncThunk(
  'reminders/dismissVaccine',
  async ({ userId, reminderId }, { rejectWithValue }) => {
    const res = await putApiCall(`/api/v1/timeline/${userId}/vaccines/${reminderId}/dismiss`, {});
    if (res?.status === 200) return { reminderId };
    return rejectWithValue(res?.data || 'Failed to dismiss this vaccine reminder');
  },
);

// A doctor asked to add this patient. Their records open to that doctor only on `accept: true`.
export const answerDoctorRequest = createAsyncThunk(
  'reminders/answerDoctorRequest',
  async ({ userId, requestId, accept }, { rejectWithValue }) => {
    const res = await putApiCall(`/api/v1/timeline/${userId}/doctor-requests/${requestId}`, { accept });
    if (res?.status === 200) return { requestId, accept };
    return rejectWithValue(res?.data || 'Failed to answer this request');
  },
);
