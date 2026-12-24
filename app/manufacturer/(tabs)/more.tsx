import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ManufacturerDesignTokens } from '@/components/manufacturer/newManufacturerThemeTokens';
import { useAppStore } from '@/store/useAppStore';

interface MoreMenuItem {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  sub: string;
  route: string;
  testID?: string;
}

export default function ManufacturerMoreScreen() {
  const router = useRouter();
  const complaints = useAppStore((s) => s.manufacturerComplaints);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const orgName = manufacturerProfile?.companyName || 'Your business';
  const orgOwner =
    manufacturerProfile?.contactPersonName ||
    manufacturerProfile?.fullName ||
    '';
  const orgCity = manufacturerProfile?.city || '';
  const avatarInitials =
    orgName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  const openComplaints = complaints.filter((c) => c.severity !== 'RESOLVED').length;

  // Four groups only. Procurement, production, orders and stock live in Workflow / Home / Inventory, so they are not repeated here.
  const customerItems: MoreMenuItem[] = [
    { icon: 'analytics-outline', title: 'Demand Forecasting', sub: '12-month history, next 2 months and recommended production', route: '/manufacturer/demand-forecasting', testID: 'more-demand-forecasting-btn' },
    { icon: 'restaurant-outline', title: 'Taste Feedback & Complaint Intelligence', sub: `Six taste classes by pickle and batch · ${openComplaints} open general complaints are kept separate`, route: '/manufacturer/taste-complaint-classification', testID: 'more-taste-complaints-btn' },
    { icon: 'calculator-outline', title: 'Recipe Batch Cost Simulator', sub: 'Cost lines, margins 25/30/40/custom and per-size selling prices', route: '/manufacturer/tools/cost-simulator', testID: 'more-cost-simulator-btn' },
    { icon: 'pricetag-outline', title: 'Pricing & Price History', sub: 'Edit, approve and publish prices to Customer Explore; see every change', route: '/manufacturer/newPricePublish', testID: 'more-pricing-btn' },
    { icon: 'home-outline', title: 'Customer Home Screen', sub: 'Publish, feature, arrange, promo lines, images and combo offers', route: '/manufacturer/newCustomerHomeManagement', testID: 'more-customer-home-btn' },
  ];
  const supplierItems: MoreMenuItem[] = [
    { icon: 'journal-outline', title: 'Notebook Digitization', sub: 'Capture or upload a register image or PDF, review, edit and export to Excel', route: '/manufacturer/tools/notebook-digitization', testID: 'more-notebook-digitization-btn' },
    { icon: 'folder-open-outline', title: 'Procurement Records', sub: 'Every procurement with quotation, payment, delivery and receipt status', route: '/manufacturer/newProcurementRecords', testID: 'more-procurement-records-btn' },
    { icon: 'card-outline', title: 'Supplier Payments', sub: 'Razorpay payments — only server-verified success counts as paid', route: '/manufacturer/newSupplierPayments', testID: 'more-supplier-payments-btn' },
  ];
  const shopItems: MoreMenuItem[] = [
    { icon: 'cube-outline', title: 'Outlet Stock Management', sub: 'List quality-approved, unexpired, unreserved stock for shop owners', route: '/manufacturer/newShopOutletStock', testID: 'more-outlet-stock-btn' },
    { icon: 'storefront-outline', title: 'Pickle Outlet Sales', sub: 'Shop owner requests: accept, revise, approve, reject, prepare and dispatch', route: '/manufacturer/newShopRequests', testID: 'more-shop-requests-btn' },
    { icon: 'swap-horizontal-outline', title: 'Packet Conversion Calculator', sub: 'Turn kilograms into 10 g to 1 kg packets without over-allocating', route: '/manufacturer/newPacketCalculator', testID: 'more-packet-calc-btn' },
    { icon: 'receipt-outline', title: 'Outlet Sales History', sub: 'Shop-owner sales with batch traceability', route: '/manufacturer/newOutletSalesHistory', testID: 'more-outlet-sales-btn' },
  ];
  const accountItems: MoreMenuItem[] = [
    { icon: 'business-outline', title: 'Business Profile', sub: `${orgName} · owner, factory, FSSAI, GST, PAN, bank, documents`, route: '/manufacturer/profile' },
    { icon: 'checkmark-circle-outline', title: 'Verification Status & History', sub: `Status: ${manufacturerProfile?.status ?? 'Approved'} · documents and audit timeline`, route: '/manufacturer/onboarding-status' },
    { icon: 'document-text-outline', title: 'History & Business Reports', sub: 'Production, preservation, packaging and stock reports', route: '/manufacturer/newManufacturerReports', testID: 'more-history-reports-btn' },
    { icon: 'settings-outline', title: 'Settings & Audit Logs', sub: 'Plant settings, tolerances and the audit trail', route: '/manufacturer/settings' },
    ...(isAdmin
      ? [
          { icon: 'shield-checkmark-outline' as const, title: 'Admin · Manufacturer Approvals', sub: 'Review registrations, FSSAI & KYC documents', route: '/manufacturer/admin-approvals' },
          { icon: 'git-network-outline' as const, title: 'Admin · Product Assignments', sub: 'Assign each pickle to an approved manufacturer', route: '/manufacturer/newAdminProductMapping' },
          { icon: 'git-branch-outline' as const, title: 'Admin · Unmapped Order Routing', sub: 'Assign orders with unmapped products', route: '/manufacturer/newAdminOrderRouting', testID: 'admin-unmapped-routing-btn' },
          { icon: 'flask-outline' as const, title: 'Admin · Recipe Review', sub: 'Approve or reject recipes and shelf life with evidence', route: '/manufacturer/newAdminRecipeReview' },
          { icon: 'stats-chart-outline' as const, title: 'Admin · Platform Analytics', sub: 'Users, sales, verification and performance', route: '/manufacturer/newAdminAnalytics' },
        ]
      : []),
  ];

  const renderGroup = (items: MoreMenuItem[]) => (
    <View style={styles.menu}>
      {items.map((item, idx) => (
        <Pressable
          key={item.title}
          testID={item.testID}
          onPress={() => router.push(item.route as any)}
          style={({ pressed }) => [
            styles.row,
            idx === items.length - 1 && styles.rowLast,
            pressed && styles.pressedRow,
          ]}
        >
          <View style={styles.iconBox}>
            <Ionicons
              name={item.icon}
              size={18}
              color={ManufacturerDesignTokens.forestGreen}
            />
          </View>
          <View style={styles.copy}>
            <Text style={styles.rowTitle}>{item.title}</Text>
            <Text style={styles.rowSub}>{item.sub}</Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={ManufacturerDesignTokens.forestGreen}
          />
        </Pressable>
      ))}
    </View>
  );

  return (
    <View style={styles.root} testID="manufacturer-more-screen">
      <TopBar title="More" avatarText={avatarInitials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Pressable
          onPress={() => router.push('/manufacturer/profile')}
          style={({ pressed }) => [styles.orgCard, pressed && styles.pressed]}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{avatarInitials}</Text>
          </View>
          <View style={styles.orgCopy}>
            <Text style={styles.orgName}>{orgName}</Text>
            <Text style={styles.orgMeta}>
              {[orgOwner, orgCity].filter(Boolean).join(' · ') || 'Profile details not added yet'}
            </Text>
          </View>
          <StatusBadge
            label={isAdmin ? 'ADMIN' : manufacturerProfile?.status?.toUpperCase() || 'APPROVED'}
            tone="green"
          />
        </Pressable>

        <Text style={styles.sectionTitle}>CUSTOMER</Text>
        {renderGroup(customerItems)}

        <Text style={styles.sectionTitle}>SUPPLIER</Text>
        {renderGroup(supplierItems)}

        <Text style={styles.sectionTitle}>BUSINESS MANAGEMENT · PICKLE OUTLET SALES</Text>
        {renderGroup(shopItems)}

        <Text style={styles.sectionTitle}>MY BUSINESS & ACCOUNT</Text>
        {renderGroup(accountItems)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
  },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 118,
    gap: 10,
  },
  orgCard: {
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(8, 123, 46, 0.16)' } as any,
      default: { elevation: 3 },
    }),
  },
  pressed: { opacity: 0.92 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: ManufacturerDesignTokens.forestDarkAccent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
  },
  avatarText: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: ManufacturerDesignTokens.goldBright,
  },
  orgCopy: { flex: 1, gap: 2 },
  orgName: { fontFamily: Fonts.serif, fontSize: 18.5, color: '#FFFFFF' },
  orgMeta: { fontFamily: Fonts.sans, fontSize: 11.5, color: '#FFFFFF' },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: ManufacturerDesignTokens.deepGreen,
    marginTop: 8,
    marginBottom: 2,
    paddingHorizontal: 2,
  },
  menu: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.4,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: Radii.lg,
    overflow: 'hidden',
    ...Platform.select({
      web: { boxShadow: '0 3px 10px rgba(8, 123, 46, 0.06)' } as any,
      default: { elevation: 2 },
    }),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12.5,
    borderBottomWidth: 1,
    borderBottomColor: '#BFE3B2',
  },
  rowLast: { borderBottomWidth: 0 },
  pressedRow: { backgroundColor: ManufacturerDesignTokens.warmCreamBg },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.goldBorderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 2 },
  rowTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: ManufacturerDesignTokens.deepGreen,
  },
  rowSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: ManufacturerDesignTokens.mutedText,
    lineHeight: 15,
  },
});
