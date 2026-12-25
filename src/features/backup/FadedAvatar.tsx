import { PixelRatio, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Image as SvgImage,
  LinearGradient,
  Mask,
  Rect,
  Stop,
} from 'react-native-svg';

import { Icon } from '@/components/Icon';
import { useColors } from '@/theme/tokens';

/** Where the photo starts to fade, from its top. Higher than half, and a face loses its mouth. */
const FADE_FROM = 0.5;
const ICON_SHARE = 0.43;

/**
 * The Google photo as a circle that fades to nothing toward its bottom, so what is behind it shows
 * through (Zaki, Dec 25): on the Account screen and at the top of Settings. A real mask over
 * everything in the circle: the icon stays under the photo, so the circle is never blank while the
 * photo loads, or when it fails.
 */
export function FadedAvatar({ photo, size }: { photo: string | null; size: number }) {
  const colors = useColors();
  const center = size / 2;
  const iconSize = size * ICON_SHARE;
  const iconAt = center - iconSize / 2;
  return (
    <View
      testID="account-avatar"
      style={{ width: size, height: size }}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {/* On Android an icon inside another Svg takes the outer one's colour, black without it. */}
      <Svg width={size} height={size} color={colors.textSecondary}>
        <Defs>
          <LinearGradient id="fade" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={size}>
            <Stop offset={FADE_FROM} stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset={1} stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
          <Mask id="circle" maskUnits="userSpaceOnUse" x={0} y={0} width={size} height={size}>
            <Circle cx={center} cy={center} r={center} fill="url(#fade)" />
          </Mask>
        </Defs>
        <G mask="url(#circle)">
          <Rect width={size} height={size} fill={colors.surfaceSubtle} />
          {/* Its own group: an icon is an Svg, and moves what is drawn after it. */}
          <G x={iconAt} y={iconAt}>
            <Icon name="account" color={colors.textSecondary} size={iconSize} />
          </G>
          {photo ? (
            <SvgImage
              // A new photo needs a new image: a changed address alone is not drawn on Android.
              key={photo}
              testID="google-account-photo"
              href={{ uri: photoAtSize(photo, size) }}
              width={size}
              height={size}
              preserveAspectRatio="xMidYMid slice"
            />
          ) : null}
        </G>
      </Svg>
    </View>
  );
}

/** Google's photo in the size it is drawn at: its default is 96px, and Svg enlarges it roughly. */
function photoAtSize(photo: string, size: number) {
  return photo.replace(/=s\d+(-c)?$/, `=s${PixelRatio.getPixelSizeForLayoutSize(size)}-c`);
}
