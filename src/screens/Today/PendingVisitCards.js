import React from 'react';
import moment from 'moment';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { CalendarClock, Stethoscope, Syringe, UserPlus } from 'lucide-react-native';
import { Fonts, hp, wp } from '../../utilities';
import { isOverdue, vaccineCardText, visitRemindersFrom, whenLabel } from './visitReminders';

/**
 * FOLLOW-UP AND NEXT-VISIT REMINDERS, PINNED TO THE TOP OF TODAY.
 *
 * "App – Follow-up & next visit reminders should come on top and stay till either accepted or
 * declined – if declined should be removed from card, if accepted – on tapping should take user
 * to CuoreCare to book slot – slot should open for the date prescribed."
 *
 * ── WHY THIS IS NOT PART OF THE DAY'S SCHEDULE ───────────────────────────────────────────────
 * Doctor reminders already appeared on Today, but as ordinary schedule rows: sorted into the
 * day by clock time, and — this is the part that made them miss — only ON their due date,
 * because a schedule row is a TimelineCard generated for that day. A follow-up three months out
 * therefore showed the patient nothing at all until the morning it was due, which is the one
 * day it is too late to arrange anything.
 *
 * So a PENDING visit reminder is shown here, above the day, from the day before the suggested
 * date (the server decides, backend utils/visitCards.js) until the patient answers it. Once the
 * date has passed with no answer the card turns orange. Medicine reminders are deliberately NOT pinned: they are a daily
 * routine that belongs in the schedule at its dose time, and pinning three medicines would bury
 * the day under a wall of cards.
 *
 * ── WHAT ACCEPTING DOES ──────────────────────────────────────────────────────────────────────
 * An accepted follow-up is an appointment the patient has agreed to make, so accepting hands
 * them straight to booking with the doctor and the prescribed date already chosen. They can pick
 * another day from there — the date is the doctor's suggestion, not a booking.
 *
 * Declining removes the card; the server also drops the reminder's future cards (see
 * timelineController.respondToReminder), so it does not come back tomorrow.
 *
 * ── CHECK-UPS ────────────────────────────────────────────────────────────────────────────────
 * When the doctor set no next visit at all, the server sends the visit as a `checkup` after a
 * while, and it is shown here in the same place with "Book" and "Not now".
 *
 * ── VACCINES ─────────────────────────────────────────────────────────────────────────────────
 * The same, for the account holder and every family member: "ZA vaccine due for YA, with Dr. HG,
 * on 24 Nov". The server drops a card once the dose is recorded or a visit is booked.
 *
 * ── DOCTOR REQUESTS ──────────────────────────────────────────────────────────────────────────
 * A doctor who knows this mobile number asked to add the patient. First in the list, because it
 * decides who can read their records.
 */

const OVERDUE = '#C2410C';
const BRAND = '#1E64AC';

const doctorLabel = doctor =>
  doctor?.displayName ? `Dr. ${doctor.displayName.replace(/^dr\.?\s*/i, '')}` : 'your doctor';

/** One pinned card: what it is, when, and the two answers. Orange once its date has passed. */
function PinnedCard({ Icon, title, meta, overdue, busy, primary, secondary }) {
  return (
    <View style={[styles.card, overdue && styles.cardOverdue]}>
      <View style={[styles.iconWrap, overdue && styles.iconWrapOverdue]}>
        <Icon size={hp(2.2)} color={overdue ? OVERDUE : BRAND} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.meta, overdue && styles.metaOverdue]} numberOfLines={2}>
          {meta}
        </Text>
        <View style={styles.actions}>
          <TouchableOpacity
            disabled={busy}
            onPress={primary.onPress}
            style={[styles.accept, overdue && styles.acceptOverdue, busy && styles.busy]}
            accessibilityLabel={primary.hint}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.acceptText}>{primary.label}</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            disabled={busy}
            onPress={secondary.onPress}
            style={[styles.decline, busy && styles.busy]}
            accessibilityLabel={secondary.hint}
          >
            <Text style={styles.declineText}>{secondary.label}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

export default function PendingVisitCards({
  reminders,
  checkups = [],
  vaccines = [],
  respondingId,
  onAccept,
  onDecline,
  onBookCheckup,
  onDismissCheckup,
  onBookVaccine,
  onDismissVaccine,
  doctorRequests = [],
  onAnswerDoctor,
}) {
  const items = visitRemindersFrom(reminders);
  if (!items.length && !checkups.length && !vaccines.length && !doctorRequests.length) return null;

  return (
    <View style={styles.wrap}>
      {doctorRequests.map(d => {
        const name = doctorLabel(d.doctorId);
        return (
          <PinnedCard
            key={`doctor-${d.requestId}`}
            Icon={UserPlus}
            title={`${name} wants to add you as a patient`}
            meta={`${d.doctorId?.specialization ? `${d.doctorId.specialization}. ` : ''}They will see your health records only if you accept.`}
            busy={respondingId === d.requestId}
            primary={{ label: 'Accept', hint: `Accept ${name} as your doctor`, onPress: () => onAnswerDoctor?.(d, true) }}
            secondary={{ label: 'Decline', hint: `Decline ${name}`, onPress: () => onAnswerDoctor?.(d, false) }}
          />
        );
      })}
      {items.map(r => {
        const overdue = isOverdue(r.startDate);
        const isNextVisit = r.visitKind === 'next_visit' || /^next visit/i.test(String(r.title || ''));
        const when = !r.startDate
          ? 'Date to be decided'
          : overdue
          ? `Overdue, was suggested for ${whenLabel(r.startDate)}`
          : `Suggested for ${whenLabel(r.startDate)}`;
        return (
          <PinnedCard
            key={String(r._id)}
            Icon={isNextVisit ? CalendarClock : Stethoscope}
            title={`${isNextVisit ? 'Next visit' : 'Follow-up'} with ${doctorLabel(r.doctorId)}`}
            meta={r.note ? `${when} · ${r.note}` : when}
            overdue={overdue}
            busy={respondingId === String(r._id)}
            primary={{
              label: 'Accept & book',
              hint: `Accept and book the ${isNextVisit ? 'next visit' : 'follow-up'}`,
              onPress: () => onAccept?.(r),
            }}
            secondary={{ label: 'Decline', hint: 'Decline this visit', onPress: () => onDecline?.(r) }}
          />
        );
      })}
      {vaccines.map(v => {
        const text = vaccineCardText(v);
        return (
          <PinnedCard
            key={`vaccine-${v.reminderId}`}
            Icon={Syringe}
            title={text.title}
            meta={text.meta}
            overdue={isOverdue(v.dueDate)}
            busy={respondingId === v.reminderId}
            primary={{
              label: 'Book a visit',
              hint: `Book a visit for the ${v.vaccine} vaccine`,
              onPress: () => onBookVaccine?.(v),
            }}
            secondary={{
              label: 'Not now',
              hint: 'Dismiss this vaccine reminder',
              onPress: () => onDismissVaccine?.(v),
            }}
          />
        );
      })}
      {checkups.map(c => {
        const name = doctorLabel(c.doctorId);
        return (
          <PinnedCard
            key={`checkup-${c.prescriptionId}`}
            Icon={Stethoscope}
            title={`Check-up with ${name}`}
            meta={
              c.lastVisitAt
                ? `It may be time to go back. Last visit ${moment(c.lastVisitAt).format('D MMM YYYY')}.`
                : 'It may be time to go back.'
            }
            busy={respondingId === String(c.prescriptionId)}
            primary={{
              label: 'Book a visit',
              hint: `Book a check-up with ${name}`,
              onPress: () => onBookCheckup?.(c),
            }}
            secondary={{
              label: 'Not now',
              hint: 'Dismiss this check-up reminder',
              onPress: () => onDismissCheckup?.(c),
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: wp(4), paddingTop: hp(1.2) },
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: wp(3.5),
    borderWidth: 1,
    borderColor: '#DBE5F1',
    padding: wp(3.5),
    marginBottom: hp(1),
  },
  cardOverdue: { backgroundColor: '#FFF7ED', borderColor: '#FB923C' },
  iconWrapOverdue: { backgroundColor: '#FFEDD5' },
  metaOverdue: { color: OVERDUE },
  acceptOverdue: { backgroundColor: OVERDUE },
  iconWrap: {
    width: wp(9),
    height: wp(9),
    borderRadius: wp(4.5),
    backgroundColor: '#EFF4FB',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: wp(3),
  },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: hp(1.8), fontFamily: Fonts.semiBold, color: '#0F172A' },
  meta: { fontSize: hp(1.5), fontFamily: Fonts.regular, color: '#64748B', marginTop: 2 },
  actions: { flexDirection: 'row', gap: wp(2), marginTop: hp(1) },
  accept: {
    backgroundColor: '#1E64AC',
    paddingVertical: hp(0.7),
    paddingHorizontal: wp(3.5),
    borderRadius: 14,
    minWidth: wp(28),
    alignItems: 'center',
  },
  acceptText: { color: '#FFFFFF', fontSize: hp(1.5), fontFamily: Fonts.semiBold },
  decline: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingVertical: hp(0.7),
    paddingHorizontal: wp(3.5),
    borderRadius: 14,
  },
  declineText: { color: '#6B7280', fontSize: hp(1.5), fontFamily: Fonts.semiBold },
  busy: { opacity: 0.5 },
});
