import React, { useCallback, useState, useMemo } from 'react';
import { Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterChips } from '@/components/common/FilterChips';
import { useAppStore } from '@/store/useAppStore';
import { newMfgBackend } from '@/services/newMfgBackendService';
import { supabase } from '@/lib/supabase';
import { buildManufacturerHistory, filterHistory, HISTORY_CATEGORIES, type HistoryCategory } from '@/services/newManufacturerHistory';
import { formatINR, formatWeight } from '@/utils/format';
import { newAnalytics } from '@/services/newAnalyticsService';
import { newRowsToCsv, newSummaryToCsv, newReportRange } from '@/services/newReportExport';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const PRESETS: { key: string; label: string; range: () => [string, string] }[] = [
  { key: 'daily', label: 'Daily', range: () => { const r = newReportRange('daily'); return [r.from, r.to]; } },
  { key: 'weekly', label: 'Weekly', range: () => { const r = newReportRange('weekly'); return [r.from, r.to]; } },
  { key: '30', label: 'Last 30 days', range: () => [iso(new Date(Date.now() - 29 * 86400000)), iso(new Date())] },
  { key: '90', label: 'Last 90 days', range: () => [iso(new Date(Date.now() - 89 * 86400000)), iso(new Date())] },
  { key: 'ytd', label: 'This year', range: () => [`${new Date().getFullYear()}-01-01`, iso(new Date())] },
];


/** Centralized Manufacturer History & Business Reports */
export default function NewManufacturerReportsScreen() {
  const showToast = useAppStore((s) => s.showToast);
  const [activeTab, setActiveTab] = useState<'HISTORY' | 'REPORTS'>('HISTORY');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | HistoryCategory>('ALL');

  // History state
  const [requirements, setRequirements] = useState<any[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);
  const [rawLedger, setRawLedger] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [preservation, setPreservation] = useState<any[]>([]);
  const [qc, setQc] = useState<any[]>([]);
  const [finishedStock, setFinishedStock] = useState<any[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [packing, setPacking] = useState<any[]>([]);
  const [publications, setPublications] = useState<any[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<{ category: string; item: any } | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);

  // Reports state
  const [preset, setPreset] = useState('30');
  const [data, setData] = useState<any | null>(null);
  const [sales, setSales] = useState<any | null>(null);
  const [salesErr, setSalesErr] = useState<string | null>(null);
  const [busyReports, setBusyReports] = useState(false);

  const loadHistoryData = useCallback(async () => {
    if (!supabase) {
      setLoadingHistory(false);
      return;
    }
    setLoadingHistory(true);
    try {
      const [reqRes, poRes, ledRes, batRes, presRes, qcRes, finRes, payReqRes, payRes, rcptRes, recRes, packRes, pubRes] = await Promise.all([
        supabase.from('new_manufacturer_requirements').select('*').order('created_at', { ascending: false }),
        supabase.from('new_purchase_orders').select('*').order('created_at', { ascending: false }),
        supabase.from('new_raw_material_ledger').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('new_production_batches').select('*').order('created_at', { ascending: false }),
        supabase.from('new_batch_preservation').select('*, new_production_batches(batch_code, product_name)').order('created_at', { ascending: false }),
        supabase.from('new_quality_inspections').select('*, new_production_batches(batch_code, product_name)').order('created_at', { ascending: false }),
        supabase.from('new_finished_batch_stock').select('*').order('created_at', { ascending: false }),
        supabase.from('new_supplier_payment_requests').select('*').order('created_at', { ascending: false }),
        supabase.from('new_supplier_payment_history').select('*').order('created_at', { ascending: false }),
        supabase.from('new_material_receipts').select('*').order('received_at', { ascending: false }),
        supabase.from('new_recipes').select('*').order('created_at', { ascending: false }),
        supabase.from('new_batch_packing_history').select('*, new_production_batches(batch_code, product_name)').order('created_at', { ascending: false }),
        supabase.from('new_batch_publications').select('*, new_production_batches(batch_code, product_name)').order('published_at', { ascending: false }),
      ]);
      const failed = [reqRes, poRes, ledRes, batRes, presRes, qcRes, finRes, payReqRes, payRes, rcptRes, recRes, packRes, pubRes].find((r) => r.error);
      setHistoryError(failed?.error ? `Some history could not be loaded: ${failed.error.message}` : null);
      setRequirements(reqRes.data ?? []);
      setPurchaseOrders(poRes.data ?? []);
      setRawLedger(ledRes.data ?? []);
      setBatches(batRes.data ?? []);
      setPreservation(presRes.data ?? []);
      setQc(qcRes.data ?? []);
      setFinishedStock(finRes.data ?? []);
      setPaymentRequests(payReqRes.data ?? []);
      setPayments(payRes.data ?? []);
      setReceipts(rcptRes.data ?? []);
      setRecipes(recRes.data ?? []);
      setPacking(packRes.data ?? []);
      setPublications(pubRes.data ?? []);
    } catch (e: any) {
      showToast(e?.message ?? 'Could not load history records.');
    } finally {
      setLoadingHistory(false);
    }
  }, [showToast]);

  const loadReportsData = useCallback(async (key: string) => {
    const [from, to] = (PRESETS.find((p) => p.key === key) ?? PRESETS[0]).range();
    setBusyReports(true);
    try {
      setData(await newMfgBackend.report(from, to));
      try { setSales(await newAnalytics.manufacturer(from, to)); setSalesErr(null); }
      catch (e: any) { setSales(null); setSalesErr(e?.message ?? 'Sales analytics unavailable.'); }
    }
    catch (e: any) { showToast(e?.message ?? 'Could not load the report.'); }
    finally { setBusyReports(false); }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      void loadHistoryData();
      void loadReportsData(preset);
    }, [loadHistoryData, loadReportsData, preset])
  );

  const unifiedHistory = useMemo(
    () => buildManufacturerHistory({ requirements, purchaseOrders, paymentRequests, payments, receipts, rawLedger, recipes, batches, preservation, qc, finishedStock, packing, publications }),
    [requirements, purchaseOrders, paymentRequests, payments, receipts, rawLedger, recipes, batches, preservation, qc, finishedStock, packing, publications]
  );

  const filteredHistory = useMemo(() => filterHistory(unifiedHistory, categoryFilter), [unifiedHistory, categoryFilter]);

  const totalJarsFinished = useMemo(
    () => finishedStock.reduce((acc, r) => acc + Number(r.jars_total || 0), 0),
    [finishedStock]
  );

  const csv = () => {
    if (!data) return '';
    const parts: string[] = [newSummaryToCsv({ purchasing: data.purchasing, receiving: data.receiving, production: data.production, quality: data.quality, sales: data.sales, outlets: data.outlets, stock: data.stock })];
    if (Array.isArray(data.cost) && data.cost.length) parts.push(newRowsToCsv(data.cost));
    if (sales) {
      parts.push(newSummaryToCsv({ orders: sales.orders, dispatch: sales.dispatch, delivery: sales.delivery, revenue: { total: sales.revenue?.total }, recipes: sales.recipes, qc: sales.qc, preservation: sales.preservation, feedback: sales.feedback }));
      if (Array.isArray(sales.productSales)) parts.push(newRowsToCsv(sales.productSales));
      if (Array.isArray(sales.revenue?.monthly)) parts.push(newRowsToCsv(sales.revenue.monthly));
    }
    return parts.join('\r\n');
  };
  const exportCsv = async () => { try { await Share.share({ message: csv(), title: `PicklePro report ${data?.range?.from}–${data?.range?.to}` }); } catch { /* user dismissed */ } };

  const line = (k: string, v: string | number) => (
    <View key={k} style={styles.line}><Text style={styles.muted}>{k}</Text><Text style={styles.val}>{v}</Text></View>
  );
  const sec = (title: string, children: React.ReactNode) => (
    <View style={styles.card}><FrostedBackdrop /><Text style={styles.h}>{title}</Text>{children}</View>
  );
  const d = data;
  const yieldPct = d && Number(d.production.plannedKg) > 0 ? Math.round((Number(d.production.producedKg) / Number(d.production.plannedKg)) * 100) : null;
  const passTotal = d ? d.quality.approved + d.quality.rejected + d.quality.needsReview : 0;

  return (
    <BurgundyCanvas style={{ flex: 1 }}>
      <TopBar title="Manufacturer History & Reports" showBack avatarText="HR" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Switcher Tab */}
        <View style={styles.tabSwitcher}>
          <Pressable
            onPress={() => setActiveTab('HISTORY')}
            style={[styles.tabBtn, activeTab === 'HISTORY' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, activeTab === 'HISTORY' && styles.tabTextActive]}>
              Centralized History
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('REPORTS')}
            style={[styles.tabBtn, activeTab === 'REPORTS' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, activeTab === 'REPORTS' && styles.tabTextActive]}>
              Business Reports
            </Text>
          </Pressable>
        </View>

        {activeTab === 'HISTORY' && (
          <>
            {/* Summary Metrics Cards */}
            <View style={styles.metricsGrid}>
              <View style={[styles.metricCard, WebGlassStyle.card(16)]}>
                <FrostedBackdrop />
                <Text style={styles.metricVal}>{requirements.length}</Text>
                <Text style={styles.metricTitle}>Total Supplier Requests</Text>
              </View>
              <View style={[styles.metricCard, WebGlassStyle.card(16)]}>
                <FrostedBackdrop />
                <Text style={styles.metricVal}>{purchaseOrders.length}</Text>
                <Text style={styles.metricTitle}>Total Materials Received</Text>
              </View>
              <View style={[styles.metricCard, WebGlassStyle.card(16)]}>
                <FrostedBackdrop />
                <Text style={styles.metricVal}>{batches.length}</Text>
                <Text style={styles.metricTitle}>Total Production Batches</Text>
              </View>
              <View style={[styles.metricCard, WebGlassStyle.card(16)]}>
                <FrostedBackdrop />
                <Text style={styles.metricVal}>{totalJarsFinished}</Text>
                <Text style={styles.metricTitle}>Total Finished Pickles (Jars)</Text>
              </View>
            </View>

            {/* Category Filter Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {HISTORY_CATEGORIES.map((cat) => (
                <Pressable
                  key={cat.key}
                  onPress={() => setCategoryFilter(cat.key)}
                  style={[styles.filterChip, categoryFilter === cat.key && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, categoryFilter === cat.key && styles.filterChipTextActive]}>
                    {cat.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={styles.sectionHeader}>Historical Activities ({filteredHistory.length}) · Read-only audit trail</Text>

            {historyError ? <Text style={styles.muted}>{historyError}</Text> : null}
            {loadingHistory ? (
              <Text style={styles.muted}>Loading history records from Supabase…</Text>
            ) : filteredHistory.length === 0 ? (
              <View style={[styles.card, { alignItems: 'center', padding: 24 }]}>
                <FrostedBackdrop />
                <Ionicons name="archive-outline" size={32} color={Burgundy.creamMuted} />
                <Text style={styles.h}>No historical records found</Text>
                <Text style={styles.muted}>Records appear here automatically as you execute requests, receiving, production, and QC.</Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {filteredHistory.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => setSelectedRecord({ category: item.category, item: item.raw })}
                    style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }]}
                  >
                    <FrostedBackdrop />
                    <View style={styles.rowBetween}>
                      <Text style={styles.categoryBadge}>{item.category}</Text>
                      <StatusBadge label={String(item.status || 'RECORDED').toUpperCase()} tone="green" />
                    </View>
                    <Text style={styles.recordTitle}>{item.title}</Text>
                    <Text style={styles.muted}>{item.subtitle}</Text>
                    <Text style={styles.dateText}>Recorded on: {new Date(item.date).toLocaleString()}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}

        {activeTab === 'REPORTS' && (
          <>
            <View style={styles.row}>
              {PRESETS.map((p) => <Button key={p.key} title={p.label} compact variant={preset === p.key ? 'primary' : 'secondary'} onPress={() => setPreset(p.key)} />)}
            </View>
            {busyReports && !d ? <Text style={styles.muted}>Loading…</Text> : null}
            {d ? (
              <>
                <Text style={styles.muted}>{d.range.from} to {d.range.to}</Text>
                {sec('Purchasing', <>
                  {line('Purchase orders', d.purchasing.poCount)}
                  {line('Ordered value', formatINR(Number(d.purchasing.orderedValue)))}
                  {line('Paid (verified payments)', formatINR(Number(d.purchasing.paidValue)))}
                  {d.purchasing.bySupplier.map((s: any) => line(`${s.supplier} (${s.orders})`, formatINR(Number(s.value))))}
                </>)}
                {sec('Receiving', <>
                  {line('Receipts', d.receiving.receipts)}
                  {line('Delivered', Number(d.receiving.delivered))}
                  {line('Accepted into stock', Number(d.receiving.accepted))}
                  {line('Rejected', Number(d.receiving.rejected))}
                </>)}
                {sec('Production', <>
                  {line('Batches', d.production.batches)}
                  {line('Planned kg', Number(d.production.plannedKg))}
                  {line('Produced kg', Number(d.production.producedKg))}
                  {line('Wastage kg', Number(d.production.wastageKg))}
                  {line('Output vs plan', yieldPct == null ? 'No batches' : `${yieldPct}%`)}
                </>)}
                {sec('Quality control', <>
                  {line('Approved', d.quality.approved)}
                  {line('Rejected', d.quality.rejected)}
                  {line('Needs review', d.quality.needsReview)}
                  {line('Approval rate', passTotal ? `${Math.round((d.quality.approved / passTotal) * 100)}%` : 'No inspections')}
                </>)}
                {sec('Batch costing', d.cost.length === 0 ? <Text style={styles.muted}>No saved cost statements in this period.</Text> : d.cost.map((c: any) =>
                  line(`${c.batchCode} ${c.productName}`, c.cogsPerKg == null ? 'Material prices incomplete' : `${formatINR(Number(c.cogsPerKg))}/kg${c.grossMarginPct != null ? ` · margin ${c.grossMarginPct}%` : ''}`)))}
                {sec('Sales (verified notebook rows only)', <>
                  {line('Verified records', d.sales.verifiedRecords)}
                  {line('Verified revenue', formatINR(Number(d.sales.verifiedRevenue)))}
                  {line('Awaiting verification', d.sales.pendingVerification)}
                </>)}
                {sec('Outlets', <>
                  {line('Orders', d.outlets.orders)}
                  {line('Jars', Number(d.outlets.jars))}
                  {line('Value', formatINR(Number(d.outlets.value)))}
                </>)}
                {sec('Finished stock now', <>
                  {line('Sellable jars (QC approved, unexpired)', Number(d.stock.sellableJars))}
                  {line('Expired / recalled jars', Number(d.stock.expiredOrRecalledJars))}
                </>)}
                {sec('Orders, dispatch and delivery (customer orders)', salesErr ? <Text style={styles.muted}>Not available yet: {salesErr}</Text> : sales ? <>
                  {line('Orders received', sales.orders.total)}
                  {line('Confirmed / rejected / cancelled', `${sales.orders.confirmed} / ${sales.orders.rejected} / ${sales.orders.cancelled}`)}
                  {line('Revenue (excl. rejected/cancelled)', formatINR(Number(sales.revenue.total)))}
                  {line('Avg hours confirm → dispatch', sales.dispatch.avgHoursConfirmToDispatch == null ? 'No data' : sales.dispatch.avgHoursConfirmToDispatch)}
                  {line('Delivered / failed', `${sales.delivery.delivered} / ${sales.delivery.failed}`)}
                  {line('On-time delivery', sales.delivery.onTimeRatePct == null ? 'No data' : `${sales.delivery.onTimeRatePct}%`)}
                  {line('Taste responses / avg rating', `${sales.feedback.tasteResponses} / ${sales.feedback.avgRating == null ? 'No data' : sales.feedback.avgRating}`)}
                  {sales.productSales.map((p: any) => line(`${p.productName ?? p.productId} (${p.units} units)`, formatINR(Number(p.revenue))))}
                </> : <Text style={styles.muted}>Loading…</Text>)}
                <Button title="Share as CSV" fullWidth variant="secondary" onPress={exportCsv} />
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Record Detail Modal (Read-only audit view) */}
      <Modal
        visible={Boolean(selectedRecord)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedRecord(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setSelectedRecord(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={36} />
            {selectedRecord && (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.categoryBadge}>READ-ONLY RECORD · {selectedRecord.category}</Text>
                  <Pressable onPress={() => setSelectedRecord(null)}>
                    <Ionicons name="close" size={20} color={Burgundy.cream} />
                  </Pressable>
                </View>
                <Text style={styles.h}>Historical Record Details</Text>
                <View style={styles.jsonBox}>
                  <Text style={styles.jsonText}>{JSON.stringify(selectedRecord.item, null, 2)}</Text>
                </View>
                <Button title="Close" variant="secondary" onPress={() => setSelectedRecord(null)} />
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 110, gap: 12 },
  tabSwitcher: {
    flexDirection: 'row',
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 3,
    marginBottom: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: Radii.pill,
  },
  tabBtnActive: {
    backgroundColor: Burgundy.gold,
  },
  tabText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.creamMuted,
  },
  tabTextActive: {
    color: "#FFFFFF",
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricCard: {
    width: '48.3%',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 12,
    gap: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  metricVal: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    color: Burgundy.goldLight,
  },
  metricTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.creamSoft,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
  },
  filterChipActive: {
    backgroundColor: Burgundy.gold,
    borderColor: Burgundy.goldLight,
  },
  filterChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.creamMuted,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  sectionHeader: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.goldLight,
    marginTop: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  categoryBadge: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: Burgundy.goldLight,
    letterSpacing: 0.8,
  },
  recordTitle: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: Burgundy.cream,
    marginTop: 2,
  },
  dateText: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: Burgundy.creamMuted,
    marginTop: 2,
  },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  card: { backgroundColor: Burgundy.glass, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.lg, padding: 14, gap: 6, overflow: 'hidden', position: 'relative', ...WebGlassStyle.card(18) },
  h: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream, marginBottom: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  muted: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, flexShrink: 1 },
  val: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  backdrop: { flex: 1, backgroundColor: 'rgba(8, 123, 46, 0.6)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '85%',
    backgroundColor: '#087B2E',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 14,
    borderWidth: 1,
    borderColor: 'rgba(8, 123, 46, 0.4)',
    position: 'relative',
    overflow: 'hidden',
    ...Shadows.floating,
  },
  jsonBox: {
    backgroundColor: '#087B2E',
    borderRadius: Radii.md,
    padding: 12,
    maxHeight: 320,
    borderWidth: 1,
    borderColor: '#075B25',
  },
  jsonText: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: '#075B25',
  },
});
