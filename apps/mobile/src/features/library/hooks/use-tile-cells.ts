import { useCells } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

/** The grid of the groups' tiles, three in a line, and what scrolls it (requirements 4.1). */
export const useTileCells = () => {
  const { list, tiles } = useTheme().theme.layout;
  const cells = useCells({
    outside: 2 * list.side,
    gap: tiles.gap,
    least: tiles.least,
    most: tiles.inLine,
    lastLine: 'keeps',
  });
  const around = {
    paddingTop: list.top,
    paddingHorizontal: list.side,
    paddingBottom: list.bottom,
  };
  return { ...cells, around };
};
