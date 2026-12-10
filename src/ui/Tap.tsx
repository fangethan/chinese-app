import { useState } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

/**
 * A button that answers the touch: it shrinks slightly while pressed and springs back,
 * so every tap visibly registers. Use instead of Pressable for anything tappable.
 */
export function Tap({ style, children, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>; children?: React.ReactNode;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 50, bounciness: 6 }).start();
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => { to(0.94); onPressIn?.(e); }}
      onPressOut={(e) => { to(1); onPressOut?.(e); }}
    >
      <Animated.View style={[style, { transform: [{ scale }] }, rest.disabled ? { opacity: 0.5 } : null]}>{children}</Animated.View>
    </Pressable>
  );
}
