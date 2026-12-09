import type { IconName } from '@/design-system/Icon';
import type { OccasionType } from '@/types/occasions';

/** Non-directional, decorative type icons (research R3, approved 2026-10-22); the type name is always shown as text. */
export const occasionTypeIcon: Record<OccasionType, IconName> = {
  wedding: 'cake',
  engagement: 'diamond',
  marriage_contract: 'book',
  newborn: 'userHeart',
  birthday: 'gift',
  other: 'calendarMark',
};
