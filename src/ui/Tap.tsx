import { useState } from 'react';
import { Animated, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

/** Styles that place the button in its parent belong on the touchable area, so it lines up and is only as big as it looks. */
const LAYOUT = new Set<string>([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'position', 'top', 'left', 'right', 'bottom', 'zIndex',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'marginStart', 'marginEnd', 'width', 'minWidth', 'maxWidth',
]);

/**
 * A button that answers the touch: it shrinks slightly while pressed and springs back,
 * so every tap visibly registers. Use instead of Pressable for anything tappable.
 */
export function Tap({ style, children, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>; children?: React.ReactNode;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 50, bounciness: 6 }).start();
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(StyleSheet.flatten(style) ?? {})) (LAYOUT.has(k) ? outer : inner)[k] = v;
  return (
    <Pressable
      {...rest}
      style={outer as ViewStyle}
      onPressIn={(e) => { to(0.94); onPressIn?.(e); }}
      onPressOut={(e) => { to(1); onPressOut?.(e); }}
    >
      <Animated.View style={[inner as ViewStyle, { transform: [{ scale }] }, rest.disabled ? { opacity: 0.5 } : null]}>{children}</Animated.View>
    </Pressable>
  );
}
