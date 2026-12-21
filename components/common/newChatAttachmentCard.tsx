import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii } from '@/constants/theme';
import { formatFileSize } from '@/services/newBusinessChatRules';
import { newBusinessChatService } from '@/services/newBusinessChatService';
import { PickedChatFile, triggerAttachmentDownload } from '@/services/newChatFilePicker';

interface ChatImageBubbleProps {
  conversationId: string;
  attachmentPath?: string | null;
  attachmentName?: string | null;
  attachmentSize?: number | null;
  localPreviewUrl?: string | null;
  caption?: string | null;
  isMe: boolean;
}

export function NewChatImageBubble({
  conversationId,
  attachmentPath,
  attachmentName,
  attachmentSize,
  localPreviewUrl,
  caption,
  isMe,
}: ChatImageBubbleProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(localPreviewUrl || null);
  const [loadingUrl, setLoadingUrl] = useState(!localPreviewUrl && Boolean(attachmentPath));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    if (localPreviewUrl) {
      setSignedUrl(localPreviewUrl);
      setLoadingUrl(false);
      return;
    }
    if (!attachmentPath) {
      setLoadingUrl(false);
      return;
    }

    setLoadingUrl(true);
    setLoadError(null);
    newBusinessChatService
      .getSignedAttachmentUrl(conversationId, attachmentPath)
      .then((res) => {
        if (!active) return;
        if (res.ok && res.signedUrl) {
          setSignedUrl(res.signedUrl);
        } else {
          setLoadError(res.error || 'Image preview unavailable');
        }
      })
      .finally(() => {
        if (active) setLoadingUrl(false);
      });

    return () => {
      active = false;
    };
  }, [conversationId, attachmentPath, localPreviewUrl]);

  const handleDownload = async () => {
    if (!attachmentPath) return;
    setDownloading(true);
    try {
      const res = await newBusinessChatService.getSignedAttachmentUrl(
        conversationId,
        attachmentPath,
        attachmentName || 'image.jpg'
      );
      if (res.ok && res.signedUrl) {
        triggerAttachmentDownload(res.signedUrl, attachmentName || 'image.jpg');
      }
    } finally {
      setDownloading(false);
    }
  };

  const cleanCaption =
    caption && caption.trim() && caption.trim() !== (attachmentName || '').trim()
      ? caption.trim()
      : null;

  return (
    <View style={styles.imageContainer}>
      <Pressable
        onPress={() => signedUrl && setLightboxOpen(true)}
        style={styles.imageFrame}
        accessibilityRole="button"
        accessibilityLabel={`Open image ${attachmentName || 'attachment'}`}
      >
        {loadingUrl ? (
          <View style={styles.imagePlaceholder}>
            <ActivityIndicator size="small" color="#17232D" />
            <Text style={styles.placeholderText}>Loading secure image...</Text>
          </View>
        ) : signedUrl ? (
          <Image source={{ uri: signedUrl }} style={styles.imageThumb} resizeMode="cover" />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Ionicons name="image-outline" size={24} color="#64748B" />
            <Text style={styles.placeholderText}>{loadError || 'Image unavailable'}</Text>
          </View>
        )}
        {signedUrl && (
          <View style={styles.zoomHintBadge}>
            <Ionicons name="expand-outline" size={13} color="#FFFFFF" />
          </View>
        )}
      </Pressable>

      {cleanCaption && (
        <Text style={[styles.captionText, isMe && styles.captionTextMe]}>{cleanCaption}</Text>
      )}

      <View style={styles.fileMetaLine}>
        <Text style={[styles.fileNameSmall, isMe && styles.fileNameSmallMe]} numberOfLines={1}>
          {attachmentName || 'Photo attachment'} · {formatFileSize(attachmentSize)}
        </Text>
        {attachmentPath && (
          <Pressable
            onPress={handleDownload}
            disabled={downloading}
            style={styles.miniActionBtn}
            accessibilityRole="button"
            accessibilityLabel="Download image"
          >
            <Ionicons
              name={downloading ? 'hourglass-outline' : 'download-outline'}
              size={14}
              color={isMe ? '#EAEAEA' : '#FF7900'}
            />
          </Pressable>
        )}
      </View>

      <Modal
        visible={lightboxOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxOpen(false)}
      >
        <View style={styles.lightboxBackdrop}>
          <View style={styles.lightboxTopBar}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lightboxTitle} numberOfLines={1}>
                {attachmentName || 'Image Attachment'}
              </Text>
              <Text style={styles.lightboxSub}>{formatFileSize(attachmentSize)}</Text>
            </View>
            {attachmentPath && (
              <Pressable
                onPress={handleDownload}
                disabled={downloading}
                style={styles.lightboxBtn}
                accessibilityRole="button"
                accessibilityLabel="Download full image"
              >
                <Ionicons name="download-outline" size={18} color="#FFFFFF" />
                <Text style={styles.lightboxBtnText}>Download</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => setLightboxOpen(false)}
              style={styles.lightboxCloseBtn}
              accessibilityRole="button"
              accessibilityLabel="Close image preview"
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          <Pressable style={styles.lightboxImageStage} onPress={() => setLightboxOpen(false)}>
            {signedUrl && (
              <Image
                source={{ uri: signedUrl }}
                style={styles.lightboxFullImage}
                resizeMode="contain"
              />
            )}
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

interface ChatPdfCardProps {
  conversationId: string;
  attachmentPath?: string | null;
  attachmentName?: string | null;
  attachmentSize?: number | null;
  caption?: string | null;
  isMe?: boolean;
  compact?: boolean;
}

export function NewChatPdfCard({
  conversationId,
  attachmentPath,
  attachmentName,
  attachmentSize,
  caption,
  isMe = false,
  compact = false,
}: ChatPdfCardProps) {
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<'preview' | 'download' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const displayName = attachmentName || 'Business_Document.pdf';
  const cleanCaption =
    caption && caption.trim() && caption.trim() !== displayName.trim() ? caption.trim() : null;

  const handlePreview = async () => {
    if (!attachmentPath) return;
    setBusyAction('preview');
    setActionError(null);
    try {
      const res = await newBusinessChatService.getSignedAttachmentUrl(
        conversationId,
        attachmentPath
      );
      if (res.ok && res.signedUrl) {
        setViewerUrl(res.signedUrl);
        setViewerOpen(true);
      } else {
        setActionError(res.error || 'Unable to open PDF preview.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownload = async () => {
    if (!attachmentPath) return;
    setBusyAction('download');
    setActionError(null);
    try {
      const res = await newBusinessChatService.getSignedAttachmentUrl(
        conversationId,
        attachmentPath,
        displayName
      );
      if (res.ok && res.signedUrl) {
        triggerAttachmentDownload(res.signedUrl, displayName);
      } else {
        setActionError(res.error || 'Unable to download PDF.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <View style={[styles.pdfCard, compact && styles.pdfCardCompact]}>
      <View style={styles.pdfRow}>
        <View style={styles.pdfIconBox}>
          <Ionicons name="document-text" size={compact ? 18 : 22} color="#B84F00" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.pdfTitle} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.pdfSub}>PDF Document · {formatFileSize(attachmentSize)}</Text>
        </View>
      </View>

      {cleanCaption && (
        <Text style={[styles.pdfCaption, isMe && styles.pdfCaptionStrong]}>{cleanCaption}</Text>
      )}

      {actionError && <Text style={styles.errorSmall}>{actionError}</Text>}

      {attachmentPath && (
        <View style={styles.pdfActions}>
          <Pressable
            onPress={handlePreview}
            disabled={busyAction !== null}
            style={({ pressed }) => [styles.pdfPreviewBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Preview ${displayName}`}
          >
            {busyAction === 'preview' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="eye-outline" size={14} color="#FFFFFF" />
            )}
            <Text style={styles.pdfPreviewBtnText}>Preview</Text>
          </Pressable>

          <Pressable
            onPress={handleDownload}
            disabled={busyAction !== null}
            style={({ pressed }) => [styles.pdfDownloadBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Download ${displayName}`}
          >
            {busyAction === 'download' ? (
              <ActivityIndicator size="small" color="#17232D" />
            ) : (
              <Ionicons name="download-outline" size={14} color="#17232D" />
            )}
            <Text style={styles.pdfDownloadBtnText}>Download</Text>
          </Pressable>
        </View>
      )}

      <Modal
        visible={viewerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setViewerOpen(false)}
      >
        <View style={styles.pdfModalBackdrop}>
          <View style={styles.pdfModalSheet}>
            <View style={styles.pdfModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.pdfModalTitle} numberOfLines={1}>
                  {displayName}
                </Text>
                <Text style={styles.pdfModalSub}>
                  Private Signed Document · {formatFileSize(attachmentSize)}
                </Text>
              </View>
              <Pressable onPress={handleDownload} style={styles.pdfModalDownloadBtn}>
                <Ionicons name="download-outline" size={16} color="#FFFFFF" />
                <Text style={styles.lightboxBtnText}>Save</Text>
              </Pressable>
              <Pressable
                onPress={() => setViewerOpen(false)}
                style={styles.pdfModalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close PDF preview"
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>

            <View style={styles.pdfModalBody}>
              {Platform.OS === 'web' && viewerUrl ? (
                React.createElement('iframe', {
                  src: viewerUrl,
                  title: displayName,
                  style: {
                    width: '100%',
                    height: '100%',
                    border: 'none',
                    backgroundColor: '#F8F9FA',
                  },
                })
              ) : (
                <View style={styles.imagePlaceholder}>
                  <Ionicons name="document-text-outline" size={36} color="#17232D" />
                  <Text style={styles.placeholderText}>
                    Tap Save above to download this PDF document.
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

interface StagedAttachmentBarProps {
  file: PickedChatFile;
  uploading?: boolean;
  onCancel: () => void;
}

export function NewStagedAttachmentBar({
  file,
  uploading = false,
  onCancel,
}: StagedAttachmentBarProps) {
  return (
    <View style={styles.stagedBar}>
      {file.kind === 'image' && file.previewUrl ? (
        <Image source={{ uri: file.previewUrl }} style={styles.stagedThumb} resizeMode="cover" />
      ) : (
        <View style={styles.stagedPdfIcon}>
          <Ionicons name="document-text" size={20} color="#B84F00" />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.stagedKicker}>
          {file.kind === 'image' ? 'IMAGE READY TO SEND' : 'PDF READY TO SEND'}
        </Text>
        <Text style={styles.stagedName} numberOfLines={1}>
          {file.fileName}
        </Text>
        <Text style={styles.stagedSize}>
          {formatFileSize(file.size)} · Private Storage Upload
        </Text>
      </View>
      {uploading ? (
        <ActivityIndicator size="small" color="#17232D" />
      ) : (
        <Pressable
          onPress={onCancel}
          style={styles.stagedCancelBtn}
          accessibilityRole="button"
          accessibilityLabel="Remove staged attachment"
        >
          <Ionicons name="close" size={18} color="#17232D" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  imageContainer: {
    gap: 6,
  },
  imageFrame: {
    width: 230,
    height: 168,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F8F9FA',
    borderWidth: 1,
    borderColor: 'rgba(255, 121, 0, 0.5)',
    position: 'relative',
  },
  imageThumb: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 12,
  },
  placeholderText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
  },
  zoomHintBadge: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 18,
    color: '#17232D',
  },
  captionTextMe: {
    color: '#FFFFFF',
  },
  fileMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fileNameSmall: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#64748B',
  },
  fileNameSmallMe: {
    color: 'rgba(255, 255, 255, 0.8)',
  },
  miniActionBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 35, 45, 0.94)',
  },
  lightboxTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.14)',
  },
  lightboxTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  lightboxSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.72)',
  },
  lightboxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FF7900',
    borderWidth: 1,
    borderColor: '#FF7900',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  lightboxBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  lightboxCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImageStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  lightboxFullImage: {
    width: '100%',
    height: '100%',
  },
  pdfCard: {
    backgroundColor: '#F8F9FA',
    borderWidth: 1.2,
    borderColor: '#FF7900',
    borderRadius: 12,
    padding: 10,
    gap: 8,
    minWidth: 226,
  },
  pdfCardCompact: {
    minWidth: 0,
    padding: 8,
  },
  pdfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pdfIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFF4EA',
    borderWidth: 1,
    borderColor: '#FFD0A6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#17232D',
  },
  pdfSub: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  pdfCaption: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#17232D',
    lineHeight: 17,
  },
  pdfCaptionStrong: {
    color: '#17232D',
  },
  errorSmall: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#B84F00',
  },
  pdfActions: {
    flexDirection: 'row',
    gap: 8,
  },
  pdfPreviewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FF7900',
    borderRadius: 9,
    paddingVertical: 8,
    minHeight: 36,
  },
  pdfPreviewBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  pdfDownloadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#F8F9FA',
    borderWidth: 1,
    borderColor: '#E56A00',
    borderRadius: 9,
    paddingVertical: 8,
    minHeight: 36,
  },
  pdfDownloadBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#17232D',
  },
  pressed: { opacity: 0.85 },
  pdfModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 35, 45, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  pdfModalSheet: {
    width: '100%',
    maxWidth: 780,
    height: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#FF7900',
  },
  pdfModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FF7900',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    borderBottomColor: '#FF7900',
  },
  pdfModalTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  pdfModalSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: 'rgba(255,255,255,0.82)',
  },
  pdfModalDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FF7900',
    borderWidth: 1,
    borderColor: '#FF7900',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  pdfModalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfModalBody: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  stagedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8F9FA',
    borderWidth: 1.2,
    borderColor: '#FF7900',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    width: '100%',
    maxWidth: 460,
  },
  stagedThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FF7900',
  },
  stagedPdfIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#FFF4EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stagedKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.7,
    color: '#17232D',
  },
  stagedName: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#17232D',
  },
  stagedSize: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#64748B',
  },
  stagedCancelBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F8F9FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
