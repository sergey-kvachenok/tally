import { type ComponentRef, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { IconButton } from './icon-button';
import { ICON } from './icon-shapes';
import { PART_TEST_ID } from './part-test-ids';
import { useFocusWhen } from './use-focus-when';

type Props = {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  /** Says what is searched for: shown while the field is empty, and what TalkBack says. */
  readonly label: string;
  readonly clearLabel: string;
  /** Under the header of a screen, or in a sheet. */
  readonly place?: 'screen' | 'sheet';
  /** Typing begins at once, or when it turns true. */
  readonly autoFocus?: boolean;
  readonly testID: string;
};

/** The field a search is typed into; with a text in it, a cross that clears it and keeps typing. */
export const SearchField = ({
  value,
  onChangeText,
  label,
  clearLabel,
  place = 'screen',
  autoFocus = false,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const [isFocused, setFocused] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const startsFocused = useFocusWhen(input, autoFocus);
  const { search, border } = theme.layout;
  const { top, side, bottom } = search.room[place];
  const c = theme.colors;
  return (
    <View
      style={[
        styles.field,
        {
          marginTop: top,
          marginHorizontal: side,
          marginBottom: bottom,
          minHeight: search.height,
          paddingRight: search.right,
          borderWidth: border,
          borderRadius: theme.radii.button,
          borderColor: isFocused ? c.text : c.surface,
          backgroundColor: isFocused ? c.background : c.surface,
        },
      ]}
    >
      <View style={[styles.icon, { left: search.iconLeft }]}>
        <Icon name={ICON.Search} color={c.textSecondary} />
      </View>
      {/* The input lies under the icon too: a touch anywhere in the field is a touch of it. */}
      <TextInput
        ref={input}
        testID={testID}
        autoFocus={startsFocused}
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={c.textSecondary}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={[
          styles.input,
          {
            paddingLeft: search.text,
            color: c.text,
            fontFamily: theme.fonts.regular,
            fontSize: theme.type.search.size,
          },
        ]}
      />
      {value === '' ? null : (
        // As high as its touch zone, over the field's borders: the field stays as high as it is.
        <View style={{ marginVertical: -border }}>
          <IconButton
            testID={PART_TEST_ID.clear(testID)}
            icon={ICON.Close}
            label={clearLabel}
            size="inField"
            tone="textSecondary"
            onPress={() => {
              onChangeText('');
              input.current?.focus();
            }}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center' },
  icon: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  input: {
    flex: 1,
    alignSelf: 'stretch',
    paddingVertical: 0,
    paddingRight: 0,
    includeFontPadding: false,
    // The web preview's own focus ring.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
});
