// The app's only icon entry point (spec 009, FR-001/FR-002). Every drawing is Solar Icons by
// 480 Design (CC BY 4.0), imported per icon from its own subpath. Never import a style barrel or
// the package root (FR-003); ESLint enforces both rules.
import { AddCircleIcon } from '@solar-icons/react-native/broken/add-circle';
import { AltArrowLeftIcon } from '@solar-icons/react-native/broken/alt-arrow-left';
import { AltArrowRightIcon } from '@solar-icons/react-native/broken/alt-arrow-right';
import { ArrowDownIcon } from '@solar-icons/react-native/broken/arrow-down';
import { ArrowLeftIcon } from '@solar-icons/react-native/broken/arrow-left';
import { ArrowRightIcon } from '@solar-icons/react-native/broken/arrow-right';
import { ArchiveDownMinimalisticIcon } from '@solar-icons/react-native/broken/archive-down-minimalistic';
import { ArchiveUpMinimalisticIcon } from '@solar-icons/react-native/broken/archive-up-minimalistic';
import { ArrowUpIcon } from '@solar-icons/react-native/broken/arrow-up';
import { BillListIcon } from '@solar-icons/react-native/broken/bill-list';
import { BookIcon } from '@solar-icons/react-native/broken/book';
import { CakeIcon } from '@solar-icons/react-native/broken/cake';
import { CalendarIcon } from '@solar-icons/react-native/broken/calendar';
import { CalendarMarkIcon } from '@solar-icons/react-native/broken/calendar-mark';
import { CheckIcon } from '@solar-icons/react-native/broken/check';
import { ClockCircleIcon } from '@solar-icons/react-native/broken/clock-circle';
import { CloseIcon } from '@solar-icons/react-native/broken/close';
import { CloudCheckIcon } from '@solar-icons/react-native/broken/cloud-check';
import { CloudOffIcon } from '@solar-icons/react-native/broken/cloud-off';
import { ConfettiIcon } from '@solar-icons/react-native/broken/confetti';
import { DangerTriangleIcon } from '@solar-icons/react-native/broken/danger-triangle';
import { DiamondIcon } from '@solar-icons/react-native/broken/diamond';
import { DoubleAltArrowLeftIcon } from '@solar-icons/react-native/broken/double-alt-arrow-left';
import { DoubleAltArrowRightIcon } from '@solar-icons/react-native/broken/double-alt-arrow-right';
import { GiftIcon } from '@solar-icons/react-native/broken/gift';
import { GlobalIcon } from '@solar-icons/react-native/broken/global';
import { HandShakeIcon } from '@solar-icons/react-native/broken/hand-shake';
import { HeadphonesRoundIcon } from '@solar-icons/react-native/broken/headphones-round';
import { HistoryIcon } from '@solar-icons/react-native/broken/history';
import { HomeIcon } from '@solar-icons/react-native/broken/home';
import { InfoCircleIcon } from '@solar-icons/react-native/broken/info-circle';
import { Login2Icon } from '@solar-icons/react-native/broken/login-2';
import { MagnifierIcon } from '@solar-icons/react-native/broken/magnifier';
import { NotebookIcon } from '@solar-icons/react-native/broken/notebook';
import { Palette2Icon } from '@solar-icons/react-native/broken/palette-2';
import { PenIcon } from '@solar-icons/react-native/broken/pen';
import { PenNewSquareIcon } from '@solar-icons/react-native/broken/pen-new-square';
import { PhoneIcon } from '@solar-icons/react-native/broken/phone';
import { RefreshIcon } from '@solar-icons/react-native/broken/refresh';
import { SettingsIcon } from '@solar-icons/react-native/broken/settings';
import { ShieldIcon } from '@solar-icons/react-native/broken/shield';
import { TagIcon } from '@solar-icons/react-native/broken/tag';
import { TrashBinTrashIcon } from '@solar-icons/react-native/broken/trash-bin-trash';
import { Tuning4Icon } from '@solar-icons/react-native/broken/tuning-4';
import { UserIcon } from '@solar-icons/react-native/broken/user';
import { UserHeartIcon } from '@solar-icons/react-native/broken/user-heart';
import { UserPlusRoundedIcon } from '@solar-icons/react-native/broken/user-plus-rounded';
import { UserRoundedIcon } from '@solar-icons/react-native/broken/user-rounded';
import { UsersGroupRoundedIcon } from '@solar-icons/react-native/broken/users-group-rounded';
import { WalletIcon } from '@solar-icons/react-native/broken/wallet';
import { BillListIcon as BillListBoldIcon } from '@solar-icons/react-native/bold/bill-list';
import { ConfettiIcon as ConfettiBoldIcon } from '@solar-icons/react-native/bold/confetti';
import { HomeIcon as HomeBoldIcon } from '@solar-icons/react-native/bold/home';
import { SettingsIcon as SettingsBoldIcon } from '@solar-icons/react-native/bold/settings';
import { UsersGroupRoundedIcon as UsersGroupRoundedBoldIcon } from '@solar-icons/react-native/bold/users-group-rounded';

import { icon } from './tokens';

type Drawing = typeof HomeIcon;

/** Tab icons: the only names that have a Bold drawing (FR-004, FR-009). */
export type BoldIconName = 'home' | 'users' | 'bill' | 'confetti' | 'settings';

export const iconRegistry = {
  // add-circle, not add: the open Broken plus read as "-|-" next to an Arabic label (owner, 2026-12-09).
  add: { broken: AddCircleIcon },
  alert: { broken: DangerTriangleIcon },
  arrowDown: { broken: ArrowDownIcon },
  arrowUp: { broken: ArrowUpIcon },
  arrowLeft: { broken: ArrowLeftIcon },
  arrowRight: { broken: ArrowRightIcon },
  userHeart: { broken: UserHeartIcon },
  book: { broken: BookIcon },
  cake: { broken: CakeIcon },
  calendar: { broken: CalendarIcon },
  calendarMark: { broken: CalendarMarkIcon },
  check: { broken: CheckIcon },
  chevronLeft: { broken: AltArrowLeftIcon },
  chevronRight: { broken: AltArrowRightIcon },
  chevronsLeft: { broken: DoubleAltArrowLeftIcon },
  chevronsRight: { broken: DoubleAltArrowRightIcon },
  clock: { broken: ClockCircleIcon },
  cloudCheck: { broken: CloudCheckIcon },
  cloudOff: { broken: CloudOffIcon },
  diamond: { broken: DiamondIcon },
  gift: { broken: GiftIcon },
  handShake: { broken: HandShakeIcon },
  home: { broken: HomeIcon, bold: HomeBoldIcon },
  info: { broken: InfoCircleIcon },
  login: { broken: Login2Icon },
  notebook: { broken: NotebookIcon },
  confetti: { broken: ConfettiIcon, bold: ConfettiBoldIcon },
  palette: { broken: Palette2Icon }, // Solar `palette-2` (owner, 010)
  pen: { broken: PenIcon },
  phone: { broken: PhoneIcon },
  bill: { broken: BillListIcon, bold: BillListBoldIcon },
  refresh: { broken: RefreshIcon },
  search: { broken: MagnifierIcon },
  settings: { broken: SettingsIcon, bold: SettingsBoldIcon },
  filter: { broken: Tuning4Icon },
  note: { broken: PenNewSquareIcon },
  tag: { broken: TagIcon },
  user: { broken: UserIcon },
  userAdd: { broken: UserPlusRoundedIcon },
  account: { broken: UserRoundedIcon },
  users: { broken: UsersGroupRoundedIcon, bold: UsersGroupRoundedBoldIcon },
  wallet: { broken: WalletIcon },
  close: { broken: CloseIcon },
  // 010 Settings rows (export order): language, backup, restore, export, privacy, delete, support.
  language: { broken: GlobalIcon },
  backup: { broken: ArchiveUpMinimalisticIcon },
  restore: { broken: HistoryIcon },
  download: { broken: ArchiveDownMinimalisticIcon },
  shield: { broken: ShieldIcon },
  trash: { broken: TrashBinTrashIcon },
  support: { broken: HeadphonesRoundIcon },
} satisfies Record<string, { broken: Drawing; bold?: Drawing }>;

export type IconName = keyof typeof iconRegistry;

export type IconProps = { color: string; size?: number } & (
  { name: BoldIconName; variant?: 'broken' | 'bold' } | { name: IconName; variant?: 'broken' }
);

/** Decorative icon (no accessibility label, FR-017). Stroke is fixed at the token (FR-005). */
export function Icon({ name, color, size = icon.size, variant = 'broken' }: IconProps) {
  const entry: { broken: Drawing; bold?: Drawing } = iconRegistry[name];
  const Drawing = (variant === 'bold' && entry.bold) || entry.broken;
  return <Drawing size={size} color={color} strokeWidth={icon.strokeWidth} />;
}
