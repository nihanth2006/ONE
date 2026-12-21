import type { WorkflowStepStatus } from '@/services/newManufacturerWorkflowService';

export const ManufacturerDesignTokens = {
  forestGreen: '#FF7900',
  deepGreen: '#17232D',
  forestDarkAccent: '#FF7900',
  ivoryBg: '#F8F9FA',
  warmCreamBg: '#F8F9FA',
  cardCreamSurface: '#F8F9FA',
  cardWhiteSurface: '#FFFFFF',
  gold: '#FF7900',
  goldBright: '#FFD0A6',
  goldSoftBg: 'rgba(255, 121, 0, 0.14)',
  goldBorderSubtle: 'rgba(255, 121, 0, 0.55)',
  darkGreenText: '#17232D',
  bodyText: '#17232D',
  mutedText: '#64748B',
} as const;

export function getWorkflowStatusStyle(status: WorkflowStepStatus): {
  bg: string;
  border: string;
  text: string;
  barColor: string;
  icon:
    | 'checkmark-circle'
    | 'play-circle'
    | 'time'
    | 'hourglass'
    | 'alert-circle'
    | 'lock-closed'
    | 'ellipse-outline';
} {
  switch (status) {
    case 'Completed':
      return {
        bg: '#FFE4CC',
        border: '#FF7900',
        text: '#9A4100',
        barColor: '#FF7900',
        icon: 'checkmark-circle',
      };
    case 'Pending':
      return {
        bg: '#FFE4CC',
        border: '#FF7900',
        text: '#9A4100',
        barColor: '#FF7900',
        icon: 'hourglass',
      };
    case 'In Progress':
      return {
        bg: '#FFE4CC',
        border: '#FF7900',
        text: '#9A4100',
        barColor: '#FF7900',
        icon: 'time',
      };
    case 'Action Required':
      return {
        bg: '#FFE4CC',
        border: '#FF7900',
        text: '#9A4100',
        barColor: '#FF7900',
        icon: 'alert-circle',
      };
    case 'Blocked':
      return {
        bg: '#FFF4EA',
        border: '#FF7900',
        text: '#9A4100',
        barColor: '#FF7900',
        icon: 'lock-closed',
      };
    case 'Not Started':
    default:
      return {
        bg: '#F8F9FA',
        border: '#EAEAEA',
        text: '#9A4100',
        barColor: '#EAEAEA',
        icon: 'ellipse-outline',
      };
  }
}
