import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRight, FlaskConical, HeartPulse, Plus } from 'lucide-react-native';
import { Text } from '../../components/ui/Text';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import HeroHeader from '../../components/ui/HeroHeader';
import Segmented from '../../components/ui/Segmented';
import { EmptyState, ErrorState, SkeletonList } from '../../components/ui/States';
import ProfileSwitcher from '../../components/ProfileSwitcher';
import { useLightStatusBar } from '../../hooks/useLightStatusBar';
import { font, radius, spacing, useTheme } from '../../theme';
import { changeText, displayValue, pairBloodPressure, rowSource, shortDate } from '../../utils/labsVitals';
import Sparkline from './Sparkline';
import { useLabsVitals, useSubject } from './useLabsVitals';

const TABS = [
  { key: 'vitals', label: 'Vitals' },
  { key: 'labs', label: 'Labs' },
];

/** The patient's own readings and lab values, the same list and numbers CuoreMD shows. */
export default function LabsVitals({ navigation }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const { memberName } = useSubject();
  const { data, error, load } = useLabsVitals();
  const [tab, setTab] = useState('vitals');
  const [refreshing, setRefreshing] = useState(false);

  const rows = data ? (tab === 'vitals' ? pairBloodPressure(data.vitals) : data.labs) : [];
  const recorded = rows.filter(r => r.points.length);
  const missing = rows.filter(r => !r.points.length && !r.derived);
  const add = () => navigation.navigate('AddLabsVitals', { tab });

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <HeroHeader
        title="Labs and vitals"
        subtitle={memberName ? `Readings for ${memberName}` : 'Shared with your doctor.'}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.tabs}>
        <View style={styles.segmented}>
          <Segmented options={TABS} value={tab} onChange={setTab} />
        </View>
        {/* Not in the header: a longer name there cuts off the title. */}
        <ProfileSwitcher compact style={styles.switcher} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.brand} />}>
        {!data && error ? <ErrorState message={error} onRetry={load} /> : null}
        {!data && !error ? <SkeletonList count={5} /> : null}
        {data && error ? <Text style={[font.small, { color: t.danger }]}>{error}</Text> : null}

        {data && !recorded.length ? (
          <EmptyState
            title={tab === 'vitals' ? 'No vitals yet' : 'No lab values yet'}
            message={tab === 'vitals' ? 'Add a reading to start seeing progress.' : 'Add values from a lab report to start seeing progress.'}
            icon={tab === 'vitals' ? <HeartPulse size={28} color={t.brand} /> : <FlaskConical size={28} color={t.brand} />}
          />
        ) : null}

        {recorded.map(r => {
          const latest = r.points[0];
          return (
            <Card key={r.key} style={styles.row} onPress={() => navigation.navigate('LabsVitalsTrend', { tab, rowKey: r.key })}>
              <View style={styles.rowText}>
                <Text style={[font.small, { color: t.textMuted }]}>{r.label}</Text>
                <Text style={[font.h2, { color: t.text }]}>
                  {displayValue(latest)}
                  <Text style={[font.small, { color: t.textMuted }]}>{` ${latest.unit}`}</Text>
                </Text>
                <Text style={[font.small, { color: t.textMuted }]}>{`${shortDate(latest.at)} · ${rowSource(r, latest, memberName)}`}</Text>
                {changeText(r) ? <Text style={[font.small, { color: t.text }]}>{changeText(r)}</Text> : null}
              </View>
              <Sparkline row={r} />
              <ChevronRight size={18} color={t.textMuted} />
            </Card>
          );
        })}

        {data && missing.length ? (
          <View style={styles.missing}>
            <Text style={[font.small, { color: t.textMuted, fontWeight: '700' }]}>Not recorded yet</Text>
            <View style={styles.chips}>
              {missing.map(r => (
                <Pressable
                  key={r.key}
                  disabled={!data.canEdit}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${r.label}`}
                  onPress={() => navigation.navigate('AddLabsVitals', { tab, focusKey: r.key === 'bp' ? 'systolic' : r.key })}
                  style={[styles.chip, { backgroundColor: t.surface, borderColor: t.border }]}>
                  {data.canEdit ? <Plus size={14} color={t.brand} /> : null}
                  <Text style={[font.small, { color: t.text }]}>{r.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
      {data?.canEdit ? (
        <View style={[styles.footer, { backgroundColor: t.surface, borderColor: t.border, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Button label={tab === 'vitals' ? 'Add vitals' : 'Add lab values'} icon={<Plus size={18} color={t.textOnBrand} />} onPress={add} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { paddingTop: spacing.lg, flexDirection: 'row', alignItems: 'flex-start' },
  segmented: { flex: 1 },
  switcher: { marginTop: 2, marginRight: spacing.lg },
  content: { paddingHorizontal: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowText: { flex: 1, gap: 2 },
  missing: { gap: spacing.sm, marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1 },
});
