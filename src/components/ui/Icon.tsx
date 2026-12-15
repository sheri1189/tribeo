import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import {
  Ban, Bell, BellOff, BellRing, BadgeCheck, BookHeart, Calendar, CalendarDays, Camera, Check, ChevronDown,
  ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CircleDot, Clock, Coffee, Contact, CornerUpLeft,
  CreditCard, Crown, Download, Ellipsis, Eye, EyeOff, Flag, Gift, Globe, Heart, HeartHandshake, House, Image,
  Info, Inbox, KeyRound, Languages, Lightbulb, Lock, LockOpen, LogOut, Mail, Map, MapPin, MessagesSquare, Mic,
  MicOff, Navigation, Pause, Pencil, Phone, PhoneOff, Play, Plus, QrCode, Quote, Receipt, RefreshCw, Route,
  ScanFace, Search, Send, Settings, Share2, Shield, ShieldCheck, Siren, Smartphone, Sparkles, Square,
  SwitchCamera, Timer, Trash2, TriangleAlert, User, UserPlus, UserRound, Users, Video, VideoOff, WifiOff, X,
  Star, Hourglass, PartyPopper, Wand, Dices, Footprints, Moon, Undo2, FileText, Scale, Repeat, Compass, Hand,
  Palette, Music, Utensils, Layers, ListChecks, UserCheck, UserX, Zap, Sun, Smile, ThumbsUp,
  type LucideIcon,
} from 'lucide-react-native';
import { colors, type ColorToken } from '@/theme/colors';
import { useLanguage } from '@/i18n';

/** Semantic icon names -> lucide components (Section 8.4). The ONLY file allowed to import lucide. */
export const iconMap = {
  tabCircle: CircleDot, tabToday: Sparkles, tabThread: MessagesSquare, tabJourney: Route, tabMe: UserRound,
  phone: Phone, email: Mail, password: Lock, eye: Eye, eyeOff: EyeOff, name: User, birthday: Calendar, city: MapPin,
  language: Languages, settings: Settings, camera: Camera, gallery: Image, mic: Mic, micOff: MicOff, video: Video,
  videoOff: VideoOff, switchCamera: SwitchCamera, hangup: PhoneOff, stop: Square, play: Play, pause: Pause,
  send: Send, reply: CornerUpLeft, appreciation: HeartHandshake, heart: Heart, locked: Lock, unlocked: LockOpen,
  verified: BadgeCheck, safety: ShieldCheck, shield: Shield, report: Flag, block: Ban, leave: LogOut, sos: Siren,
  contacts: Contact, bell: Bell, bellOff: BellOff, bellRing: BellRing, cafe: Coffee, map: Map, directions: Navigation,
  qr: QrCode, time: Clock, countdown: Timer, hourglass: Hourglass, crown: Crown, card: CreditCard, receipt: Receipt,
  share: Share2, download: Download, memoryBook: BookHeart, success: CircleCheck, error: CircleAlert, info: Info,
  warning: TriangleAlert, offline: WifiOff, retry: RefreshCw, chevronLeft: ChevronLeft, chevronRight: ChevronRight,
  chevronDown: ChevronDown, close: X, check: Check, more: Ellipsis, search: Search, edit: Pencil, trash: Trash2,
  plus: Plus, home: House, globe: Globe, device: Smartphone, key: KeyRound, gift: Gift, face: ScanFace,
  calendar: CalendarDays, quote: Quote, lightbulb: Lightbulb, inbox: Inbox, users: Users, userAdd: UserPlus,
  sparkles: Sparkles, star: Star, party: PartyPopper, wand: Wand, dice: Dices, footsteps: Footprints, moon: Moon,
  undo: Undo2, document: FileText, scale: Scale, repeat: Repeat, compass: Compass, hand: Hand, palette: Palette,
  music: Music, food: Utensils, layers: Layers, checklist: ListChecks, userCheck: UserCheck, userX: UserX,
  zap: Zap, sun: Sun, smile: Smile, thumbsUp: ThumbsUp, circle: CircleDot,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof iconMap;
/** Icons whose meaning implies direction; mirrored in RTL (Section 8.12). */
const DIRECTIONAL: IconName[] = ['chevronLeft', 'chevronRight', 'send', 'reply', 'undo', 'directions', 'leave'];

export type IconProps = {
  name: IconName;
  size?: 16 | 20 | 24 | 28 | 32 | 40 | 48 | number;
  color?: ColorToken;
  decorative?: boolean;
  label?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Icon({ name, size = 20, color = 'textMuted', decorative = true, label, strokeWidth = 1.75, style, testID }: IconProps) {
  const isRTL = useLanguage((s) => s.isRTL);
  const Cmp = iconMap[name];
  const mirrored = isRTL && DIRECTIONAL.includes(name);
  return (
    <Cmp
      testID={testID ?? `icon-${name}`}
      size={size}
      color={colors[color]}
      strokeWidth={strokeWidth}
      style={[mirrored ? styles.mirror : null, style] as never}
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
      accessibilityLabel={decorative ? undefined : label}
    />
  );
}

const styles = StyleSheet.create({ mirror: { transform: [{ scaleX: -1 }] } });
