import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plus, Trash2 } from 'lucide-react-native';
import { Text } from '../../components/ui/Text';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import HeroHeader from '../../components/ui/HeroHeader';
import { EmptyState, ErrorState, SkeletonList } from '../../components/ui/States';
import { useCustomAlert } from '../../hooks/useCustomAlert';
import { useLightStatusBar } from '../../hooks/useLightStatusBar';
import { font, spacing, useTheme } from '../../theme';
import { deleteApiCall } from '../../utilities/Services';
import { chartable, displayValue, pairBloodPressure, rowSource, shortDate } from '../../utils/labsVitals';
import TrendChart from './TrendChart';
import { LABS_VITALS_URL, responseError, useLabsVitals, useSubject } from './useLabsVitals';

/** One vital or lab over time: the chart, then every value with its date and source. */
export default function LabsVitalsTrend({ navigation, route }) {
  const { tab, rowKey } = route.params;
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const { alert, AlertComponent } = useCustomAlert();
  const { memberName, query } = useSubject();
  const { data, error, load } = useLabsVitals();
  const [deleting, setDeleting] = useState(null);

  const rows = data ? (tab === 'vitals' ? pairBloodPressure(data.vitals) : data.labs) : [];
  const row = rows.find(r => r.key === rowKey);
  const otherUnits = row ? row.points.length - chartable(row).length : 0;
  const canEdit = !!data?.canEdit;

  const remove = p => {
    const what = `${row.label} ${displayValue(p)} ${p.unit}`;
    alert('Delete this value?', `${what} from ${shortDate(p.at)} will also be removed from your doctor's view.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(p.entryId);
          const key = rowKey === 'bp' ? 'systolic' : rowKey;
          const res = await deleteApiCall(`${LABS_VITALS_URL}/${p.entryId}/${key}${query}`);
          // 404 means it is already gone; reloading shows that.
          if (res?.status !== 200 && res?.status !== 404) alert('Could not delete', responseError(res));
          await load();
          setDeleting(null);
        },
      },
    ]);
  };

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      {AlertComponent}
      <HeroHeader title={row?.label || 'Progress'} subtitle={memberName ? `Readings for ${memberName}` : undefined} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        {!data && error ? <ErrorState message={error} onRetry={load} /> : null}
        {!data && !error ? <SkeletonList count={2} height={200} /> : null}
        {row && !row.points.length ? <EmptyState title="Nothing recorded" message="Add a value to start seeing progress." /> : null}
        {row?.points.length ? (
          <>
            {chartable(row).length ? (
              <Card>
                {/* A new key after a change, so the newest value is selected again. */}
                <TrendChart key={`${row.points.length}-${row.points[0].at}`} row={row} />
              </Card>
            ) : null}
            {otherUnits ? (
              <Text style={[font.small, { color: t.textMuted }]}>
                {`${otherUnits === 1 ? 'One value was' : `${otherUnits} values were`} reported in another unit and ${otherUnits === 1 ? 'is' : 'are'} listed below but not charted.`}
              </Text>
            ) : null}
            <Card style={styles.list}>
              {row.points.map((p, i) => (
                <View key={`${p.at}-${p.source}-${i}`} style={[styles.item, i > 0 && { borderTopWidth: 1, borderTopColor: t.border }]}>
                  <View style={styles.itemText}>
                    <Text style={[font.bodyStrong, { color: t.text }]}>
                      {displayValue(p)}
                      <Text style={[font.small, { color: t.textMuted }]}>{` ${p.unit}`}</Text>
                    </Text>
                    <Text style={[font.small, { color: t.textMuted }]}>{`${shortDate(p.at)} · ${rowSource(row, p, memberName)}`}</Text>
                  </View>
                  {canEdit && p.entryId && !row.derived ? (
                    deleting === p.entryId ? (
                      <ActivityIndicator color={t.danger} style={styles.bin} />
                    ) : (
                      <Pressable
                        style={styles.bin}
                        disabled={!!deleting}
                        onPress={() => remove(p)}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${displayValue(p)} from ${shortDate(p.at)}`}>
                        <Trash2 size={18} color={t.danger} />
                      </Pressable>
                    )
                  ) : null}
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
      {canEdit && row && !row.derived ? (
        <View style={[styles.footer, { backgroundColor: t.surface, borderColor: t.border, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Button
            label="Add a value"
            icon={<Plus size={18} color={t.textOnBrand} />}
            onPress={() => navigation.navigate('AddLabsVitals', { tab, focusKey: rowKey === 'bp' ? 'systolic' : rowKey })}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  list: { paddingVertical: spacing.xs },
  item: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingVertical: spacing.sm },
  itemText: { flex: 1 },
  bin: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1 },
});
