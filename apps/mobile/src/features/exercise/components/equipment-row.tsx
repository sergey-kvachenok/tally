import { withEquipment, withoutOwnEquipment, withOwnEquipment } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EQUIPMENT_NAME_MAX_LENGTH, type ExerciseSettings } from '@tally/shared/model';

import { ChoiceChips, FoldRow, OwnChip, takeFocusedField } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

import { EQUIPMENT_LABEL, EQUIPMENTS } from '../constants';

type Props = {
  readonly settings: ExerciseSettings;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  /** The change to make, on the latest settings; `isChosen`: a choice was made, and the row folds. */
  readonly onChange: (
    change: <S extends ExerciseSettings>(settings: S) => S,
    isChosen: boolean,
  ) => void;
  readonly testID: string;
};

/** «Снаряд» (requirements 4.6): one of the offered, an own one, or none; folded into the chosen. */
export const EquipmentRow = ({ settings, isOpen, onToggle, onChange, testID }: Props) => {
  const t = useMessages();
  const { equipment, ownEquipment, usesOwnEquipment } = settings;
  const chosen = usesOwnEquipment
    ? ownEquipment
    : equipment === null
      ? null
      : t(EQUIPMENT_LABEL[equipment]);
  const chooseOwn = (name: string) => {
    onChange((now) => withOwnEquipment(now, name), true);
  };
  return (
    <FoldRow
      testID={testID}
      title={t(MESSAGE_KEY.Equipment)}
      value={chosen ?? t(MESSAGE_KEY.EquipmentNone)}
      isOpen={isOpen}
      onToggle={onToggle}
      isLast
    >
      <ChoiceChips
        testID={testID}
        choices={EQUIPMENTS.map((value) => ({ value, label: t(EQUIPMENT_LABEL[value]) }))}
        selected={equipment}
        onChoose={(value) => {
          if (!takeFocusedField()) return;
          onChange((now) => withEquipment(now, now.equipment === value ? null : value), true);
        }}
      >
        <OwnChip
          testID={`${testID}-own`}
          value={ownEquipment}
          emptyLabel={t(MESSAGE_KEY.Own)}
          label={t(MESSAGE_KEY.EquipmentOwn)}
          placeholder={t(MESSAGE_KEY.ExerciseName)}
          maxLength={EQUIPMENT_NAME_MAX_LENGTH}
          width="wide"
          selected={usesOwnEquipment}
          onChoose={() => {
            if (ownEquipment !== null) chooseOwn(ownEquipment);
          }}
          onTyped={(name) => {
            if (name !== '') chooseOwn(name);
            else if (ownEquipment !== null) onChange(withoutOwnEquipment, false);
            return true;
          }}
        />
      </ChoiceChips>
    </FoldRow>
  );
};
