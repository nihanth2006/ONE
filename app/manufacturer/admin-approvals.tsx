import NewJarShowcaseStrip from '@/components/brand/newJarShowcaseStrip';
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
} from '@/theme/newThemedReactNative';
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
import { manufacturerSupabaseRepository } from '@/data/repositories/manufacturerSupabaseRepository';
import { useAppStore } from '@/store/useAppStore';
import {
  ManufacturerApplicationDetail,
  ManufacturerApplicationStatus,
  ManufacturerDocument,
  ManufacturerProfile,
} from '@/types';
import { translateCategory, translateStatus, useTranslation } from '@/lib/i18n';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

const STATUS_FILTERS: (ManufacturerApplicationStatus | 'All')[] = [
  'All',
  'Pending',
  'Under Review',
  'Approved',
  'Rejected',
  'Suspended',
  'Draft',
];

function toneForStatus(status: ManufacturerApplicationStatus): StatusTone {
  switch (status) {
    case 'Approved':
      return 'green';
    case 'Rejected':
    case 'Suspended':
      return 'red';
    case 'Under Review':
      return 'blue';
    case 'Pending':
      return 'amber';
    default:
      return 'grey';
  }
}

function maskAccountNumber(num?: string): string {
  if (!num) return '—';
  if (num.length <= 4) return num;
  return `${'•'.repeat(num.length - 4)}${num.slice(-4)}`;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminManufacturerApprovalsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const showToast = useAppStore((s) => s.showToast);
  const signOut = useAppStore((s) => s.signOut);

  useRootBackProtection('Super Admin');

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const isSuperAdmin = Boolean(customerUser?.isSuperAdmin);

  const [filterStatus, setFilterStatus] = useState<ManufacturerApplicationStatus | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [applications, setApplications] = useState<ManufacturerProfile[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<ManufacturerApplicationDetail | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [showFullBank, setShowFullBank] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<{
    doc: ManufacturerDocument;
    signedUrl: string;
  } | null>(null);

  const inFlightRef = useRef(false);

  const loadList = useCallback(
    async (status: ManufacturerApplicationStatus | 'All' = filterStatus) => {
      if (!isAdmin || inFlightRef.current) return;
      inFlightRef.current = true;
      setLoading(true);
      setLoadError(null);
      try {
        const res = await manufacturerSupabaseRepository.adminListApplications(status);
        if (res.error) {
          setLoadError(res.error);
          return;
        }
        setApplications(res.applications);
      } catch (err: any) {
        setLoadError(err?.message || 'Unable to load manufacturer applications from Supabase.');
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

  const filterOptions = useMemo<NewAdminFilterOption<ManufacturerApplicationStatus | 'All'>[]>(
    () =>
      STATUS_FILTERS.map((st) => ({
        value: st,
        label: st === 'All' ? translateCategory('All') : translateStatus(st),
      })),
    []
  );

  const handleSelectSection = useCallback(
    (section: AdminApprovalSection) => {
      if (section === 'suppliers') {
        router.replace('/manufacturer/newAdminSupplierApprovals' as any);
      }
    },
    [router]
  );

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter((a) =>
      [
        a.companyName,
        a.fullName,
        a.businessType,
        a.businessEmail,
        a.fssaiNumber,
        a.panNumber,
        a.gstin,
        a.city,
        a.state,
        a.status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [applications, searchQuery]);

  const openApplication = async (manufacturerId: string) => {
    setDetailLoading(true);
    setActionReason('');
    setShowFullBank(false);
    const res = await manufacturerSupabaseRepository.adminGetApplicationDetail(manufacturerId);
    setDetailLoading(false);
    if (res.error || !res.detail) {
      showToast(res.error ?? 'Unable to load application details');
      return;
    }
    setAdminNotes(res.detail.profile.adminNotes);
    setSelectedDetail(res.detail);
  };

  const handleAdminAction = async (
    action: 'start_review' | 'approve' | 'reject' | 'request_docs' | 'suspend' | 'reactivate'
  ) => {
    if (!selectedDetail) return;
    if ((action === 'reject' || action === 'suspend' || action === 'request_docs') && !actionReason.trim()) {
      showToast('Enter a clear reason or document request note first');
      return;
    }
    const manufacturerId = selectedDetail.profile.id;
    setActionBusy(true);
    const res = await manufacturerSupabaseRepository.adminUpdateApplicationStatus({
      manufacturerId,
      action,
      note: actionReason,
      adminNotes,
    });
    setActionBusy(false);

    if (res.error || !res.profile) {
      showToast(res.error ?? 'Action failed');
      return;
    }

    if (action === 'approve') {
      setSelectedDetail(null);
      setActionReason('');
      setAdminNotes('');
      showToast(
        res.warning
          ? `Manufacturer approved. ${res.warning}`
          : 'Manufacturer approved and applicant notified.'
      );
      await loadList(filterStatus);
      return;
    }

    showToast(
      res.warning
        ? `Manufacturer status updated to ${res.profile.status}. ${res.warning}`
        : `Manufacturer status updated to ${res.profile.status}`
    );
    setActionReason('');
    await openApplication(manufacturerId);
    await loadList(filterStatus);
  };

  const handleOpenDoc = async (doc: ManufacturerDocument) => {
    const res = await manufacturerSupabaseRepository.adminGetSignedDocUrl(doc.storagePath);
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
            <Text style={styles.lockTitle}>{t('manufacturer.catalog.adminApprovalsTitle')}</Text>
            <Text style={styles.lockSub}>
              {t('register.adminNotice')}
            </Text>
            <Button title={t('actions.goBack')} onPress={() => router.back()} />
          </View>
        </View>
      </BurgundyCanvas>
    );
  }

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
          <NewJarShowcaseStrip caption="MA INTI PACHALLU approvals" />
          <NewAdminApprovalsHeaderCard
            activeSection="manufacturers"
            onSelectSection={handleSelectSection}
            avatarUrl={customerUser?.avatarUrl}
            gender={customerUser?.gender}
            isSuperAdmin={isSuperAdmin}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search name, business, FSSAI, status..."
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
              <Text style={styles.loadingLabel}>Loading manufacturer applications…</Text>
            </View>
          ) : filteredApplications.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="document-text-outline"
                size={32}
                color={ADMIN_APPROVAL_COLORS.primaryGreen}
              />
              <Text style={styles.emptyTitle}>No applications match this filter</Text>
              <Text style={styles.emptySub}>
                New manufacturer registrations submitted through onboarding appear here immediately.
              </Text>
            </View>
          ) : (
            <View style={styles.listStack}>
              {filteredApplications.map((app) => {
                const location =
                  [app.city, app.state].filter(Boolean).join(', ') || 'Location pending';
                const applicantLine = [app.fullName, app.businessType]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <NewAdminApplicationCard
                    key={app.id}
                    businessName={app.companyName || app.fullName || 'Unnamed Applicant'}
                    applicantLine={applicantLine || 'Manufacturer Applicant'}
                    location={location}
                    registrationLabel={t('onboardingStatus.fssaiLicense')}
                    registrationValue={app.fssaiNumber || '—'}
                    submittedLabel={formatDateTime(app.submittedAt)}
                    statusLabel={translateStatus(app.status)}
                    statusTone={toneForStatus(app.status)}
                    actionLabel="View Details"
                    onPress={() => openApplication(app.id)}
                  />
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Application Detail Modal */}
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
                {selectedDetail?.profile.companyName || 'Application Inspection'}
              </Text>
              <Pressable onPress={() => setSelectedDetail(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={Burgundy.cream} />
              </Pressable>
            </View>

            {detailLoading || !selectedDetail ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={Burgundy.gold} />
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
                <View style={styles.detailBanner}>
                  <FrostedBackdrop />
                  <StatusBadge
                    label={translateStatus(selectedDetail.profile.status)}
                    tone={toneForStatus(selectedDetail.profile.status)}
                  />
                  <Text style={styles.detailBannerMeta}>
                    {t('onboardingStatus.submittedAt')}: {formatDateTime(selectedDetail.profile.submittedAt)} · {t('onboardingStatus.lastReviewed')}: {formatDateTime(selectedDetail.profile.reviewedAt)}
                  </Text>
                </View>

                <View style={styles.sectionCard}>
                  <FrostedBackdrop />
                  <Text style={styles.sectionTitle}>{t('onboardingStatus.summaryTitle')}</Text>
                  {[
                    [t('onboardingStatus.ownerContact'), selectedDetail.profile.fullName],
                    [t('onboardingStatus.businessEmail'), `${selectedDetail.profile.businessEmail} (${selectedDetail.profile.emailVerified ? translateStatus('VERIFIED') : translateStatus('PENDING')})`],
                    [t('onboardingStatus.mobileNumber'), `${selectedDetail.profile.mobileNumber} (${selectedDetail.profile.mobileVerified ? translateStatus('VERIFIED') : translateStatus('PENDING')})`],
                    [t('onboardingStatus.businessType'), selectedDetail.profile.businessType],
                    [t('onboardingStatus.panGstin'), `${selectedDetail.profile.panNumber || '—'} · ${selectedDetail.profile.gstin || '—'}`],
                    [t('onboardingStatus.cityState'), `${selectedDetail.profile.city}, ${selectedDetail.profile.state} ${selectedDetail.profile.pinCode}`],
                    [t('manufacturer.profile.facilityAddress'), selectedDetail.profile.manufacturingUnitAddress],
                    [t('register.contactPersonReq'), `${selectedDetail.profile.contactPersonName} (${selectedDetail.profile.designation})`],
                  ].map(([k, v]) => (
                    <View key={k} style={styles.kvRow}>
                      <Text style={styles.kvLbl}>{k}</Text>
                      <Text style={styles.kvVal}>{v || '—'}</Text>
                    </View>
                  ))}
                </View>

                <View style={styles.sectionCard}>
                  <FrostedBackdrop />
                  <Text style={styles.sectionTitle}>{t('manufacturer.profile.credentials')}</Text>
                  {[
                    [t('manufacturer.profile.fssaiLicense'), selectedDetail.profile.fssaiNumber],
                    [t('manufacturer.profile.productionCapacity'), selectedDetail.profile.productionCapacity],
                    ['Pickle Categories', selectedDetail.profile.pickleTypes.join(', ')],
                    ['Packaging Types', selectedDetail.profile.packagingTypes.join(', ')],
                    ['Shelf-Life Standards', selectedDetail.profile.shelfLifeStandards],
                    ['Raw Material Sources', selectedDetail.profile.rawMaterialSources],
                    ['Hygiene Certifications', selectedDetail.profile.hygieneCertifications || 'None listed'],
                  ].map(([k, v]) => (
                    <View key={k} style={styles.kvRow}>
                      <Text style={styles.kvLbl}>{k}</Text>
                      <Text style={styles.kvVal}>{v || '—'}</Text>
                    </View>
                  ))}
                </View>

                {selectedDetail.bankDetails && (
                  <View style={styles.sectionCard}>
                    <FrostedBackdrop />
                    <View style={styles.sectionHeaderRow}>
                      <Text style={styles.sectionTitle}>Payout Bank Details</Text>
                      <Pressable onPress={() => setShowFullBank(!showFullBank)}>
                        <Text style={styles.inspectLink}>{showFullBank ? 'Mask' : 'Reveal'}</Text>
                      </Pressable>
                    </View>
                    {[
                      ['Account Holder', selectedDetail.bankDetails.accountHolderName],
                      ['Bank & Branch', `${selectedDetail.bankDetails.bankName} · ${selectedDetail.bankDetails.branchName}`],
                      ['Account No.', showFullBank ? selectedDetail.bankDetails.accountNumber : maskAccountNumber(selectedDetail.bankDetails.accountNumber)],
                      ['IFSC Code', selectedDetail.bankDetails.ifscCode],
                    ].map(([k, v]) => (
                      <View key={k} style={styles.kvRow}>
                        <Text style={styles.kvLbl}>{k}</Text>
                        <Text style={styles.kvVal}>{v || '—'}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={styles.sectionCard}>
                  <FrostedBackdrop />
                  <Text style={styles.sectionTitle}>
                    Submitted Verification Documents ({selectedDetail.documents.length})
                  </Text>
                  {selectedDetail.documents.length === 0 ? (
                    <Text style={styles.emptySub}>No documents uploaded yet.</Text>
                  ) : (
                    selectedDetail.documents.map((doc) => (
                      <View key={doc.id} style={styles.docInspectRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.docFile}>{doc.fileName}</Text>
                          <Text style={styles.docMeta}>
                            {doc.docType.replace(/_/g, ' ').toUpperCase()} · {doc.verificationStatus}
                          </Text>
                        </View>
                        <View style={styles.docBtns}>
                          <Button title="View" variant="secondary" compact onPress={() => handleOpenDoc(doc)} />
                        </View>
                      </View>
                    ))
                  )}
                </View>

                <View style={styles.sectionCard}>
                  <FrostedBackdrop />
                  {selectedDetail.profile.status === 'Approved' ? (
                    <>
                      <Text style={styles.sectionTitle}>Approved Manufacturer Controls</Text>
                      <Text style={styles.emptySub}>
                        Enter the reason shown to the manufacturer before suspending this account.
                      </Text>
                      <TextInput
                        value={actionReason}
                        onChangeText={setActionReason}
                        placeholder={t('manufacturer.catalog.decisionReasonPlaceholder')}
                        placeholderTextColor={Burgundy.creamMuted}
                        multiline
                        style={[
                          styles.input,
                          { minHeight: 66, paddingTop: 10, textAlignVertical: 'top' },
                        ]}
                      />
                      <Button
                        title={t('manufacturer.catalog.suspendAccountBtn')}
                        variant="danger"
                        compact
                        loading={actionBusy}
                        disabled={!actionReason.trim()}
                        onPress={() => handleAdminAction('suspend')}
                      />
                    </>
                  ) : selectedDetail.profile.status === 'Suspended' ? (
                    <>
                      <Text style={styles.sectionTitle}>{translateStatus('SUSPENDED')}</Text>
                      <Text style={styles.emptySub}>
                        {selectedDetail.profile.rejectionReason || '—'}
                      </Text>
                      <Button
                        title={t('manufacturer.catalog.approveAccountBtn')}
                        variant="secondary"
                        compact
                        loading={actionBusy}
                        onPress={() => handleAdminAction('reactivate')}
                      />
                    </>
                  ) : selectedDetail.profile.status === 'Pending' ||
                    selectedDetail.profile.status === 'Under Review' ? (
                    <>
                      <Text style={styles.sectionTitle}>{t('manufacturer.catalog.adminApprovalsTitle')}</Text>
                      <TextInput
                        value={adminNotes}
                        onChangeText={setAdminNotes}
                        placeholder={t('manufacturer.catalog.decisionReasonPlaceholder')}
                        placeholderTextColor={Burgundy.creamMuted}
                        style={styles.input}
                      />
                      <TextInput
                        value={actionReason}
                        onChangeText={setActionReason}
                        placeholder={t('manufacturer.catalog.decisionReasonPlaceholder')}
                        placeholderTextColor={Burgundy.creamMuted}
                        multiline
                        style={[
                          styles.input,
                          { minHeight: 66, paddingTop: 10, textAlignVertical: 'top' },
                        ]}
                      />

                      <View style={styles.decisionGrid}>
                        {selectedDetail.profile.status === 'Pending' && (
                          <Button
                            title={t('manufacturer.catalog.tabUnderReview')}
                            variant="secondary"
                            compact
                            loading={actionBusy}
                            onPress={() => handleAdminAction('start_review')}
                          />
                        )}
                        <Button
                          title={t('manufacturer.catalog.approveAccountBtn')}
                          compact
                          loading={actionBusy}
                          onPress={() => handleAdminAction('approve')}
                        />
                        <Button
                          title={t('manufacturer.catalog.requestInfoBtn')}
                          variant="turmeric"
                          compact
                          loading={actionBusy}
                          onPress={() => handleAdminAction('request_docs')}
                        />
                        <Button
                          title={t('manufacturer.catalog.rejectAccountBtn')}
                          variant="danger"
                          compact
                          loading={actionBusy}
                          onPress={() => handleAdminAction('reject')}
                        />
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={styles.sectionTitle}>No Available Review Actions</Text>
                      <Text style={styles.emptySub}>
                        This application must be resubmitted before it can be reviewed again.
                      </Text>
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

      {/* Signed URL Document Preview Modal */}
      <Modal
        visible={Boolean(previewDoc)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewDoc(null)}
      >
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
                <Image
                  source={{ uri: previewDoc.signedUrl }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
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
                  <Text style={styles.emptySub}>
                    Document signed URL generated securely for PDF inspection.
                  </Text>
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
  inspectLink: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25' },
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
    borderColor: '#D5EBCB',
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
    backgroundColor: '#F1FBEA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockTitle: { fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.darkText, textAlign: 'center' },
  lockSub: { fontFamily: Fonts.sans, fontSize: 12.5, lineHeight: 19, color: BrandPalette.textSecondary, textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 91, 37, 0.56)',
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
    borderColor: '#D5EBCB',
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
