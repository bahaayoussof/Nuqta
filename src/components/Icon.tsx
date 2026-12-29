// The app's only icon entry point (spec 009, FR-001/FR-002). Every drawing is Solar Icons by
// 480 Design (CC BY 4.0), imported per icon from its own subpath. Never import a style barrel or
// the package root (FR-003); ESLint enforces both rules.
import { AddIcon } from '@solar-icons/react-native/broken/add';
import { AltArrowDownIcon } from '@solar-icons/react-native/broken/alt-arrow-down';
import { AltArrowLeftIcon } from '@solar-icons/react-native/broken/alt-arrow-left';
import { AltArrowRightIcon } from '@solar-icons/react-native/broken/alt-arrow-right';
import { ArrowDownIcon } from '@solar-icons/react-native/broken/arrow-down';
import { ArrowLeftIcon } from '@solar-icons/react-native/broken/arrow-left';
import { ArrowRightIcon } from '@solar-icons/react-native/broken/arrow-right';
import { ArchiveUpMinimalisticIcon } from '@solar-icons/react-native/broken/archive-up-minimalistic';
import { ArrowUpIcon } from '@solar-icons/react-native/broken/arrow-up';
import { BillListIcon } from '@solar-icons/react-native/broken/bill-list';
import { BookIcon } from '@solar-icons/react-native/broken/book';
import { CakeIcon } from '@solar-icons/react-native/broken/cake';
import { CalendarIcon } from '@solar-icons/react-native/broken/calendar';
import { CalendarMarkIcon } from '@solar-icons/react-native/broken/calendar-mark';
import { CheckIcon } from '@solar-icons/react-native/broken/check';
import { CheckCircleIcon } from '@solar-icons/react-native/broken/check-circle';
import { CloseIcon } from '@solar-icons/react-native/broken/close';
import { CloudCheckIcon } from '@solar-icons/react-native/broken/cloud-check';
import { CloudIcon } from '@solar-icons/react-native/broken/cloud';
import { CloudDownloadIcon } from '@solar-icons/react-native/broken/cloud-download';
import { CloudOffIcon } from '@solar-icons/react-native/broken/cloud-off';
import { ConfettiIcon } from '@solar-icons/react-native/broken/confetti';
import { CopyIcon } from '@solar-icons/react-native/broken/copy';
import { CopyrightIcon } from '@solar-icons/react-native/broken/copyright';
import { DangerCircleIcon } from '@solar-icons/react-native/broken/danger-circle';
import { DangerTriangleIcon } from '@solar-icons/react-native/broken/danger-triangle';
import { DiamondIcon } from '@solar-icons/react-native/broken/diamond';
import { DoubleAltArrowLeftIcon } from '@solar-icons/react-native/broken/double-alt-arrow-left';
import { DoubleAltArrowRightIcon } from '@solar-icons/react-native/broken/double-alt-arrow-right';
import { FileSpreadsheetIcon } from '@solar-icons/react-native/broken/file-spreadsheet';
import { ShareIcon } from '@solar-icons/react-native/broken/share';
import { FolderIcon } from '@solar-icons/react-native/broken/folder';
import { ExportIcon } from '@solar-icons/react-native/broken/export';
import { GalleryIcon } from '@solar-icons/react-native/broken/gallery';
import { GiftIcon } from '@solar-icons/react-native/broken/gift';
import { GlobalIcon } from '@solar-icons/react-native/broken/global';
import { BellIcon } from '@solar-icons/react-native/broken/bell';
import { HandShakeIcon } from '@solar-icons/react-native/broken/hand-shake';
import { HeadphonesRoundIcon } from '@solar-icons/react-native/broken/headphones-round';
import { HistoryIcon } from '@solar-icons/react-native/broken/history';
import { HomeIcon } from '@solar-icons/react-native/broken/home';
import { ImportIcon } from '@solar-icons/react-native/broken/import';
import { InfoCircleIcon } from '@solar-icons/react-native/broken/info-circle';
import { LetterIcon } from '@solar-icons/react-native/broken/letter';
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
import { Tuning4Icon } from '@solar-icons/react-native/broken/tuning-4';
import { UserIcon } from '@solar-icons/react-native/broken/user';
import { UserHeartIcon } from '@solar-icons/react-native/broken/user-heart';
import { UserPlusIcon } from '@solar-icons/react-native/broken/user-plus';
import { UserPlusRoundedIcon } from '@solar-icons/react-native/broken/user-plus-rounded';
import { UserRoundedIcon } from '@solar-icons/react-native/broken/user-rounded';
import { UsersGroupRoundedIcon } from '@solar-icons/react-native/broken/users-group-rounded';
import { WalletIcon } from '@solar-icons/react-native/broken/wallet';
import { BillListIcon as BillListBoldIcon } from '@solar-icons/react-native/bold/bill-list';
import { ConfettiIcon as ConfettiBoldIcon } from '@solar-icons/react-native/bold/confetti';
import { HomeIcon as HomeBoldIcon } from '@solar-icons/react-native/bold/home';
import { SettingsIcon as SettingsBoldIcon } from '@solar-icons/react-native/bold/settings';
import { UsersGroupRoundedIcon as UsersGroupRoundedBoldIcon } from '@solar-icons/react-native/bold/users-group-rounded';
import type { ComponentType } from 'react';
import Svg, { Path } from 'react-native-svg';

import { icon } from '@/theme/tokens';

type Drawing = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

// Modified Solar drawing (the About credit says "some icons modified"): the set has no bill-plus,
// so this takes the Broken `bill-list` outline and adds the set's plus (owner, 2026-12-10, FAB icons).
const BILL_OUTLINE =
  'M21 7V6.37006C21 5.17705 21 4.58055 20.842 4.09946C20.5425 3.18719 19.8468 2.47096 18.9606 2.16261C18.4933 2 17.9139 2 16.755 2H7.24502C6.08614 2 5.50671 2 5.03939 2.16261C4.15322 2.47096 3.45748 3.18719 3.15795 4.09946C3 4.58055 3 5.17705 3 6.37006V15M21 11V20.3742C21 21.2324 20.015 21.6878 19.3919 21.1176C19.0258 20.7826 18.4742 20.7826 18.1081 21.1176L17.625 21.5597C16.9834 22.1468 16.0166 22.1468 15.375 21.5597C14.7334 20.9726 13.7666 20.9726 13.125 21.5597C12.4834 22.1468 11.5166 22.1468 10.875 21.5597C10.2334 20.9726 9.26659 20.9726 8.625 21.5597C7.98341 22.1468 7.01659 22.1468 6.375 21.5597L5.8919 21.1176C5.52583 20.7826 4.97417 20.7826 4.6081 21.1176C3.985 21.6878 3 21.2324 3 20.3742V19';

const composed = (paths: string[]): Drawing =>
  function ComposedIcon({ size = icon.size, color, strokeWidth = icon.strokeWidth }) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {paths.map((d) => (
          <Path
            key={d}
            d={d}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    );
  };

const BillPlusIcon = composed([BILL_OUTLINE, 'M9 11H15M12 8V14']);

/** The Broken `check`'s own points, in one line. */
const CheckWholeIcon = composed(['M5 13L9 17L19 7']);

/** Tab icons: the only names that have a Bold drawing (FR-004, FR-009). */
export type BoldIconName = 'home' | 'users' | 'bill' | 'confetti' | 'settings';

export const iconRegistry = {
  // add-circle, not add: the open Broken plus read as "-|-" next to an Arabic label (owner, 2026-12-09).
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
  // The Broken check has a gap that reads as a split mark inside a small filled dot (Zaki, Dec 29).
  checkWhole: { broken: CheckWholeIcon },
  chevronDown: { broken: AltArrowDownIcon },
  chevronLeft: { broken: AltArrowLeftIcon },
  chevronRight: { broken: AltArrowRightIcon },
  chevronsLeft: { broken: DoubleAltArrowLeftIcon },
  chevronsRight: { broken: DoubleAltArrowRightIcon },
  diamond: { broken: DiamondIcon },
  gift: { broken: GiftIcon },
  handShake: { broken: HandShakeIcon },
  home: { broken: HomeIcon, bold: HomeBoldIcon },
  info: { broken: InfoCircleIcon },
  notebook: { broken: NotebookIcon },
  confetti: { broken: ConfettiIcon, bold: ConfettiBoldIcon },
  palette: { broken: Palette2Icon }, // Solar `palette-2` (owner, 010)
  pen: { broken: PenIcon },
  phone: { broken: PhoneIcon },
  bill: { broken: BillListIcon, bold: BillListBoldIcon },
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
  // Settings backup note (owner, Dec 18): backed up, old, failed.
  cloudCheck: { broken: CloudCheckIcon },
  cloud: { broken: CloudIcon },
  cloudOff: { broken: CloudOffIcon },
  // 010 Settings rows (export order): language, backup, restore, export, privacy, delete, support.
  language: { broken: GlobalIcon },
  backup: { broken: ArchiveUpMinimalisticIcon },
  restore: { broken: HistoryIcon },
  shield: { broken: ShieldIcon },
  support: { broken: HeadphonesRoundIcon },
  // Support form (Dec 12): attach a picture, copy the support email.
  gallery: { broken: GalleryIcon },
  copy: { broken: CopyIcon },
  // FAB icons (owner, 2026-12-10): what the button will do.
  plus: { broken: AddIcon },
  userPlus: { broken: UserPlusIcon },
  billPlus: { broken: BillPlusIcon },
  // Home's update banner (Dec 18).
  refresh: { broken: RefreshIcon },
  // Export result sheets (Zaki, Dec 25, look 2): the saved file, its folder, saved or not.
  fileSheet: { broken: FileSpreadsheetIcon },
  share: { broken: ShareIcon },
  folder: { broken: FolderIcon },
  checkCircle: { broken: CheckCircleIcon },
  dangerCircle: { broken: DangerCircleIcon },
  // Settings → Your data (Zaki, Dec 25, look B): import from a sheet, export the sheet.
  import: { broken: ImportIcon },
  export: { broken: ExportIcon },
  // About's contact button (Zaki, Dec 25).
  letter: { broken: LetterIcon },
  // About's small lines (Zaki, Dec 25, look A): the icon credits and the update; the version is `tag`.
  copyright: { broken: CopyrightIcon },
  cloudDownload: { broken: CloudDownloadIcon },
  // Settings' notifications row (1.2.0, Zaki Dec 26).
  bell: { broken: BellIcon },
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
