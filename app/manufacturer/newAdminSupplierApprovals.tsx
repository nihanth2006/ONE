import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  BrandPalette,
  Burgundy,
  Fonts,
  Radii,
  StatusTone,
  WebGlassStyle,
} from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import {
  ADMIN_APPROVAL_COLORS,
  NewAdminApplicationCard,
  NewAdminApprovalsHeaderCard,
  NewAdminErrorBanner,
  NewAdminFilterStrip,
  type AdminApprovalSection,
  type NewAdminFilterOption,
} from '@/components/common/newAdminApprovalsChrome';
import {
  newSupplierVerificationRepository,
  type SupplierAdminAction,
  type SupplierApplication,
  type SupplierApplicationDetail,
  type SupplierDocVerificationStatus,
  type SupplierVerificationDocument,
} from '@/data/repositories/newSupplierVerificationRepository';
import { SUPPLIER_DOC_SLOTS, type DbVerificationStatus } from '@/services/newVerificationStatusRules';
import { useAppStore } from '@/store/useAppStore';

/**
 * Admin / Verification Admin review queue for Supplier (FPO / farmer) applications.
 * Mirrors the manufacturer admin-approvals screen. Every decision is enforced
 * server-side by the admin_review_supplier_application RPC (role check, mandatory
 * reasons, no self-review) and recorded in supplier_audit_logs.
 */

const STATUS_FILTERS = ['All', 'Pending', 'Under Review', 'Approved', 'Rejected', 'Suspended', 'Draft'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

function toneForStatus(status: DbVerificationStatus): StatusTone {
  switch (status) {
    case 'APPROVED':
      return 'green';
    case 'REJECTED':
    case 'SUSPENDED':
      return 'red';
    case 'UNDER_REVIEW':
      return 'blue';
    case 'PENDING':
    case 'RESUBMISSION_REQUIRED':
      return 'amber';
    default:
      return 'grey';
  }
}

const statusLabel = (s: DbVerificationStatus) => s.replace(/_/g, ' ');

function maskAccountNumber(num?: string): string {
  if (!num) return '—';
  if (num.length <= 4) return num;
  return `${'•'.repeat(num.length - 4)}${num.slice(-4)}`;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const docLabel = (type: string) => SUPPLIER_DOC_SLOTS.find((s) => s.type === type)?.label ?? type.replace(/_/g, ' ');

export default function AdminSupplierApprovalsScreen() {
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const showToast = useAppStore((s) => s.showToast);
  const signOut = useAppStore((s) => s.signOut);

  const isAdmin = Boolean(customerUser?.isAdmin);
  const isSuperAdmin = Boolean(customerUser?.isSuperAdmin);

  const [filterStatus, setFilterStatus] = useState<StatusFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [applications, setApplications] = useState<SupplierApplication[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<SupplierApplicationDetail | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [docNote, setDocNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [showFullBank, setShowFullBank] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ doc: SupplierVerificationDocument; signedUrl: string } | null>(null);

  const inFlightRef = useRef(false);

  const loadList = useCallback(
    async (status: StatusFilter = filterStatus) => {
      if (!isAdmin || inFlightRef.current) return;
      inFlightRef.current = true;
      setLoading(true);
      setLoadError(null);
      try {
        const res = await newSupplierVerificationRepository.adminListApplications(status);
        if (res.error) {
          setLoadError(res.error);
          return;
        }
        setApplications(res.applications);
      } catch (err: any) {
        setLoadError(err?.message || 'Unable to load supplier applications from Supabase.');
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [isAdmin, filterStatus]
  );

  useEffect(() => {
    void loadList(filterStatus);
  }, [loadList, filterStatus]);

  const filterOptions = useMemo<NewAdminFilterOption<StatusFilter>[]>(
    () => STATUS_FILTERS.map((st) => ({ value: st, label: st })),
    []
  );

  const handleSelectSection = useCallback(
    (section: AdminApprovalSection) => {
      if (section === 'manufacturers') {
        router.replace('/manufacturer/admin-approvals' as any);
      }
    },
    [router]
  );

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter((a) =>
      [
        a.orgName,
        a.contactPerson,
        a.supplierType,
        a.email,
        a.gstin,
        a.panNumber,
        a.fssaiOrRegNo,
        a.city,
        a.district,
        a.state,
        statusLabel(a.status),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [applications, searchQuery]);

  const openApplication = async (supplierId: string) => {
    setDetailLoading(true);
    setActionReason('');
    setDocNote('');
    setShowFullBank(false);
    const res = await newSupplierVerificationRepository.adminGetApplicationDetail(supplierId);
    setDetailLoading(false);
    if (res.error || !res.detail) {
      showToast(res.error ?? 'Unable to load application details');
      return;
    }
    setAdminNotes(res.detail.application.adminNotes);
    setSelectedDetail(res.detail);
  };

  const handleAdminAction = async (action: SupplierAdminAction) => {
    if (!selectedDetail) return;
    if ((action === 'reject' || action === 'suspend' || action === 'request_docs') && !actionReason.trim()) {
      showToast('Enter a clear reason or document request note first');
      return;
    }
    const supplierId = selectedDetail.application.id;
    setActionBusy(true);
    const res = await newSupplierVerificationRepository.adminReviewApplication({
      supplierId,
      action,
      note: actionReason,
      adminNotes,
    });
    setActionBusy(false);
    if (res.error || !res.application) {
      showToast(res.error ?? 'Action failed');
      return;
    }
    showToast(`Supplier status updated to ${statusLabel(res.application.status)}`);
    setActionReason('');
    await openApplication(supplierId);
    await loadList(filterStatus);
  };

  const handleDocStatus = async (doc: SupplierVerificationDocument, status: SupplierDocVerificationStatus) => {
    if (status === 'Needs Resubmission' && !docNote.trim()) {
      showToast('Enter what must be corrected in the document note first');
      return;
    }
    setActionBusy(true);
    const res = await newSupplierVerificationRepository.adminSetDocumentStatus(doc.id, status, docNote);
    setActionBusy(false);
    if (res.error) {
      showToast(res.error);
      return;
    }
    setDocNote('');
    if (selectedDetail) await openApplication(selectedDetail.application.id);
  };

  const handleOpenDoc = async (doc: SupplierVerificationDocument) => {
    const res = await newSupplierVerificationRepository.adminGetSignedDocUrl(doc.storagePath);
    if (res.error || !res.url) {
      showToast(res.error ?? 'Unable to generate secure document preview URL');
      return;
    }
    setPreviewDoc({ doc, signedUrl: res.url });
  };

  if (!isAdmin) {
    return (
      <BurgundyCanvas style={styles.canvasBg}>
        <TopBar title="Admin Approvals" showBack avatarText="SL" />
        <View style={styles.centerLock}>
          <View style={[styles.lockCard, WebGlassStyle.elevated(24)]}>
            <View style={styles.lockIconCircle}>
              <Ionicons name="shield-outline" size={30} color={Burgundy.redText} />
            </View>
            <Text style={styles.lockTitle}>Supplier Approvals</Text>
            <Text style={styles.lockSub}>Only PicklePro Admin and Verification Admin accounts can review suppliers.</Text>
            <Button title="Go back" onPress={() => router.back()} />
          </View>
        </View>
      </BurgundyCanvas>
    );
  }

  const app = selectedDetail?.application;
  const reviewable = app && ['PENDING', 'UNDER_REVIEW'].includes(app.status);

  return (
    <BurgundyCanvas style={styles.canvasBg}>
      <TopBar
        title="Admin Approvals"
        showBack
        onSignOutPress={() => {
          signOut();
          router.replace('/auth/login');
        }}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => {
              void loadList(filterStatus);
            }}
            tintColor={ADMIN_APPROVAL_COLORS.primaryGreen}
            colors={[ADMIN_APPROVAL_COLORS.primaryGreen]}
          />
        }
      >
        <View style={styles.innerColumn}>
          <NewAdminApprovalsHeaderCard
            activeSection="suppliers"
            onSelectSection={handleSelectSection}
            avatarUrl={customerUser?.avatarUrl}
            gender={customerUser?.gender}
            isSuperAdmin={isSuperAdmin}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search name, business, GSTIN, status..."
            loading={loading}
            onRefresh={() => {
              void loadList(filterStatus);
            }}
          />

          <NewAdminFilterStrip
            options={filterOptions}
            selected={filterStatus}
            onSelect={setFilterStatus}
            totalCount={!loading && !loadError ? filteredApplications.length : undefined}
          />

          {loadError && (
            <NewAdminErrorBanner
              message={loadError}
              retrying={loading}
              onRetry={() => {
                void loadList(filterStatus);
              }}
            />
          )}

          {loading && applications.length === 0 ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={ADMIN_APPROVAL_COLORS.primaryGreen} />
              <Text style={styles.loadingLabel}>Loading supplier applications…</Text>
            </View>
          ) : filteredApplications.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="leaf-outline"
                size={32}
                color={ADMIN_APPROVAL_COLORS.primaryGreen}
              />
              <Text style={styles.emptyTitle}>No applications match this filter</Text>
              <Text style={styles.emptySub}>Submitted supplier registrations appear here immediately.</Text>
            </View>
          ) : (
            <View style={styles.listStack}>
              {filteredApplications.map((a) => {
                const location =
                  [a.district || a.city, a.state].filter(Boolean).join(', ') || 'Location pending';
                const applicantLine = [a.contactPerson, a.supplierType]
                  .filter(Boolean)
                  .join(' · ');
                const regLabel = a.gstin ? 'GSTIN' : 'FSSAI / Reg. No.';
                const regValue = a.gstin || a.fssaiOrRegNo || '—';
                return (
                  <NewAdminApplicationCard
                    key={a.id}
                    businessName={a.orgName || a.contactPerson || 'Unnamed Applicant'}
                    applicantLine={applicantLine || 'Supplier Applicant'}
                    location={location}
                    registrationLabel={regLabel}
                    registrationValue={regValue}
                    submittedLabel={formatDateTime(a.submittedAt)}
                    statusLabel={statusLabel(a.status)}
                    statusTone={toneForStatus(a.status)}
                    actionLabel="View Details"
                    onPress={() => openApplication(a.id)}
                  />
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={Boolean(selectedDetail) || detailLoading}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedDetail(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {app?.orgName || 'Application Inspection'}
              </Text>
              <Pressable onPress={() => setSelectedDetail(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={Burgundy.cream} />
              </Pressable>
            </View>

            {detailLoading || !selectedDetail || !app ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={Burgundy.gold} />
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
                <View style={styles.detailBanner}>
                  <FrostedBackdrop />
                  <StatusBadge label={statusLabel(app.status)} tone={toneForStatus(app.status)} />
                  <Text style={styles.detailBannerMeta}>
                    Submitted: {formatDateTime(app.submittedAt)} · Last reviewed: {formatDateTime(app.reviewedAt)}
                  </Text>
                  {Boolean(app.rejectionReason) && <Text style={styles.detailBannerMeta}>Reason: {app.rejectionReason}</Text>}
                  {Boolean(app.requestedDocsNote) && <Text style={styles.detailBannerMeta}>Requested: {app.requestedDocsNote}</Text>}
                </View>

                <View style={styles.sectionCard}>
                  <FrostedBackdrop />
                  <Text style={styles.sectionTitle}>Registration Summary</Text>
                  {[
                    ['Contact', `${app.contactPerson} · ${app.mobile}`],
                    ['Email', app.email],
                    ['Supplier Type', app.supplierType],
                    ['Aadhaar', app.aadhaarLast4 ? `XXXX XXXX ${app.aadhaarLast4}` : '—'],
                    ['PAN · GSTIN', `${app.panNumber || '—'} · ${app.gstin || '—'}`],
                    ['FSSAI / Reg. No.', app.fssaiOrRegNo],
                    ['Location', [app.city, app.district, app.state, app.pinCode].filter(Boolean).join(', ')],
                  ].map(([k, v]) => (
                    <View key={k} style={styles.kvRow}>
                      <Text style={styles.kvLbl}>{k}</Text>
                      <Text style={styles.kvVal}>{v || '—'}</Text>
                    </View>
                  ))}
                </View>

                <View style={styles.sectionCard}>
                  <FrostedBackdrop />
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>Payout Bank Details</Text>
                    <Pressable onPress={() => setShowFullBank(!showFullBank)}>
                      <Text style={styles.inspectLink}>{showFullBank ? 'Mask' : 'Reveal'}</Text>
                    </Pressable>
                  </View>
                  {[
                    ['Account Holder', app.accountHolderName],
                    ['Bank & Branch', `${app.bankName} · ${app.branchName}`],
                    ['Account No.', showFullBank ? app.accountNumber : maskAccountNumber(app.accountNumber)],
                    ['IFSC Code', app.ifscCode],
                  ].map(([k, v]) => (
                    <View key={k} style={styles.kvRow}>
                      <Text style={styles.kvLbl}>{k}</Text>
                      <Text style={styles.kvVal}>{v || '—'}</Text>
                    </View>
                  ))}
                </View>

                <View style={styles.sectionCard}>
                  <FrostedBackdrop />
                  <Text style={styles.sectionTitle}>Submitted Verification Documents ({selectedDetail.documents.length})</Text>
                  {reviewable && (
                    <TextInput
                      value={docNote}
                      onChangeText={setDocNote}
                      placeholder="Document note (required for Needs Resubmission)"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.input}
                    />
                  )}
                  {selectedDetail.documents.length === 0 ? (
                    <Text style={styles.emptySub}>No documents uploaded yet.</Text>
                  ) : (
                    selectedDetail.documents.map((doc) => (
                      <View key={doc.id} style={styles.docInspectRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.docFile}>{doc.fileName}</Text>
                          <Text style={styles.docMeta}>
                            {docLabel(doc.docType)} · {doc.verificationStatus}
                            {doc.adminNote ? ` · ${doc.adminNote}` : ''}
                          </Text>
                        </View>
                        <View style={styles.docBtns}>
                          <Button title="View" variant="secondary" compact onPress={() => handleOpenDoc(doc)} />
                          {reviewable && (
                            <>
                              <Button title="Verify" compact loading={actionBusy} onPress={() => handleDocStatus(doc, 'Verified')} />
                              <Button
                                title="Flag"
                                variant="turmeric"
                                compact
                                loading={actionBusy}
                                onPress={() => handleDocStatus(doc, 'Needs Resubmission')}
                              />
                            </>
                          )}
                        </View>
                      </View>
                    ))
                  )}
                </View>

                <View style={styles.sectionCard}>
                  <FrostedBackdrop />
                  {app.status === 'APPROVED' ? (
                    <>
                      <Text style={styles.sectionTitle}>Approved Supplier Controls</Text>
                      <Text style={styles.emptySub}>Enter the reason shown to the supplier before suspending this account.</Text>
                      <TextInput
                        value={actionReason}
                        onChangeText={setActionReason}
                        placeholder="Reason (shown to the supplier)"
                        placeholderTextColor={Burgundy.creamMuted}
                        multiline
                        style={[styles.input, { minHeight: 66, paddingTop: 10, textAlignVertical: 'top' }]}
                      />
                      <Button
                        title="Suspend Account"
                        variant="danger"
                        compact
                        loading={actionBusy}
                        disabled={!actionReason.trim()}
                        onPress={() => handleAdminAction('suspend')}
                      />
                    </>
                  ) : app.status === 'SUSPENDED' ? (
                    <>
                      <Text style={styles.sectionTitle}>SUSPENDED</Text>
                      <Text style={styles.emptySub}>{app.rejectionReason || '—'}</Text>
                      <Button title="Reactivate" variant="secondary" compact loading={actionBusy} onPress={() => handleAdminAction('reactivate')} />
                    </>
                  ) : reviewable ? (
                    <>
                      <Text style={styles.sectionTitle}>Verification Decision</Text>
                      <TextInput
                        value={adminNotes}
                        onChangeText={setAdminNotes}
                        placeholder="Internal admin notes (not shown to the supplier)"
                        placeholderTextColor={Burgundy.creamMuted}
                        style={styles.input}
                      />
                      <TextInput
                        value={actionReason}
                        onChangeText={setActionReason}
                        placeholder="Reason / correction request (required to reject or request documents)"
                        placeholderTextColor={Burgundy.creamMuted}
                        multiline
                        style={[styles.input, { minHeight: 66, paddingTop: 10, textAlignVertical: 'top' }]}
                      />
                      <View style={styles.decisionGrid}>
                        {app.status === 'PENDING' && (
                          <Button title="Start Review" variant="secondary" compact loading={actionBusy} onPress={() => handleAdminAction('start_review')} />
                        )}
                        <Button title="Approve" compact loading={actionBusy} onPress={() => handleAdminAction('approve')} />
                        <Button title="Request Corrections" variant="turmeric" compact loading={actionBusy} onPress={() => handleAdminAction('request_docs')} />
                        <Button title="Reject" variant="danger" compact loading={actionBusy} onPress={() => handleAdminAction('reject')} />
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={styles.sectionTitle}>No Available Review Actions</Text>
                      <Text style={styles.emptySub}>This application must be (re)submitted by the supplier before it can be reviewed.</Text>
                    </>
                  )}
                </View>

                {selectedDetail.auditLogs.length > 0 && (
                  <View style={styles.sectionCard}>
                    <FrostedBackdrop />
                    <Text style={styles.sectionTitle}>Audit Trail</Text>
                    {selectedDetail.auditLogs.map((log) => (
                      <View key={log.id} style={styles.auditRow}>
                        <Text style={styles.docFile}>{log.action}</Text>
                        <Text style={styles.docMeta}>
                          {log.actorRole.toUpperCase()}
                          {log.actorName ? ` · ${log.actorName}` : ''} · {formatDateTime(log.createdAt)}
                          {log.toStatus ? ` · → ${log.toStatus.replace(/_/g, ' ')}` : ''}
                          {log.note ? ` · ${log.note}` : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(previewDoc)} transparent animationType="fade" onRequestClose={() => setPreviewDoc(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { maxHeight: '85%' }]}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {previewDoc?.doc.fileName}
              </Text>
              <Pressable onPress={() => setPreviewDoc(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={Burgundy.cream} />
              </Pressable>
            </View>
            {previewDoc &&
              (previewDoc.doc.mimeType.startsWith('image/') ? (
                <Image source={{ uri: previewDoc.signedUrl }} style={styles.previewImage} resizeMode="contain" />
              ) : Platform.OS === 'web' ? (
                <View style={styles.pdfFrame}>
                  {React.createElement('iframe', {
                    src: previewDoc.signedUrl,
                    title: previewDoc.doc.fileName,
                    style: { width: '100%', height: 420, border: 'none', borderRadius: 10 },
                  })}
                </View>
              ) : (
                <View style={{ padding: 16 }}>
                  <Text style={styles.emptySub}>Document signed URL generated securely for PDF inspection.</Text>
                </View>
              ))}
          </View>
        </View>
      </Modal>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  canvasBg: { backgroundColor: ADMIN_APPROVAL_COLORS.warmCream },
  scroll: { paddingHorizontal: 16, paddingBottom: 34, paddingTop: 14 },
  innerColumn: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 12 },
  listStack: { gap: 12 },
  inspectLink: { fontFamily: Fonts.sansBold, fontSize: 12, color: ADMIN_APPROVAL_COLORS.primaryGreen },
  loadingBox: { paddingVertical: 36, alignItems: 'center', gap: 10 },
  loadingLabel: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: ADMIN_APPROVAL_COLORS.muted },
  emptyCard: {
    backgroundColor: ADMIN_APPROVAL_COLORS.white,
    borderWidth: 1,
    borderColor: ADMIN_APPROVAL_COLORS.cardBorder,
    borderRadius: 18,
    padding: 26,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 19, color: BrandPalette.darkText, textAlign: 'center' },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12.5, lineHeight: 18, color: BrandPalette.textSecondary, textAlign: 'center' },
  centerLock: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  lockCard: {
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  lockIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockTitle: { fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.darkText, textAlign: 'center' },
  lockSub: { fontFamily: Fonts.sans, fontSize: 12.5, lineHeight: 19, color: BrandPalette.textSecondary, textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.56)',
    justifyContent: 'center',
    padding: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90%',
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 24,
    padding: 18,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(24),
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  modalTitle: { flex: 1, fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.darkText },
  detailBanner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  detailBannerMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  sectionCard: {
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  kvLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  kvVal: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.cream, flex: 1, textAlign: 'right' },
  docInspectRow: {
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  docFile: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  docMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  docBtns: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  decisionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  auditRow: {
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  previewImage: { width: '100%', height: 420, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  pdfFrame: { width: '100%', height: 420, backgroundColor: Burgundy.glassDark, borderRadius: Radii.md },
});
