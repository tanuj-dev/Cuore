import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDays } from 'lucide-react-native';
import { Text } from '../../components/ui/Text';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import HeroHeader from '../../components/ui/HeroHeader';
import { ErrorState, SkeletonList } from '../../components/ui/States';
import { useLightStatusBar } from '../../hooks/useLightStatusBar';
import { font, radius, spacing, useTheme } from '../../theme';
import { postApiCall } from '../../utilities/Services';
import { checkForm, cleanNumber, measuredAtFor, shortDate } from '../../utils/labsVitals';
import { LABS_VITALS_URL, responseError, useLabsVitals, useSubject } from './useLabsVitals';

const LABEL = { systolic: 'BP upper (systolic)', diastolic: 'BP lower (diastolic)' };

/** Enter any number of vitals, or of lab values, measured on one day. */
export default function AddLabsVitals({ navigation, route }) {
  const { tab, focusKey } = route.params;
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const { patientId, memberName } = useSubject();
  const { data, error: loadError, load } = useLabsVitals();
  const [typed, setTyped] = useState({});
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [date, setDate] = useState(new Date());
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  const all = data ? data[tab].filter(r => !r.derived) : [];
  // The value the user came to add is first, with its other half for a blood pressure.
  const first = focusKey === 'systolic' ? ['systolic', 'diastolic'] : [focusKey];
  const rows = [...all.filter(r => first.includes(r.key)), ...all.filter(r => !first.includes(r.key))];

  const change = (key, text) => {
    setTyped(v => ({ ...v, [key]: cleanNumber(text) }));
    setErrors(e => ({ ...e, [key]: undefined }));
    setMessage('');
  };

  const save = async () => {
    if (busy.current) return;
    const { values, errors: found } = checkForm(rows, typed);
    setErrors(found);
    if (Object.keys(found).length) return setMessage('Please check the highlighted values.');
    if (!values.length) return setMessage('Enter at least one value.');
    busy.current = true;
    setSaving(true);
    const res = await postApiCall(LABS_VITALS_URL, { values, measuredAt: measuredAtFor(date), patientId: patientId || undefined });
    busy.current = false;
    setSaving(false);
    if (res?.status === 201) return navigation.goBack();
    setErrors(res?.data?.fields || {});
    return setMessage(responseError(res));
  };

  const onDate = (event, chosen) => {
    if (Platform.OS === 'android') setPicking(false);
    if (event?.type !== 'dismissed' && chosen) setDate(chosen);
  };

  const isToday = date.toDateString() === new Date().toDateString();
  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: t.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroHeader
        title={tab === 'vitals' ? 'Add vitals' : 'Add lab values'}
        subtitle={memberName ? `For ${memberName}. Fill in only what you have.` : 'Fill in only what you have.'}
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!data && loadError ? <ErrorState message={loadError} onRetry={load} /> : null}
        {!data && !loadError ? <SkeletonList count={5} height={60} /> : null}
        {data ? (
          <>
            <View>
              <Text style={[font.small, styles.label, { color: t.textMuted }]}>{tab === 'vitals' ? 'Measured on' : 'Date of the test'}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Date, ${isToday ? 'today' : shortDate(date)}. Change`}
                onPress={() => setPicking(p => !p)}
                style={[styles.date, { backgroundColor: t.surface, borderColor: t.border }]}>
                <CalendarDays size={18} color={t.brand} />
                <Text style={[font.bodyStrong, { color: t.text }]}>{isToday ? `Today, ${shortDate(date)}` : shortDate(date)}</Text>
              </Pressable>
              {picking ? (
                <DateTimePicker
                  value={date}
                  mode="date"
                  maximumDate={new Date()}
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  themeVariant={t.isDark ? 'dark' : 'light'}
                  onChange={onDate}
                />
              ) : null}
            </View>
            <View style={styles.grid}>
              {rows.map(r => (
                <View key={r.key} style={styles.cell}>
                  <Field
                    label={LABEL[r.key] || r.label}
                    value={typed[r.key] || ''}
                    onChangeText={text => change(r.key, text)}
                    keyboardType="decimal-pad"
                    hint={r.unit}
                    autoFocus={r.key === focusKey}
                    maxLength={9}
                    error={errors[r.key]}
                  />
                </View>
              ))}
            </View>
            {tab === 'labs' ? (
              <Text style={[font.small, { color: t.textMuted }]}>Use the unit shown under each box. If your report uses another unit, ask your doctor to add it.</Text>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      {data ? (
        <View style={[styles.footer, { backgroundColor: t.surface, borderColor: t.border, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          {message ? <Text accessibilityLiveRegion="polite" style={[font.small, { color: t.danger }]}>{message}</Text> : null}
          <Button label="Save" loading={saving} onPress={save} />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  label: { fontWeight: '700', marginBottom: 6 },
  date: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.lg },
  cell: { width: '47%', flexGrow: 1 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm, borderTopWidth: 1 },
});
