/**
 * ============================================================
 * FILE: client/src/components/Icon.tsx
 * PURPOSE: The single wrapper for every icon in the app.
 * USED BY: all components and pages that show an icon.
 * HOW IT WORKS (plain English): 1) a short list maps friendly names ("check")
 *   to Phosphor icons 2) <Icon name="check" /> draws the icon
 *   3) icons are hidden from screen readers unless you give a "label".
 *   Duotone weight is for feature and empty-state icons; regular for dense UI. Duotone icons
 *   draw their soft background layer a little stronger than stock (see index.css, Section 5C),
 *   and with accent set that layer turns amber, which is our signature icon look.
 *   Every icon also gets the "ct-icon" class, which adds a small embossed shadow so icons look raised
 *   (index.css, Section 5B-2).
 * RELATED REQUIREMENT: Section 6.2: Phosphor only, wrapped in one <Icon /> component
 * ============================================================
 */

import {
  ArrowRight,
  Bell,
  Car,
  CheckCircle,
  ChatCircleDots,
  CircleNotch,
  ClipboardText,
  Clock,
  Eye,
  EyeSlash,
  FileText,
  Info,
  MagnifyingGlass,
  Moon,
  PaperPlaneTilt,
  PencilSimple,
  SealCheck,
  SignOut,
  ShieldCheck,
  Sun,
  UserCircle,
  WarningCircle,
  XCircle,
  Boat,
  Detective,
  Fire,
  FirstAid,
  Scales,
  List,
  X,
  CaretDown,
  CaretUp,
  ListChecks,
  SidebarSimple,
  SquaresFour,
  Key,
  Plus,
  UsersThree,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import { cn } from '@/lib/cn';

// ------------------------------------------------------------
// SECTION 1: The icon list
// What it does: our own names for the icons the app is allowed to use.
// Why: one list keeps the icon style consistent and easy to swap.
// ------------------------------------------------------------
const ICONS = {
  arrowRight: ArrowRight,
  bell: Bell,
  check: CheckCircle,
  chat: ChatCircleDots,
  clipboard: ClipboardText,
  clock: Clock,
  close: XCircle,
  document: FileText,
  eye: Eye,
  eyeOff: EyeSlash,
  info: Info,
  moon: Moon,
  motor: Car,
  pencil: PencilSimple,
  search: MagnifyingGlass,
  seal: SealCheck,
  send: PaperPlaneTilt,
  shield: ShieldCheck,
  signOut: SignOut,
  spinner: CircleNotch,
  sun: Sun,
  user: UserCircle,
  warning: WarningCircle,
  accident: FirstAid,
  fire: Fire,
  liability: Scales,
  marine: Boat,
  theft: Detective,
  menu: List,
  menuClose: X,
  caretDown: CaretDown,
  caretUp: CaretUp,
  dashboard: SquaresFour,
  queue: ListChecks,
  sidebar: SidebarSimple,
  key: Key,
  plus: Plus,
  users: UsersThree,
} satisfies Record<string, PhosphorIcon>;

export type IconName = keyof typeof ICONS;

// ------------------------------------------------------------
// SECTION 2: The component
// ------------------------------------------------------------
interface IconProps {
  name: IconName;
  size?: number;
  weight?: 'regular' | 'duotone';
  /** Duotone only: draws the soft background layer in amber instead of the line colour. */
  accent?: boolean;
  /** Spoken description. Leave empty when the icon is only decoration. */
  label?: string;
  className?: string;
}

/** Draws one icon. Decorative by default (hidden from screen readers). */
export function Icon({
  name,
  size = 20,
  weight = 'regular',
  accent = false,
  label,
  className,
}: IconProps) {
  const Glyph = ICONS[name];
  return (
    <Glyph
      size={size}
      weight={weight}
      className={cn(
        'ct-icon',
        weight === 'duotone' && (accent ? 'ct-duo-accent' : 'ct-duo'),
        className,
      )}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
