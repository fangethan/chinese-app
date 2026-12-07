import { Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { getUnit } from '../../content/course';
import { UnitPlayer } from '../../components/UnitPlayer';
import { useTheme } from '../../ui/theme';

/** A course unit. */
export default function UnitScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const unit = getUnit(id);
  if (!unit) return <Text style={{ padding: 24, color: t.text }}>Unit not found.</Text>;
  return <UnitPlayer unit={unit} />;
}
