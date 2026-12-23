import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii } from '@/constants/theme';
import type { ChatParticipantRole } from '@/services/newBusinessChatRules';
import {
  formatInrAmount,
  getPaymentStatusDisplay,
  isActiveSupplierPaymentStatus,
  SupplierPaymentRequestRecord,
} from '@/services/newSupplierPaymentRules';

export interface NewManufacturerPaymentCardProps {
  paymentRequest: SupplierPaymentRequestRecord;
  viewerRole: ChatParticipantRole;
  busy?: boolean;
  onPayNow?: (request: SupplierPaymentRequestRecord) => void;
  onCheckStatus?: (request: SupplierPaymentRequestRecord) => void;
  onCancelRequest?: (request: SupplierPaymentRequestRecord) => void;
  onRequestAgain?: (request: SupplierPaymentRequestRecord) => void;
}

export function NewManufacturerPaymentCard(props: NewManufacturerPaymentCardProps) {
  const {
    paymentRequest,
    viewerRole,
    busy = false,
    onPayNow,
    onCheckStatus,
    onCancelRequest,
    onRequestAgain,
  } = props;

  const statusStyle = getPaymentStatusDisplay(paymentRequest.status);
  const isPaid = paymentRequest.status === 'PAID';
  const isActive = isActiveSupplierPaymentStatus(paymentRequest.status);
  const canSupplierRegenerate =
    viewerRole === 'supplier' &&
    ['FAILED', 'CANCELLED', 'EXPIRED'].includes(paymentRequest.status);
  const canSupplierCancel = viewerRole === 'supplier' && isActive;
  const canManufacturerPay = viewerRole === 'manufacturer' && isActive;

  return (
    <View style={[styles.card, isPaid && styles.cardPaid]}>
      {/* Card Header */}
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <View style={[styles.iconBadge, isPaid && styles.iconBadgePaid]}>
            <Ionicons
              name={isPaid ? 'checkmark-done' : 'card-outline'}
              size={16}
              color={isPaid ? '#FFFFFF' : '#087B2E'}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardHeading}>
              {isPaid ? 'Payment Successful' : 'Payment Request'}
            </Text>
            <Text style={styles.supplierLabel} numberOfLines={1}>
              Requested by {paymentRequest.supplierName}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.statusBadge,
            { backgroundColor: statusStyle.bg, borderColor: statusStyle.border },
          ]}
        >
          <Text style={[styles.statusBadgeText, { color: statusStyle.text }]}>
            {statusStyle.label}
          </Text>
        </View>
      </View>

      {/* Key Amount Highlight */}
      <View style={[styles.amountBanner, isPaid && styles.amountBannerPaid]}>
        <View>
          <Text style={styles.amountCaption}>
            {isPaid ? 'Amount Paid (Verified)' : 'Agreed Payable Amount'}
          </Text>
          <Text style={styles.amountValue}>{formatInrAmount(paymentRequest.agreedAmountInr)}</Text>
        </View>
        <View style={styles.modeTag}>
          <Text style={styles.modeTagText}>
            {paymentRequest.razorpayMode === 'live' ? 'RAZORPAY LIVE' : 'RAZORPAY TEST'}
          </Text>
        </View>
      </View>

      {/* Order & Product Details */}
      <View style={styles.detailsGrid}>
        <View style={styles.detailRow}>
          <Text style={styles.detailKey}>Order ID</Text>
          <Text style={styles.detailVal}>{paymentRequest.purchaseOrderId}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailKey}>Product</Text>
          <Text style={styles.detailVal}>{paymentRequest.productName}</Text>
        </View>
        {paymentRequest.quantity > 0 && (
          <View style={styles.detailRow}>
            <Text style={styles.detailKey}>Quantity</Text>
            <Text style={styles.detailVal}>
              {paymentRequest.quantity.toLocaleString('en-IN')} {paymentRequest.unit}
            </Text>
          </View>
        )}
        <View style={styles.detailRow}>
          <Text style={styles.detailKey}>Razorpay Order</Text>
          <Text style={styles.detailMono}>{paymentRequest.razorpayOrderId}</Text>
        </View>
        {paymentRequest.razorpayPaymentId && (
          <View style={styles.detailRow}>
            <Text style={styles.detailKey}>Payment ID</Text>
            <Text style={styles.detailMono}>{paymentRequest.razorpayPaymentId}</Text>
          </View>
        )}
        {paymentRequest.paidAt && isPaid && (
          <View style={styles.detailRow}>
            <Text style={styles.detailKey}>Verified At</Text>
            <Text style={styles.detailVal}>
              {new Date(paymentRequest.paidAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </Text>
          </View>
        )}
      </View>

      {Boolean(paymentRequest.description) && (
        <Text style={styles.descriptionText}>{paymentRequest.description}</Text>
      )}
      {Boolean(paymentRequest.remarks) && (
        <Text style={styles.remarksText}>Remarks: {paymentRequest.remarks}</Text>
      )}

      {/* Real Razorpay QR panel ONLY when Razorpay returned a genuine Live Mode QR image URL */}
      {isActive && paymentRequest.razorpayQrImageUrl ? (
        <View style={styles.qrPanel}>
          <Image
            source={{ uri: paymentRequest.razorpayQrImageUrl }}
            style={styles.qrImage}
            resizeMode="contain"
          />
          <Text style={styles.qrCaption}>Scan official Razorpay UPI QR or tap Pay Now below</Text>
        </View>
      ) : isActive && paymentRequest.razorpayMode === 'test' ? (
        <View style={styles.testInfoStrip}>
          <Ionicons name="information-circle-outline" size={14} color="#075B25" />
          <Text style={styles.testInfoText}>
            Razorpay Test Mode uses simulated Checkout methods (Test UPI / Card / Netbanking). Real UPI QR scanning activates automatically in Live Mode.
          </Text>
        </View>
      ) : null}

      {paymentRequest.failureReason && !isPaid && (
        <View style={styles.failureStrip}>
          <Ionicons name="alert-circle-outline" size={14} color="#075B25" />
          <Text style={styles.failureText}>{paymentRequest.failureReason}</Text>
        </View>
      )}

      {/* Paid Verified Confirmation Strip */}
      {isPaid && (
        <View style={styles.paidReceiptStrip}>
          <Ionicons name="shield-checkmark" size={16} color="#173B22" />
          <Text style={styles.paidReceiptText}>
            Verified via Razorpay · Order {paymentRequest.purchaseOrderId} marked PAID.
          </Text>
        </View>
      )}

      {/* Action Buttons */}
      {canManufacturerPay && (
        <Pressable
          onPress={() => onPayNow?.(paymentRequest)}
          disabled={busy}
          style={[styles.payNowBtn, busy && styles.btnDisabled]}
          accessibilityRole="button"
          accessibilityLabel={`Pay ${formatInrAmount(paymentRequest.agreedAmountInr)} now`}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="lock-closed-outline" size={16} color="#FFFFFF" />
          )}
          <Text style={styles.payNowBtnText}>
            {busy
              ? 'Verifying Payment...'
              : `Pay Now · ${formatInrAmount(paymentRequest.agreedAmountInr)}`}
          </Text>
        </Pressable>
      )}

      {onCheckStatus &&
        ['PENDING', 'CREATED', 'AUTHORIZED', 'FAILED'].includes(paymentRequest.status) && (
          <Pressable
            onPress={() => onCheckStatus(paymentRequest)}
            disabled={busy}
            style={[styles.checkStatusBtn, busy && styles.btnDisabled]}
          >
            <Ionicons name="sync-outline" size={15} color="#075B25" />
            <Text style={styles.checkStatusBtnText}>Check Payment Status</Text>
          </Pressable>
        )}

      {canSupplierCancel && (
        <Pressable
          onPress={() => onCancelRequest?.(paymentRequest)}
          disabled={busy}
          style={[styles.secondaryActionBtn, busy && styles.btnDisabled]}
        >
          <Ionicons name="close-circle-outline" size={15} color="#075B25" />
          <Text style={styles.secondaryActionText}>Cancel Unpaid Request</Text>
        </Pressable>
      )}

      {canSupplierRegenerate && (
        <Pressable
          onPress={() => onRequestAgain?.(paymentRequest)}
          disabled={busy}
          style={[styles.regenBtn, busy && styles.btnDisabled]}
        >
          <Ionicons name="refresh-outline" size={15} color="#173B22" />
          <Text style={styles.regenBtnText}>Generate New Payment Request</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#087B2E',
    padding: 14,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardPaid: {
    borderColor: '#087B2E',
    backgroundColor: '#F1FBEA',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: 'rgba(7, 91, 37, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadgePaid: {
    backgroundColor: '#087B2E',
    borderColor: '#075B25',
  },
  cardHeading: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: '#173B22',
  },
  supplierLabel: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#4F6A57',
    marginTop: 1,
  },
  statusBadge: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
  },
  amountBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: 'rgba(8, 123, 46, 0.5)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  amountBannerPaid: {
    backgroundColor: '#DDF5D0',
    borderColor: '#BFE3B2',
  },
  amountCaption: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#4F6A57',
  },
  amountValue: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    color: '#173B22',
    marginTop: 1,
  },
  modeTag: {
    backgroundColor: '#087B2E',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  modeTagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    color: '#F1FBEA',
    letterSpacing: 0.4,
  },
  detailsGrid: {
    gap: 5,
    paddingTop: 2,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  detailKey: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#4F6A57',
  },
  detailVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#173B22',
    flexShrink: 1,
    textAlign: 'right',
  },
  detailMono: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#173B22',
    flexShrink: 1,
    textAlign: 'right',
  },
  descriptionText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#173B22',
    lineHeight: 17,
  },
  remarksText: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: '#4F6A57',
    fontStyle: 'italic',
  },
  qrPanel: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5EBCB',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  qrImage: {
    width: 168,
    height: 168,
  },
  qrCaption: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#4F6A57',
    textAlign: 'center',
  },
  testInfoStrip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: '#BFE3B2',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  testInfoText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 15,
    color: '#075B25',
  },
  failureStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: '#BFE3B2',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  failureText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#075B25',
  },
  paidReceiptStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#DDF5D0',
    borderWidth: 1,
    borderColor: '#BFE3B2',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  paidReceiptText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#173B22',
  },
  payNowBtn: {
    height: 44,
    borderRadius: Radii.md,
    backgroundColor: '#087B2E',
    borderWidth: 1.2,
    borderColor: '#087B2E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  payNowBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  secondaryActionBtn: {
    height: 38,
    borderRadius: Radii.md,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: '#BFE3B2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryActionText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#075B25',
  },
  regenBtn: {
    height: 38,
    borderRadius: Radii.md,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: '#087B2E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  regenBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#173B22',
  },
  checkStatusBtn: {
    height: 38,
    borderRadius: Radii.md,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: '#BFE3B2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  checkStatusBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#075B25',
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
