import {
  Baby,
  BookOpen,
  Cake,
  CalendarHeart,
  Gem,
  Gift,
  type LucideIcon,
} from 'lucide-react-native';

import type { OccasionType } from '@/types/occasions';

/** Non-directional, decorative type icons (research R3, approved 2026-10-22); the type name is always shown as text. */
export const occasionTypeIcon: Record<OccasionType, LucideIcon> = {
  wedding: Cake,
  engagement: Gem,
  marriage_contract: BookOpen,
  newborn: Baby,
  birthday: Gift,
  other: CalendarHeart,
};
