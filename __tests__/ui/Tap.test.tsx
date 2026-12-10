import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Tap } from '../../src/ui/Tap';

test('layout styles (flex, alignSelf, margins) go on the touchable area, looks on the button', async () => {
  const view = await render(
    <Tap accessibilityLabel="t" style={{ flex: 1, alignSelf: 'center', marginTop: 8, backgroundColor: 'red', padding: 4 }}>
      <Text>x</Text>
    </Tap>,
  );
  const outer = view.getByLabelText('t');
  const flat = (s: unknown) => Object.assign({}, ...[s].flat(Infinity).filter(Boolean));
  expect(flat(outer.props.style)).toMatchObject({ flex: 1, alignSelf: 'center', marginTop: 8 });
  expect(flat(outer.props.style).backgroundColor).toBeUndefined();
});
